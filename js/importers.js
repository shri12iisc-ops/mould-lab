/* MouldLab - importers (STL, image outline, CSV) and user-data tools (viscosity fit, Gaussian-process model). */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});

  /* ---------- STL ---------- */
  IM.parseSTL = function (buf) {
    const dv = new DataView(buf);
    let tri = [];
    const n = dv.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    if (84 + n * 50 === dv.byteLength && n > 0) {
      const v = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; for (let k = 0; k < 9; k++) v[i * 9 + k] = dv.getFloat32(o + k * 4, true); }
      return v;
    }
    const txt = new TextDecoder().decode(buf), re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
    let m; while ((m = re.exec(txt))) tri.push(+m[1], +m[2], +m[3]);
    if (tri.length % 9) throw new Error("STL file is not a complete triangle list.");
    return Float32Array.from(tri);
  };
  IM.analyseMesh = function (v, scale) {
    const s = scale || 1, n = v.length / 3;
    const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const x = v[i * 3 + k] * s; if (x < mn[k]) mn[k] = x; if (x > mx[k]) mx[k] = x; }
    const ext = mx.map((x, k) => x - mn[k]);
    const order = [0, 1, 2].sort((a, b) => ext[b] - ext[a]); // length, width, thickness
    const [aL, aW, aT] = order;
    let vol = 0, proj = 0, area = 0;
    const edges = new Map(); let open = 0;
    const key = (i) => [Math.round(v[i * 3] * s * 1e3), Math.round(v[i * 3 + 1] * s * 1e3), Math.round(v[i * 3 + 2] * s * 1e3)].join(",");
    for (let t = 0; t < n / 3; t++) {
      const p = [0, 1, 2].map((q) => [v[(t * 3 + q) * 3] * s, v[(t * 3 + q) * 3 + 1] * s, v[(t * 3 + q) * 3 + 2] * s]);
      const a = p[0], b = p[1], c = p[2];
      vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      area += Math.hypot(cr[0], cr[1], cr[2]) / 2; proj += Math.abs(cr[aT]) / 2 / 2;
      const ks = [key(t * 3), key(t * 3 + 1), key(t * 3 + 2)];
      for (let q = 0; q < 3; q++) { const e = [ks[q], ks[(q + 1) % 3]].sort().join("|"); edges.set(e, (edges.get(e) || 0) + 1); }
    }
    edges.forEach((c) => { if (c !== 2) open++; });
    vol = Math.abs(vol);
    return { L: ext[aL], W: ext[aW], T: ext[aT], V: vol, A: proj, surface: area, hMean: vol / Math.max(proj, 1e-9), triangles: n / 3, openEdges: open, watertight: open === 0, axes: { L: aL, W: aW, T: aT }, min: mn, max: mx };
  };

  /* ---------- image outline -> width profile ---------- */
  IM.imageProfile = function (img, knownLmm, samples) {
    const maxW = 600, sc = Math.min(1, maxW / img.width), W = Math.round(img.width * sc), H = Math.round(img.height * sc);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.drawImage(img, 0, 0, W, H);
    const d = c.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H), hist = new Array(256).fill(0);
    for (let i = 0; i < W * H; i++) { const a = d[i * 4 + 3] / 255; g[i] = Math.round((0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) * a + 255 * (1 - a)); hist[g[i]]++; }
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0, sB = 0, best = 0, thr = 128; const tot = W * H;
    for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; thr = t; } }
    let dark = 0; for (let i = 0; i < W * H; i++) if (g[i] <= thr) dark++;
    const obj = dark < tot / 2 ? (x) => x <= thr : (x) => x > thr; // object = minority class
    let x0 = W, x1 = -1; const colH = new Float32Array(W);
    for (let x = 0; x < W; x++) { let y0 = H, y1 = -1; for (let y = 0; y < H; y++) if (obj(g[y * W + x])) { if (y < y0) y0 = y; if (y > y1) y1 = y; } if (y1 >= y0) { colH[x] = y1 - y0 + 1; if (x < x0) x0 = x; if (x > x1) x1 = x; } }
    if (x1 <= x0) throw new Error("No object found in the image: use a dark shape on a light background.");
    const mmPerPx = knownLmm / (x1 - x0 + 1), out = [];
    for (let i = 0; i < samples; i++) { const x = x0 + (i / (samples - 1)) * (x1 - x0); out.push(colH[Math.round(x)] * mmPerPx); }
    return { profile: out, L: knownLmm, Wmax: Math.max(...out), cv };
  };

  /* ---------- CSV ---------- */
  IM.parseCSV = function (txt) {
    const rows = []; let cur = [], f = "", q = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true; else if (ch === "," || ch === ";" || ch === "\t") { cur.push(f); f = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && txt[i + 1] === "\n") i++; cur.push(f); f = ""; if (cur.some((x) => x !== "")) rows.push(cur); cur = []; }
      else f += ch;
    }
    cur.push(f); if (cur.some((x) => x !== "")) rows.push(cur);
    if (rows.length < 2) throw new Error("The file needs a header row and at least one data row.");
    const head = rows[0].map((h) => h.trim());
    return { head, rows: rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()]))) };
  };
  IM.materialTemplate = [
    "id,name,class,family,rho_solid_g_cc,rho_melt_g_cc,Tm_C,Tg_C,Tmelt_min_C,Tmelt_max_C,Tmold_min_C,Tmold_max_C,Teject_C,Tdegrade_C,Tnoflow_C,cp_J_kgK,k_W_mK,eta0_Pas,Tref_C,Ea_kJ_mol,n,tau_Pa,shrink_min_pct,shrink_max_pct,E_min_GPa,E_max_GPa,UTS_min_MPa,UTS_max_MPa,elong_min_pct,elong_max_pct,hansen_delta,Mw,dry_T_C,dry_h,source",
    "mynew1,My new polymer,thermoplastic,PP,0.91,0.75,165,-10,200,260,20,60,90,300,120,2700,0.2,1500,230,42,0.3,30000,1.0,2.5,1.1,1.7,30,40,100,600,16.8,250000,0,0,Own measurements (cite)"
  ].join("\n");
  IM.materialFromRow = function (r) {
    const num = (k, d) => { const v = parseFloat(r[k]); return isNaN(v) ? d : v; };
    const need = ["id", "name", "rho_solid_g_cc", "Tmelt_min_C", "Tmelt_max_C", "eta0_Pas"];
    for (const k of need) if (!r[k]) throw new Error(`Column "${k}" is required (row ${r.id || "?"}).`);
    const cls = ["thermoplastic", "thermoset", "rubber"].includes((r.class || "").toLowerCase()) ? r.class.toLowerCase() : "thermoplastic";
    const Tp = [num("Tmelt_min_C"), num("Tmelt_max_C")];
    const m = { id: "u_" + r.id, name: r.name + " (user)", cls, fam: r.family || "USER", amorph: !(num("Tm_C", null) > 0), rs: num("rho_solid_g_cc"), rm: num("rho_melt_g_cc", num("rho_solid_g_cc") * 0.85),
      Tm: num("Tm_C", null), Tg: num("Tg_C", null), Tp, Tpm: (Tp[0] + Tp[1]) / 2, Tmo: [num("Tmold_min_C", 20), num("Tmold_max_C", 80)], Tej: num("Teject_C", 90), Tdeg: num("Tdegrade_C", Tp[1] + 40), Tnf: num("Tnoflow_C", 100),
      cp: num("cp_J_kgK", 2200), k: num("k_W_mK", 0.2), Hf: 0, Xc: 0, rheo: { eta0: num("eta0_Pas"), Tref: num("Tref_C", (Tp[0] + Tp[1]) / 2), Ea: num("Ea_kJ_mol", 50), n: num("n", 0.4), tau: num("tau_Pa", 5e4) },
      gmax: 5e4, sh: [num("shrink_min_pct", 0.5), num("shrink_max_pct", 2)], E: [num("E_min_GPa", 1), num("E_max_GPa", 3)], uts: [num("UTS_min_MPa", 30), num("UTS_max_MPa", 60)], ys: null, eb: [num("elong_min_pct", 5), num("elong_max_pct", 50)],
      delta: num("hansen_delta", 19), Mw: num("Mw", 1e5), dry: num("dry_T_C", 0) > 0 ? { T: num("dry_T_C"), h: num("dry_h", 4) } : null, hygro: num("dry_T_C", 0) > 0, tres: 10, refs: ["osswald"], conf: "user-supplied", rheoConf: "user-supplied", user: true, note: "Source: " + (r.source || "not stated") };
    if (cls !== "thermoplastic") { m.cure = { Tref: m.Tmo[1] - 10, t90: 90, Ea: 80, dH: 50, agel: 0.5 }; m.note += " Cure kinetics defaulted (t90 90 s at Tref); edit if known."; }
    if (m.Tm > 0) { m.Hf = 200; m.Xc = 0.4; }
    return m;
  };

  /* ---------- viscosity fit (Cross + Arrhenius) via Nelder-Mead ---------- */
  function nelderMead(f, x0, step, iters) {
    const n = x0.length; let S = [x0.slice()];
    for (let i = 0; i < n; i++) { const p = x0.slice(); p[i] += step[i]; S.push(p); }
    let F = S.map(f);
    for (let it = 0; it < iters; it++) {
      const idx = F.map((v, i) => i).sort((a, b) => F[a] - F[b]); S = idx.map((i) => S[i]); F = idx.map((i) => F[i]);
      const c = new Array(n).fill(0); for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) c[k] += S[i][k] / n;
      const pt = (t) => c.map((v, k) => v + t * (S[n][k] - v));
      const xr = pt(-1), fr = f(xr);
      if (fr < F[0]) { const xe = pt(-2), fe = f(xe); if (fe < fr) { S[n] = xe; F[n] = fe; } else { S[n] = xr; F[n] = fr; } }
      else if (fr < F[n - 1]) { S[n] = xr; F[n] = fr; }
      else { const xc = pt(fr < F[n] ? -0.5 : 0.5), fc = f(xc); if (fc < Math.min(fr, F[n])) { S[n] = xc; F[n] = fc; } else { for (let i = 1; i <= n; i++) { S[i] = S[i].map((v, k) => S[0][k] + 0.5 * (v - S[0][k])); F[i] = f(S[i]); } } }
    }
    const b = F.indexOf(Math.min(...F)); return { x: S[b], f: F[b] };
  }
  IM.fitViscosity = function (rows) {
    const d = rows.map((r) => ({ T: +r.T, g: +(r.gamma || r.shear_rate), e: +(r.eta || r.viscosity) })).filter((r) => isFinite(r.T) && r.g > 0 && r.e > 0);
    if (d.length < 5) throw new Error("Need at least 5 rows with columns T, gamma, eta (C, 1/s, Pa.s).");
    const Tref = Math.round(d.reduce((s, r) => s + r.T, 0) / d.length);
    const model = (p, T, g) => { const eta0 = Math.exp(p[0]) * Math.exp(((p[1] * 1000) / 8.314) * (1 / (T + 273.15) - 1 / (Tref + 273.15))); const n = Math.min(0.99, Math.max(0.05, p[2])); return eta0 / (1 + Math.pow((eta0 * g) / Math.exp(p[3]), 1 - n)); };
    const f = (p) => { let s = 0; for (const r of d) { const e = Math.log(model(p, r.T, r.g)) - Math.log(r.e); s += e * e; } if (p[1] < 5 || p[1] > 250) s += 1e3; return s; };
    const near = d.filter((r) => Math.abs(r.T - Tref) < 25).sort((a, b) => a.g - b.g)[0] || d[0];
    let best = null;
    for (const n0 of [0.25, 0.5, 0.75]) for (const tau0 of [1e4, 1e5, 5e5]) {
      const r = nelderMead(f, [Math.log(near.e * 1.5), 40, n0, Math.log(tau0)], [1, 15, 0.15, 1.5], 500);
      if (!best || r.f < best.f) best = r;
    }
    const p = best.x, n = Math.min(0.99, Math.max(0.05, p[2]));
    const rms = Math.sqrt(best.f / d.length);
    const mean = d.reduce((s, r) => s + Math.log(r.e), 0) / d.length;
    const sst = d.reduce((s, r) => s + Math.pow(Math.log(r.e) - mean, 2), 0);
    return { rheo: { eta0: Math.exp(p[0]), Tref, Ea: p[1], n, tau: Math.exp(p[3]) }, rmsLog: rms, r2: 1 - best.f / Math.max(sst, 1e-12), data: d, model: (T, g) => model(p, T, g), n: d.length };
  };

  /* ---------- Gaussian-process regression for user moulding data ---------- */
  function chol(A, n) { const L = Array.from({ length: n }, () => new Float64Array(n)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; if (i === j) { if (s <= 1e-12) s = 1e-12; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j]; } return L; }
  function solveL(L, b, n) { const y = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; } return y; }
  function solveLT(L, y, n) { const x = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; } return x; }
  function kern(a, b, ell) { let s = 0; for (let k = 0; k < a.length; k++) { const d = a[k] - b[k]; s += d * d; } return Math.exp(-s / (2 * ell * ell)); }
  function gpFit(X, y, ell, noise) {
    const n = X.length, K = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => kern(X[i], X[j], ell) + (i === j ? noise : 0)));
    const L = chol(K, n), alpha = solveLT(L, solveL(L, y, n), n);
    return { L, alpha, X, ell, noise, n, predict(x) { const ks = X.map((xi) => kern(xi, x, ell)); let mu = 0; for (let i = 0; i < n; i++) mu += ks[i] * alpha[i]; const v = solveL(L, ks, n); let s = 0; for (let i = 0; i < n; i++) s += v[i] * v[i]; return { mu, sd: Math.sqrt(Math.max(1e-12, 1 - s + noise)) }; } };
  }
  IM.trainGP = function (data, features, target, seed) {
    const rows = data.rows.map((r) => ({ x: features.map((f) => parseFloat(r[f])), y: parseFloat(r[target]) })).filter((r) => r.x.every(isFinite) && isFinite(r.y));
    if (rows.length < 8) throw new Error("Need at least 8 complete rows to train and test a model.");
    const d = features.length;
    const mu = features.map((_, k) => rows.reduce((s, r) => s + r.x[k], 0) / rows.length), sd = features.map((_, k) => Math.sqrt(rows.reduce((s, r) => s + Math.pow(r.x[k] - mu[k], 2), 0) / rows.length) || 1);
    const ym = rows.reduce((s, r) => s + r.y, 0) / rows.length, ys = Math.sqrt(rows.reduce((s, r) => s + Math.pow(r.y - ym, 2), 0) / rows.length) || 1;
    const Z = rows.map((r) => ({ x: r.x.map((v, k) => (v - mu[k]) / sd[k]), y: (r.y - ym) / ys, raw: r }));
    let s = seed || 7; const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const idx = Z.map((_, i) => i).sort(() => rnd() - 0.5);
    const nTest = Math.max(2, Math.round(Z.length * 0.2)), test = idx.slice(0, nTest), train = idx.slice(nTest);
    let best = null;
    for (const ell of [0.4, 0.7, 1, 1.5, 2.5, 4].map((v) => v * Math.sqrt(d))) for (const noise of [1e-3, 1e-2, 5e-2, 0.2]) {
      const g = gpFit(train.map((i) => Z[i].x), Float64Array.from(train.map((i) => Z[i].y)), ell, noise);
      // leave-one-out error (closed form)
      const n = g.n, Kinv = []; const I = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
      let loo = 0; const cols = I.map((e) => solveLT(g.L, solveL(g.L, e, n), n));
      for (let i = 0; i < n; i++) { const r = g.alpha[i] / cols[i][i]; loo += r * r; }
      if (!best || loo < best.loo) best = { ell, noise, loo };
    }
    const gTrain = gpFit(train.map((i) => Z[i].x), Float64Array.from(train.map((i) => Z[i].y)), best.ell, best.noise);
    const pr = test.map((i) => ({ obs: Z[i].raw.y, pred: gTrain.predict(Z[i].x).mu * ys + ym }));
    const rmse = Math.sqrt(pr.reduce((s, p) => s + Math.pow(p.obs - p.pred, 2), 0) / pr.length);
    const mo = pr.reduce((s, p) => s + p.obs, 0) / pr.length, sst = pr.reduce((s, p) => s + Math.pow(p.obs - mo, 2), 0);
    const r2 = 1 - pr.reduce((s, p) => s + Math.pow(p.obs - p.pred, 2), 0) / Math.max(sst, 1e-12);
    const gAll = gpFit(Z.map((z) => z.x), Float64Array.from(Z.map((z) => z.y)), best.ell, best.noise);
    const lo = features.map((_, k) => Math.min(...rows.map((r) => r.x[k]))), hi = features.map((_, k) => Math.max(...rows.map((r) => r.x[k])));
    return { features, target, n: rows.length, nTrain: train.length, nTest: test.length, rmse, r2, ell: best.ell, noise: best.noise, test: pr, lo, hi,
      predict(xraw) { const z = xraw.map((v, k) => (v - mu[k]) / sd[k]); const p = gAll.predict(z); const out = xraw.some((v, k) => v < lo[k] || v > hi[k]); return { mu: p.mu * ys + ym, sd: p.sd * ys, extrapolating: out }; } };
  };
})();
