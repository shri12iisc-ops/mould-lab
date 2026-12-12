/* MouldLab - 2.5D finite-volume moulding solver (mid-plane, Hele-Shaw, gap-wise energy equation).
   Same formulation family as commercial mid-plane flow solvers:
   - depth-averaged pressure equation  div( S grad p ) = 0,  S = 2 * integral( z^2 / eta ) dz
   - generalised Newtonian viscosity: Cross model + Arrhenius temperature shift (+ optional pressure shift)
   - flow front by volume-of-fluid fill fraction on a control-volume mesh
   - energy equation across the thickness in every cell: conduction (implicit), viscous heating, flow-direction advection
   - packing with melt compressibility, gate freeze, frozen layer growth, pressure at freeze -> shrinkage indicator
   Limits: 2.5D (no through-thickness flow, no fibre orientation, no warpage solver); the shrinkage value is an indicator. */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});
  const FE = (IM.FE = {});
  const NZ = 10;

  FE.shapes = {
    plate: { name: "Rectangular plate" }, dogbone: { name: "Tensile bar (dog-bone)" }, hole: { name: "Plate with a hole (weld-line case)" },
    disc: { name: "Disc, edge gate" }, ring: { name: "Ring (disc with centre hole)" }, step: { name: "Stepped plate (thick then thin)" }
  };
  FE.defaultDims = { plate: { L: 100, W: 40 }, dogbone: { L: 120, W: 20 }, hole: { L: 100, W: 50, D: 18 }, disc: { D: 80 }, ring: { D: 80, D2: 24 }, step: { L: 100, W: 40 } };
  /* parametric geometry: lengths in mm, gate stub of 5 mm at x < 5 */
  FE.makeShape = function (cfg) {
    const d = Object.assign({}, FE.defaultDims[cfg.shape], cfg.dims || {}), g = 5, t = cfg.shape;
    if (t === "disc" || t === "ring") { const D = d.D, r = D / 2, d2 = d.D2 || 0; return { Lx: D + g, Wy: D, inside: (x, y) => x >= g && Math.hypot(x - g - r, y - r) <= r && (t === "disc" || Math.hypot(x - g - r, y - r) > d2 / 2), d }; }
    const L = d.L, W = d.W;
    if (t === "dogbone") return { Lx: L + g, Wy: W, d, inside: (x, y) => { const u = x - g; if (u < 0 || u > L) return false; const gw = W / 2, tp = L * 0.17, gl = L * 0.25; let w = W; if (u > gl && u < gl + tp) w = W - (W - gw) * ((u - gl) / tp); else if (u >= gl + tp && u <= L - gl - tp) w = gw; else if (u > L - gl - tp && u < L - gl) w = gw + (W - gw) * ((u - (L - gl - tp)) / tp); return Math.abs(y - W / 2) <= w / 2; } };
    if (t === "hole") return { Lx: L + g, Wy: W, d, inside: (x, y) => x >= g && Math.hypot(x - g - 0.55 * L, y - W / 2) > d.D / 2 };
    if (t === "step") return { Lx: L + g, Wy: W, d, inside: (x) => x >= g, thk: (x) => (x - g > L / 2 ? 0.5 : 1) };
    return { Lx: L + g, Wy: W, d, inside: (x) => x >= g };
  };

  FE.run = function (cfg) {
    const t0 = performance.now();
    const E = cfg.E || IM.byId(cfg.matId), R = E.rheo, F = cfg.flags, shape = FE.makeShape(cfg);
    const dxmm = cfg.dx || 2.5, dx = dxmm * 1e-3, nx = Math.round(shape.Lx / dxmm), ny = Math.round(shape.Wy / dxmm);
    const rho = E.rm * 1000, cp = E.cp, kk = E.k, alpha = kk / (rho * cp), Tnf = E.Tnf, Tej = E.Tej;
    const hh = (cfg.thick / 2) * 1e-3, yc = shape.Wy / 2, gateLen = 5, beta = 1.0e-8, kappa = F.compress ? 5e-10 : 1e-12;
    const Tmelt = cfg.TmeltEff, Tm = cfg.Tmold, hc = F.contact ? 2500 : 1e6;
    /* ---- mesh ---- */
    const idx = new Int32Array(nx * ny).fill(-1), ci = [], cj = [], hz = [], isGate = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * dxmm, y = (j + 0.5) * dxmm, gate = x < gateLen && Math.abs(y - yc) <= cfg.gateW / 2, part = shape.inside(x, y) && x >= gateLen;
      if (gate || part) { idx[j * nx + i] = ci.length; ci.push(i); cj.push(j); hz.push(gate ? hh * cfg.gateTf : hh * (shape.thk ? shape.thk(x, y) : 1)); isGate.push(gate); }
    }
    const N = ci.length, nb = new Int32Array(4 * N).fill(-1);
    for (let c = 0; c < N; c++) { const i = ci[c], j = cj[c]; if (i > 0) nb[4 * c] = idx[j * nx + i - 1]; if (i < nx - 1) nb[4 * c + 1] = idx[j * nx + i + 1]; if (j > 0) nb[4 * c + 2] = idx[(j - 1) * nx + i]; if (j < ny - 1) nb[4 * c + 3] = idx[(j + 1) * nx + i]; }
    const inlet = []; for (let c = 0; c < N; c++) if (ci[c] === 0) inlet.push(c);
    const isInlet = new Uint8Array(N); inlet.forEach((c) => (isInlet[c] = 1));
    const V = new Float64Array(N); for (let c = 0; c < N; c++) V[c] = dx * dx * 2 * hz[c];
    let Vpart = 0; for (let c = 0; c < N; c++) Vpart += V[c];
    /* ---- state ---- */
    const f = new Float64Array(N), full = new Uint8Array(N), p = new Float64Array(N), pu = new Float64Array(N), S = new Float64Array(N), gr = new Float64Array(N);
    const T = new Float64Array(N * NZ).fill(Tmelt), eta = new Float64Array(N * NZ).fill(1e3), uu = new Float64Array(N * NZ), gam = new Float64Array(N * NZ);
    const tFillCell = new Float64Array(N).fill(-1), pFreeze = new Float64Array(N).fill(NaN), tFreeze = new Float64Array(N).fill(NaN);
    inlet.forEach((c) => { f[c] = 1; full[c] = 1; tFillCell[c] = 0; });
    const visc = (Tc, g, pr) => { if (F.freeze && Tc < Tnf) return 1e10; let e = IM.crossEta(R, Tc, F.nonNewt ? Math.max(g, 1e-3) : 100); if (F.pDep) e *= Math.exp(beta * pr); return Math.min(e, 1e10); };
    const etaTmp = new Float64Array(NZ);
    function computeS(c, g) {
      const dz = hz[c] / NZ, o = c * NZ; let s = 0;
      for (let k = 0; k < NZ; k++) etaTmp[k] = eta[o + k] > 0 ? eta[o + k] : 1e3;
      for (let it = 0; it < 2; it++) for (let k = 0; k < NZ; k++) { const z = (k + 0.5) * dz, gm = (g * z) / etaTmp[k]; const e = visc(T[o + k], gm, p[c]); etaTmp[k] = it === 0 ? e : Math.exp(0.5 * Math.log(e) + 0.5 * Math.log(etaTmp[k])); }
      let cum = 0; for (let k = NZ - 1; k >= 0; k--) { const z = (k + 0.5) * dz; eta[o + k] = etaTmp[k]; gam[o + k] = (g * z) / etaTmp[k]; s += (2 * z * z * dz) / etaTmp[k]; uu[o + k] = g * (cum + 0.5 * z * dz / etaTmp[k]); cum += z * dz / etaTmp[k]; }
      S[c] = s;
    }
    const gradP = (c) => {
      const get = (j, self) => (j >= 0 && full[j] ? p[j] : j >= 0 && f[j] > 0 && !full[j] ? 0 : self);
      const pw = get(nb[4 * c], p[c]), pe = get(nb[4 * c + 1], p[c]), pn = get(nb[4 * c + 2], p[c]), ps = get(nb[4 * c + 3], p[c]);
      return Math.hypot((pe - pw) / (2 * dx), (ps - pn) / (2 * dx)) + 1e3;
    };
    const face = (a, b) => (S[a] > 0 && S[b] > 0 ? (2 * S[a] * S[b]) / (S[a] + S[b]) : 0);
    /* ---- snapshots ---- */
    const snaps = []; let nextSnap = 0;
    function snap(t, phase) {
      const s = { t, phase, mode, f: Float32Array.from(f), p: new Float32Array(N), Tm: new Float32Array(N), Tc: new Float32Array(N), eEff: new Float32Array(N), gmax: new Float32Array(N), fz: new Float32Array(N), T: Float32Array.from(T), u: Float32Array.from(uu), eta: Float32Array.from(eta), gam: Float32Array.from(gam) };
      for (let c = 0; c < N; c++) { s.p[c] = p[c] / 1e6; if (!full[c]) continue; let m = 0, gx = 0, nf = 0; for (let k = 0; k < NZ; k++) { m += T[c * NZ + k]; gx = Math.max(gx, gam[c * NZ + k]); if (T[c * NZ + k] < Tnf) nf++; } s.Tm[c] = m / NZ; s.Tc[c] = T[c * NZ]; s.gmax[c] = gx; s.fz[c] = (nf / NZ) * hz[c] * 1e3; s.eEff[c] = S[c] > 0 ? (2 * hz[c] ** 3) / (3 * S[c]) : 0; }
      for (let c = 0; c < N; c++) { if (!full[c]) continue; const g = Math.max(0, gradP(c) - 1e3), dz = hz[c] / NZ, o = c * NZ; let cum = 0; for (let k = NZ - 1; k >= 0; k--) { const z = (k + 0.5) * dz, e = eta[o + k] > 0 ? eta[o + k] : 1e3; s.gam[o + k] = (g * z) / e; s.u[o + k] = g * (cum + 0.5 * z * dz / e); cum += z * dz / e; } }
      snaps.push(s);
    }
    /* ---- conduction + viscous heating (implicit in z) ---- */
    const aa = new Float64Array(NZ), bb = new Float64Array(NZ), cc = new Float64Array(NZ), dd = new Float64Array(NZ);
    function conduct(c, dt, dth) {
      const dz = hz[c] / NZ, o = c * NZ, r = (alpha * dt) / (dz * dz), kw = 1 / (dz / (2 * kk) + 1 / hc), Bi = (kw * dt) / (rho * cp * dz);
      for (let k = 0; k < NZ; k++) {
        const heat = F.visHeat && full[c] ? (eta[o + k] < 1e8 ? Math.min(25, (eta[o + k] * gam[o + k] * gam[o + k] * (dth == null ? dt : dth)) / (rho * cp)) : 0) : 0;
        aa[k] = k > 0 ? -r : 0; cc[k] = k < NZ - 1 ? -r : 0; bb[k] = 1 + (k > 0 ? r : 0) + (k < NZ - 1 ? r : 0); dd[k] = T[o + k] + heat;
        if (k === NZ - 1) { bb[k] += Bi; dd[k] += Bi * Tm; }
      }
      for (let k = 1; k < NZ; k++) { const w = aa[k] / bb[k - 1]; bb[k] -= w * cc[k - 1]; dd[k] -= w * dd[k - 1]; }
      T[o + NZ - 1] = dd[NZ - 1] / bb[NZ - 1]; for (let k = NZ - 2; k >= 0; k--) T[o + k] = (dd[k] - cc[k] * T[o + k + 1]) / bb[k];
    }
    const Tbulk = (c) => { let sw = 0, s = 0; for (let k = 0; k < NZ; k++) { const w = Math.max(uu[c * NZ + k], 1e-9); sw += w; s += w * T[c * NZ + k]; } return s / sw; };
    /* ---- pressure solve (unit inlet pressure) ---- */
    const sf = new Float64Array(4 * N), dg = new Float64Array(N), bv = new Float64Array(N), rv = new Float64Array(N), zv = new Float64Array(N), pv = new Float64Array(N), Av = new Float64Array(N);
    function solveUnit(iters) {
      for (let c = 0; c < N; c++) { dg[c] = 0; bv[c] = 0; if (!full[c]) continue; for (let d = 0; d < 4; d++) { const j = nb[4 * c + d]; let s = 0; if (j >= 0) s = full[j] ? face(c, j) : S[c]; sf[4 * c + d] = s; if (!isInlet[c]) { dg[c] += s; if (j >= 0 && full[j] && isInlet[j]) bv[c] += s; } } }
      const mv = (x, y) => { for (let c = 0; c < N; c++) { if (!full[c] || isInlet[c]) { y[c] = 0; continue; } let v = dg[c] * x[c]; for (let d = 0; d < 4; d++) { const j = nb[4 * c + d]; if (j >= 0 && full[j] && !isInlet[j]) v -= sf[4 * c + d] * x[j]; } y[c] = v; } };
      for (let c = 0; c < N; c++) pu[c] = full[c] ? (isInlet[c] ? 1 : Math.min(1, Math.max(0, pu[c]))) : 0;
      mv(pu, Av); let rr = 0, b2 = 0; for (let c = 0; c < N; c++) { if (!full[c] || isInlet[c]) { rv[c] = 0; continue; } rv[c] = bv[c] - Av[c]; b2 += bv[c] * bv[c]; }
      for (let c = 0; c < N; c++) { zv[c] = dg[c] > 0 ? rv[c] / dg[c] : 0; pv[c] = zv[c]; } let rz = 0; for (let c = 0; c < N; c++) rz += rv[c] * zv[c];
      for (let it = 0; it < iters && rz > 1e-22 * (b2 + 1e-30); it++) { mv(pv, Av); let pAp = 0; for (let c = 0; c < N; c++) pAp += pv[c] * Av[c]; if (pAp <= 0) break; const al = rz / pAp; for (let c = 0; c < N; c++) { if (!full[c] || isInlet[c]) continue; pu[c] += al * pv[c]; rv[c] -= al * Av[c]; zv[c] = dg[c] > 0 ? rv[c] / dg[c] : 0; } let rz2 = 0; for (let c = 0; c < N; c++) rz2 += rv[c] * zv[c]; const be = rz2 / rz; rz = rz2; for (let c = 0; c < N; c++) pv[c] = zv[c] + be * pv[c]; }
    }
    const frontAdj = (j) => { for (let d = 0; d < 4; d++) { const q = nb[4 * j + d]; if (q >= 0 && full[q]) return true; } return false; };
    /* ---- flow rate schedule ---- */
    const Qmax = cfg.Qmax * 1e-6;
    const qAt = (vf) => { let s = cfg.stages[0].v; for (const st of cfg.stages) if (vf * 100 >= st.from) s = st.v; return (Qmax * s) / 100; };
    const notes = []; let pLimited = false, peakP = 0, peakClamp = 0, gmaxAll = 0, gmaxSurge = 0, surge = 1, Qspeed = 0, t = 0, mode = "speed", fillDone = false, vol = 0, steps = 0, tSwitch = null;
    let first = true; const Qest = Math.max(qAt(0), 1e-9); const dtSnap = Math.max(Vpart / Qest / 45, 1e-4);
    /* ================= FILL ================= */
    while (!fillDone && steps++ < 4000) {
      if (first) for (let c = 0; c < N; c++) if (full[c]) gr[c] = 1e7;
      const passes = first ? 5 : steps < 6 ? 2 : 1;
      let lam = 0; const volFrac = vol / Vpart, Qs = qAt(volFrac);
      for (let ps = 0; ps < passes; ps++) {
        for (let c = 0; c < N; c++) if (full[c]) computeS(c, gr[c]);
        solveUnit(400);
        let Qu = 0; for (const c of inlet) for (let d = 0; d < 4; d++) { const j = nb[4 * c + d]; if (j < 0 || isInlet[j]) continue; if (full[j]) Qu += face(c, j) * (1 - pu[j]); else Qu += S[c] * 1; }
        if (Qu <= 0) { notes.push("The gate is closed (frozen or blocked): the cavity cannot fill."); fillDone = true; break; }
        if (mode === "speed") { lam = Qs / Qu; if (cfg.pLimit && lam > cfg.pLimit) { lam = cfg.pLimit; pLimited = true; } } else { lam = Math.min(cfg.pPack, cfg.pLimit || 1e12); }
        for (let c = 0; c < N; c++) if (full[c]) p[c] = lam * pu[c];
        for (let c = 0; c < N; c++) if (full[c]) { const gc = gradP(c); gr[c] = ps < passes - 1 ? Math.exp(0.5 * Math.log(gr[c]) + 0.5 * Math.log(gc)) : gc; }
      }
      if (fillDone) break; first = false;
      if (mode === "speed" && steps > 8) peakP = Math.max(peakP, lam);
      // flux into front cells
      const inflow = new Float64Array(N), srcT = new Float64Array(N), srcW = new Float64Array(N); let any = false, Qtot = 0;
      for (let c = 0; c < N; c++) { if (!full[c]) continue; for (let d = 0; d < 4; d++) { const j = nb[4 * c + d]; if (j < 0 || full[j]) continue; const fl = S[c] * lam * pu[c]; if (fl > 0) { inflow[j] += fl; Qtot += fl; const tb = Tbulk(c); srcT[j] += fl * tb; srcW[j] += fl; any = true; } } }
      if (mode === "speed") Qspeed = Math.max(Qspeed, Qtot); else if (Qspeed > 0) surge = Math.max(surge, Qtot / Qspeed);
      if (!any) { notes.push("The melt front stopped before the cavity was full (freeze-off or pressure limit)."); break; }
      let dt = Infinity; for (let j = 0; j < N; j++) if (inflow[j] > 0 && !full[j]) dt = Math.min(dt, ((1 - f[j]) * V[j]) / inflow[j]);
      dt = Math.max(dt, (V[0] * (cfg.coarse || 0.25)) / Qtot); dt = Math.min(dt, Math.max(0.2, Vpart / Qtot));
      const qin = new Float64Array(N); for (let c = 0; c < N; c++) { if (!full[c]) continue; for (let d = 0; d < 4; d++) { const j = nb[4 * c + d]; if (j < 0 || !full[j]) continue; const fl = face(c, j) * lam * (pu[j] - pu[c]); if (fl > 0) qin[c] += fl; } }
      // advect temperature in full cells (upwind, layer weights from the local velocity profile)
      const Tn = Float64Array.from(T);
      for (let c = 0; c < N; c++) { if (!full[c] || isInlet[c]) continue; const dz = hz[c] / NZ; let su = 0; for (let k = 0; k < NZ; k++) su += uu[c * NZ + k] * dz; if (su <= 0) continue;
        for (let d = 0; d < 4; d++) { const j = nb[4 * c + d]; if (j < 0 || !full[j]) continue; const fl = face(c, j) * lam * (pu[j] - pu[c]); if (fl <= 0) continue; for (let k = 0; k < NZ; k++) { const w = (uu[c * NZ + k] * dz) / su, co = Math.min(1, (fl * w * dt) / (dx * dx * 2 * dz)); Tn[c * NZ + k] += co * (T[j * NZ + k] - T[c * NZ + k]); } } }
      T.set(Tn);
      // advance fill fraction, handle overshoot
      let carry = 0; const newFull = [];
      for (let j = 0; j < N; j++) { if (inflow[j] <= 0 || full[j]) continue; f[j] += (inflow[j] * dt) / V[j]; if (f[j] >= 1 - 1e-9) { carry += (f[j] - 1) * V[j]; f[j] = 1; newFull.push(j); } }
      for (const j of newFull) { full[j] = 1; tFillCell[j] = t + dt; const tb = srcW[j] > 0 ? srcT[j] / srcW[j] : Tmelt; for (let k = 0; k < NZ; k++) T[j * NZ + k] = tb; eta[j * NZ] = 1e3; gr[j] = gr[j] || 1e7; }
      if (carry > 0) { for (const j of newFull) for (let d = 0; d < 4 && carry > 0; d++) { const q = nb[4 * j + d]; if (q >= 0 && !full[q]) { const add = Math.min(carry, (1 - f[q]) * V[q] * 0.9); f[q] += add / V[q]; carry -= add; } } }
      t += dt; vol = 0; for (let c = 0; c < N; c++) vol += f[c] * V[c];
      for (const c of inlet) { for (let k = 0; k < NZ; k++) T[c * NZ + k] = Tmelt; }
      for (let c = 0; c < N; c++) if (full[c]) { if (!isInlet[c]) conduct(c, dt, qin[c] > 0 ? Math.min(dt, V[c] / qin[c]) : dt); for (let k = 0; k < NZ; k++) { if (mode === "speed") { if (steps > 8) gmaxAll = Math.max(gmaxAll, gam[c * NZ + k]); } else gmaxSurge = Math.max(gmaxSurge, gam[c * NZ + k]); } }
      let area = 0; for (let c = 0; c < N; c++) if (full[c]) area += p[c] * dx * dx; if (steps > 8) peakClamp = Math.max(peakClamp, area / 9810);
      if (t >= nextSnap) { snap(t, "fill"); nextSnap = t + dtSnap; }
      if (mode === "speed" && cfg.sw && cfg.pPack > 0 && vol / Vpart >= cfg.sw / 100 && vol / Vpart < 0.9999) { mode = "pressure"; tSwitch = t; }
      let nfull = 0; for (let c = 0; c < N; c++) if (full[c]) nfull++; if (nfull === N || vol / Vpart > 0.995) fillDone = true;
    }
    if (surge > 1.5) notes.push("Packing pressure is higher than the injection pressure: the flow surges by about " + surge.toFixed(1) + "x at switch-over (flash and over-packing risk). Lower the packing pressure or switch over later.");
    const tFill = t; let filled = 0; for (let c = 0; c < N; c++) if (full[c]) filled++; const complete = vol / Vpart > 0.985;
    if (!complete && !notes.length) notes.push("Short shot: " + ((filled / N) * 100).toFixed(0) + " % of the cavity filled.");
    snap(t, "fill-end");
    /* ================= PACK + COOL ================= */
    const pPackPa = cfg.pPack, tPack = cfg.tPack, tSet = tFill + tPack + cfg.tCool, tCap = tFill + tPack + 160; let nextS = t + 0.15, gateFreeze = null, coolNeeded = null;
    const gateCells = []; for (let c = 0; c < N; c++) if (isGate[c] && !isInlet[c]) gateCells.push(c);
    while (t < tCap) {
      const inPack = t < tFill + tPack - 1e-9, dt = inPack ? 0.1 : Math.min(2, 0.3 + (t - tFill - tPack) * 0.05);
      const pin = inPack ? pPackPa : 0;
      for (let c = 0; c < N; c++) if (full[c]) computeS(c, gradP(c) || 1e3);
      // transient pressure with compressibility
      for (const c of inlet) p[c] = pin;
      const pold = Float64Array.from(p);
      for (let it = 0; it < 30; it++) for (let c = 0; c < N; c++) { if (!full[c] || isInlet[c]) continue; let sn = (V[c] * kappa / dt) * pold[c], sd = (V[c] * kappa) / dt; for (let d = 0; d < 4; d++) { const j = nb[4 * c + d]; if (j < 0 || !full[j]) continue; const s = face(c, j); sn += s * p[j]; sd += s; } p[c] = sn / sd; }
      for (let c = 0; c < N; c++) if (full[c]) { if (!isInlet[c]) conduct(c, dt, 0); if (isNaN(tFreeze[c]) && T[c * NZ] < Tnf) { tFreeze[c] = t; pFreeze[c] = p[c]; } }
      if (inPack || true) for (const c of inlet) if (inPack) for (let k = 0; k < NZ; k++) T[c * NZ + k] = Tmelt;
      t += dt;
      let area = 0; for (let c = 0; c < N; c++) if (full[c]) area += p[c] * dx * dx; peakClamp = Math.max(peakClamp, area / 9810);
      if (gateFreeze === null && gateCells.length && gateCells.every((c) => T[c * NZ] < Tnf)) gateFreeze = t;
      if (t >= nextS) { snap(t, inPack ? "pack" : "cool"); nextS = t + Math.max(0.15, 0.1 * (t - tFill)); }
      if (coolNeeded === null) { let ok = true; for (let c = 0; c < N && ok; c++) if (full[c] && !isInlet[c]) { let m = 0; for (let k = 0; k < NZ; k++) m += T[c * NZ + k]; if (m / NZ > Tej) ok = false; } if (ok) coolNeeded = t - tFill - tPack; }
      if (t >= tSet && coolNeeded !== null) break;
    }
    snap(t, "end");
    for (let c = 0; c < N; c++) if (full[c] && isNaN(pFreeze[c])) pFreeze[c] = p[c];
    /* shrinkage indicator: literature mid-range, reduced by pressure held at freeze-off (indicative, not a PVT calculation) */
    const shMid = Array.isArray(E.sh) ? (E.sh[0] + E.sh[1]) / 2 : 1.5, shrink = new Float32Array(N); let shSum = 0, shN = 0;
    for (let c = 0; c < N; c++) { if (!full[c]) continue; const pf = Math.max(0, pFreeze[c]) / 1e6, th = Math.pow((hz[c] * 2e3) / 2, 0.3); shrink[c] = Math.max(0.05, shMid * th * (1.3 - 0.55 * Math.min(pf / 60, 1.6))); if (!isGate[c]) { shSum += shrink[c]; shN++; } }
    const shrinkMean = shN ? shSum / shN : 0; let shMin = 1e9, shMax = 0; for (let c = 0; c < N; c++) if (full[c] && !isGate[c]) { shMin = Math.min(shMin, shrink[c]); shMax = Math.max(shMax, shrink[c]); }
    let Tmax = 0; snaps.forEach((s) => { if (s.phase === "fill-end") for (let c = 0; c < N; c++) if (s.f[c] >= 1) Tmax = Math.max(Tmax, s.Tm[c]); });
    return { cfg, E, shape, N, nx, ny, dx: dxmm, ci, cj, hz, isGate, isInlet, idx, snaps, shrink, tFillCell, pFreeze, tFill, tPackEnd: tFill + tPack, gateFreeze, coolNeeded, complete, pLimited, peakP: peakP / 1e6, peakClamp, gmaxAll, gmaxSurge, surge, shrinkMean, shMin, shMax, Vpart, notes, ms: Math.round(performance.now() - t0), steps, nz: NZ, tSwitch, Tmax };
  };
})();
