/* MouldLab - numerical core.
   1) marchSection: steady flow of a generalized-Newtonian (Cross) melt through a tube or slit with radial
      conduction, viscous dissipation, optional cure kinetics (Graetz-type z-marching; cf. Hieber & Shen 1980, Tadmor & Gogos 2006).
   2) cool1D: transient 1-D conduction through the thickness with apparent-heat-capacity latent heat and cure heat.
   All SI units inside; temperatures in C. */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});
  const Rg = 8.314;
  const BIG = 1e13;

  function thomas(a, b, c, d, n) { // a sub, b diag, c super
    const cp = new Float64Array(n), dp = new Float64Array(n), x = new Float64Array(n);
    cp[0] = c[0] / b[0]; dp[0] = d[0] / b[0];
    for (let i = 1; i < n; i++) {
      const m = b[i] - a[i] * cp[i - 1];
      cp[i] = c[i] / m; dp[i] = (d[i] - a[i] * dp[i - 1]) / m;
    }
    x[n - 1] = dp[n - 1];
    for (let i = n - 2; i >= 0; i--) x[i] = dp[i] - cp[i] * x[i + 1];
    return x;
  }

  // shear rate from shear stress for eta(T,g,alpha): Newton in log space with warm start
  function gammaFromTau(E, tau, T, a, g0) {
    if (tau <= 0) return 0;
    let x = Math.log(g0 > 0 ? g0 : Math.max(1e-3, tau / E.eta(T, 1, a)));
    const lt = Math.log(tau);
    for (let it = 0; it < 40; it++) {
      const g = Math.exp(x);
      const f = Math.log(E.eta(T, g, a) * g) - lt;
      if (Math.abs(f) < 1e-7) break;
      const h = 1e-3, g2 = Math.exp(x + h);
      const f2 = Math.log(E.eta(T, g2, a) * g2) - lt;
      let df = (f2 - f) / h;
      if (!(df > 0.02)) df = 0.02;
      let dx = -f / df;
      dx = Math.max(-3, Math.min(3, dx));
      x += dx;
      if (Math.abs(dx) < 1e-8) break;
    }
    return Math.exp(x);
  }

  /* ---------------- flow + heat marching ---------------- */
  IM.marchSection = function (o) {
    const E = o.E, tube = o.geom === "tube";
    const N = o.N || 16, nz = o.nz || 32, Rh = o.Rh, L = o.L, dz = L / nz, dr = Rh / N;
    const hc = o.hc || 5000, Tw = o.Tw;
    const r = new Float64Array(N);
    for (let i = 0; i < N; i++) r[i] = (i + 0.5) * dr;
    const rho = E.rhoM;
    let T = new Float64Array(N).fill(o.Tin);
    let al = new Float64Array(N).fill(o.alpha0 || 0);
    if (o.Tprofile) for (let i = 0; i < N; i++) T[i] = o.Tprofile[i];
    const gHint = new Float64Array(N);
    const qTarget = tube ? o.Q : o.Q / o.W; // slit: flow per unit width (full thickness)
    const stations = (o.stations || [0, 0.5, 1]).map((f) => Math.round(f * nz));
    const prof = {};
    const out = { z: [], dPcum: [], Tb: [], gwall: [], gmax: [], tauw: [], etaMean: [], vmean: [], frozen: [], alphaB: [], Tcenter: [], Twall: [], blocked: false };
    let cum = 0, tres = 0;
    const Gw = 1 / (dr / (2 * E.k) + 1 / hc);
    let Gprev = 0;

    function solveFlow(G) {
      const v = new Float64Array(N), g = new Float64Array(N), tau = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        tau[i] = tube ? (G * r[i]) / 2 : G * r[i];
        g[i] = gammaFromTau(E, tau[i], T[i], al[i], gHint[i]);
      }
      let acc = 0;
      for (let i = N - 1; i >= 0; i--) { v[i] = acc + g[i] * dr * 0.5; acc += g[i] * dr; }
      let Q = 0;
      if (tube) { for (let i = 0; i < N; i++) Q += v[i] * r[i] * dr; Q *= 2 * Math.PI; }
      else { for (let i = 0; i < N; i++) Q += v[i] * dr; Q *= 2; }
      return { v, g, tau, Q };
    }
    function findG() {
      // secant in log-log with bracket safeguard; start from previous G
      let lg = Math.log(Gprev > 0 ? Gprev : 1e7);
      let f0 = Math.log(solveFlow(Math.exp(lg)).Q || 1e-30) - Math.log(qTarget);
      let step = f0 > 0 ? -0.7 : 0.7;
      let lg1 = lg + step, fl = f0, lo = null, hi = null;
      if (f0 > 0) hi = [lg, f0]; else lo = [lg, f0];
      let f1 = Math.log(solveFlow(Math.exp(lg1)).Q || 1e-30) - Math.log(qTarget);
      for (let it = 0; it < 60 && (lo === null || hi === null); it++) {
        if (f1 > 0) { hi = [lg1, f1]; } else { lo = [lg1, f1]; }
        if (lo && hi) break;
        lg1 += f1 > 0 ? -1.5 : 1.5;
        if (lg1 > Math.log(BIG)) { return { G: BIG, blocked: true }; }
        f1 = Math.log(solveFlow(Math.exp(lg1)).Q || 1e-30) - Math.log(qTarget);
      }
      if (!lo || !hi) return { G: Math.exp(lg1), blocked: lg1 > Math.log(BIG) - 1 };
      for (let it = 0; it < 40; it++) {
        const t = (0 - lo[1]) / (hi[1] - lo[1]);
        let m = lo[0] + (hi[0] - lo[0]) * Math.min(0.9, Math.max(0.1, isFinite(t) ? t : 0.5));
        const fm = Math.log(solveFlow(Math.exp(m)).Q || 1e-30) - Math.log(qTarget);
        if (Math.abs(fm) < 2e-4) return { G: Math.exp(m), blocked: false };
        if (fm > 0) hi = [m, fm]; else lo = [m, fm];
      }
      return { G: Math.exp(0.5 * (lo[0] + hi[0])), blocked: false };
    }

    function record(k, fl) {
      if (stations.includes(k)) {
        prof[k / nz] = { r: Array.from(r, (x) => x / Rh), T: Array.from(T), v: Array.from(fl.v), g: Array.from(fl.g), eta: Array.from(fl.tau, (t, i) => (fl.g[i] > 0 ? t / fl.g[i] : 0)), alpha: Array.from(al), tauR: Array.from(fl.tau), Rh, geom: o.geom };
      }
    }

    for (let k = 0; k <= nz; k++) {
      const res = findG();
      if (res.blocked) { out.blocked = true; }
      const G = res.G; Gprev = G;
      const fl = solveFlow(G);
      for (let i = 0; i < N; i++) gHint[i] = fl.g[i];
      record(k, fl);
      // diagnostics
      let sv = 0, sT = 0, sA = 0, gm = 0, vv = 0, wt = 0;
      for (let i = 0; i < N; i++) {
        const w = tube ? r[i] : 1;
        sv += fl.v[i] * w; sT += fl.v[i] * T[i] * w; sA += fl.v[i] * al[i] * w; wt += w;
        if (fl.g[i] > gm) gm = fl.g[i];
      }
      const Tb = sv > 0 ? sT / sv : T[0];
      const vmean = tube ? o.Q / (Math.PI * Rh * Rh) : qTarget / (2 * Rh);
      let fz = 0;
      for (let i = N - 1; i >= 0; i--) { if (T[i] < E.Tnf) fz += dr; else break; }
      const tauw = tube ? (G * Rh) / 2 : G * Rh;
      out.z.push(k * dz); out.Tb.push(Tb); out.gwall.push(fl.g[N - 1]); out.gmax.push(gm); out.tauw.push(tauw);
      out.vmean.push(vmean); out.frozen.push(fz); out.alphaB.push(sv > 0 ? sA / sv : 0); out.Tcenter.push(T[0]); out.Twall.push(T[N - 1]);
      out.etaMean.push(tauw / Math.max(fl.g[N - 1 - Math.min(N - 1, Math.round(fz / dr))], 1e-9));
      out.dPcum.push(cum);
      if (k === nz) break;
      cum += G * dz;
      tres += dz / vmean;
      // ---- energy step (implicit conduction, explicit advection weights) ----
      const a = new Float64Array(N), b = new Float64Array(N), c = new Float64Array(N), d = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        const cpE = E.cpEff(T[i]);
        const adv = (rho * cpE * Math.max(fl.v[i], 1e-9)) / dz;
        const kk = E.k;
        const Tk = T[i] + 273.15;
        let qc = 0, rate = 0;
        if (E.cure) {
          rate = E.kref * Math.exp(((E.cure.Ea * 1000) / Rg) * (1 / (E.cure.Tref + 273.15) - 1 / Tk)) * (1 - al[i]);
          qc = rho * E.cure.dH * rate;
        }
        const phi = fl.tau[i] * fl.g[i];
        let cm = 0, cp_ = 0, cwall = 0;
        if (tube) {
          const rm = i === 0 ? 0 : r[i] - dr / 2, rp = r[i] + dr / 2, vol = r[i] * dr;
          cm = (rm * kk) / dr / vol; cp_ = i === N - 1 ? 0 : (rp * kk) / dr / vol;
          if (i === N - 1) cwall = (Rh * Gw) / vol;
        } else {
          cm = i === 0 ? 0 : kk / (dr * dr); cp_ = i === N - 1 ? 0 : kk / (dr * dr);
          if (i === N - 1) cwall = Gw / dr;
        }
        a[i] = -cm; c[i] = -cp_; b[i] = adv + cm + cp_ + cwall;
        d[i] = adv * T[i] + phi + qc + cwall * Tw;
        if (E.cure) { const dt = dz / Math.max(fl.v[i], 0.02 * vmean); al[i] = Math.min(1, al[i] + rate * dt); }
      }
      const Tn = thomas(a, b, c, d, N);
      for (let i = 0; i < N; i++) T[i] = Math.max(Math.min(Tn[i], 600), Math.min(Tw, o.Tin) - 5);
      if (out.blocked) { /* keep going; pressure saturates */ }
    }
    const dP = cum;
    out.P = out.dPcum.map((x) => dP - x);
    out.dP = dP; out.tres = tres; out.profiles = prof; out.Tout = out.Tb[out.Tb.length - 1]; out.alphaOut = out.alphaB[out.alphaB.length - 1];
    out.outProfile = { T: Array.from(T), alpha: Array.from(al), N, Rh };
    out.Q = o.Q; out.geom = o.geom; out.L = L; out.Rh = Rh; out.W = o.W;
    return out;
  };

  /* ---------------- transient conduction (cooling / cure / gate freeze) ---------------- */
  IM.cool1D = function (o) {
    const E = o.E, tube = o.geom === "tube";
    const N = o.N || 24, Rh = o.Rh, dr = Rh / N, hc = o.hc || 5000, Tw = o.Tw, rho = E.rhoM;
    const r = new Float64Array(N);
    for (let i = 0; i < N; i++) r[i] = (i + 0.5) * dr;
    let T = new Float64Array(N);
    for (let i = 0; i < N; i++) T[i] = o.T0 ? o.T0[Math.min(o.T0.length - 1, Math.round((i / (N - 1)) * (o.T0.length - 1)))] : o.Tin;
    let al = new Float64Array(N);
    if (o.a0) for (let i = 0; i < N; i++) al[i] = o.a0[Math.min(o.a0.length - 1, Math.round((i / (N - 1)) * (o.a0.length - 1)))];
    const Gw = 1 / (dr / (2 * E.k) + 1 / hc);
    const wts = Array.from(r, (x) => (tube ? x : 1));
    const wsum = wts.reduce((s, x) => s + x, 0);
    const avg = () => { let s = 0; for (let i = 0; i < N; i++) s += T[i] * wts[i]; return s / wsum; };
    const res = { t: [], Tc: [], Tavg: [], Ts: [], frozen: [], aC: [], aAvg: [], snaps: [], r: Array.from(r, (x) => x / Rh), tNf: null, tEj: null, tCure: null, tNfAvg: null, TavgAtNf: null };
    let t = 0, dt = o.dt0 || 0.002, nsnap = 0;
    const tmax = o.tmax, stopT = o.stopT;
    const snapEvery = tmax / 90;
    let nextSnap = 0;
    const a = new Float64Array(N), b = new Float64Array(N), c = new Float64Array(N), d = new Float64Array(N);
    const frozenThk = () => { let f = 0; for (let i = N - 1; i >= 0; i--) { if (T[i] < E.Tnf) f += dr; else break; } return f; };
    const push = () => {
      res.t.push(t); res.Tc.push(T[0]); res.Tavg.push(avg()); res.Ts.push(T[N - 1]); res.frozen.push(frozenThk()); res.aC.push(al[0]);
      let sa = 0; for (let i = 0; i < N; i++) sa += al[i] * wts[i]; res.aAvg.push(sa / wsum);
    };
    push();
    let guard = 0;
    while (t < tmax && guard++ < 20000) {
      if (t >= nextSnap) { res.snaps.push({ t, T: Array.from(T) }); nextSnap += snapEvery; }
      for (let i = 0; i < N; i++) {
        const cpE = E.cpEff(T[i]);
        const cap = (rho * cpE) / dt;
        let cm, cp_, cw = 0;
        if (tube) {
          const rm = i === 0 ? 0 : r[i] - dr / 2, rp = r[i] + dr / 2, vol = r[i] * dr;
          cm = (rm * E.k) / dr / vol; cp_ = i === N - 1 ? 0 : (rp * E.k) / dr / vol; if (i === N - 1) cw = (Rh * Gw) / vol;
        } else { cm = i === 0 ? 0 : E.k / (dr * dr); cp_ = i === N - 1 ? 0 : E.k / (dr * dr); if (i === N - 1) cw = Gw / dr; }
        let qc = 0, rate = 0;
        if (E.cure) {
          rate = E.kref * Math.exp(((E.cure.Ea * 1000) / Rg) * (1 / (E.cure.Tref + 273.15) - 1 / (T[i] + 273.15))) * (1 - al[i]);
          qc = rho * E.cure.dH * rate;
        }
        a[i] = -cm; c[i] = -cp_; b[i] = cap + cm + cp_ + cw; d[i] = cap * T[i] + qc + cw * Tw;
        if (E.cure) al[i] = Math.min(1, al[i] + rate * dt);
      }
      const Tn = thomas(a, b, c, d, N);
      const Tprev0 = T[0], Tavgprev = avg();
      for (let i = 0; i < N; i++) T[i] = Tn[i];
      const tPrev = t;
      t += dt;
      dt = Math.min(dt * 1.03, Math.max(0.01, Rh * Rh / (E.k / (rho * E.cpEff(T[0]))) / 150), 0.5);
      const mix = (x0, x1, y0, y1, yt) => x0 + ((x1 - x0) * (yt - y0)) / (y1 - y0);
      if (res.tNf === null && T[0] <= E.Tnf) res.tNf = mix(tPrev, t, Tprev0, T[0], E.Tnf);
      if (res.tNfAvg === null && avg() <= E.Tnf) res.tNfAvg = t;
      if (res.tEj === null && T[0] <= E.Tej) res.tEj = mix(tPrev, t, Tprev0, T[0], E.Tej);
      if (E.cure && res.tCure === null && al[0] >= 0.9) res.tCure = t;
      if (E.cure && o.stopAlpha && res.tGel === undefined && al[0] >= o.stopAlpha) { res.tGel = t; break; }
      push();
      if (o.recordAt) for (const ta of o.recordAt) { if (res["T_at_" + ta] === undefined && t >= ta) res["T_at_" + ta] = avg(); }
      if (stopT !== undefined && T[0] <= stopT && (!E.cure || al[0] >= 0.9)) break;
      if (E.cure && res.tCure !== null && o.stopOnCure) break;
    }
    res.snaps.push({ t, T: Array.from(T) });
    res.Tfinal = Array.from(T); res.tEnd = t; res.N = N; res.Rh = Rh;
    return res;
  };

  // average temperature of a cooling run at time tq
  IM.avgAt = function (cool, tq) {
    const t = cool.t;
    if (tq <= t[0]) return cool.Tavg[0];
    for (let i = 1; i < t.length; i++) if (t[i] >= tq) { const f = (tq - t[i - 1]) / (t[i] - t[i - 1]); return cool.Tavg[i - 1] + f * (cool.Tavg[i] - cool.Tavg[i - 1]); }
    return cool.Tavg[t.length - 1];
  };
  IM.centerAt = function (cool, tq) {
    const t = cool.t;
    for (let i = 1; i < t.length; i++) if (t[i] >= tq) { const f = (tq - t[i - 1]) / (t[i] - t[i - 1]); return cool.Tc[i - 1] + f * (cool.Tc[i] - cool.Tc[i - 1]); }
    return cool.Tc[t.length - 1];
  };
})();
