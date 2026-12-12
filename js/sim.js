/* MouldLab - process simulation: geometry, machine, flow chain, cooling, packing, shrinkage, defects, feasibility.
   Models are engineering-level (1-D flow chain + 2-D quasi-steady cavity marching + 1-D through-thickness conduction).
   They are NOT a replacement for 3-D commercial solvers; every output carries the model assumptions in res.assumptions. */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const MM = 1e-3, MPA = 1e6;
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  /* ---------------- defaults ---------------- */
  IM.shapes = {
    iso1a: { name: "Dog-bone ISO 527-2 type 1A (tensile)", kind: "dogbone", dims: { L: 170, Wend: 20, Wn: 10, Lpar: 80, R: 24, h: 4 }, refs: ["iso527", "iso294"] },
    astm1: { name: "Dog-bone ASTM D638 type I (tensile)", kind: "dogbone", dims: { L: 165, Wend: 19, Wn: 13, Lpar: 57, R: 76, h: 3.2 }, refs: ["astmd638"] },
    bar: { name: "Solid rectangular bar (ISO 178 / 179 type)", kind: "bar", dims: { L: 80, W: 10, h: 4 }, refs: ["iso294"] },
    plaque: { name: "Solid plaque (e.g. 60 x 60 x 2)", kind: "bar", dims: { L: 60, W: 60, h: 2 }, refs: ["iso294"] },
    plaquehole: { name: "Plaque with core pin (hole) - core + cavity", kind: "hole", dims: { L: 100, W: 60, h: 3, d: 12, xh: 50 }, refs: [] },
    tube: { name: "Hollow tube - core + cavity", kind: "tube", dims: { OD: 20, ID: 14, L: 60 }, refs: [] },
    image: { name: "Outline from image (width profile)", kind: "image", dims: { L: 100, h: 3 }, refs: [] },
    cad: { name: "Imported CAD (STL) - volume and projected area", kind: "cad", dims: { L: 100, V: 20000, A: 5000, h: 3 }, refs: [] }
  };
  IM.gateTypes = {
    edge: { name: "Edge (rectangular)", d: { W: 8, H: 2.5, L: 1.0 } },
    fan: { name: "Fan", d: { W: 14, H: 1.5, L: 1.0 } },
    tab: { name: "Tab", d: { W: 6, H: 2.0, L: 1.0 } },
    film: { name: "Film / full-width", d: { W: 0, H: 1.0, L: 1.0 } },
    pin: { name: "Pin (round)", d: { D: 2.0, L: 2.0 } },
    sub: { name: "Submarine (round)", d: { D: 1.5, L: 3.0 } }
  };
  IM.defaultState = function () {
    return {
      comps: [{ id: "pp", g: 100 }],
      machineId: "m35",
      machine: Object.assign({ unit: "screw", clampType: "toggle" }, IM.machines.find((m) => m.id === "m35")),
      geo: { shape: "iso1a", dims: Object.assign({}, IM.shapes.iso1a.dims), nCav: 1, gatePos: [0], gate: { type: "edge", W: 8, H: 2.5, L: 1.0, D: 2.0 },
        runner: { type: "round", D: 5, W: 6, d: 4, L: 40, branchL: 15, branchD: 4, hot: false }, sprue: { d0: 4, L: 40, angle: 2 }, nozzle: { D: 3, L: 30 }, profile: null },
      proc: { Tb: [195, 210, 225, 230], Tmold: 40, fillPct: 50, pPack: 50, tPack: 8, tCool: 30, tOpen: 6, rpm: 80, back: 5, decomp: 3, dryT: 0, dryH: 0, hc: 5000, dTcore: 0 },
      mode: "2D"
    };
  };
  IM.autoProcess = function (S) {
    const b = IM.buildMaterial(S.comps); if (!b.ok) return;
    const E = b.eff, p = S.proc;
    if (E.hasCure) {
      const m = (E.Tp[0] + E.Tp[1]) / 2; p.Tb = [m - 5, m, m, m]; p.Tmold = (E.Tmo[0] + E.Tmo[1]) / 2; p.pPack = 40; p.tPack = 10; p.tCool = Math.round(E.cure.t90 * 1.2);
    } else {
      const Tm = E.feedstock ? E.Tp[0] + 0.3 * (E.Tp[1] - E.Tp[0]) : (E.Tp[0] + E.Tp[1]) / 2;
      p.Tb = [Tm - 30, Tm - 15, Tm, Tm].map(Math.round); p.Tmold = Math.round((E.Tmo[0] + E.Tmo[1]) / 2);
      p.pPack = E.feedstock ? 80 : 50;
    }
    if (E.dry) { p.dryT = E.dry.T; p.dryH = E.dry.h; } else { p.dryT = 0; p.dryH = 0; }
  };

  // two-pass auto set-up: material window first, then packing time ~ gate freeze, cooling ~ required time
  IM.autoProcess2 = function (S) {
    IM.autoProcess(S);
    let r = IM.simulate(S); if (r.error) return r;
    if (!r.E.hasCure) { S.proc.tPack = Math.max(1, Math.ceil(r.tGate * 1.15)); } else { S.proc.tPack = 5; }
    r = IM.simulate(S);
    S.proc.tCool = Math.max(5, Math.ceil(r.tCoolReq * 1.05 + 1));
    return IM.simulate(S);
  };

  /* ---------------- geometry ---------------- */
  function buildGeometry(g) {
    const sh = IM.shapes[g.shape], d = g.dims, nx = 400;
    let L, h, Wf, hole = null, hollow = false, weldGeo = 0, name = sh.name;
    if (sh.kind === "dogbone") {
      L = d.L; h = d.h;
      const half = (d.Wend - d.Wn) / 2, tx = Math.sqrt(Math.max(0, d.R * d.R - Math.pow(d.R - half, 2)));
      const eEnd = Math.max(0, (d.L - d.Lpar - 2 * tx) / 2);
      Wf = (x) => {
        let s;
        if (x <= eEnd) return d.Wend;
        if (x <= eEnd + tx) { s = eEnd + tx - x; return d.Wn + 2 * (d.R - Math.sqrt(Math.max(0, d.R * d.R - s * s))); }
        if (x <= eEnd + tx + d.Lpar) return d.Wn;
        if (x <= eEnd + 2 * tx + d.Lpar) { s = x - (eEnd + tx + d.Lpar); return d.Wn + 2 * (d.R - Math.sqrt(Math.max(0, d.R * d.R - s * s))); }
        return d.Wend;
      };
    } else if (sh.kind === "bar") { L = d.L; h = d.h; Wf = () => d.W; }
    else if (sh.kind === "hole") { L = d.L; h = d.h; hollow = true; weldGeo = 1; hole = { x: d.xh, d: d.d }; Wf = (x) => { const dx = Math.abs(x - d.xh); const r = d.d / 2; return dx < r ? d.W - 2 * Math.sqrt(r * r - dx * dx) : d.W; }; }
    else if (sh.kind === "tube") { L = d.L; h = (d.OD - d.ID) / 2; hollow = true; const Wt = Math.PI * (d.OD + d.ID) / 2; Wf = () => Wt; }
    else if (sh.kind === "image") {
      L = d.L; h = d.h; const pr = g.profile;
      Wf = pr && pr.length > 1 ? (x) => { const t = clamp(x / L, 0, 1) * (pr.length - 1), i = Math.min(pr.length - 2, Math.floor(t)); return pr[i] + (pr[i + 1] - pr[i]) * (t - i); } : () => 10;
    } else { L = d.L; h = d.h; const W = d.A / d.L; Wf = () => W; }
    const xs = [], Ws = [], Vc = [0];
    let area = 0;
    for (let i = 0; i <= nx; i++) { const x = (L * i) / nx; xs.push(x * MM); const W = Wf(x); Ws.push(W * MM); }
    for (let i = 1; i <= nx; i++) { const dx = xs[i] - xs[i - 1]; const a = 0.5 * (Ws[i] + Ws[i - 1]) * dx; area += a; Vc.push(Vc[i - 1] + a * h * MM); }
    let V = Vc[nx], Aproj = area;
    if (sh.kind === "cad") { V = d.V * 1e-9; Aproj = d.A * 1e-6; for (let i = 0; i <= nx; i++) Vc[i] = (V * i) / nx; }
    if (sh.kind === "tube") { Aproj = d.L * MM * d.OD * MM; }
    return { name, kind: sh.kind, L: L * MM, h: h * MM, xs, Ws, Vc, V, Aproj, hollow, hole, weldGeo, nx, thick: h };
  }
  IM.buildGeometry = buildGeometry;
  const xAt = (G, vol) => { const Vc = G.Vc; let lo = 0, hi = G.nx; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Vc[m] < vol) lo = m; else hi = m; } const f = (vol - Vc[lo]) / Math.max(1e-30, Vc[hi] - Vc[lo]); return G.xs[lo] + f * (G.xs[hi] - G.xs[lo]); };
  const volAt = (G, x) => { const f = clamp(x / G.L, 0, 1) * G.nx, i = Math.min(G.nx - 1, Math.floor(f)); return G.Vc[i] + (G.Vc[i + 1] - G.Vc[i]) * (f - i); };
  const WAt = (G, x) => { const f = clamp(x / G.L, 0, 1) * G.nx, i = Math.min(G.nx - 1, Math.floor(f)); return G.Ws[i] + (G.Ws[i + 1] - G.Ws[i]) * (f - i); };

  /* gate regions and fronts: balanced (equal fill time) assignment by volume */
  function frontsFor(G, pos) {
    const xg = pos.map((p) => clamp(p, 0, 100) / 100 * G.L).sort((a, b) => a - b);
    const n = xg.length, V = G.V;
    const bounds = [0];
    for (let k = 0; k < n - 1; k++) bounds.push(xAt(G, 0.5 * (volAt(G, xg[k]) + volAt(G, xg[k + 1]))));
    bounds.push(G.L);
    const fronts = [], regions = [];
    for (let k = 0; k < n; k++) {
      const a = bounds[k], b = bounds[k + 1], x0 = xg[k];
      const VL = volAt(G, x0) - volAt(G, a), VR = volAt(G, b) - volAt(G, x0), Vk = VL + VR;
      regions.push({ k, x0, a, b, V: Vk });
      if (VL > 1e-12 && x0 - a > 1e-6) fronts.push({ k, from: x0, to: a, dir: -1, V: VL, share: VL / V });
      if (VR > 1e-12 && b - x0 > 1e-6) fronts.push({ k, from: x0, to: b, dir: 1, V: VR, share: VR / V });
    }
    const weld = n - 1 + G.weldGeo + (G.kind === "tube" && n === 1 ? 1 : 0);
    return { xg, regions, fronts, weld };
  }

  /* ---------------- runner section helper ---------------- */
  function runnerSection(r) {
    if (r.type === "round") return { A: Math.PI * r.D * r.D / 4, P: Math.PI * r.D };
    if (r.type === "half") return { A: Math.PI * r.D * r.D / 8, P: Math.PI * r.D / 2 + r.D };
    const th = 5 * Math.PI / 180, wb = Math.max(0.5, r.W - 2 * r.d * Math.tan(th));
    return { A: r.d * (r.W + wb) / 2, P: r.W + wb + 2 * r.d / Math.cos(th) };
  }
  const hydR = (s) => (4 * s.A / s.P) / 2; // hydraulic radius (circle-equivalent)

  /* ================= main simulation ================= */
  IM.simulate = function (S) {
    const t0 = Date.now();
    const res = { warn: [], checks: [], defects: [], sections: {}, assumptions: [] };
    const bm = IM.buildMaterial(S.comps);
    if (!bm.ok) { res.error = bm.notes.join(" "); return res; }
    const E = bm.eff; res.E = E; res.bm = bm;
    const G = buildGeometry(S.geo); res.G = G;
    const mc = S.machine, P = S.proc, geo = S.geo;
    const hot = !!geo.runner.hot;
    const nCav = Math.max(1, geo.nCav | 0);
    const fr = frontsFor(G, geo.gatePos && geo.gatePos.length ? geo.gatePos : [0]);
    res.fronts = fr;
    const nG = fr.regions.length, nPaths = nCav * nG;
    const Tnoz = P.Tb[3], Tmold = P.Tmold, Thr = hot ? Tnoz : Tmold, hc = P.hc;
    const cure = !!E.hasCure;
    const Tmelt = Tnoz;

    /* ---- volumes ---- */
    const rs = runnerSection(geo.runner);
    const sp = geo.sprue, dMean = (sp.d0 + (sp.d0 + 2 * sp.L * Math.tan(sp.angle * Math.PI / 180))) / 2;
    const Vsprue = Math.PI * dMean * dMean / 4 * sp.L * 1e-9;
    const Lmain = geo.runner.L * MM, Lbr = (nPaths > 1 ? geo.runner.branchL : 0) * MM;
    const brSec = nPaths > 1 ? runnerSection({ type: geo.runner.type, D: geo.runner.branchD, W: geo.runner.W * geo.runner.branchD / geo.runner.D, d: geo.runner.d * geo.runner.branchD / geo.runner.D }) : { A: 0, P: 1 };
    const Vrun = rs.A * 1e-6 * Lmain + brSec.A * 1e-6 * Lbr * nPaths;
    const Vcav = G.V * nCav;
    const Vscrap = hot ? 0 : Vrun + Vsprue;
    const Vshot = Vcav + Vscrap;
    res.vol = { cav: Vcav, run: Vrun, sprue: Vsprue, scrap: Vscrap, shot: Vshot, regrind: Vscrap / Vshot };
    const Vcap = Math.PI / 4 * Math.pow(mc.D, 2) * mc.stroke * 1e-9;
    res.vol.cap = Vcap; res.vol.shotPct = Vshot / Vcap * 100;
    const Qmax = mc.Qmax * 1e-6, Q = clamp(P.fillPct, 1, 150) / 100 * Qmax;
    const Vflow = Vcav + Vrun + Vsprue + (Math.PI / 4 * Math.pow(S.geo.nozzle.D * MM, 2) * S.geo.nozzle.L * MM);
    const tFill = Vflow / Q; res.tFill = tFill; res.Q = Q;
    const mass = Vshot * E.rhoM; res.massShot = mass;

    /* ---- flow chain: nozzle -> sprue -> main runner -> branch -> gate -> cavity fronts ---- */
    const alpha0 = 0;
    const nozzle = IM.marchSection({ geom: "tube", Rh: geo.nozzle.D * MM / 2, L: geo.nozzle.L * MM, Q, Tin: Tnoz, Tw: Tnoz, hc, E, alpha0, nz: 16 });
    const sprue = IM.marchSection({ geom: "tube", Rh: dMean * MM / 2, L: sp.L * MM, Q, Tin: nozzle.Tout, Tw: Thr, hc, E, alpha0: nozzle.alphaOut, nz: 20, Tprofile: nozzle.outProfile.T.length ? undefined : undefined });
    const main = IM.marchSection({ geom: "tube", Rh: hydR(rs) * MM, L: Lmain, Q, Tin: sprue.Tout, Tw: Thr, hc, E, alpha0: sprue.alphaOut, nz: 20 });
    res.sections.nozzle = nozzle; res.sections.sprue = sprue; res.sections.runner = main;
    const plunger = mc.unit === "plunger";
    let torp = null;
    if (plunger) { torp = IM.marchSection({ geom: "slit", Rh: 0.0015, W: Math.PI * mc.D * MM, L: 0.1, Q, Tin: P.Tb[2], Tw: P.Tb[2], hc: 2000, E, alpha0: 0, nz: 10 }); res.sections.torpedo = torp; }
    let dPbefore = nozzle.dP + sprue.dP + main.dP + (torp ? torp.dP : 0);
    let worst = null; const gateRes = [];
    const gt = geo.gate;
    for (const reg of fr.regions) {
      const Qg = Q / nCav * (reg.V / G.V);
      let br = null, Tg = main.Tout, ag = main.alphaOut;
      if (Lbr > 0) { br = IM.marchSection({ geom: "tube", Rh: hydR(brSec) * MM, L: Lbr, Q: Qg, Tin: main.Tout, Tw: Thr, hc, E, alpha0: main.alphaOut, nz: 12 }); Tg = br.Tout; ag = br.alphaOut; }
      // gate
      let gate;
      const Wcav = WAt(G, reg.x0);
      if (gt.type === "pin" || gt.type === "sub") {
        const D = (gt.D || 2) * MM; gate = IM.marchSection({ geom: "tube", Rh: D / 2, L: (IM.gateTypes[gt.type].d.L) * MM * (gt.L ? gt.L / IM.gateTypes[gt.type].d.L : 1), Q: Qg, Tin: Tg, Tw: Thr, hc, E, alpha0: ag, nz: 8, N: 12 });
        gate.type = "tube"; gate.size = { D: D / MM }; gate.areaM2 = Math.PI * D * D / 4;
      } else {
        const Wg = (gt.type === "film" || !(gt.W > 0)) ? Wcav : Math.min(gt.W * MM, Wcav);
        const Hg = gt.H * MM;
        gate = IM.marchSection({ geom: "slit", Rh: Hg / 2, W: Math.max(Wg - 0, 1e-4), L: gt.L * MM, Q: Qg, Tin: Tg, Tw: Thr, hc, E, alpha0: ag, nz: 8, N: 12 });
        gate.type = "slit"; gate.size = { W: Wg / MM, H: gt.H }; gate.areaM2 = Wg * Hg;
      }
      // cavity fronts for this gate
      const fronts = [];
      for (const f of fr.fronts.filter((q) => q.k === reg.k)) {
        const Lf = Math.abs(f.to - f.from);
        const nseg = clamp(Math.ceil(Lf / (12 * MM)), 3, 12);
        const Qf = Q / nCav * f.share;
        let Tprof = null, Tin = gate.Tout, a0 = gate.alphaOut, dP = 0;
        const segs = [], plan = { x: [], P: [], Tb: [], gmax: [], eta: [], vmean: [], frozen: [], tauw: [] };
        let prevProfile = null, mid = null, first = null;
        const segOut = [];
        for (let j = 0; j < nseg; j++) {
          const xa = f.from + (f.dir * Lf * j) / nseg, xb = f.from + (f.dir * Lf * (j + 1)) / nseg;
          let Ws = 0; for (let q = 0; q < 5; q++) Ws += WAt(G, xa + ((xb - xa) * (q + 0.5)) / 5); Ws /= 5;
          const Weff = Math.max(0.3 * Ws, Ws - 0.5 * G.h);
          const sg = IM.marchSection({ geom: "slit", Rh: G.h / 2, W: Weff, L: Math.abs(xb - xa), Q: Qf, Tin, Tw: Tmold, hc, E, alpha0: a0, nz: 6, N: 14, Tprofile: prevProfile ? prevProfile.T : undefined, stations: [0, 1] });
          segs.push({ xa, xb, sg });
          segOut.push(sg);
          prevProfile = sg.outProfile; Tin = sg.Tout; a0 = sg.alphaOut;
          if (j === 0) first = sg.outProfile; if (j === Math.floor(nseg / 2)) mid = sg.outProfile;
          dP += sg.dP;
        }
        // pressure along path (0 at the front)
        let cum = 0;
        for (let j = nseg - 1; j >= 0; j--) {
          const sg = segs[j].sg, n = sg.z.length;
          for (let q = n - 1; q >= 0; q--) {
            const xx = segs[j].xa + (segs[j].xb - segs[j].xa) * (q / (n - 1));
            plan.x.push(xx / MM); plan.P.push((cum + sg.P[q]) / MPA); plan.Tb.push(sg.Tb[q]); plan.gmax.push(sg.gmax[q]); plan.eta.push(sg.etaMean[q]); plan.vmean.push(sg.vmean[q]); plan.frozen.push(sg.frozen[q] / MM); plan.tauw.push(sg.tauw[q] / 1e3);
          }
          cum += sg.dP;
        }
        fronts.push({ f, Qf, dP, segs, segOut, plan, mid: mid || first, first, Tout: Tin, alphaOut: a0, last: prevProfile, blocked: segs.some((s) => s.sg.blocked) });
      }
      const dPcav = Math.max(0, ...fronts.map((x) => x.dP));
      const total = (br ? br.dP : 0) + gate.dP + dPcav;
      const gr = { reg, Qg, br, gate, fronts, dPcav, total, Tgate: gate.Tout };
      gateRes.push(gr);
      if (!worst || total > worst.total) worst = gr;
    }
    const dPinj = dPbefore + worst.total;
    res.dP = { torpedo: torp ? torp.dP : 0, nozzle: nozzle.dP, sprue: sprue.dP, runner: main.dP, branch: worst.br ? worst.br.dP : 0, gate: worst.gate.dP, cavity: worst.dPcav, total: dPinj };
    res.sections.branch = worst.br; res.sections.gate = worst.gate;
    res.primary = worst;
    const spread = gateRes.length > 1 ? (Math.max(...gateRes.map((g) => g.total)) - Math.min(...gateRes.map((g) => g.total))) / Math.max(...gateRes.map((g) => g.total)) : 0;
    res.gateSpread = spread;
    // fill-time map along x (equal fill-time assumption): time front reaches x
    const tmap = { x: [], t: [] };
    for (let i = 0; i <= G.nx; i += 4) {
      const x = G.xs[i]; let best = 1e9;
      for (const reg of fr.regions) { const v = Math.abs(volAt(G, x) - volAt(G, reg.x0)); if (x >= reg.a - 1e-9 && x <= reg.b + 1e-9) best = Math.min(best, v / (Q / nCav * (reg.V / G.V))); }
      tmap.x.push(x / MM); tmap.t.push(best === 1e9 ? tFill : best);
    }
    res.tmap = tmap;

    /* ---- cooling / cure, gate freeze, packing ---- */
    const dtopt = { E, hc, Tw: Tmold };
    const mid0 = worst.fronts.length ? worst.fronts.reduce((a, b) => (b.dP > a.dP ? b : a)) : null;
    const T0mid = mid0 && mid0.mid ? mid0.mid.T : undefined;
    const T0gate = mid0 && mid0.first ? mid0.first.T : undefined;
    const a0mid = mid0 && mid0.mid ? mid0.mid.alpha : undefined;
    const tmaxCool = cure ? Math.max(600, E.cure.t90 * 6) : 900;
    const cool = IM.cool1D({ geom: "slit", Rh: G.h / 2, T0: T0mid, Tin: Tmelt, a0: a0mid, Tw: Tmold, hc, E, tmax: tmaxCool, stopT: cure ? undefined : E.Tej, stopOnCure: cure, N: 24 });
    res.cool = cool;
    const coolGateRegion = IM.cool1D({ geom: "slit", Rh: G.h / 2, T0: T0gate, Tin: Tmelt, a0: undefined, Tw: Tmold, hc, E, tmax: Math.min(tmaxCool, 300), stopT: E.Tnf, N: 20 });
    let tG;
    if (hot) tG = P.tPack; // valve gate closes at end of packing
    else {
      const gd = worst.gate;
      const gcool = IM.cool1D({ geom: gd.type, Rh: (gd.type === "tube" ? gd.size.D * MM / 2 : gd.size.H * MM / 2), Tin: worst.Tgate, Tw: Tmold, hc, E, tmax: cure ? 300 : 120, stopT: cure ? undefined : E.Tnf, stopAlpha: cure ? E.cure.agel : undefined, a0: cure ? [worst.gate.alphaOut] : undefined, N: 14 });
      tG = cure ? (gcool.tGel !== undefined ? gcool.tGel : 300) : (gcool.tNf !== null ? gcool.tNf : 120); res.gateCool = gcool;
    }
    res.tGate = tG;
    const tCoreFreeze = cool.tNf !== null ? cool.tNf : cool.tEnd;
    res.tCoreFreeze = tCoreFreeze;
    res.tReq = cure ? (cool.tCure !== null ? cool.tCure : cool.tEnd) : (cool.tEj !== null ? cool.tEj : cool.tEnd);
    res.tCoolReq = Math.max(0, res.tReq - P.tPack);
    res.coolMet = cure ? cool.tCure !== null : cool.tEj !== null;
    res.tCycle = tFill + P.tPack + P.tCool + P.tOpen;

    // packing pressure transmitted
    const tHalf = Math.max(0.5, 0.5 * Math.min(tG, tCoreFreeze));
    let iH = cool.t.findIndex((x) => x >= tHalf); if (iH < 0) iH = cool.t.length - 1;
    const hEff = Math.max(0.12 * G.h, G.h - 2 * cool.frozen[iH]), Tcore = cool.Tc[iH];
    const Qpack = Math.max(1e-12, Vcav * 0.06 / Math.max(tG, 1) / nCav * (mid0 ? mid0.f.share : 1));
    let dPpack = 0;
    if (mid0) {
      for (const s of mid0.segs) {
        const Weff = Math.max(0.3 * s.sg.W, s.sg.W);
        const gam = (6 * Qpack) / (Weff * hEff * hEff);
        dPpack += (12 * E.eta(Math.max(Tcore, E.Tnf), gam, 0) * Qpack * s.sg.L) / (Weff * Math.pow(hEff, 3));
      }
    }
    const pPack = P.pPack * MPA;
    const tTrap = Math.min(tG, tCoreFreeze);
    const packFrac = P.tPack >= tTrap ? 1 : Math.pow(P.tPack / tTrap, 2);
    const PholdGate = Math.max(0, pPack - (hot ? 0 : (worst.gate.dP * 0.05 + (worst.br ? worst.br.dP * 0.05 : 0)))) * packFrac;
    const PholdEnd = Math.max(0, PholdGate - dPpack);
    res.pack = { Qpack, dPpack, PholdGate, PholdEnd, packFrac, tTrap };
    const Ttrap = IM.avgAt(cool, tTrap);
    res.Ttrap = Ttrap;

    /* ---- shrinkage ---- */
    const vRT = E.vspec(23, 0);
    const Svg = 1 - vRT / E.vspec(Ttrap, PholdGate * 0.5 + PholdEnd * 0.5);
    const SvGate = 1 - vRT / E.vspec(Ttrap, PholdGate), SvEnd = 1 - vRT / E.vspec(Ttrap, PholdEnd);
    const Sv0 = 1 - vRT / E.vspec(Ttrap, 0);
    let Slin, Sflow, Scross, SvFin = Svg;
    if (cure) { const m = (E.shLit[0] + E.shLit[1]) / 200; Slin = m; SvFin = 1 - Math.pow(1 - m, 3); }
    else Slin = 1 - Math.pow(1 - Svg, 1 / 3);
    const fphi = E.fibreVol || 0;
    const fF = fphi > 0 ? Math.max(0.25, 1 - 1.4 * fphi) : 1, cF = fphi > 0 ? Math.max(0.4, 1 - 0.7 * fphi) : 1;
    Sflow = 3 * Slin * fF / (fF + 2 * cF); Scross = 3 * Slin * cF / (fF + 2 * cF);
    res.shrink = { Sv: SvFin, SvGate, SvEnd, Sv0, linFlow: Sflow * 100, linCross: Scross * 100, lin: Slin * 100, lit: E.shLit, inLit: Slin * 100 >= E.shLit[0] * 0.7 && Slin * 100 <= E.shLit[1] * 1.3 };
    if (E.sinter) {
      const tot = 1 - (1 - Slin) * (1 - E.sinter.lin);
      res.sinter = Object.assign({}, E.sinter, { green: Slin, total: tot, oversize: 1 / (1 - tot), cavityScale: 1 / (1 - tot) });
    }
    // warpage (indicative)
    const dTm = Math.abs(P.dTcore || 0);
    const Tdelta = Math.max(20, Ttrap - 23);
    const kappa = (Slin * (dTm / Tdelta) * 0.5 + 0.2 * Math.abs(Scross - Sflow)) / G.h;
    const dxL = G.L;
    res.warp = { bow: kappa * dxL * dxL / 8 / MM, aniso: Sflow > 0 ? Scross / Sflow : 1, kappa };

    /* ---- machine and feasibility ---- */
    const Aproj = G.Aproj * nCav + (hot ? 0 : rs.A * 1e-6 * Lmain + brSec.A * 1e-6 * Lbr * nPaths * 0);
    const Pcav = Math.max(0.5 * worst.dPcav, 0.75 * PholdGate);
    const Freq = Pcav * (Aproj + (hot ? 0 : Lmain * Math.sqrt(rs.A * 1e-6) * 1.2)) * 1.1;
    res.clamp = { Freq_t: Freq / 9806.65, avail: mc.clamp, Pcav, Aproj };
    const hSm = 0.07 * mc.D * MM, N = P.rpm / 60, ph = 17.65 * Math.PI / 180;
    const Qd = 0.5 * Math.PI * Math.PI * Math.pow(mc.D * MM, 2) * N * hSm * Math.sin(ph) * Math.cos(ph) * 0.8;
    res.plast = { Qd, time: Vshot / Math.max(Qd, 1e-12) };
    if (mc.unit === "plunger") { const alphaT = E.k / (E.rhoM * E.cpEff(P.Tb[1])), gap = 0.003; res.plast = { Qd: 0, time: 0.4 * gap * gap / alphaT * (1 + 0.5 * (Vshot / Vcap)), plunger: true }; }
    const tRes = 3 * (Vcap / Vshot) * res.tCycle / 60; res.tRes = tRes;
    const gGate = Math.max(...worst.gate.gmax); res.gGate = gGate;
    const gMaxAll = Math.max(gGate, ...worst.fronts.map((f) => Math.max(...f.segOut.map((s) => Math.max(...s.gmax)))));
    res.gMax = gMaxAll;
    // viscous heating bulk temperature rise through the chain
    res.Tfront = worst.fronts.length ? Math.min(...worst.fronts.map((f) => f.Tout)) : Tmelt;
    res.dTvisc = (worst.gate.Tout - (worst.br ? worst.br.Tout : main.Tout));

    function chk(id, label, value, limit, status, msg) { res.checks.push({ id, label, value, limit, status, msg }); }
    const st = (v, warnAt, failAt) => (v >= failAt ? "fail" : v >= warnAt ? "warn" : "ok");
    chk("clamp", "Clamp force", `${res.clamp.Freq_t.toFixed(1)} t needed`, `${mc.clamp} t available`, st(res.clamp.Freq_t / mc.clamp, 0.8, 1.0), "Projected area x cavity pressure x 1.1; flash risk if clamp is too low.");
    chk("press", "Injection pressure", `${(dPinj / MPA).toFixed(dPinj / MPA < 10 ? 1 : 0)} MPa needed`, `${mc.Pmax} MPa machine max`, st(dPinj / MPA / mc.Pmax, 0.8, 1.0), "Sum of pressure drops nozzle to cavity end (keep below ~80-90% of the machine limit).");
    chk("shot", "Shot size", `${res.vol.shotPct.toFixed(0)} % of barrel capacity`, "20-80 %", Vshot > Vcap ? "fail" : res.vol.shotPct < 20 || res.vol.shotPct > 80 ? "warn" : "ok", "Too small a shot lengthens residence time; too large leaves no cushion.");
    chk("Tmelt", "Melt temperature", `${Tmelt.toFixed(0)} C`, `${E.Tp[0].toFixed(0)}-${E.Tp[1].toFixed(0)} C window`, Tmelt < E.Tp[0] - 15 || Tmelt > E.Tp[1] + 15 ? "fail" : Tmelt < E.Tp[0] || Tmelt > E.Tp[1] ? "warn" : "ok", "Outside the material window gives short shots (cold) or degradation (hot).");
    chk("Tdeg", "Melt vs degradation", `${(res.Tfront + res.dTvisc).toFixed(0)} C incl. shear heating`, `< ${E.Tdeg} C`, Math.max(Tmelt, worst.gate.Tout) > E.Tdeg ? "fail" : Math.max(Tmelt, worst.gate.Tout) > E.Tdeg - 20 ? "warn" : "ok", "Melt at the gate (with viscous heating) against the degradation limit.");
    chk("Tmold", "Mould temperature", `${Tmold.toFixed(0)} C`, `${E.Tmo[0].toFixed(0)}-${E.Tmo[1].toFixed(0)} C`, Tmold < E.Tmo[0] - 15 || Tmold > E.Tmo[1] + 15 ? "fail" : Tmold < E.Tmo[0] || Tmold > E.Tmo[1] ? "warn" : "ok", "Affects freezing, crystallinity, surface and shrinkage.");
    chk("shear", "Maximum shear rate", `${gMaxAll.toExponential(1)} 1/s`, `${E.gmax.toExponential(0)} 1/s limit`, st(gMaxAll / E.gmax, 0.7, 1.0), "Above the limit the melt overheats or degrades (and fibres break).");
    chk("res", "Residence time in barrel", `${tRes.toFixed(1)} min`, `< ${E.tres} min`, st(tRes / E.tres, 0.7, 1.0), "Estimated as 3 x barrel capacity / shot x cycle time.");
    chk("cool", cure ? "Cure time" : "Cooling time", `${P.tCool.toFixed(0)} s set (pack ${P.tPack.toFixed(0)} s)`, `${res.tCoolReq.toFixed(0)} s more needed after pack`, res.tCoolReq > P.tCool + 0.5 ? (res.tCoolReq > P.tCool * 1.3 ? "fail" : "warn") : "ok", cure ? "Centre of the part must reach 90 % cure before ejection." : "Centre must reach the ejection temperature before the mould opens.");
    chk("gate", "Gate freeze vs packing", `gate freezes at ${tG.toFixed(1)} s`, `pack ${P.tPack.toFixed(1)} s`, hot ? "ok" : P.tPack < 0.8 * tG ? "warn" : P.tPack > 1.5 * tG + 2 ? "warn" : "ok", "Packing after the gate froze does nothing; packing stopped early lets melt flow back.");
    chk("plast", "Plasticizing", `${res.plast.time.toFixed(1)} s (estimate)`, `< ${(P.tCool + P.tOpen).toFixed(0)} s`, res.plast.time > 2 * (P.tCool + P.tOpen) ? "fail" : res.plast.time > P.tCool + P.tOpen ? "warn" : "ok", "Screw recovery should finish inside cooling; drag-flow estimate, +/- factor 2.");
    chk("Qmax", "Injection rate", `${(Q * 1e6).toFixed(0)} cm3/s`, `${mc.Qmax} cm3/s max`, P.fillPct > 100 ? "fail" : P.fillPct > 90 ? "warn" : "ok", "Percentage of the machine's maximum flow rate.");
    if (E.dry) chk("dry", "Drying", P.dryT ? `${P.dryT} C for ${P.dryH} h` : "none", `${E.dry.T} C / ${E.dry.h} h`, P.dryT >= E.dry.T - 10 && P.dryH >= E.dry.h * 0.8 ? "ok" : P.dryH === 0 ? "fail" : "warn", "Hygroscopic material: wet pellets cause splay and hydrolysis.");
    if (gateRes.length > 1) chk("bal", "Gate balance", `${(spread * 100).toFixed(0)} % pressure spread`, "< 15 %", spread > 0.3 ? "warn" : spread > 0.15 ? "warn" : "ok", "Unequal flow paths overpack one gate.");
    if (E.notInjectable) chk("inj", "Injection mouldability", "not mouldable by conventional injection", "", "fail", "Zero-shear viscosity of this material is far above the injectable range; see the material note.");
    if (bm.verdict && bm.verdict.level !== "ok") chk("blend", "Blend / composite verdict", bm.verdict.level, "ok", bm.verdict.level === "usable" ? "warn" : "fail", bm.verdict.explain);

    /* ---- defects ---- */
    const D = res.defects;
    const add = (id, name, sev, where, why, note) => { if (sev > 0.05) D.push({ id, name, sev: clamp(sev, 0, 1), level: sev >= 0.66 ? "high" : sev >= 0.33 ? "medium" : "low", where, why, note }); };
    const frozenEnd = worst.fronts.length ? Math.max(...worst.fronts.map((f) => Math.max(...f.segOut.map((s) => s.frozen[s.frozen.length - 1])))) : 0;
    const frozenFrac = frozenEnd / (G.h / 2);
    const needP = dPinj / MPA / mc.Pmax;
    const blocked = worst.fronts.some((f) => f.blocked) || worst.gate.blocked || nozzle.blocked || main.blocked || sprue.blocked;
    add("short", "Short shot (incomplete fill)", blocked || needP > 1 ? 1 : Math.max((needP - 0.85) * 4, (frozenFrac - 0.6) * 2.5), "end of flow path", blocked ? "Melt freezes off or needs more than the machine can deliver." : `Needs ${(needP * 100).toFixed(0)} % of available pressure; frozen layer ${(frozenFrac * 100).toFixed(0)} % of half-thickness.`);
    add("flash", "Flash", (res.clamp.Freq_t / mc.clamp - 0.85) * 3.5, "parting line", `Required clamp ${res.clamp.Freq_t.toFixed(0)} t vs ${mc.clamp} t available.`);
    const thick = G.h / MM;
    const sinkIdx = cure ? 0 : (Math.max(0, thick - 2.5) / 4) * (1 - Math.min(1, res.pack.packFrac)) + Math.max(0, res.shrink.SvEnd * 100 - 4) / 6 + (hot ? 0 : (tG < tCoreFreeze * 0.7 ? 0.3 : 0));
    add("sink", "Sink marks", sinkIdx, "thick sections", `Volumetric shrinkage at flow end ${(SvEnd * 100).toFixed(1)} %; gate freezes at ${tG.toFixed(1)} s vs core at ${tCoreFreeze.toFixed(1)} s.`);
    add("void", "Vacuum voids", cure ? 0 : (tG < tCoreFreeze * 0.8 ? (1 - tG / tCoreFreeze) * clamp(thick / 6, 0, 1.2) : 0) + (res.shrink.Sv0 > 0.09 && thick > 6 ? 0.2 : 0), "core of thick walls", `Gate sealed at ${tG.toFixed(1)} s while the core stays molten until ${tCoreFreeze.toFixed(1)} s.`);
    add("warp", "Warpage", res.warp.bow / 1.0 / Math.max(1, G.L / MM / 50) * 0.6 + (Math.abs(res.warp.aniso - 1) > 0.15 ? 0.25 : 0), "whole part", `Estimated bow ${res.warp.bow.toFixed(2)} mm (indicative); flow/cross shrinkage ratio ${(1 / res.warp.aniso).toFixed(2)}.`);
    const weldN = fr.weld;
    add("weld", "Weld / knit lines", weldN > 0 ? 0.25 + 0.2 * Math.min(weldN, 3) + (res.Tfront < E.Tnf + 40 ? 0.3 : 0) : 0, "where flows meet", `${weldN} weld line(s); front temperature at the end of flow ${res.Tfront.toFixed(0)} C.`);
    const Tmax = Math.max(worst.gate.Tout, ...worst.fronts.map((f) => f.Tout));
    add("burn", "Burn marks / degradation", Math.max((Tmax - (E.Tdeg - 25)) / 25, (tRes / E.tres - 0.8) * 2, (gMaxAll / E.gmax - 0.8) * 3), "gate, last-fill areas", `Max melt ${Tmax.toFixed(0)} C vs limit ${E.Tdeg} C; residence ${tRes.toFixed(1)} min; shear ${gMaxAll.toExponential(1)} 1/s.`);
    const hRatio = G.h / ((gt.type === "pin" || gt.type === "sub") ? (gt.D || 2) * MM : gt.H * MM);
    add("jet", "Jetting", hRatio > 1.6 && gGate > 2e4 ? Math.min(1, (hRatio - 1.4) * 0.5 + (gGate / 1e5)) : 0, "behind the gate", `Cavity is ${hRatio.toFixed(1)}x thicker than the gate and gate shear is ${gGate.toExponential(1)} 1/s: free jet instead of a front.`);
    const wetT = E.dry ? (P.dryT >= E.dry.T - 10 && P.dryH >= E.dry.h * 0.8 ? 0 : 0.8) : 0;
    add("splay", "Splay / silver streaks, hydrolysis (moisture)", wetT, "surface", `Drying ${P.dryT ? P.dryT + " C / " + P.dryH + " h" : "not done"}; the material needs ${E.dry ? E.dry.T + " C / " + E.dry.h + " h" : "no drying"}.`);
    add("flow", "Flow marks / cold surface", !cure && Tmold < E.Tmo[0] ? (E.Tmo[0] - Tmold) / 30 : 0, "surface", `Mould ${Tmold} C below the recommended ${E.Tmo[0].toFixed(0)} C.`);
    add("eject", "Soft part at ejection / distortion", cure ? 0 : (res.tCoolReq > P.tCool ? (res.tCoolReq - P.tCool) / Math.max(5, res.tCoolReq) * 1.5 : 0), "ejector pins, thick zones", `Centre temperature at ejection ${IM.centerAt(cool, P.tPack + P.tCool).toFixed(0)} C vs limit ${E.Tej} C.`);
    add("stress", "Residual stress / cracking", cure ? 0 : ((P.pPack * 1e6 / Math.max(1, E.Tnf)) > 0 ? ((P.pPack / mc.Pmax) * 0.5 + (Tmold < E.Tmo[0] ? 0.3 : 0) + (E.amorph ? 0.1 : 0)) * 0.7 - 0.2 : 0), "gate region", `High packing pressure with a cold mould freezes in stress, especially in amorphous materials.`);
    add("drool", "Drooling / stringing", !cure && P.decomp < 1 && worst.Tgate > 0 && E.eta(Tnoz, 100, 0) < 150 ? 0.4 : 0, "nozzle", "Low-viscosity melt with no suck-back.");
    if (bm.verdict && ["compat", "poor", "infeasible"].includes(bm.verdict.level)) add("delam", "Delamination / brittle blend", bm.verdict.level === "compat" ? 0.55 : 0.85, "skin, weld lines", bm.verdict.explain);
    if (E.feedstock) {
      add("sep", "Powder-binder separation", Math.max(0, gGate / E.gmax - 0.4) + (E.phiS > 0.6 ? 0.2 : 0) + (hRatio > 1.6 ? 0.15 : 0), "gate, thick sections", "High shear and jetting concentrate the binder away from the powder, giving density gradients after sintering.");
      add("debind", "Cracking / blistering in debinding", Math.max(0, (thick - 5) / 6), "thick sections", `Binder removal time grows with thickness squared; ${thick.toFixed(1)} mm wall.`);
      add("slump", "Sintering distortion / slumping", Math.max(0, (G.L / G.h) / 80 - 0.25), "long unsupported spans", `Length/thickness = ${(G.L / G.h).toFixed(0)}; unsupported spans creep at sintering temperature.`);
    }
    if (cure) {
      add("under", "Under-cure at ejection", cool.tCure === null || res.tReq > P.tPack + P.tCool + 0.5 ? clamp((res.tReq - P.tPack - P.tCool) / Math.max(10, res.tReq) * 2, 0.35, 1) : 0, "core", `Centre reaches 90 % cure at ${res.tReq.toFixed(0)} s; set time ${(P.tPack + P.tCool).toFixed(0)} s.`);
      const aS = Math.max(nozzle.alphaOut, sprue.alphaOut, main.alphaOut, worst.gate.alphaOut);
      add("scorch", "Scorch (premature cure in runner/gate)", (aS - 0.05) / 0.3, "runner, gate", `Cure degree leaving the gate is ${(worst.gate.alphaOut * 100).toFixed(0)} %.`);
    }
    D.sort((a, b) => b.sev - a.sev);

    /* ---- properties ---- */
    const mech = E.mech, weldKnock = fr.weld > 0 ? (fphi > 0 ? [0.4, 0.75] : [0.75, 0.95]) : [1, 1];
    res.props = { stage: mech.stage, E: mech.E, Eflow: mech.Eflow, Etrans: mech.Etrans, ys: mech.ys, uts: mech.uts, eb: mech.eb, flex: mech.flex, basis: mech.basis, weldKnock,
      utsWeld: mech.uts && fr.weld > 0 ? [mech.uts[0] * weldKnock[0], mech.uts[1] * weldKnock[1]] : null };
    if (E.sinter) { const s = E.sinter; res.props.sinterNote = `After debinding and sintering at about ${s.T.toFixed(0)} C (${s.atm}); relative density ~${(s.rel * 100).toFixed(0)} %.`; }
    res.mass = { shot: mass * 1000, part: G.V * nCav * (E.rhoS) * 1000 };

    // temperature field arrays for section views
    buildSectionViews(res, S, E, G);
    res.assumptions = [
      "Flow chain (nozzle, sprue, runner, gate) is solved as steady generalised-Newtonian flow with a Cross viscosity and radial heat conduction including viscous heating (Graetz-type marching).",
      "Cavity is solved as 2-D (flow direction x thickness) quasi-steady marching along each flow front; the melt front is not tracked in time.",
      "Cooling and gate freeze use 1-D transient conduction through the thickness with latent heat (apparent heat capacity) and a finite mould-wall heat-transfer coefficient.",
      "Shrinkage uses a two-branch + Tait-type specific-volume (PVT) model and the pressure held until the gate or core freezes; calibrate with measured PVT/shrinkage for design work.",
      "Warpage, jetting, sink and void indices are rule-based indicators (not field solutions).",
      "Plunger (ram) units: no screw shear heating; the melt is heated by conduction in the torpedo gap (3 mm assumed), so heating time and melt temperature uniformity are estimates. The pressure loss in the torpedo gap is solved like any other slit.",
      "Barrel and hopper profiles are simplified (set-point profile, drag-flow shear); a full melting model is not included.",
      "3D mode renders the solved fields on the 3-D part; it is not a 3-D finite-volume solution. Use a 3-D solver for complex parts."
    ];
    res.ms = Date.now() - t0;
    return res;
  };

  /* ---------------- profiles for every section ---------------- */
  function buildSectionViews(res, S, E, G) {
    const P = S.proc, mc = S.machine;
    // hopper
    const Th = P.dryT > 0 ? P.dryT : 25;
    res.sections.hopper = { kind: "hopper", T: Th, note: "Solid pellets / powder: no melt viscosity or shear rate. Temperature is the drying or ambient temperature.", moisture: E.dry ? (P.dryT >= E.dry.T - 10 && P.dryH >= E.dry.h * 0.8 ? "dry" : "wet") : "n/a" };
    // barrel (simplified)
    const zs = [], Ts = [], Tset = [], mf = [], etaB = [], gB = [], Pb = [], vB = [];
    const D = mc.D * MM, h = 0.07 * D, N = P.rpm / 60, gScrew = Math.PI * D * N / h;
    const Tlo = E.Tm != null ? E.Tm - 15 : (E.Tg != null ? E.Tg + 20 : E.Tp[0] - 40), Thi = E.Tm != null ? E.Tm + 10 : (E.Tg != null ? E.Tg + 70 : E.Tp[0]);
    for (let i = 0; i <= 40; i++) {
      const z = i / 40, zone = z < 1 / 3 ? 0 : z < 2 / 3 ? 1 : 2;
      const ts = P.Tb[zone] * (1 - smooth((z - (zone === 0 ? 9 : zone / 3 + 0.02)) * 15) * 0) + 0;
      const set = z < 0.33 ? P.Tb[0] + (P.Tb[1] - P.Tb[0]) * smooth((z - 0.28) / 0.1) : z < 0.66 ? P.Tb[1] + (P.Tb[2] - P.Tb[1]) * smooth((z - 0.61) / 0.1) : P.Tb[2];
      const T = Th + (set - Th) * (1 - Math.exp(-4 * z));
      const X = smooth((T - Tlo) / Math.max(5, Thi - Tlo));
      zs.push(z * 20); Tset.push(set); Ts.push(T); mf.push(X);
      etaB.push(X > 0.5 ? E.eta(T, gScrew, 0) : null); gB.push(X > 0.5 ? gScrew : null);
      Pb.push(P.back * smooth((z - 0.35) / 0.5)); vB.push(Math.PI * D * N * 0.5);
    }
    const dTsh = (etaB[40] || 0) * gScrew * gScrew * (0.25 * 20 * D * 0.5) / Math.max(1e-9, ((0.5 * Math.PI * Math.PI * D * D * N * h * 0.29 * 0.8)) / (Math.PI * D * h)) / (E.rhoM * E.cpEff(P.Tb[2]));
    if (mc.unit === "plunger") { for (let i = 0; i <= 40; i++) { gB[i] = null; etaB[i] = null; Pb[i] = 0; vB[i] = 0; } }
    res.sections.barrel = { kind: "barrel", plunger: mc.unit === "plunger", z: zs, Tset, T: Ts, meltFrac: mf, eta: etaB, g: gB, P: Pb, v: vB, dTshear: mc.unit === "plunger" ? 0 : Math.min(60, Math.max(0, dTsh)), gScrew, note: mc.unit === "plunger" ? "Plunger unit: melted by conduction from the barrel and torpedo; no screw shear. Simplified set-point profile and melt fraction." : "Simplified: set-point profile, estimated melt fraction, metering-zone shear. Not a full melting model." };
    // ejection profile
    const cool = res.cool;
    const tE = P.tPack + P.tCool;
    let idx = cool.snaps.length - 1; for (let i = 0; i < cool.snaps.length; i++) if (cool.snaps[i].t >= tE) { idx = i; break; }
    res.sections.ejection = { kind: "eject", r: cool.r, T: cool.snaps[idx].T, t: cool.snaps[idx].t };
    // part-plan arrays
    const pr = res.primary;
    res.sections.cavity = { kind: "cavity", fronts: pr.fronts.map((f) => f.plan), main: pr.fronts.length ? pr.fronts.reduce((a, b) => (b.dP > a.dP ? b : a)) : null };
  }

  /* ---------------- suggestions (try candidate edits by re-simulation) ---------------- */
  IM.score = function (res) {
    if (res.error) return 99;
    let s = 0;
    for (const d of res.defects) s += d.sev * (d.level === "high" ? 2 : 1);
    for (const c of res.checks) s += c.status === "fail" ? 1.5 : c.status === "warn" ? 0.3 : 0;
    return s;
  };
  IM.candidates = function (S, res) {
    const E = res.E, mc = S.machine, out = [];
    const cp = () => JSON.parse(JSON.stringify(S));
    const add = (label, fn) => { const t = cp(); fn(t); out.push({ label, state: t }); };
    const win = E.Tp, mo = E.Tmo;
    const bumpT = (t, dT) => { t.proc.Tb = t.proc.Tb.map((x) => x + dT); };
    if (!E.hasCure) {
      if (S.proc.Tb[3] + 15 <= win[1]) add("Raise melt temperature by 15 C", (t) => bumpT(t, 15));
      if (S.proc.Tb[3] - 15 >= win[0]) add("Lower melt temperature by 15 C", (t) => bumpT(t, -15));
      if (S.proc.Tmold + 15 <= mo[1] + 5) add("Raise mould temperature by 15 C", (t) => { t.proc.Tmold += 15; });
      if (S.proc.Tmold - 15 >= mo[0] - 5) add("Lower mould temperature by 15 C", (t) => { t.proc.Tmold -= 15; });
      add("Increase packing pressure by 30 %", (t) => { t.proc.pPack = Math.min(mc.Pmax * 0.9, t.proc.pPack * 1.3); });
      add("Reduce packing pressure by 30 %", (t) => { t.proc.pPack *= 0.7; });
      if (res.tGate) add("Set packing time to gate freeze + 15 %", (t) => { t.proc.tPack = Math.ceil(res.tGate * 1.15); });
      add("Raise injection speed by 40 %", (t) => { t.proc.fillPct = Math.min(95, t.proc.fillPct * 1.4); });
      add("Lower injection speed by 40 %", (t) => { t.proc.fillPct = Math.max(5, t.proc.fillPct * 0.6); });
      if (E.dry) add("Dry the material as recommended", (t) => { t.proc.dryT = E.dry.T; t.proc.dryH = E.dry.h; });
      add("Add suck-back (decompression) 3 mm", (t) => { t.proc.decomp = 3; });
    }
    add("Set cooling / cure time to the required value", (t) => { t.proc.tCool = Math.ceil(res.tCoolReq * 1.05 + 1); });
    const g = S.geo.gate;
    if (g.type === "pin" || g.type === "sub") add("Enlarge gate diameter by 25 %", (t) => { t.geo.gate.D = +(g.D * 1.25).toFixed(2); });
    else add("Deepen gate by 25 %", (t) => { t.geo.gate.H = +(g.H * 1.25).toFixed(2); });
    if (g.type !== "pin" && g.type !== "sub") add("Widen gate by 30 %", (t) => { t.geo.gate.W = +(g.W * 1.3).toFixed(2); });
    add("Enlarge runner diameter by 25 %", (t) => { t.geo.runner.D = +(S.geo.runner.D * 1.25).toFixed(2); t.geo.runner.branchD = +(S.geo.runner.branchD * 1.25).toFixed(2); });
    const nx = IM.machines.find((m) => m.clamp > mc.clamp);
    if (nx) add(`Use the next larger machine (${nx.name})`, (t) => { t.machineId = nx.id; t.machine = Object.assign({}, nx); });
    if (S.geo.gatePos.length < 2 && res.G.L * 1e3 > 60) add("Add a second gate at the far end", (t) => { t.geo.gatePos = [0, 100]; });
    return out;
  };
  IM.suggest = async function (S, res, onProgress) {
    const base = IM.score(res), cands = IM.candidates(S, res), results = [];
    let i = 0;
    for (const c of cands) {
      await new Promise((r) => setTimeout(r, 0));
      const r2 = IM.simulate(c.state);
      i++; if (onProgress) onProgress(i / cands.length);
      if (r2.error) continue;
      const sc = IM.score(r2);
      const worstDef = r2.defects.length ? r2.defects[0].sev : 0;
      results.push({ label: c.label, state: c.state, before: base, after: sc, gain: base - sc, newTop: r2.defects[0], fails: r2.checks.filter((x) => x.status === "fail").length });
    }
    results.sort((a, b) => b.gain - a.gain);
    return results.filter((x) => x.gain > 0.05).slice(0, 5);
  };
})();
