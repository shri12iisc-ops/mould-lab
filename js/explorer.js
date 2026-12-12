/* MouldLab - materials explorer: filter, scatter any two properties, viscosity curves, open in simulator. */
(function () {
  const IM = globalThis.IM, ML = (globalThis.ML = globalThis.ML || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PROPS = { rs: ["Density, g/cm3", false], E: ["Modulus, GPa", true], uts: ["Tensile strength, MPa", false], Tm: ["Melting point, C", false], Tg: ["Glass transition, C", false], sh: ["Shrinkage, %", false], k: ["Conductivity, W/m.K", false], cp: ["Specific heat, J/kg.K", false] };
  const CLS = { all: "All", thermoplastic: "Thermoplastics", thermoset: "Thermosets", rubber: "Rubbers", filler: "Fillers", ceramic: "Ceramic powders", metal: "Metal powders" };
  const st = { cls: "all", q: "", x: "uts", y: "E", T: 230, sel: null };
  const val = (m, k) => { const v = m[k]; if (Array.isArray(v)) return (v[0] + v[1]) / 2; return typeof v === "number" && isFinite(v) ? v : null; };
  const clsOf = (m) => (m.role === "powder" ? (m.cls === "metal" ? "metal" : "ceramic") : m.cls);
  const list = () => IM.materials.filter((m) => (st.cls === "all" || clsOf(m) === st.cls) && (!st.q || (m.name + " " + (m.fam || "")).toLowerCase().includes(st.q)));
  const COL = { thermoplastic: "#1f4e8c", thermoset: "#a23b2b", rubber: "#2f7d4a", filler: "#8a6d1a", ceramic: "#6a3d9a", metal: "#4a5560" };
  let dots = [];

  function scatter() {
    const cv = $("#xScatter"); if (!cv) return;
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth || 600, h = 340; cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + "px";
    const c = cv.getContext("2d"); c.scale(dpr, dpr); c.clearRect(0, 0, w, h);
    const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || "#333";
    const pts = list().map((m) => ({ m, x: val(m, st.x), y: val(m, st.y) })).filter((p) => p.x !== null && p.y !== null && (!PROPS[st.x][1] || p.x > 0) && (!PROPS[st.y][1] || p.y > 0));
    const M = { l: 66, r: 16, t: 14, b: 46 }; c.font = "14px 'Times New Roman',Times,serif"; dots = [];
    if (!pts.length) { c.fillStyle = css("--muted"); c.fillText("No materials with both properties in this selection.", M.l, h / 2); return; }
    const lg = (k, v) => (PROPS[k][1] ? Math.log10(v) : v), ext = (k, f) => { const a = pts.map((p) => lg(k, f(p))); let lo = Math.min(...a), hi = Math.max(...a); if (hi - lo < 1e-9) { lo -= 1; hi += 1; } const pd = (hi - lo) * 0.08; return [lo - pd, hi + pd]; };
    const xr = ext(st.x, (p) => p.x), yr = ext(st.y, (p) => p.y);
    const X = (v) => M.l + ((lg(st.x, v) - xr[0]) / (xr[1] - xr[0])) * (w - M.l - M.r), Y = (v) => h - M.b - ((lg(st.y, v) - yr[0]) / (yr[1] - yr[0])) * (h - M.t - M.b);
    c.strokeStyle = css("--line"); c.fillStyle = css("--muted"); c.lineWidth = 1;
    const tick = (k, r, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = r[0] + ((r[1] - r[0]) * i) / n; o.push([t, PROPS[k][1] ? Math.pow(10, t) : t]); } return o; };
    c.textAlign = "center"; tick(st.x, xr, 6).forEach(([t, v]) => { const x = M.l + ((t - xr[0]) / (xr[1] - xr[0])) * (w - M.l - M.r); c.beginPath(); c.moveTo(x, M.t); c.lineTo(x, h - M.b); c.stroke(); c.fillText(+v.toPrecision(3), x, h - M.b + 16); });
    c.textAlign = "right"; tick(st.y, yr, 5).forEach(([t, v]) => { const y = h - M.b - ((t - yr[0]) / (yr[1] - yr[0])) * (h - M.t - M.b); c.beginPath(); c.moveTo(M.l, y); c.lineTo(w - M.r, y); c.stroke(); c.fillText(+v.toPrecision(3), M.l - 6, y + 4); });
    c.fillStyle = css("--ink"); c.textAlign = "center"; c.fillText(PROPS[st.x][0] + (PROPS[st.x][1] ? " (log)" : ""), (M.l + w - M.r) / 2, h - 8);
    c.save(); c.translate(14, (M.t + h - M.b) / 2); c.rotate(-Math.PI / 2); c.fillText(PROPS[st.y][0] + (PROPS[st.y][1] ? " (log)" : ""), 0, 0); c.restore();
    pts.forEach((p) => { const x = X(p.x), y = Y(p.y); dots.push({ x, y, m: p.m }); c.beginPath(); c.arc(x, y, p.m.id === st.sel ? 8 : 5, 0, 7); c.fillStyle = COL[clsOf(p.m)] || "#555"; c.globalAlpha = 0.82; c.fill(); c.globalAlpha = 1; if (p.m.id === st.sel) { c.strokeStyle = css("--ink"); c.lineWidth = 2; c.stroke(); } });
  }
  function visc() {
    const cv = $("#xVisc"); if (!cv) return;
    const m = IM.byId(st.sel); if (!m || !m.rheo) { const c = cv.getContext("2d"); c.clearRect(0, 0, cv.width, cv.height); return; }
    const g = []; for (let i = 0; i <= 40; i++) g.push(Math.pow(10, i * 0.1));
    const Ts = [st.T - 30, st.T, st.T + 30];
    IM.plotLines(cv, { series: Ts.map((T) => ({ x: g.map(Math.log10), y: g.map((v) => IM.crossEta(m.rheo, T, v)), label: T + " C" })), logy: true, xlabel: "log10 shear rate, 1/s", ylabel: "viscosity, Pa.s", title: m.name, height: 290 });
  }
  function detail() {
    const m = IM.byId(st.sel), d = $("#xDetail"); if (!d) return;
    if (!m) { d.innerHTML = '<p class="note">Click a point or a row to see the material here.</p>'; return; }
    const r = (a, u) => (Array.isArray(a) ? a[0] + " to " + a[1] + u : typeof a === "number" ? a + u : "-");
    d.innerHTML = `<h3>${esc(m.name)}</h3><div class="dtl"><div><small>Class</small><b>${esc(CLS[clsOf(m)] || m.cls)}</b></div><div><small>Density</small><b>${r(m.rs, " g/cm3")}</b></div><div><small>Melting / Tg</small><b>${r(m.Tm, " C")} / ${r(m.Tg, " C")}</b></div><div><small>Processing melt</small><b>${r(m.Tp, " C")}</b></div><div><small>Mould</small><b>${r(m.Tmo, " C")}</b></div><div><small>Modulus</small><b>${r(m.E, " GPa")}</b></div><div><small>Strength</small><b>${r(m.uts, " MPa")}</b></div><div><small>Shrinkage</small><b>${r(m.sh, " %")}</b></div></div>
      <p class="note">Family-typical values (${esc(m.conf || "typical")}); override with your own measurements in the simulator.</p>
      ${m.role === "filler" ? '<p class="note">Fillers are added to a polymer in the composition step, not moulded alone.</p>' : '<button class="btn primary" id="xOpen">Open in simulator</button>'}`;
    const b = $("#xOpen"); if (b) b.onclick = () => { const A = IM.app; A.S = IM.defaultState(); A.S.comps = [{ id: m.id, g: 100 }]; IM.autoProcess2(A.S); A.S.ui = null; A.ensureUi && A.ensureUi(); A.leftTab = "mat"; location.hash = "#simulator"; setTimeout(() => { A.refreshLeft && A.refreshLeft(); A.touch && A.touch(true); }, 60); };
  }
  function table() {
    const L = list(); $("#xCount").textContent = L.length + " of " + IM.materials.length + " materials";
    $("#xRows").innerHTML = L.map((m) => `<tr data-id="${esc(m.id)}" tabindex="0"${m.id === st.sel ? ' class="sel"' : ""}><td>${esc(m.name)}</td><td>${esc(CLS[clsOf(m)])}</td><td class="mono">${val(m, "rs") ?? "-"}</td><td class="mono">${val(m, "E") !== null ? val(m, "E").toFixed(2) : "-"}</td><td class="mono">${val(m, "uts") !== null ? val(m, "uts").toFixed(0) : "-"}</td></tr>`).join("");
  }
  function all() { table(); scatter(); visc(); detail(); }
  ML.renderExplorer = function () {
    const root = $("#explorer"); if (!root || !IM.materials) return;
    if (ML.exploreClass) { st.cls = CLS[ML.exploreClass] ? ML.exploreClass : "all"; ML.exploreClass = null; }
    const opt = (sel) => Object.keys(PROPS).map((k) => `<option value="${k}"${k === sel ? " selected" : ""}>${PROPS[k][0]}</option>`).join("");
    root.innerHTML = `<div class="chips" id="xChips">${Object.keys(CLS).map((k) => `<button class="chip" aria-pressed="${k === st.cls}" data-c="${k}">${CLS[k]}</button>`).join("")}<input id="xQ" type="search" placeholder="Search materials" aria-label="Search materials" value="${esc(st.q)}"><span class="note" id="xCount"></span></div>
    <div class="g2"><div class="card"><h3>Property map</h3><div class="row"><label>X <select id="xX">${opt(st.x)}</select></label><label>Y <select id="xY">${opt(st.y)}</select></label></div><canvas id="xScatter" aria-label="Scatter plot of material properties"></canvas><p class="note">Each point is a material (mid-point of its range). Colours show the class. Click a point.</p></div>
    <div class="card" id="xDetail"></div></div>
    <div class="g2"><div class="card"><h3>Viscosity against shear rate</h3><div class="row"><label>Melt temperature <input id="xT" type="range" min="40" max="400" step="5" value="${st.T}"> <b id="xTv">${st.T} C</b></label></div><canvas id="xVisc" aria-label="Viscosity curves"></canvas><p class="note">Cross model with Arrhenius temperature shift; curves at T-30, T and T+30. Select a polymer.</p></div>
    <div class="card"><h3>All materials</h3><div class="scroll" style="max-height:360px"><table><thead><tr><th>Name</th><th>Class</th><th>Density</th><th>E, GPa</th><th>Strength, MPa</th></tr></thead><tbody id="xRows"></tbody></table></div></div></div>`;
    if (!st.sel) st.sel = (IM.materials.find((m) => m.id === "pp_homo") || IM.materials.find((m) => m.rheo) || {}).id;
    root.onclick = (e) => { const c = e.target.closest("[data-c]"); if (c) { st.cls = c.dataset.c; ML.renderExplorer(); return; } const r = e.target.closest("tr[data-id]"); if (r) { st.sel = r.dataset.id; all(); } };
    root.onkeydown = (e) => { if (e.key === "Enter") { const r = e.target.closest("tr[data-id]"); if (r) { st.sel = r.dataset.id; all(); } } };
    $("#xQ").oninput = (e) => { st.q = e.target.value.toLowerCase(); table(); scatter(); $("#xCount").textContent = list().length + " of " + IM.materials.length + " materials"; };
    $("#xX").onchange = (e) => { st.x = e.target.value; scatter(); }; $("#xY").onchange = (e) => { st.y = e.target.value; scatter(); };
    $("#xT").oninput = (e) => { st.T = +e.target.value; $("#xTv").textContent = st.T + " C"; visc(); };
    $("#xScatter").onclick = (e) => { const r = e.target.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bd = 144; dots.forEach((d) => { const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < bd) { bd = q; b = d; } }); if (b) { st.sel = b.m.id; all(); } };
    all();
  };
})();
