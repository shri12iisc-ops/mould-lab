/* MouldLab - blend / composite / feedstock engine.
   Builds one "effective material" from 1..n components (grams) and judges whether the mix is thermodynamically
   miscible AND practically processable. Mixing rules are cited in refs.js; heuristic factors are labelled. */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});
  const Rg = 8.314;
  const byId = (id) => IM.materials.find((m) => m.id === id);
  IM.byId = byId;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const isPoly = (m) => m.cls === "thermoplastic" || m.cls === "thermoset" || m.cls === "rubber";
  const LEVELS = ["ok", "usable", "compat", "poor", "infeasible"];
  const worse = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);

  /* ---- specific-volume (PVT) model per component: two-branch + generic Tait (Zoller & Walsh; Osswald) ---- */
  function makeVspec(m) {
    const v0 = 1 / (m.rs * 1000), vM = 1 / ((m.rm || m.rs) * 1000);
    if (!isPoly(m)) return () => v0; // fillers and powders: incompressible, no thermal contraction considered
    const C = 0.0894, B0 = 1.3e8, B1 = 4.5e-3;
    const semi = m.Hf > 0 && m.Xc > 0 && m.Tm != null;
    const Tp = m.Tpm;
    let vfun, Tlo, Thi;
    if (m.cls !== "thermoplastic" || !semi) {
      const Tg = m.Tg != null ? m.Tg : 20;
      const bg = 2.2e-4;
      const vg = (T) => v0 * (1 + bg * (T - 23));
      const vTg = vg(Tg);
      const slope = Tp > Tg ? (vM - vTg) / (Tp - Tg) : 0;
      vfun = (T) => (T <= Tg ? vg(T) : vTg + slope * (T - Tg));
      Tlo = Tg;
    } else {
      const bs = 3.0e-4, bm = 7.0e-4;
      Tlo = m.Tnf - 15; Thi = m.Tm - 8;
      const vs = (T) => v0 * (1 + bs * (T - 23));
      const vm = (T) => vM * (1 + bm * (T - Tp));
      vfun = (T) => (T >= Thi ? vm(T) : T <= Tlo ? vs(T) : vm(Thi) + ((vs(Tlo) - vm(Thi)) * (Thi - T)) / (Thi - Tlo));
    }
    return (T, P) => {
      const v = vfun(T);
      if (!P) return v;
      const solid = T < Tlo;
      const B = B0 * Math.exp(-B1 * (T - 127)) * (solid ? 1.8 : 1);
      return v * (1 - C * Math.log(1 + P / B));
    };
  }
  IM.makeVspec = makeVspec;

  function cpOf(m, T) {
    let cp = m.cp;
    if (isPoly(m) && m.cls === "thermoplastic" && m.Hf > 0 && m.Xc > 0 && m.Tm != null) {
      const Tlo = m.Tnf - 15, Thi = m.Tm - 8;
      if (T > Tlo && T < Thi) cp += (m.Hf * m.Xc * 1000) / (Thi - Tlo);
    }
    return cp;
  }

  function crossEta(r, T, g) {
    const eta0 = r.eta0 * Math.exp(((r.Ea * 1000) / Rg) * (1 / (T + 273.15) - 1 / (r.Tref + 273.15)));
    return eta0 / (1 + Math.pow((eta0 * Math.max(g, 1e-6)) / r.tau, 1 - r.n));
  }
  IM.crossEta = crossEta;

  /* ---- processing window of a component ---- */
  function window(m, feedstock) {
    if (m.role === "binder") return [m.Tm + 10, m.Tdeg - 15];
    if (feedstock && isPoly(m) && m.cls === "thermoplastic") {
      const lo = m.Tm != null ? m.Tm + 10 : m.Tg + 90;
      return [Math.min(lo, m.Tp[1]), m.Tp[1]];
    }
    return [m.Tp[0], m.Tp[1]];
  }

  /* ================= main entry ================= */
  IM.buildMaterial = function (comps) {
    const items = comps.filter((c) => c.g > 0 && byId(c.id)).map((c) => ({ m: byId(c.id), g: +c.g }));
    const out = { ok: false, notes: [], items: [] };
    if (!items.length) { out.notes.push("No component with a positive mass."); return out; }
    const G = items.reduce((s, x) => s + x.g, 0);
    items.forEach((x) => { x.w = x.g / G; });
    const vsum = items.reduce((s, x) => s + x.w / x.m.rs, 0);
    items.forEach((x) => { x.phi = x.w / x.m.rs / vsum; });
    const polys = items.filter((x) => isPoly(x.m));
    const solids = items.filter((x) => !isPoly(x.m));
    const phiS = solids.reduce((s, x) => s + x.phi, 0);
    const phiP = 1 - phiS;
    out.items = items; out.G = G; out.phiS = phiS;

    if (!polys.length) { out.notes.push("Add at least one polymer, rubber, thermoset or binder component."); return out; }
    const classes = new Set(polys.map((x) => x.m.cls));
    const hasCure = classes.has("thermoset") || classes.has("rubber");
    if (hasCure && classes.has("thermoplastic")) {
      out.verdict = { level: "infeasible", reasons: ["Thermoplastics cannot be blended with thermosets or rubbers in one injection run: cure chemistry and barrel/mould temperatures are incompatible."], pairs: [] };
    }
    if (hasCure && polys.filter((x) => x.m.cls !== "thermoplastic").length > 1) {
      out.verdict = { level: "infeasible", reasons: ["Only one thermoset or rubber compound can be used at a time (separate cure systems)."], pairs: [] };
    }
    const powder = solids.filter((x) => x.m.role === "powder");
    const feedstock = powder.length > 0 && powder.reduce((s, x) => s + x.phi, 0) > 0.3;
    out.feedstock = feedstock;
    if (powder.length > 1 && feedstock) out.notes.push("More than one sinterable powder in one feedstock: sintering shrinkage and properties use the volume-weighted powder; mixed-alloy sintering is not modelled.");

    // volume fractions inside the polymer phase
    const psum = polys.reduce((s, x) => s + x.phi, 0);
    polys.forEach((x) => { x.psi = x.phi / psum; x.wp = x.w; });

    /* ----- viscosity: log-additive in the polymer phase, Krieger-Dougherty for solids ----- */
    const phimEff = solids.length ? solids.reduce((s, x) => s + x.phi * x.m.phim, 0) / phiS : 0.64;
    const intr = solids.length ? solids.reduce((s, x) => s + x.phi * (x.m.shape === "fibre" ? 2.5 + 0.1 * x.m.AR : x.m.shape === "platelet" ? 2.5 + 0.07 * x.m.AR : 2.5), 0) / phiS : 2.5;
    const frel = phiS > 0 ? Math.pow(1 - Math.min(phiS / phimEff, 0.97), -intr * phimEff) : 1;
    out.visFactor = frel;
    const cureP = polys.find((x) => x.m.cure);
    const cure = cureP ? { Tref: cureP.m.cure.Tref, t90: cureP.m.cure.t90, Ea: cureP.m.cure.Ea, dH: cureP.m.cure.dH * 1000 * cureP.w, agel: cureP.m.cure.agel } : null;
    const kref = cure ? Math.LN10 / cure.t90 : 0;
    const eta = (T, g, a) => {
      let lnE = 0;
      for (const x of polys) lnE += x.psi * Math.log(crossEta(x.m.rheo, T, g));
      let e = Math.exp(lnE) * frel;
      if (cure && a > 0) e *= Math.pow(cure.agel / (cure.agel - Math.min(a, 0.97 * cure.agel)), 2);
      return e;
    };

    /* ----- thermal ----- */
    const vsp = items.map((x) => ({ w: x.w, f: makeVspec(x.m) }));
    const vspec = (T, P) => vsp.reduce((s, c) => s + c.w * c.f(T, P), 0);
    const cpEff = (T) => items.reduce((s, x) => s + x.w * cpOf(x.m, T), 0);
    const kp = Math.exp(polys.reduce((s, x) => s + x.psi * Math.log(x.m.k), 0));
    let kEff = kp;
    if (phiS > 0) {
      const kf = Math.exp(solids.reduce((s, x) => s + (x.phi / phiS) * Math.log(x.m.k), 0));
      kEff = (kp * (2 * kp + kf + 2 * phiS * (kf - kp))) / (2 * kp + kf - phiS * (kf - kp)); // Maxwell-Eucken
    }
    const rhoS = 1 / vsum * 1; // g/cc
    const rhoM = 1 / items.reduce((s, x) => s + x.w / (x.m.rm || x.m.rs), 0);

    /* ----- characteristic temperatures ----- */
    const major = polys.filter((x) => x.psi >= 0.2);
    const base = major.length ? major : polys;
    const Tnf = Math.max(...base.map((x) => x.m.Tnf));
    const Tej = Math.max(...base.map((x) => x.m.Tej));
    const Tdeg = Math.min(...polys.map((x) => x.m.Tdeg));
    const Tmo = [Math.max(...polys.filter((x) => x.psi >= 0.05).map((x) => x.m.Tmo[0])), Math.min(...polys.filter((x) => x.psi >= 0.05).map((x) => x.m.Tmo[1]))];
    if (Tmo[0] > Tmo[1]) { const a = Tmo[0]; Tmo[0] = Tmo[1]; Tmo[1] = a; }
    const wins = polys.filter((x) => x.psi >= 0.02).map((x) => window(x.m, feedstock));
    let Tp = [Math.max(...wins.map((w) => w[0])), Math.min(...wins.map((w) => w[1]))];
    const winGap = Tp[0] - Tp[1];
    if (winGap > 0) Tp = [Tp[1], Tp[0]];
    const Tm = Math.max(...polys.map((x) => (x.m.Tm != null ? x.m.Tm : -1e9)));
    const Tg = Math.max(...polys.map((x) => (x.m.Tg != null ? x.m.Tg : -1e9)));
    const dry = (() => {
      const d = polys.filter((x) => x.m.dry);
      if (!d.length) return null;
      return { T: Math.min(...d.map((x) => x.m.dry.T)), h: Math.max(...d.map((x) => x.m.dry.h)) };
    })();
    const gmax = (1 / polys.reduce((s, x) => s + x.psi / (x.m.gmax || 1e5), 0)) * (solids.some((x) => x.m.shape === "fibre") ? 0.5 : 1) * (feedstock ? 0.5 : 1);
    const tres = Math.min(...polys.map((x) => x.m.tres || 10));

    /* ----- miscibility / feasibility ----- */
    const verdict = out.verdict || analyse(items, polys, solids, feedstock, winGap, Tp, Tdeg, kp);
    out.verdict = verdict;

    /* ----- mechanical properties of the moulded (or sintered) part ----- */
    const mech = mechanics(items, polys, solids, powder, feedstock, phiS, verdict);

    /* ----- shrinkage literature range (as moulded) ----- */
    let sh = [0, 0];
    for (const x of polys) { sh[0] += x.psi * x.m.sh[0]; sh[1] += x.psi * x.m.sh[1]; }
    const fibre = solids.filter((x) => x.m.shape === "fibre");
    const fphi = fibre.reduce((s, x) => s + x.phi, 0);
    out.shLit = fphi > 0 ? [sh[0] * Math.max(0.25, 1 - 1.4 * fphi), sh[1] * Math.max(0.4, 1 - 0.7 * fphi)] : feedstock ? [0.2, 0.8] : sh.slice();

    // sintering (powder feedstock)
    let sinter = null;
    if (feedstock && powder.length) {
      const pw = powder.reduce((s, x) => s + x.phi, 0);
      const rel = powder.reduce((s, x) => s + x.phi * x.m.sinter.rel, 0) / pw;
      const Ts = powder.reduce((s, x) => s + x.phi * x.m.sinter.T, 0) / pw;
      const lin = 1 - Math.cbrt(phiS / rel);
      sinter = { phi: phiS, rel, T: Ts, lin, vol: 1 - phiS / rel, kind: powder[0].m.cls, atm: powder[0].m.sinter.atm, group: powder[0].m.group, flex: !!powder[0].m.sinter.flexural, medical: !!powder[0].m.medical };
    }

    const eff = {
      name: items.map((x) => `${x.m.name} ${(x.w * 100).toFixed(1)} wt%`).join(" + "),
      cls: feedstock ? powder[0].m.cls + " feedstock" : hasCure ? polys.find((x) => x.m.cure).m.cls : solids.length ? "composite" : polys.length > 1 ? "blend" : "thermoplastic",
      amorph: polys.every((x) => x.m.amorph || !(x.m.Hf > 0)),
      eta, cpEff, vspec, k: kEff, rhoS: rhoS * 1000, rhoM: rhoM * 1000, Tnf, Tej, Tdeg, Tm: Tm > -1e8 ? Tm : null, Tg: Tg > -1e8 ? Tg : null,
      Tp, Tmo, dry, gmax, tres, cure, kref, hasCure, kBar: kp,
      notInjectable: polys.some((x) => x.m.notInjectable && x.psi > 0.5),
      medical: items.every((x) => x.m.medical || !isPoly(x.m) && x.m.role !== "powder") && polys.some((x) => x.m.medical),
      mech, sinter, phiS, feedstock, fibreVol: fphi, items, verdict, shLit: out.shLit, visFactor: frel,
      Tpm: (Tp[0] + Tp[1]) / 2, Hlat: items.reduce((s, x) => s + (isPoly(x.m) && x.m.Hf > 0 ? x.w * x.m.Hf * x.m.Xc : 0), 0),
      notes: items.map((x) => x.m.note).filter(Boolean),
      sources: [...new Set(items.flatMap((x) => x.m.refs || []).concat(["cross", "kd", "halpin", "zoller"]))]
    };
    out.eff = eff; out.ok = true;
    return out;
  };

  /* ---------------- miscibility and practical feasibility ---------------- */
  function pairKey(a, b) { return [a, b].sort().join("|"); }
  function analyse(items, polys, solids, feedstock, winGap, Tp, Tdeg, kp) {
    const res = { level: "ok", reasons: [], pairs: [], advice: [] };
    const main = polys.filter((x) => x.w >= 0.02);
    // processing-window overlap and degradation limits
    if (winGap > 0) {
      const lvl = winGap <= 10 ? "poor" : "infeasible";
      res.level = worse(res.level, lvl);
      res.reasons.push(`Processing windows of the components do not overlap (gap ${winGap.toFixed(0)} K): one partner needs a higher melt temperature than the other tolerates.`);
      res.advice.push("Choose components with overlapping melt-temperature windows, or lower-melting grades.");
    }
    for (const x of main) {
      if (x.m.Tdeg < Tp[0] - 1) {
        res.level = worse(res.level, "infeasible");
        res.reasons.push(`${x.m.name} degrades at ${x.m.Tdeg} C, below the lowest temperature (${Tp[0].toFixed(0)} C) the other component needs to melt/flow.`);
      }
    }
    // chemical hostility
    for (const d of IM.degradePairs) {
      const A = main.filter((x) => x.m.fam === d.a), B = main.filter((x) => d.b.includes(x.m.fam));
      if (A.length && B.length) { res.level = worse(res.level, "infeasible"); res.reasons.push(d.note); }
    }
    // pairwise polymer-polymer
    for (let i = 0; i < main.length; i++) for (let j = i + 1; j < main.length; j++) {
      const a = main[i], b = main[j];
      if (a.m.role === "binder" || b.m.role === "binder") continue; // binders are designed to be mutually compatible; checked below
      if (a.m.role === "compatibilizer" || b.m.role === "compatibilizer") continue;
      const T = Tp[0] <= Tp[1] ? (Tp[0] + Tp[1]) / 2 : (Tp[0] + Tp[1]) / 2;
      const dd = Math.abs(a.m.delta - b.m.delta);
      const Vr = 100e-6;
      const chi = (Vr * dd * dd * 1e6) / (Rg * (T + 273.15));
      const N = (m) => m.Mw / (m.rs * 100);
      const chic = 0.5 * Math.pow(1 / Math.sqrt(N(a.m)) + 1 / Math.sqrt(N(b.m)), 2);
      let known = a.m.fam === b.m.fam ? IM.pairs[pairKey(a.m.fam, a.m.fam)] || { th: "miscible", pr: "ok", note: "Same polymer family.", refs: ["utracki"] } : IM.pairs[pairKey(a.m.fam, b.m.fam)];
      let th, pr, note, src;
      if (known) { th = known.th; pr = known.pr; note = known.note; src = known.refs; }
      else {
        src = ["flory", "hansen", "utracki"];
        if (chi < chic) { th = "miscible"; pr = "ok"; note = "No literature pair found. Solubility-parameter estimate says miscible; verify experimentally."; }
        else if (chi < 4 * chic) { th = "partial"; pr = "usable"; note = "No literature pair found. Borderline by solubility parameters (chi close to critical); expect fine phase separation."; }
        else { th = "immiscible"; pr = "compat"; note = "No literature pair found. Solubility parameters indicate strong immiscibility; a compatibiliser is normally needed."; }
      }
      // compatibiliser present?
      const comps = items.filter((x) => x.m.role === "compatibilizer");
      const cw = comps.filter((x) => x.m.compat && x.m.compat.includes(a.m.fam) && x.m.compat.includes(b.m.fam)).reduce((s, x) => s + x.w, 0);
      let prFinal = pr, extra = "";
      if (pr === "compat" || pr === "poor") {
        if (cw >= 0.03) { prFinal = "ok"; extra = ` Compatibiliser present (${(cw * 100).toFixed(1)} wt%): acceptable.`; }
        else if (cw > 0) { prFinal = "usable"; extra = ` Compatibiliser present but only ${(cw * 100).toFixed(1)} wt% (typically 2-10 wt% of the minor phase is used).`; }
        else if (Math.min(a.w, b.w) < 0.05) { prFinal = "usable"; extra = " Minor phase below 5 wt%: effect is limited."; }
      }
      // viscosity ratio at ~1000 1/s
      const Tm1 = Math.min(Math.max((Tp[0] + Tp[1]) / 2, 20), 450);
      const ra = crossEta(a.m.rheo, Tm1, 1000) / crossEta(b.m.rheo, Tm1, 1000);
      let vr = "";
      if (ra > 10 || ra < 0.1) { vr = ` Viscosity ratio at 1000 1/s is ${ra >= 1 ? ra.toFixed(1) : "1/" + (1 / ra).toFixed(1)}; ratios outside 0.1-10 make fine dispersion hard.`; if (prFinal === "ok") prFinal = "usable"; }
      res.pairs.push({ a: a.m.name, b: b.m.name, aw: a.w, bw: b.w, dd, chi, chic, th, pr: prFinal, note: note + extra + vr, refs: src, viscRatio: ra });
      res.level = worse(res.level, prFinal);
    }
    // binder / powder checks for feedstocks
    if (feedstock) {
      const phiS = solids.reduce((s, x) => s + x.phi, 0);
      const pm = solids.reduce((s, x) => s + x.phi * x.m.phim, 0) / phiS;
      const surf = items.some((x) => x.m.id === "sa");
      if (phiS > pm * 0.95) { res.level = worse(res.level, "poor"); res.reasons.push(`Powder loading ${(phiS * 100).toFixed(0)} vol% is within 5% of the packing limit (~${(pm * 100).toFixed(0)} vol%): viscosity explodes and moulding becomes impractical.`); }
      else if (phiS > pm * 0.88) { res.level = worse(res.level, "usable"); res.reasons.push(`Powder loading ${(phiS * 100).toFixed(0)} vol% is close to the practical limit; expect high pressure and powder-binder separation risk.`); }
      if (!surf && solids.some((x) => x.m.cls === "ceramic")) res.advice.push("Oxide ceramic powders normally need a surfactant such as stearic acid for wetting.");
      const hasBinder = items.some((x) => x.m.role === "binder" || (isPoly(x.m)));
      if (!hasBinder) { res.level = worse(res.level, "infeasible"); res.reasons.push("No binder in the feedstock."); }
    } else if (solids.length) {
      const fib = solids.filter((x) => x.m.shape === "fibre").reduce((s, x) => s + x.phi, 0);
      const phiS = solids.reduce((s, x) => s + x.phi, 0);
      if (phiS > 0.45) { res.level = worse(res.level, "poor"); res.reasons.push(`Filler content ${(phiS * 100).toFixed(0)} vol% is very high for a polymer composite (practical limit ~40-45 vol%).`); }
      const nonpolar = main.every((x) => ["PE", "PP", "PS"].includes(x.m.fam));
      const coupled = items.some((x) => x.m.role === "compatibilizer" && x.w >= 0.01);
      if (nonpolar && !coupled && fib > 0) { res.advice.push("Glass/carbon fibre in a non-polar matrix needs a coupling agent (e.g. PP-g-MA); without it strength and elongation drop."); res.level = worse(res.level, "usable"); }
    }
    if (!res.pairs.length && !res.reasons.length) res.reasons.push(main.length > 1 ? "Components are designed to be compatible (binder / compatibiliser system)." : "Single polymer matrix: no blend issue.");
    if (res.level === "ok" && res.pairs.some((p) => p.th !== "miscible")) res.level = "usable";
    res.explain = {
      ok: "Practically feasible: miscible or an established commercial combination.",
      usable: "Usable but not ideal: phase-separated or reactive; properties will not follow simple averages.",
      compat: "Needs a compatibiliser: the components are immiscible and will delaminate or be brittle without one.",
      poor: "Poor: expect unstable morphology, brittleness or very narrow processing.",
      infeasible: "Not practical: the combination cannot be processed together or degrades."
    }[res.level];
    return res;
  }

  /* ---------------- mechanical model ---------------- */
  function mechanics(items, polys, solids, powder, feedstock, phiS, verdict) {
    const mid = (a) => (a ? (a[0] + a[1]) / 2 : null);
    if (feedstock && powder.length) {
      const pw = powder.reduce((s, x) => s + x.phi, 0);
      const wmix = (key) => powder.reduce((s, x) => s + (x.phi / pw) * (Array.isArray(x.m.sinter[key]) ? mid(x.m.sinter[key]) : x.m.sinter[key] || 0), 0);
      const rng = (key) => { const r = powder[0].m.sinter[key]; return r ? r.slice() : null; };
      const flex = !!powder[0].m.sinter.flexural;
      return { stage: "sintered part", E: [powder[0].m.sinter.E * 0.95, powder[0].m.sinter.E * 1.03], ys: flex ? null : rng("ys"), uts: rng("uts"), eb: rng("eb"), flex,
        basis: "Sintered properties of the powder family (MPIF 35 / handbook typical) at full process; green (as-moulded) strength is low and not predicted." };
    }
    const Vm = (key) => polys.reduce((s, x) => s + x.psi * (key === "E" ? mid(x.m.E) : mid(x.m[key]) || 0), 0);
    const Rm = (key) => 1 / polys.reduce((s, x) => s + x.psi / Math.max(1e-6, key === "E" ? mid(x.m.E) : mid(x.m[key]) || 1e-6), 0);
    // matrix modulus (Voigt upper / Reuss lower bounds) in GPa
    const EV = Vm("E"), ER = Rm("E");
    const lev = verdict ? verdict.level : "ok";
    const a = lev === "ok" ? 0.7 : 0.5;
    let Em = polys.length === 1 ? mid(polys[0].m.E) : ER + a * (EV - ER);
    let Em_lo = polys.length === 1 ? polys[0].m.E[0] : ER, Em_hi = polys.length === 1 ? polys[0].m.E[1] : EV;
    const sf = { ok: [0.9, 1.0], usable: [0.5, 0.9], compat: [0.3, 0.7], poor: [0.2, 0.5], infeasible: [0.1, 0.4] }[lev];
    const ef = { ok: [0.8, 1.0], usable: [0.2, 0.7], compat: [0.1, 0.4], poor: [0.05, 0.2], infeasible: [0.02, 0.1] }[lev];
    const single = polys.length === 1;
    const lin = (key) => polys.reduce((s, x) => s + x.psi * (mid(x.m.uts) || mid(x.m.ys) || 0), 0);
    let uts = single ? (polys[0].m.uts ? polys[0].m.uts.slice() : polys[0].m.ys ? polys[0].m.ys.slice() : null) : (() => { const L = lin(); return [L * sf[0], L * sf[1]]; })();
    let ys = single ? (polys[0].m.ys ? polys[0].m.ys.slice() : null) : null;
    const ebL = polys.reduce((s, x) => s + x.psi * Math.log(Math.max(0.5, mid(x.m.eb))), 0);
    let eb = single ? polys[0].m.eb.slice() : (() => { const L = Math.exp(ebL); return [Math.max(0.5, L * ef[0]), Math.max(1, L * ef[1])]; })();
    let E = [Em_lo, Em_hi], Ec = Em, Eflow = null, Etrans = null;
    let basis = single ? "Datasheet-typical range of the matrix polymer." : "Mixing rules: modulus between Reuss and Voigt bounds; strength and elongation scaled by an interface-quality factor from the miscibility verdict (heuristic).";
    // fillers
    if (solids.length && !polys.some((x) => x.m.cure && false)) {
      const f = solids.reduce((s, x) => s + x.phi, 0);
      const Ef = solids.reduce((s, x) => s + (x.phi / f) * x.m.E, 0);
      const AR = solids.reduce((s, x) => s + (x.phi / f) * x.m.AR, 0);
      const fibre = solids.filter((x) => x.m.shape === "fibre").reduce((s, x) => s + x.phi, 0) / f;
      const sigf = solids.reduce((s, x) => s + (x.phi / f) * x.m.uts, 0);
      const ratio = Ef / Math.max(Em, 1e-4);
      const ht = (zeta) => { const e = (ratio - 1) / (ratio + zeta); return Em * (1 + zeta * e * f) / (1 - e * f); };
      let EL, ET;
      if (fibre > 0.5) { EL = ht(2 * AR); ET = ht(2); const lam = 0.75; Eflow = lam * EL + (1 - lam) * ET; Etrans = 0.1 * EL + 0.9 * ET; Ec = Eflow; }
      else if (solids.some((x) => x.m.shape === "platelet")) { EL = ht((2 / 3) * AR); ET = ht(2); Eflow = 0.7 * EL + 0.3 * ET; Etrans = 0.4 * EL + 0.6 * ET; Ec = 0.5 * (Eflow + Etrans); }
      else { Ec = ht(1); Eflow = Etrans = Ec; }
      const nonpolar = polys.every((x) => ["PE", "PP", "PS"].includes(x.m.fam));
      const coupled = items.some((x) => x.m.role === "compatibilizer" && x.w >= 0.01);
      const interf = nonpolar && !coupled ? 0.5 : 1;
      const utsM = uts ? (uts[0] + uts[1]) / 2 : 40;
      let utsC;
      const polar = polys.some((x) => ["PA6", "PA66", "PA12", "PET", "PBT", "PC", "PEEK", "PPS", "PEI", "PSU", "LCP", "POM"].includes(x.m.fam));
      if (fibre > 0.5) utsC = (utsM * (1 - f) + (polar ? 0.4 : 0.28) * (1 - Math.exp(-AR / 12)) * f * sigf) * interf;
      else utsC = utsM * Math.max(0.3, 1 - 1.21 * Math.pow(f, 2 / 3)) * (nonpolar && !coupled ? 0.9 : 1.0);
      uts = [utsC * 0.85, utsC * 1.1]; ys = null;
      const ebM = Math.sqrt(eb[0] * eb[1]);
      let ebC;
      if (fibre > 0.5) ebC = Math.max(0.5, (1.4 * utsC) / (10 * Math.max(Eflow, 0.1))); // failure strain ~ strength/modulus
      else ebC = Math.max(0.8, ebM * Math.max(0.02, 1 - 1.1 * Math.pow(f, 1 / 3)) * interf);
      eb = [Math.max(0.3, ebC * 0.6), ebC * 1.5];
      E = [Ec * 0.85, Ec * 1.15];
      basis = "Matrix by mixing rules; fibres/particles by Halpin-Tsai (Halpin & Kardos 1976), Kelly-Tyson-type strength efficiency and Nielsen elongation loss. Flow/transverse split uses an orientation weight (heuristic).";
    }
    return { stage: "as moulded", E, Ec, Eflow, Etrans, ys, uts, eb, basis };
  }
})();
