/* MouldLab - advanced helpers: blends as one material, user materials (form, file, viscosity fit),
   dimensioned drawings (part, machine), flow-path analysis, cooling-channel estimate. */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {}), Rg = 8.314;
  const A = (IM.adv = {});
  const LS = "ml_custom_materials";

  /* ---------------- a blend or composite as one material for the flow solver ---------------- */
  A.blendAsMaterial = function (comps) {
    const b = IM.buildMaterial(comps);
    if (!b.ok) return { ok: false, notes: b.notes };
    const e = b.eff, Tref = Math.round(e.Tpm), warn = [];
    const eta0 = e.eta(Tref, 1e-3, 0), e1 = e.eta(Tref - 30, 1e-3, 0), e2 = e.eta(Tref + 30, 1e-3, 0);
    const Ea = Math.max(5, (Rg * Math.log(e1 / e2)) / (1 / (Tref - 30 + 273.15) - 1 / (Tref + 30 + 273.15)) / 1000);
    const g1 = 10, g2 = 1e4, x1 = Math.max(1e-6, eta0 / e.eta(Tref, g1, 0) - 1), x2 = Math.max(1e-6, eta0 / e.eta(Tref, g2, 0) - 1);
    let m1 = (Math.log(x2) - Math.log(x1)) / (Math.log(g2) - Math.log(g1)); m1 = Math.min(0.98, Math.max(0.1, m1));
    const tau = (eta0 * g1) / Math.pow(x1, 1 / m1);
    if (e.hasCure) warn.push("Thermoset or rubber: cure kinetics are not in the mid-plane flow solver. Use the main simulator for cure.");
    if (e.feedstock) warn.push("Powder feedstock: the flow is solved with the feedstock viscosity. Debinding and sintering are not in this solver.");
    if (e.notInjectable) warn.push("A component is not injection-mouldable in the usual sense.");
    const mat = { id: "__blend", name: e.name, cls: e.cls, rheo: { eta0, Tref, Ea, n: 1 - m1, tau }, rm: e.rhoM / 1000, rs: e.rhoS / 1000, cp: e.cpEff(Tref), k: e.k, Tnf: e.Tnf, Tej: e.Tej, Tdeg: e.Tdeg, Tp: e.Tp, Tmo: e.Tmo, gmax: e.gmax, sh: e.shLit, tres: e.tres, mech: e.mech, verdict: e.verdict, eff: e, feedstock: e.feedstock, blend: true };
    return { ok: true, mat, warn, build: b };
  };

  /* ---------------- user materials ---------------- */
  const FIELDS = [
    ["name", "Name", "My polymer grade"], ["fam", "Family label", "PP"], ["rs", "Solid density g/cm3", 0.91], ["rm", "Melt density g/cm3", 0.74], ["cp", "Melt heat capacity J/kgK", 2600], ["k", "Melt conductivity W/mK", 0.2],
    ["Tm", "Melting point C (blank if amorphous)", 165], ["Tg", "Glass transition C", -10], ["Tnf", "No-flow temperature C", 120], ["Tej", "Ejection temperature C", 90], ["Tdeg", "Degradation temperature C", 300],
    ["Tp_lo", "Melt window low C", 200], ["Tp_hi", "Melt window high C", 260], ["Tmo_lo", "Mould window low C", 20], ["Tmo_hi", "Mould window high C", 60],
    ["sh_lo", "Shrinkage low %", 1.0], ["sh_hi", "Shrinkage high %", 2.0], ["eta0", "Cross zero-shear viscosity Pa.s at Tref", 1500], ["Tref", "Reference temperature C", 230], ["Ea", "Flow activation energy kJ/mol", 40],
    ["n", "Cross exponent n", 0.3], ["tau", "Cross critical stress Pa", 25000], ["gmax", "Max shear rate 1/s", 1e5], ["E", "Modulus GPa", 1.5], ["uts", "Tensile strength MPa", 30], ["Hf", "Heat of fusion J/g (0 if amorphous)", 0], ["Xc", "Crystallinity 0-1", 0]
  ];
  A.FIELDS = FIELDS;
  A.template = () => Object.fromEntries(FIELDS.map((f) => [f[0], f[2]]));
  A.templateCSV = () => FIELDS.map((f) => f[0]).join(",") + "\n" + FIELDS.map((f) => (typeof f[2] === "string" && f[2].includes(",") ? '"' + f[2] + '"' : f[2])).join(",");
  const num = (v, d) => (v === "" || v == null || isNaN(+v) ? d : +v);
  A.makeMaterial = function (o) {
    const need = ["name", "rs", "eta0", "Ea", "n", "tau"], miss = need.filter((k) => o[k] === undefined || o[k] === "" || (k !== "name" && isNaN(+o[k])));
    if (miss.length) throw new Error("Missing or invalid: " + miss.join(", "));
    const id = "cu_" + String(o.name).toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 30);
    const Tp = [num(o.Tp_lo, 200), num(o.Tp_hi, 260)], Tmo = [num(o.Tmo_lo, 20), num(o.Tmo_hi, 60)], hf = num(o.Hf, 0), xc = num(o.Xc, 0);
    const m = { id, name: String(o.name) + " (user)", fam: String(o.fam || "USER"), cls: "thermoplastic", custom: true, amorph: !(hf > 0), Hf: hf, Xc: xc, dry: null, hygro: false, Tm: o.Tm === "" || o.Tm == null ? null : +o.Tm, Tg: num(o.Tg, 20),
      rs: +o.rs, rm: num(o.rm, +o.rs * 0.82), cp: num(o.cp, 2400), k: num(o.k, 0.2), Tnf: num(o.Tnf, 120), Tej: num(o.Tej, 90), Tdeg: num(o.Tdeg, 300), Tp, Tmo, Tpm: (Tp[0] + Tp[1]) / 2,
      sh: [num(o.sh_lo, 1), num(o.sh_hi, 2)], gmax: num(o.gmax, 1e5), E: [num(o.E, 1.5) * 0.9, num(o.E, 1.5) * 1.1], uts: [num(o.uts, 30) * 0.9, num(o.uts, 30) * 1.1], ys: null, tres: 10, refs: [], conf: "user", rheoConf: "supplied by the user",
      rheo: { eta0: +o.eta0, Tref: num(o.Tref, 230), Ea: +o.Ea, n: num(o.n, 0.3), tau: +o.tau }, note: "User-supplied data. Accuracy is the user's responsibility." };
    return m;
  };
  A.register = function (m) { const i = IM.materials.findIndex((x) => x.id === m.id); if (i >= 0) IM.materials[i] = m; else IM.materials.push(m); };
  A.customList = () => IM.materials.filter((m) => m.custom);
  A.save = function () { try { localStorage.setItem(LS, JSON.stringify(A.customList().map((m) => ({ ...m, refs: [] })))); } catch (e) { /* storage not available */ } };
  A.load = function () { try { const a = JSON.parse(localStorage.getItem(LS) || "[]"); a.forEach((m) => A.register(m)); return a.length; } catch (e) { return 0; } };
  A.remove = function (id) { const i = IM.materials.findIndex((m) => m.id === id && m.custom); if (i >= 0) IM.materials.splice(i, 1); A.save(); };
  A.parseFile = function (text, name) {
    let rows;
    if (/\.json$/i.test(name) || /^\s*[\[{]/.test(text)) { const j = JSON.parse(text); rows = Array.isArray(j) ? j : [j]; }
    else {
      const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim()), split = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
      const h = split(lines[0]).map((x) => x.trim()); rows = lines.slice(1).map((l) => Object.fromEntries(split(l).map((v, i) => [h[i], v.trim()])));
    }
    return rows.map((r) => A.makeMaterial(r));
  };

  /* viscosity table (T, shear rate, viscosity) -> Cross-Arrhenius parameters, Nelder-Mead on log residuals */
  A.fitCross = function (pts) {
    pts = pts.filter((p) => p.T > -50 && p.g > 0 && p.eta > 0); if (pts.length < 4) throw new Error("Need at least 4 rows (T, shear rate, viscosity).");
    const Ts = pts.map((p) => p.T).sort((a, b) => a - b), Tref = Ts[Math.floor(Ts.length / 2)];
    const model = (q, p) => { const eta0 = Math.exp(q[0]) * Math.exp(((q[1] * 1000) / Rg) * (1 / (p.T + 273.15) - 1 / (Tref + 273.15))), n = Math.min(0.95, Math.max(0.05, q[2])); return eta0 / (1 + Math.pow((eta0 * p.g) / Math.exp(q[3]), 1 - n)); };
    const f = (q) => { if (q[1] < 1 || q[1] > 200) return 1e9; let s = 0; pts.forEach((p) => { const d = Math.log(model(q, p)) - Math.log(p.eta); s += d * d; }); return s; };
    const maxE = Math.max(...pts.map((p) => p.eta)); let best = null;
    [[0.3, 12], [0.5, 40], [0.7, 25]].forEach(([n0, ea]) => {
      let sx = [[Math.log(maxE), ea, n0, Math.log(2e4)]]; for (let i = 0; i < 4; i++) { const q = sx[0].slice(); q[i] += i === 0 ? 1 : i === 1 ? 10 : i === 2 ? 0.1 : 1.5; sx.push(q); }
      for (let it = 0; it < 900; it++) {
        sx.sort((a, b) => f(a) - f(b)); const c = sx[0].map((_, i) => sx.slice(0, 4).reduce((s, v) => s + v[i], 0) / 4), w = sx[4], r = c.map((v, i) => v + (v - w[i])), fr = f(r);
        if (fr < f(sx[0])) { const e = c.map((v, i) => v + 2 * (v - w[i])); sx[4] = f(e) < fr ? e : r; } else if (fr < f(sx[3])) sx[4] = r; else { const k = c.map((v, i) => v + 0.5 * (w[i] - v)); if (f(k) < f(w)) sx[4] = k; else for (let j = 1; j < 5; j++) sx[j] = sx[j].map((v, i) => sx[0][i] + 0.5 * (v - sx[0][i])); }
      }
      sx.sort((a, b) => f(a) - f(b)); if (!best || f(sx[0]) < f(best)) best = sx[0];
    });
    return { eta0: Math.exp(best[0]), Tref, Ea: best[1], n: Math.min(0.95, Math.max(0.05, best[2])), tau: Math.exp(best[3]), rmsLog: Math.sqrt(f(best) / pts.length), n_pts: pts.length };
  };

  /* ---------------- SVG helpers and dimensioned drawings ---------------- */
  const f0 = (v, d) => (+v).toFixed(d == null ? 0 : d), esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const INK = "#1d1d1f", ACC = "#a51c30", DIM = "#0b6e8a";
  function dim(x1, y1, x2, y2, label, off, vertical) {
    const ex = vertical ? off : 0, ey = vertical ? 0 : off, a = [x1 + ex, y1 + ey], b = [x2 + ex, y2 + ey], tx = (a[0] + b[0]) / 2, ty = (a[1] + b[1]) / 2;
    return `<g stroke="${DIM}" stroke-width="1" fill="none"><line x1="${x1}" y1="${y1}" x2="${a[0] + (vertical ? Math.sign(off) * 3 : 0)}" y2="${a[1] + (vertical ? 0 : Math.sign(off) * 3)}" stroke-dasharray="2 2"/><line x1="${x2}" y1="${y2}" x2="${b[0] + (vertical ? Math.sign(off) * 3 : 0)}" y2="${b[1] + (vertical ? 0 : Math.sign(off) * 3)}" stroke-dasharray="2 2"/><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" marker-start="url(#ar)" marker-end="url(#ar)"/></g><text x="${tx + (vertical ? Math.sign(off) * 6 : 0)}" y="${ty + (vertical ? 4 : Math.sign(off) * 14 - (off < 0 ? 0 : 0))}" text-anchor="${vertical ? (off > 0 ? "start" : "end") : "middle"}" fill="${DIM}" font-size="12" font-family="Times New Roman,serif" font-style="italic">${esc(label)}</text>`;
  }
  const DEFS = `<defs><marker id="ar" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="${DIM}"/></marker><marker id="fl" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="${ACC}"/></marker></defs>`;

  /* part drawing: top view with dimensions, side view with thickness */
  A.drawPart = function (cfg, dims) {
    const S = IM.FE.makeShape({ shape: cfg.shape, dims }), W0 = 640, H0 = 330, pad = 58, g = 5;
    const sc = Math.min((W0 - 2 * pad - 40) / S.Lx, 215 / S.Wy), ox = Math.max(pad + 40, (W0 - S.Lx * sc) / 2), oy = 40, X = (x) => ox + x * sc, Y = (y) => oy + y * sc;
    const d = S.d, t = cfg.shape; let body = "", dims_ = "";
    const fill = "#efe9e1", stroke = INK;
    const yc = S.Wy / 2;
    if (t === "disc" || t === "ring") { const r = d.D / 2; body += `<circle cx="${X(g + r)}" cy="${Y(r)}" r="${r * sc}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`; if (t === "ring") body += `<circle cx="${X(g + r)}" cy="${Y(r)}" r="${(d.D2 / 2) * sc}" fill="#fff" stroke="${stroke}" stroke-width="1.6"/>`; }
    else if (t === "dogbone") { const L = d.L, W = d.W, gw = W / 2, tp = L * 0.17, gl = L * 0.25, pts = [[0, 0], [gl, 0], [gl + tp, (W - gw) / 2], [L - gl - tp, (W - gw) / 2], [L - gl, 0], [L, 0], [L, W], [L - gl, W], [L - gl - tp, (W + gw) / 2], [gl + tp, (W + gw) / 2], [gl, W], [0, W]]; body += `<polygon points="${pts.map(([x, y]) => X(g + x) + "," + Y(y)).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`; dims_ += dim(X(g + gl + tp), Y((W - gw) / 2), X(g + gl + tp), Y((W + gw) / 2), "gauge " + f0(gw, 1), -14, true); }
    else { body += `<rect x="${X(g)}" y="${Y(0)}" width="${d.L * sc}" height="${d.W * sc}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`; if (t === "hole") body += `<circle cx="${X(g + 0.55 * d.L)}" cy="${Y(d.W / 2)}" r="${(d.D / 2) * sc}" fill="#fff" stroke="${stroke}" stroke-width="1.6"/>`; if (t === "step") body += `<rect x="${X(g + d.L / 2)}" y="${Y(0)}" width="${(d.L / 2) * sc}" height="${d.W * sc}" fill="#d9cfc2" stroke="${stroke}" stroke-width="1"/>`; }
    // gate stub
    body += `<rect x="${X(0)}" y="${Y(yc - cfg.gateW / 2)}" width="${g * sc}" height="${cfg.gateW * sc}" fill="#e7c9cd" stroke="${ACC}" stroke-width="1.4"/><line x1="${X(-9)}" y1="${Y(yc)}" x2="${X(0) - 1}" y2="${Y(yc)}" stroke="${ACC}" stroke-width="2.2" marker-end="url(#fl)"/><text x="${X(-9)}" y="${Y(yc) + 24}" font-size="12" fill="${ACC}" font-family="Times New Roman,serif">melt in</text>`;
    // dimensions
    if (t === "disc" || t === "ring") { dims_ += dim(X(g), Y(d.D) , X(g + d.D), Y(d.D), "Ø " + f0(d.D, 1) + " mm", 16, false); if (t === "ring") dims_ += `<text x="${X(g + d.D / 2)}" y="${Y(d.D / 2) + 4}" text-anchor="middle" font-size="12" fill="${DIM}" font-style="italic" font-family="Times New Roman,serif">Ø ${f0(d.D2, 1)}</text>`; }
    else { dims_ += dim(X(g), Y(d.W), X(g + d.L), Y(d.W), "length " + f0(d.L, 1) + " mm", 16, false); dims_ += dim(X(g + d.L), Y(0), X(g + d.L), Y(d.W), "width " + f0(d.W, 1) + " mm", 18, true); if (t === "hole") dims_ += `<text x="${X(g + 0.55 * d.L)}" y="${Y(d.W / 2) + 4}" text-anchor="middle" font-size="12" fill="${DIM}" font-style="italic" font-family="Times New Roman,serif">Ø ${f0(d.D, 1)}</text>`; }
    dims_ += dim(X(0), Y(yc - cfg.gateW / 2), X(0), Y(yc + cfg.gateW / 2), "gate " + f0(cfg.gateW, 1), -34, true);
    // side view
    const th = cfg.thick, sy = oy + S.Wy * sc + 62, sw = Math.min(S.Lx * sc * 0.8, 260), sx0 = ox + 20, ts = Math.min(34, Math.max(5, th * 5.5));
    let side = `<text x="${sx0}" y="${sy - 12}" font-size="12" fill="#555" font-family="Times New Roman,serif">Side view (thickness exaggerated)</text>`;
    if (t === "step") side += `<rect x="${sx0}" y="${sy}" width="${sw / 2}" height="${ts}" fill="${fill}" stroke="${stroke}"/><rect x="${sx0 + sw / 2}" y="${sy + ts / 4}" width="${sw / 2}" height="${ts / 2}" fill="#d9cfc2" stroke="${stroke}"/>` + dim(sx0, sy, sx0, sy + ts, "t " + f0(th, 1), -14, true) + dim(sx0 + sw, sy + ts / 4, sx0 + sw, sy + ts * 0.75, "t " + f0(th / 2, 2), 16, true);
    else side += `<rect x="${sx0}" y="${sy}" width="${sw}" height="${ts}" fill="${fill}" stroke="${stroke}"/><rect x="${sx0 - 6}" y="${sy + ts * (1 - cfg.gateTf) / 2}" width="6" height="${ts * cfg.gateTf}" fill="#e7c9cd" stroke="${ACC}"/>` + dim(sx0 + sw, sy, sx0 + sw, sy + ts, "wall " + f0(th, 1) + " mm", 18, true) + `<text x="${sx0 - 8}" y="${sy + ts + 14}" font-size="11" fill="${ACC}" font-family="Times New Roman,serif">gate ${f0(th * cfg.gateTf, 2)} mm</text>`;
    const H = Math.max(H0, sy + ts + 30);
    return `<svg viewBox="0 0 ${W0} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Part geometry with dimensions">${DEFS}<rect width="${W0}" height="${H}" fill="#fff"/>${body}${dims_}${side}</svg>`;
  };

  /* machine drawing */
  const tcol = (T, lo, hi) => { const u = Math.min(1, Math.max(0, (T - lo) / Math.max(1, hi - lo))), r = Math.round(60 + 195 * u), b = Math.round(220 - 190 * u); return `rgb(${r},${Math.round(130 - 60 * Math.abs(u - 0.5))},${b})`; };
  A.drawMachine = function (m) {
    const W0 = 800, H0 = 330, cy = 170, ex = 2.4;
    const barrelL = m.screwD * m.LD, nozL = m.nozL, sprL = m.sprueL, mouldW = 90;
    const tot = barrelL + nozL + sprL + mouldW * 1.6 + 60, sc = (W0 - 150) / tot;
    const x0 = 40, bx = x0, bw = barrelL * sc, bh = Math.max(34, m.screwD * sc * ex), by = cy - bh / 2;
    const zs = m.zones, zlo = Math.min(...zs) - 10, zhi = Math.max(...zs) + 10;
    let s = DEFS + `<rect width="${W0}" height="${H0}" fill="#fff"/>`;
    // barrel zones (feed end at left)
    const zw = bw / zs.length; zs.forEach((T, i) => (s += `<rect x="${bx + i * zw}" y="${by}" width="${zw}" height="${bh}" fill="${tcol(T, zlo, zhi)}" fill-opacity=".35" stroke="${INK}"/><text x="${bx + i * zw + zw / 2}" y="${by + bh + 15}" text-anchor="middle" font-size="12" font-family="Times New Roman,serif" fill="${INK}">${f0(T)}°C</text><text x="${bx + i * zw + zw / 2}" y="${by + bh + 28}" text-anchor="middle" font-size="10" font-family="Times New Roman,serif" fill="#777">${["feed", "zone 1", "zone 2", "zone 3"][i] || "zone " + i}</text>`));
    // screw or plunger
    if (m.plunger) {
      s += `<rect x="${bx + 6}" y="${cy - bh * 0.32}" width="${bw * 0.7}" height="${bh * 0.64}" fill="#bbb" stroke="${INK}"/><text x="${bx + 14}" y="${cy + 4}" font-size="12" fill="${INK}" font-family="Times New Roman,serif">plunger (ram) Ø ${f0(m.screwD, 1)}</text><polygon points="${bx + bw * 0.7 + 6},${cy - bh * 0.32} ${bx + bw * 0.9},${cy - bh * 0.12} ${bx + bw * 0.9},${cy + bh * 0.12} ${bx + bw * 0.7 + 6},${cy + bh * 0.32}" fill="#999" stroke="${INK}"/><text x="${bx + bw * 0.8}" y="${cy - bh * 0.42}" font-size="11" fill="#555" font-family="Times New Roman,serif" text-anchor="middle">torpedo</text>`;
    } else {
      const fe = m.feedPct / 100, cm = m.compPct / 100, rootF = 0.42, rootM = rootF + (1 - rootF) * (1 - 1 / m.comp) * 0.0 + (1 - rootF) * 0.35 * (m.comp / 3);
      const rF = bh * 0.5 * rootF * 1.0, rM = bh * 0.5 * Math.min(0.8, rootF + 0.3 * (m.comp - 1) / 2);
      const xs = [bx + 6, bx + 6 + (bw - 12) * fe, bx + 6 + (bw - 12) * (fe + cm), bx + bw - 6];
      s += `<polygon points="${xs[0]},${cy - rF} ${xs[1]},${cy - rF} ${xs[2]},${cy - rM} ${xs[3]},${cy - rM} ${xs[3]},${cy + rM} ${xs[2]},${cy + rM} ${xs[1]},${cy + rF} ${xs[0]},${cy + rF}" fill="#c9c9c9" stroke="${INK}"/>`;
      const nF = Math.max(8, Math.floor(bw / 9)); let flights = ""; for (let i = 0; i < nF; i++) { const x = xs[0] + ((xs[3] - xs[0]) * i) / nF, root = x < xs[1] ? rF : x < xs[2] ? rF + ((rM - rF) * (x - xs[1])) / (xs[2] - xs[1]) : rM; flights += `<line x1="${x}" y1="${cy - root}" x2="${x + 6}" y2="${by + 3}" stroke="${INK}" stroke-width=".8"/><line x1="${x}" y1="${cy + root}" x2="${x + 6}" y2="${by + bh - 3}" stroke="${INK}" stroke-width=".8"/>`; } s += flights;
      const secy = by - 12; [["feed", xs[0], xs[1]], ["compression", xs[1], xs[2]], ["metering", xs[2], xs[3]]].forEach(([n, a, b]) => (s += `<line x1="${a}" y1="${secy}" x2="${b}" y2="${secy}" stroke="#888"/><text x="${(a + b) / 2}" y="${secy - 3}" font-size="11" text-anchor="middle" fill="#555" font-family="Times New Roman,serif">${n}</text>`));
    }
    // hopper
    const hw = Math.max(40, m.hopperD * sc * 1.1);
    s += `<polygon points="${bx + 8},${by - 52} ${bx + 8 + hw},${by - 52} ${bx + 8 + hw * 0.62},${by} ${bx + 8 + hw * 0.38},${by}" fill="#e9e4da" stroke="${INK}"/><text x="${bx + 8 + hw / 2}" y="${by - 32}" text-anchor="middle" font-size="12" font-family="Times New Roman,serif" fill="${INK}">hopper</text>` + dim(bx + 8 + hw * 0.38, by - 8, bx + 8 + hw * 0.62, by - 8, "", 0, false) + `<text x="${bx + 8 + hw + 6}" y="${by - 40}" font-size="12" font-style="italic" fill="${DIM}" font-family="Times New Roman,serif">throat Ø ${f0(m.hopperD)} mm</text>`;
    // nozzle, sprue, mould
    const nx = bx + bw, nw = Math.max(14, nozL * sc), nh = Math.max(6, m.nozD * sc * ex);
    s += `<polygon points="${nx},${cy - bh * 0.35} ${nx + nw},${cy - nh / 2} ${nx + nw},${cy + nh / 2} ${nx},${cy + bh * 0.35}" fill="#d8d3c8" stroke="${INK}"/>`;
    const mx = nx + nw + 4, mh = 150, mwid = mouldW * sc * 1.2 + 70, sprW = Math.max(14, sprL * sc);
    s += `<rect x="${mx}" y="${cy - mh / 2}" width="${mwid}" height="${mh}" fill="#ece8df" stroke="${INK}" stroke-width="1.4"/><line x1="${mx + sprW + 8}" y1="${cy - mh / 2}" x2="${mx + sprW + 8}" y2="${cy + mh / 2}" stroke="#999" stroke-dasharray="4 3"/>`;
    const rw = Math.max(12, m.runL * sc), rh = Math.max(4, m.runD * sc * ex);
    s += `<rect x="${mx}" y="${cy - Math.max(3, m.sprueD * sc * ex) / 2}" width="${sprW}" height="${Math.max(3, m.sprueD * sc * ex)}" fill="#e7c9cd" stroke="${ACC}"/><rect x="${mx + sprW}" y="${cy - rh / 2}" width="${rw}" height="${rh}" fill="#e7c9cd" stroke="${ACC}"/><rect x="${mx + sprW + rw + 2}" y="${cy - 28}" width="${Math.max(20, mwid - sprW - rw - 10)}" height="56" fill="#d9a8ae" stroke="${ACC}"/><text x="${mx + sprW + rw + 8}" y="${cy + 4}" font-size="12" fill="#fff" font-family="Times New Roman,serif">cavity</text>`;
    // clamp
    s += `<rect x="${mx + mwid + 6}" y="${cy - 80}" width="14" height="160" fill="#bdbdbd" stroke="${INK}"/><rect x="${mx + mwid + 20}" y="${cy - 30}" width="46" height="60" fill="#d6d6d6" stroke="${INK}"/><text x="${mx + mwid + 14}" y="${cy + 100}" text-anchor="middle" font-size="12" font-family="Times New Roman,serif" fill="${INK}">${m.clampName} clamp ${f0(m.ton)} t</text>`;
    // dimensions
    s += dim(bx, by + bh + 36, bx + bw, by + bh + 36, `barrel length ${f0(barrelL)} mm  =  L/D ${f0(m.LD, 1)}`, 12, false);
    s += dim(bx - 14, by, bx - 14, by + bh, "", 0, true) + `<text x="${bx}" y="56" font-size="12" font-style="italic" fill="${DIM}" font-family="Times New Roman,serif">${m.plunger ? "plunger" : "screw"} Ø ${f0(m.screwD, 1)} mm (drawn ×${ex})</text>`;
    s += `<text x="${nx + nw / 2}" y="${cy - bh * 0.35 - 12}" text-anchor="middle" font-size="12" font-style="italic" fill="${DIM}" font-family="Times New Roman,serif">nozzle Ø ${f0(m.nozD, 1)} × ${f0(m.nozL)}</text><text x="${mx + sprW / 2}" y="${cy + mh / 2 + 14}" text-anchor="middle" font-size="11" fill="${ACC}" font-family="Times New Roman,serif">sprue Ø ${f0(m.sprueD, 1)}×${f0(m.sprueL)}</text><text x="${mx + sprW + rw / 2}" y="${cy + mh / 2 + 28}" text-anchor="middle" font-size="11" fill="${ACC}" font-family="Times New Roman,serif">${m.hot ? "hot " : ""}runner Ø ${f0(m.runD, 1)}×${f0(m.runL)}</text>`;
    s += `<text x="12" y="20" font-size="13" font-weight="bold" fill="${INK}" font-family="Times New Roman,serif">${esc(m.title)}</text><text x="12" y="36" font-size="12" fill="#555" font-family="Times New Roman,serif">shot volume ${f0(m.shotVol, 0)} cm³ (stroke ${f0(m.stroke)} mm), max injection rate ${f0(m.qmax, 0)} cm³/s</text>`;
    return `<svg viewBox="0 0 ${W0} ${H0}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Machine with dimensions">${s}</svg>`;
  };

  /* ---------------- flow path: nozzle, sprue, runner, gate (Hagen-Poiseuille / slit, Cross viscosity) ---------------- */
  A.flowPath = function (E, Q, Tin, g) {
    const rho = E.rm * 1000, cp = E.cp, segs = []; let T = Tin;
    const tube = (name, D, L) => { const d = D * 1e-3, l = L * 1e-3, ga = (32 * Q) / (Math.PI * d ** 3); let eta = 100; for (let i = 0; i < 6; i++) eta = IM.crossEta(E.rheo, T, Math.max(1, ga * 0.78)); const dP = (128 * eta * Q * l) / (Math.PI * d ** 4), v = (4 * Q) / (Math.PI * d * d); const dT = Math.min(40, dP / (rho * cp)); segs.push({ name, T, gam: ga, eta, dP, v, dim: `Ø${D} × ${L} mm` }); T += dT; };
    tube("Nozzle", g.nozD, g.nozL); tube("Sprue", g.sprueD, g.sprueL); tube("Runner", g.runD, g.runL);
    const W = g.gateW * 1e-3, h = g.thick * g.gateTf * 1e-3, l = 5e-3, ga = (6 * Q) / (W * h * h); let eta = 100; eta = IM.crossEta(E.rheo, T, Math.max(1, ga * 0.8)); const dP = (12 * eta * Q * l) / (W * h ** 3); segs.push({ name: "Gate", T, gam: ga, eta, dP, v: Q / (W * h), dim: `${g.gateW} × ${f0(g.thick * g.gateTf, 2)} × 5 mm` });
    return segs;
  };

  /* ---------------- cooling channels -> mean mould wall temperature (estimate) ---------------- */
  A.coolEst = function (c) {
    const d = c.dCh * 1e-3, area = Math.PI * d * d / 4, v = (c.flow / 60000) / area, nu = 0.9e-6, Re = (v * d) / nu, Pr = 6, kw = 0.6;
    const Nu = Re > 4000 ? 0.023 * Re ** 0.8 * Pr ** 0.4 : Re > 2300 ? 0.023 * 4000 ** 0.8 * Pr ** 0.4 * ((Re - 2300) / 1700) : 4.36, h = (Nu * kw) / d;
    const q = (c.rho * c.cp * (c.thick / 2) * 1e-3 * (c.Tmelt - c.Tej)) / c.tcycle, R = (c.depth * 1e-3) / c.ks + (c.pitch * 1e-3) / (Math.PI * d * h);
    return { Re, h, q, Tw: c.Tcool + q * R, turbulent: Re > 4000, v };
  };
})();
