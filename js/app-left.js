/* MouldLab - setup panel (Material, Machine & process, Mould & geometry, Data). */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});
  const A = (IM.app = { S: IM.defaultState(), res: null, saved: [], leftTab: "mat", rightTab: "sum", userModels: {} });
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  A.$ = $; A.esc = esc;
  const f1 = (v, d) => (v == null || !isFinite(v) ? "-" : (+v).toFixed(d == null ? 1 : d));
  A.f1 = f1;
  const getP = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
  const setP = (o, p, v) => { const ks = p.split("."); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };
  A.getP = getP; A.setP = setP;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  A.clone = clone;
  const defaultFor = (p) => {
    if (p.startsWith("machine.")) { const m = IM.machines.find((q) => q.id === A.S.machineId); return m ? m[p.slice(8)] : undefined; }
    if (p.startsWith("geo.dims.")) return IM.shapes[A.S.geo.shape].dims[p.slice(9)];
    if (p.startsWith("geo.gate.") && p !== "geo.gate.type") { const t = IM.gateTypes[A.S.geo.gate.type]; return t ? t.d[p.slice(9)] : undefined; }
    return getP(IM.defaultState(), p);
  };

  /* ---- field helper ---- */
  A.fld = function (label, path, o) {
    o = o || {};
    const v = getP(A.S, path);
    return `<div class="f"><span>${label}</span><input type="number" data-p="${path}" value="${v == null ? "" : +(+v).toPrecision(6)}" step="${o.step || "any"}"${o.min != null ? ` min="${o.min}"` : ""}${o.max != null ? ` max="${o.max}"` : ""} aria-label="${esc(label)}"><button class="small" data-reset="${path}" title="Reset to default" aria-label="Reset ${esc(label)}">↺</button></div>`;
  };
  A.touch = function (immediate) { clearTimeout(A._t); A._t = setTimeout(A.run, immediate ? 0 : 160); };

  document.addEventListener("input", (e) => {
    const t = e.target; if (!t.matches || !t.matches("input[data-p]")) return;
    const v = parseFloat(t.value); if (!isFinite(v)) return;
    setP(A.S, t.dataset.p, v); A.touch();
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest ? e.target.closest("button[data-reset]") : null;
    if (b) { const p = b.dataset.reset, d = defaultFor(p); if (d !== undefined) { setP(A.S, p, d); const i = $(`input[data-p="${p}"]`); if (i) i.value = +(+d).toPrecision(6); A.touch(true); } }
  });

  /* ---------------- Material tab ---------------- */
  const groupOf = (m) => (m.role === "powder" ? "Ceramic and metal powders" : m.role === "binder" ? "Binders and waxes" : m.role === "compatibilizer" ? "Compatibilisers" : m.cls === "filler" ? "Fillers and fibres" : m.cls === "thermoset" ? "Thermosets" : m.cls === "rubber" ? "Rubbers (incl. LSR)" : m.id.startsWith("u_") ? "Your uploaded materials" : "Thermoplastics");
  const GROUPS = ["Thermoplastics", "Thermosets", "Rubbers (incl. LSR)", "Fillers and fibres", "Compatibilisers", "Ceramic and metal powders", "Binders and waxes", "Your uploaded materials"];
  function matOptions(sel, only) {
    return GROUPS.filter((g) => !only || only.includes(g)).map((g) => { const ms = IM.materials.filter((m) => groupOf(m) === g); return ms.length ? `<optgroup label="${g}">${ms.map((m) => `<option value="${m.id}"${m.id === sel ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</optgroup>` : ""; }).join("");
  }
  function compRows() {
    const tot = A.S.comps.reduce((s, c) => s + (+c.g || 0), 0);
    return A.S.comps.map((c, i) => `<tr><td><select data-comp="${i}" data-k="id" aria-label="Component ${i + 1} material">${matOptions(c.id)}</select></td>
      <td style="width:80px"><input type="number" min="0" step="any" data-comp="${i}" data-k="g" value="${c.g}" aria-label="Mass in grams"></td>
      <td class="mono" id="wt${i}" style="width:64px">${f1(tot ? (c.g / tot) * 100 : 0, 1)}</td>
      <td style="width:34px"><button class="small danger" data-delc="${i}" aria-label="Remove component">✕</button></td></tr>`).join("");
  }
  A.matOptions = matOptions; A.GROUPS = GROUPS; A.groupOf = groupOf; A.compRows = compRows;
  function volPct() {
    const items = (A.res && A.res.bm && A.res.bm.items) || []; return items;
  }
  A.updTot = function () {
    const tot = A.S.comps.reduce((s, c) => s + (+c.g || 0), 0);
    A.S.comps.forEach((c, i) => { const e = $("#wt" + i); if (e) e.textContent = f1(tot ? (c.g / tot) * 100 : 0, 1); });
    const e = $("#totG"); if (e) e.textContent = `Total ${f1(tot, 2)} g`;
  };
  document.addEventListener("change", (e) => {
    const t = e.target; if (!t.dataset) return;
    if (t.dataset.comp !== undefined) { const c = A.S.comps[+t.dataset.comp]; if (t.dataset.k === "id") c.id = t.value; else c.g = Math.max(0, parseFloat(t.value) || 0); A.updTot(); A.touch(true); }
  });
  document.addEventListener("input", (e) => {
    const t = e.target; if (t.dataset && t.dataset.comp !== undefined && t.dataset.k === "g") { A.S.comps[+t.dataset.comp].g = Math.max(0, parseFloat(t.value) || 0); A.updTot(); A.touch(); }
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest ? e.target.closest("button[data-delc]") : null;
    if (b && A.S.comps.length > 1) { A.S.comps.splice(+b.dataset.delc, 1); A.renderMat(); A.touch(true); }
  });
  const LV = { ok: ["ok", "Feasible"], usable: ["warn", "Usable, not ideal"], compat: ["warn", "Needs compatibiliser"], poor: ["fail", "Poor"], infeasible: ["fail", "Not practical"] };
  const THL = { miscible: "miscible", partial: "partially miscible", immiscible: "immiscible" };
  const refLinks = (ids) => (ids || []).map((id) => { const r = IM.refs[id]; if (!r) return ""; return r.doi ? `<a href="https://doi.org/${r.doi}" target="_blank" rel="noopener" title="${esc(r.t)}">${esc(r.t.split(",")[0])}</a>` : `<span title="${esc(r.t)}">${esc(r.t.split(",")[0])}</span>`; }).join("; ");
  A.refLinks = refLinks;
  A.fillMatCards = function () {
    const res = A.res, bc = $("#blendCard"), ec = $("#effCard"); if (!ec) return;
    const bm = res && res.bm;
    if (!bm || !bm.ok) { if (bc) bc.innerHTML = `<h3>Blend check</h3><p class="note warn">${esc((res && res.error) || (bm && bm.notes.join(" ")) || "Add a polymer component.")}</p>`; ec.innerHTML = `<h3>Effective material</h3>`; return; }
    const v = bm.verdict, L = LV[v.level] || ["warn", v.level];
    let h = `<h3>Blend check: miscibility and practical feasibility</h3><div class="row"><span class="pill ${L[0]}">${L[1]}</span><span class="note">${esc(v.explain || "")}</span></div>`;
    if (bm.items.length > 1) h += `<div class="scroll"><table><thead><tr><th>Component</th><th>g</th><th>wt %</th><th>vol %</th></tr></thead><tbody>${bm.items.map((x) => `<tr><td>${esc(x.m.name)}</td><td class="mono">${f1(x.g, 2)}</td><td class="mono">${f1(x.w * 100)}</td><td class="mono">${f1(x.phi * 100)}</td></tr>`).join("")}</tbody></table></div>`;
    if (v.pairs && v.pairs.length) h += `<h4>Polymer pairs</h4><div class="scroll"><table><thead><tr><th>Pair</th><th>Thermodynamic (physics)</th><th>Practical in moulding</th></tr></thead><tbody>${v.pairs.map((p) => `<tr><td>${esc(p.a)} / ${esc(p.b)}<br><span class="note mono">δ gap ${f1(p.dd, 1)} MPa^0.5, χ ${p.chi.toFixed(3)} vs χc ${p.chic.toFixed(3)}</span></td><td>${THL[p.th] || p.th}</td><td><span class="pill ${(LV[p.pr] || ["warn"])[0]}">${(LV[p.pr] || [0, p.pr])[1]}</span><div class="note">${esc(p.note)}</div><div class="note">Source: ${refLinks(p.refs)}</div></td></tr>`).join("")}</tbody></table></div><p class="note">Physics: Flory–Huggins χ from Hildebrand solubility-parameter differences compared with the critical χc for the chain lengths; where a literature pair is known, that verdict is used instead. Practical verdict adds processing-window overlap, degradation conflicts, viscosity ratio and compatibiliser content.</p>`;
    if (v.reasons && v.reasons.length) h += `<ul class="note">${v.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`;
    if (v.advice && v.advice.length) h += `<p class="note"><b>Advice:</b> ${v.advice.map(esc).join(" ")}</p>`;
    if (bc) bc.innerHTML = h;
    const E = res.E;
    ec.innerHTML = `<h3>Effective material</h3><div class="grid2">
      <div class="kpi"><small>Class</small><b style="font-size:1rem">${esc(E.cls)}</b></div>
      <div class="kpi"><small>Melt window</small><b>${f1(E.Tp[0], 0)}–${f1(E.Tp[1], 0)} °C</b></div>
      <div class="kpi"><small>Mould window</small><b>${f1(E.Tmo[0], 0)}–${f1(E.Tmo[1], 0)} °C</b></div>
      <div class="kpi"><small>Eject / no-flow</small><b>${f1(E.Tej, 0)} / ${f1(E.Tnf, 0)} °C</b></div>
      <div class="kpi"><small>Degradation limit</small><b>${f1(E.Tdeg, 0)} °C</b></div>
      <div class="kpi"><small>Drying</small><b style="font-size:1rem">${E.dry ? E.dry.T + " °C / " + E.dry.h + " h" : "none"}</b></div></div>
      ${E.medical ? `<p class="note">Medical-class grade: the tool does not assess biocompatibility, sterilisation or regulatory status (ISO 10993 / ASTM F648 apply).</p>` : ""}
      ${E.feedstock ? `<p class="note warn">Powder feedstock viscosity comes from mixing rules (binder log-mix and Krieger–Dougherty) and is usually underestimated, so pressures can be too low. Measure your feedstock with a capillary rheometer and use the viscosity fit in the Data tab.</p>` : ""}
      ${E.notes.length ? `<ul class="note">${E.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      <p class="note">Data confidence: ${esc(bm.items.map((x) => x.m.conf).filter((v2, i, a) => a.indexOf(v2) === i).join(", "))}. Values are family-typical from the cited handbooks; replace them with your own measurements in the Data tab.</p>`;
  };

  /* ---------------- Machine & process tab ---------------- */
  A.fillInfo = function () { const r = A.res, e = $("#fillInfo"); if (e && r && r.Q && r.vol) e.textContent = `Flow rate ${(r.Q * 1e6).toFixed(1)} cm³/s, fill time ${r.tFill.toFixed(2)} s; shot ${(r.vol.shot * 1e6).toFixed(1)} cm³ (${r.vol.shotPct.toFixed(0)} % of barrel capacity).`; };

  /* ---------------- Mould tab ---------------- */
  const DL = { L: "Length L, mm", W: "Width W, mm", Wend: "Grip width, mm", Wn: "Neck width, mm", Lpar: "Parallel length, mm", R: "Fillet radius, mm", h: "Thickness, mm", d: "Hole diameter, mm", xh: "Hole position x, mm", OD: "Outer diameter, mm", ID: "Inner diameter, mm", V: "Volume, mm³", A: "Projected area, mm²" };
  A.drawPlan = function () {
    const cv = $("#planCv"); if (!cv) return;
    const res = A.res, c = cv.getContext("2d"), w = cv.clientWidth || 380, h = 170, dpr = window.devicePixelRatio || 1;
    cv.width = w * dpr; cv.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    if (!res || !res.G) return;
    const G = res.G, L = G.L * 1e3, S = A.S, g = S.geo;
    const Wmax = Math.max(...G.Ws) * 1e3, rLen = Math.min(Math.max(g.runner.L, 12), 80) + 10;
    const sc = Math.min((w - 40) / L, (h - 30) / (Wmax + rLen)), ox = (w - L * sc) / 2, oy = 14;
    const st = getComputedStyle(document.documentElement), ink = st.getPropertyValue("--ink").trim() || "#222", acc = st.getPropertyValue("--accent").trim() || "#0b6e8a";
    c.fillStyle = acc; c.globalAlpha = 0.25; c.strokeStyle = acc; c.lineWidth = 1.5;
    c.beginPath(); for (let i = 0; i < G.xs.length; i++) { const x = ox + G.xs[i] * 1e3 * sc, y = oy + (Wmax / 2 - G.Ws[i] * 5e2) * sc; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    for (let i = G.xs.length - 1; i >= 0; i--) c.lineTo(ox + G.xs[i] * 1e3 * sc, oy + (Wmax / 2 + G.Ws[i] * 5e2) * sc); c.closePath(); c.fill(); c.globalAlpha = 1; c.stroke();
    c.fillStyle = ink; c.strokeStyle = ink; c.font = "14px 'Times New Roman',Times,serif"; c.textAlign = "center";
    g.gatePos.forEach((p) => { const x = ox + (p / 100) * L * sc, y = oy + (Wmax / 2 + (G.Ws[Math.round(p / 100 * G.nx)] || 0) * 5e2) * sc; c.fillRect(x - 2, y - 1, 4, 5); c.lineWidth = Math.max(2, g.runner.D * sc * 0.6); c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x, y + 4 + rLen * sc * 0.6); c.stroke(); c.lineWidth = 1; });
    c.fillText(`L = ${L.toFixed(0)} mm, thickness ${(G.h * 1e3).toFixed(1)} mm, ${g.nCav} cavity`, w / 2, h - 3);
  };

  /* ---------------- Data tab (optional uploads) ---------------- */
  const copy = async (txt, btn) => {
    try { await navigator.clipboard.writeText(txt); } catch (e) { const t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e2) { /* ignore */ } t.remove(); }
    if (btn) { const o = btn.textContent; btn.textContent = "Copied"; setTimeout(() => (btn.textContent = o), 1200); }
  };
  A.copy = copy;
  const readInto = (fileEl, taEl) => { fileEl.onchange = async () => { const f = fileEl.files[0]; if (f) taEl.value = await f.text(); }; };
  A._renderDataFull = function () {
    $("#leftBody").innerHTML = `
    <div class="card"><h3>Optional: your own data</h3><p class="note">Everything here is optional. The built-in database works without any upload. Files are read in your browser only and are not sent anywhere. Excel users: save the sheet as CSV first.</p></div>
    <div class="card"><h3>1. Add your own material (polymer, thermoset, rubber)</h3>
      <div class="row"><button class="small" id="tplCopy">Copy CSV template</button><input type="file" id="matFile" accept=".csv,.txt"></div>
      <textarea id="matTa" placeholder="Paste CSV here: header row from the template, then one row per material" aria-label="Material CSV"></textarea>
      <div class="row"><button class="primary small" id="matAdd">Add materials</button></div><div id="matMsg" class="note"></div>
      <p class="note">Ceramic and metal feedstocks use the built-in powders and binders; to refine their sintering data contact your own supplier values via the same template (family, density, windows).</p></div>
    <div class="card"><h3>2. Fit viscosity from measurements</h3>
      <p class="note">CSV columns: <span class="mono">T,gamma,eta</span> (°C, 1/s, Pa·s), at least 5 rows over 2+ temperatures. Fits Cross model with Arrhenius temperature shift.</p>
      <div class="row"><input type="file" id="visFile" accept=".csv,.txt"></div><textarea id="visTa" placeholder="T,gamma,eta&#10;200,100,520&#10;200,1000,130&#10;230,100,310&#10;..." aria-label="Viscosity CSV"></textarea>
      <div class="row"><button class="primary small" id="visFit">Fit</button><button class="small hide" id="visUse">Use for the first component</button></div><div id="visMsg" class="note"></div><canvas id="visCv" height="230" class="hide"></canvas></div>
    <div class="card"><h3>3. Train and test a property model (Gaussian process)</h3>
      <p class="note">CSV of your moulding experiments: input columns (for example melt temperature, mould temperature, pack pressure) and one output column (for example shrinkage, tensile strength). Needs 8+ rows; the tool splits train/test and reports test R² and RMSE. It warns when you ask for a prediction outside the training range.</p>
      <div class="row"><input type="file" id="gpFile" accept=".csv,.txt"></div><textarea id="gpTa" placeholder="Tmelt,Tmold,pack,shrink&#10;220,40,50,1.4&#10;..." aria-label="Training CSV"></textarea>
      <div class="row"><button class="small" id="gpLoad">Read columns</button></div><div id="gpCols"></div><div id="gpOut"></div></div>`;
    $("#tplCopy").onclick = (e) => copy(IM.materialTemplate, e.target);
    readInto($("#matFile"), $("#matTa")); readInto($("#visFile"), $("#visTa")); readInto($("#gpFile"), $("#gpTa"));
    $("#matAdd").onclick = () => {
      const msg = $("#matMsg");
      try { const d = IM.parseCSV($("#matTa").value); const added = []; let lastId = null; d.rows.forEach((r) => { const m = IM.materialFromRow(r); lastId = m.id; const i = IM.materials.findIndex((q) => q.id === m.id); if (i >= 0) IM.materials[i] = m; else IM.materials.push(m); added.push(m.name); }); if (lastId) { A.S.comps = [{ id: lastId, g: 100 }]; if (A.S.ui) { A.S.ui.mclass = "polymer"; A.S.ui.kind = "pristine"; } try { IM.autoProcess2(A.S); } catch (e2) { /* keep */ } A.touch(true); }
        msg.textContent = `Added ${added.length}: ${added.join(", ")}. The last one is now selected as your material (step 1) and the process was set from it.`; }
      catch (e) { msg.innerHTML = `<span class="note warn">${esc(e.message)}</span>`; }
    };
    let fit = null;
    $("#visFit").onclick = () => {
      const msg = $("#visMsg"), cv = $("#visCv");
      try {
        const d = IM.parseCSV($("#visTa").value); fit = IM.fitViscosity(d.rows); cv.classList.remove("hide");
        msg.innerHTML = `η0 = ${fit.rheo.eta0.toExponential(2)} Pa·s at ${fit.rheo.Tref} °C, Ea = ${fit.rheo.Ea.toFixed(1)} kJ/mol, n = ${fit.rheo.n.toFixed(3)}, τ* = ${fit.rheo.tau.toExponential(2)} Pa. R² (log) = ${fit.r2.toFixed(4)}, RMS log error ${fit.rmsLog.toFixed(3)}, ${fit.n} points.`;
        const Ts = [...new Set(fit.data.map((r) => r.T))].sort((a, b) => a - b).slice(0, 6), gs = []; for (let k = -1; k <= 5; k += 0.2) gs.push(Math.pow(10, k));
        const ser = []; Ts.forEach((T) => { ser.push({ x: gs, y: gs.map((g) => fit.model(T, g)), label: T + " °C" }); });
        IM.plotLines(cv, { series: ser, logy: true, xr: [0, 5], xlabel: "log10 shear rate (1/s)", ylabel: "viscosity Pa·s (log)", height: 230 });
        // data points drawn as markers
        const c = cv.getContext("2d"); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--ink");
        $("#visUse").classList.remove("hide");
      } catch (e) { msg.innerHTML = `<span class="note warn">${esc(e.message)}</span>`; }
    };
    $("#visUse").onclick = () => {
      if (!fit) return; const base = IM.byId(A.S.comps[0].id); const m = clone(base); m.id = "u_fit_" + base.id; m.name = base.name + " (your viscosity fit)"; m.rheo = fit.rheo; m.rheoConf = "user-fitted"; m.conf = "user-supplied rheology";
      m.Tpm = base.Tpm; const i = IM.materials.findIndex((q) => q.id === m.id); if (i >= 0) IM.materials[i] = m; else IM.materials.push(m); A.S.comps[0].id = m.id; $("#visMsg").textContent += " Applied to component 1."; A.touch(true);
    };
    $("#gpLoad").onclick = () => {
      const o = $("#gpCols");
      try {
        const d = IM.parseCSV($("#gpTa").value); A._gpData = d;
        o.innerHTML = `<div class="note">Inputs (tick) and output (choose):</div><div class="row">${d.head.map((h, i) => `<label><input type="checkbox" class="gpf" value="${esc(h)}"${i < d.head.length - 1 ? " checked" : ""}> ${esc(h)}</label>`).join("")}</div>
        <div class="row"><select id="gpT" aria-label="Output column">${d.head.map((h, i) => `<option${i === d.head.length - 1 ? " selected" : ""}>${esc(h)}</option>`).join("")}</select><button class="primary small" id="gpTrain">Train and test</button></div>`;
        $("#gpTrain").onclick = trainGP;
      } catch (e) { o.innerHTML = `<span class="note warn">${esc(e.message)}</span>`; }
    };
    function trainGP() {
      const out = $("#gpOut");
      try {
        const feats = [...document.querySelectorAll(".gpf")].filter((x) => x.checked).map((x) => x.value), tgt = $("#gpT").value;
        const feats2 = feats.filter((f) => f !== tgt); if (!feats2.length) throw new Error("Tick at least one input column other than the output.");
        const m = IM.trainGP(A._gpData, feats2, tgt, 7); A.userModels.gp = m;
        out.innerHTML = `<div class="grid2"><div class="kpi"><small>Test R²</small><b>${m.r2.toFixed(3)}</b></div><div class="kpi"><small>Test RMSE</small><b>${m.rmse.toPrecision(3)}</b></div><div class="kpi"><small>Train / test rows</small><b>${m.nTrain} / ${m.nTest}</b></div></div>
        <canvas id="gpCv" height="230"></canvas><h4>Predict</h4>${feats2.map((f, k) => `<div class="f"><span>${esc(f)}</span><input type="number" step="any" class="gpx" data-k="${k}" value="${((m.lo[k] + m.hi[k]) / 2).toPrecision(4)}"><span></span></div>`).join("")}<div class="row"><button class="small" id="gpPred">Predict ${esc(tgt)}</button></div><div id="gpRes" class="note"></div>`;
        const lim = [Math.min(...m.test.map((p) => Math.min(p.obs, p.pred))), Math.max(...m.test.map((p) => Math.max(p.obs, p.pred)))];
        IM.plotLines($("#gpCv"), { series: [{ x: lim, y: lim, label: "ideal", dash: [4, 3], w: 1 }, { x: m.test.slice().sort((a, b) => a.obs - b.obs).map((p) => p.obs), y: m.test.slice().sort((a, b) => a.obs - b.obs).map((p) => p.pred), label: "test points (sorted by measured)", w: 2 }], xlabel: "measured " + tgt, ylabel: "predicted", height: 230 });
        $("#gpPred").onclick = () => { const x = [...document.querySelectorAll(".gpx")].map((i) => parseFloat(i.value)); const p = m.predict(x); $("#gpRes").innerHTML = `${esc(tgt)} ≈ <b>${p.mu.toPrecision(4)}</b> ± ${(1.96 * p.sd).toPrecision(2)} (95 %).${p.extrapolating ? ' <span class="note warn">Outside the training range: treat as unreliable.</span>' : ""}`; };
      } catch (e) { out.innerHTML = `<span class="note warn">${esc(e.message)}</span>`; }
    }
  };
})();
