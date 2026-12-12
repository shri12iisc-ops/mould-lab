/* MouldLab - guided steps: 1 Material, 2 Machine, 3 Mould, 4 Data, 5 Process. */
(function () {
  const IM = globalThis.IM, A = IM.app, $ = A.$, esc = A.esc, clone = A.clone;
  const STEPS = ["mat", "mach", "mould", "data", "proc"];
  const NAMES = { mat: "1 Material", mach: "2 Machine", mould: "3 Mould", data: "4 Data", proc: "5 Process" };
  A.STEPS = STEPS; A.STEPNAMES = NAMES;
  const S = () => A.S;
  const seg = (key, opts, cur) => `<div class="tabs" style="border:0;gap:6px">${opts.map(([v, n]) => `<button data-ui="${key}" data-val="${v}" aria-pressed="${v === cur}" class="${v === cur ? "primary" : ""}">${n}</button>`).join("")}</div>`;
  const nav = (k) => { const i = STEPS.indexOf(k), pv = STEPS[i - 1], nx = STEPS[i + 1]; return `<div class="row" style="justify-content:space-between">${pv ? `<button class="small" data-go="${pv}">← Back: ${NAMES[pv]}</button>` : "<span></span>"}${nx ? `<button class="primary small" data-go="${nx}">Next: ${NAMES[nx]} →</button>` : `<button class="primary small" data-go="results">See results →</button>`}</div>`; };
  const ensureUi = () => {
    const s = S(); if (s.ui) return;
    const feed = s.comps.some((c) => (IM.byId(c.id) || {}).role === "powder");
    s.ui = { mclass: "polymer", kind: s.comps.length > 1 ? "comp" : "pristine", powder: "p316l", loading: 60, binder: "pp", mould: "standard", modify: false, haveData: false };
    if (feed) { const pw = IM.byId(s.comps.find((c) => IM.byId(c.id).role === "powder").id); s.ui.mclass = pw.cls; s.ui.powder = pw.id; }
  };
  A.ensureUi = ensureUi;
  const autoSet = () => { try { IM.autoProcess2(S()); } catch (e) { /* keep process */ } };
  function buildFeedstock() {
    const u = S().ui, vol = u.loading / 100, rest = 1 - vol;
    const parts = [[u.powder, vol], ["pw", rest * 0.69], [u.binder, rest * 0.3], ["sa", rest * 0.01]];
    S().comps = parts.map(([id, v]) => ({ id, g: +(v * 100 * IM.byId(id).rs).toFixed(3) }));
  }
  A.buildFeedstock = buildFeedstock;

  /* ---- generic click handlers ---- */
  document.addEventListener("click", (e) => {
    const go = e.target.closest ? e.target.closest("[data-go]") : null;
    if (go) { const k = go.dataset.go; if (k === "results") { A.rightTab = "sum"; A.refreshRightTabs(); A.renderRight(); const r = $("#right"); if (r) r.scrollIntoView({ behavior: "smooth" }); } else { A.leftTab = k; A.refreshLeft(); window.scrollTo({ top: 0 }); } return; }
    const b = e.target.closest ? e.target.closest("[data-ui]") : null; if (!b) return;
    const u = S().ui, k = b.dataset.ui, v = b.dataset.val;
    if (k === "mclass") {
      u.mclass = v;
      if (v === "polymer") { u.kind = "pristine"; S().comps = [{ id: "pp", g: 100 }]; }
      else { u.powder = v === "metal" ? "p316l" : "pal2o3"; u.loading = v === "metal" ? 60 : 50; u.binder = "pp"; buildFeedstock(); }
      autoSet(); A.renderMat(); A.touch(true);
    } else if (k === "kind") {
      u.kind = v; const c = S().comps;
      if (v === "pristine") { S().comps = [{ id: c[0].id, g: 100 }]; }
      else if (c.length < 2) { c.push({ id: c[0].id === "pp" ? "hdpe" : "pp", g: 30 }); }
      autoSet(); A.renderMat(); A.touch(true);
    } else if (k === "unit") { S().machine.unit = v; A.renderMach(); A.touch(true); }
    else if (k === "mould") {
      u.mould = v; if (v === "standard") { const sh = IM.shapes[S().geo.shape]; if (!["iso1a", "astm1", "bar", "plaque"].includes(S().geo.shape)) { S().geo = clone(IM.defaultState().geo); } u.modify = false; } else u.modify = true;
      A.renderMould(); A.touch(true);
    } else if (k === "modify") {
      u.modify = v === "yes"; if (!u.modify) { const sh = S().geo.shape; S().geo = clone(IM.defaultState().geo); S().geo.shape = sh; S().geo.dims = clone(IM.shapes[sh].dims); }
      A.renderMould(); A.touch(true);
    } else if (k === "haveData") { u.haveData = v === "yes"; A.renderData(); }
  });

  /* ---------------- 1. Material ---------------- */
  A.renderMat = function () {
    ensureUi(); const s = S(), u = s.ui, poly = u.mclass === "polymer";
    const polyGroups = A.GROUPS.filter((g) => g !== "Ceramic and metal powders");
    let body = "";
    if (poly) {
      body += `<div class="card"><h3>Polymer type</h3>${seg("kind", [["pristine", "Pristine polymer (single material)"], ["comp", "Composition (blend, filler, fibre)"]], u.kind)}`;
      if (u.kind === "pristine") {
        body += `<div class="row"><select id="pristSel" aria-label="Polymer grade">${A.matOptions(s.comps[0].id, ["Thermoplastics", "Thermosets", "Rubbers (incl. LSR)", "Your uploaded materials"])}</select></div><p class="note">One material, 100 %. Thermoplastics, medical grades, thermosets and rubbers are in the list. A composition table is not needed.</p></div>`;
      } else {
        body += `<div class="row"><select id="preset" aria-label="Recipe presets"><option value="">Recipe presets…</option>${IM.presets.filter((p) => p.parts).map((p) => `<option value="${IM.presets.indexOf(p)}">${esc(p.name)}</option>`).join("")}</select></div>
        <div class="scroll"><table><thead><tr><th>Component</th><th>amount (g or wt %)</th><th>wt %</th><th></th></tr></thead><tbody id="compBody">${rows(polyGroups)}</tbody></table></div>
        <div class="row"><button class="small" id="addComp">+ Add component</button><button class="small" id="norm100">Normalise to 100</button><span class="note" id="totG"></span></div>
        <p class="note">Choose 2, 3 or more components: polymers, fibres, fillers, compatibiliser. Type the amounts either in grams (for example 10 + 5 + 6) or directly as weight %; only the ratio matters.</p></div>`;
      }
    } else {
      const ceram = u.mclass === "ceramic";
      body += `<div class="card"><h3>${ceram ? "Ceramic" : "Metal"} powder injection feedstock</h3>
      <div class="row"><select id="powSel" aria-label="Powder">${IM.materials.filter((m) => m.role === "powder" && m.cls === u.mclass).map((m) => `<option value="${m.id}"${m.id === u.powder ? " selected" : ""}>${esc(m.name)}${m.group ? " (" + m.group + ")" : ""}</option>`).join("")}</select></div>
      <div class="row"><select id="binSel" aria-label="Binder system"><option value="pp"${u.binder === "pp" ? " selected" : ""}>Paraffin wax + polypropylene</option><option value="hdpe"${u.binder === "hdpe" ? " selected" : ""}>Paraffin wax + HDPE</option></select></div>
      ${A.fld("Powder loading, vol %", "ui.loading")}
      <p class="note">A powder cannot be moulded alone, so a binder (about 69 % wax, 30 % polymer, 1 % stearic acid) is added around it. Edit the full recipe below if you need another composition.</p>
      <details><summary>Edit the full composition</summary><div class="scroll"><table><tbody id="compBody">${rows(A.GROUPS)}</tbody></table></div><div class="row"><button class="small" id="addComp">+ Add component</button><span class="note" id="totG"></span></div></details></div>`;
    }
    if (u.kind === "comp" || !poly) body += `<div class="card" id="blendCard"><h3>Blend check</h3><p class="note">Running…</p></div>`;
    body += `<div class="card" id="effCard"><h3>Effective material</h3></div>` + `<div class="card">${nav("mat")}</div>`;
    $("#leftBody").innerHTML = `<div class="card"><h3>What are you moulding?</h3>${seg("mclass", [["polymer", "Polymer"], ["ceramic", "Ceramic"], ["metal", "Metal"]], u.mclass)}</div>` + body;
    A.updTot();
    const re = () => { A.renderMat(); A.touch(true); };
    const ps = $("#pristSel"); if (ps) ps.onchange = (e) => { s.comps = [{ id: e.target.value, g: 100 }]; autoSet(); A.touch(true); };
    const pr = $("#preset"); if (pr) pr.onchange = (e) => { if (e.target.value === "") return; const p = IM.presets[+e.target.value]; s.comps = p.parts.map((q) => ({ id: q[0], g: q[1] })); autoSet(); re(); };
    const ac = $("#addComp"); if (ac) ac.onclick = () => { s.comps.push({ id: poly ? "pp" : "pw", g: 5 }); re(); };
    const nm = $("#norm100"); if (nm) nm.onclick = () => { const t = s.comps.reduce((x, c) => x + (+c.g || 0), 0); if (t > 0) { s.comps.forEach((c) => (c.g = +((c.g / t) * 100).toFixed(3))); re(); } };
    const pw = $("#powSel"); if (pw) pw.onchange = (e) => { u.powder = e.target.value; buildFeedstock(); autoSet(); re(); };
    const bs = $("#binSel"); if (bs) bs.onchange = (e) => { u.binder = e.target.value; buildFeedstock(); autoSet(); re(); };
    const ld = document.querySelector('input[data-p="ui.loading"]'); if (ld) ld.addEventListener("change", () => { buildFeedstock(); autoSet(); re(); });
    A.fillMatCards();
  };
  function rows(groups) {
    const tot = S().comps.reduce((x, c) => x + (+c.g || 0), 0);
    return S().comps.map((c, i) => `<tr><td><select data-comp="${i}" data-k="id" aria-label="Component ${i + 1} material">${A.matOptions(c.id, groups)}</select></td><td style="width:84px"><input type="number" min="0" step="any" data-comp="${i}" data-k="g" value="${c.g}" aria-label="Amount"></td><td class="mono" id="wt${i}" style="width:60px">${A.f1(tot ? (c.g / tot) * 100 : 0, 1)}</td><td style="width:34px"><button class="small danger" data-delc="${i}" aria-label="Remove">✕</button></td></tr>`).join("");
  }

  /* ---------------- 2. Machine ---------------- */
  A.renderMach = function () {
    const s = S(), m = s.machine;
    $("#leftBody").innerHTML = `
    <div class="card"><h3>Injection unit</h3>${seg("unit", [["screw", "Reciprocating screw"], ["plunger", "Plunger (ram)"]], m.unit || "screw")}
      <p class="note">${m.unit === "plunger" ? "Plunger: the melt is heated only by conduction from the barrel through a torpedo gap. No screw shear heating, slower and less uniform melting, extra pressure drop in the torpedo. Typical for small or older machines." : "Screw: the rotating screw melts, mixes and meters the shot by shear and heater bands; the screw then acts as the injection ram. Most modern machines."}</p></div>
    <div class="card"><h3>Machine size (tonnage)</h3>
      <div class="row"><select id="mach" aria-label="Machine">${IM.machines.map((x) => `<option value="${x.id}"${x.id === s.machineId ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>
      <div class="f"><span>Clamp type</span><select id="clampT" aria-label="Clamp type"><option value="toggle"${m.clampType === "toggle" ? " selected" : ""}>Toggle</option><option value="hydraulic"${m.clampType === "hydraulic" ? " selected" : ""}>Hydraulic</option><option value="electric"${m.clampType === "electric" ? " selected" : ""}>Electric</option></select><span></span></div>
      ${A.fld("Clamp force, t", "machine.clamp")}${A.fld("Screw / plunger diameter, mm", "machine.D")}${A.fld("Stroke, mm", "machine.stroke")}${A.fld("Max injection pressure, MPa", "machine.Pmax")}${A.fld("Max injection rate, cm³/s", "machine.Qmax")}
      <p class="note">Generic machine classes: edit any value to match your machine. The clamp type is recorded only; the calculation uses the clamp force.</p></div>
    <div class="card">${nav("mach")}</div>`;
    $("#mach").onchange = (e) => { const x = IM.machines.find((q) => q.id === e.target.value); s.machineId = x.id; s.machine = Object.assign({ unit: m.unit, clampType: m.clampType }, x); A.renderMach(); A.touch(true); };
    $("#clampT").onchange = (e) => { s.machine.clampType = e.target.value; };
  };

  /* ---------------- 3. Mould ---------------- */
  const DL = { L: "Length L, mm", W: "Width W, mm", Wend: "Grip width, mm", Wn: "Neck width, mm", Lpar: "Parallel length, mm", R: "Fillet radius, mm", h: "Thickness, mm", d: "Hole diameter, mm", xh: "Hole position x, mm", OD: "Outer diameter, mm", ID: "Inner diameter, mm", V: "Volume, mm³", A: "Projected area, mm²" };
  A.renderMould = function () {
    ensureUi(); const s = S(), u = s.ui, g = s.geo, sh = IM.shapes[g.shape], gt = g.gate, std = u.mould === "standard", edit = !std || u.modify;
    const hollow = sh.kind === "hole" || sh.kind === "tube", round = gt.type === "pin" || gt.type === "sub";
    const shapes = Object.entries(IM.shapes).filter(([k]) => !std || ["iso1a", "astm1", "bar", "plaque"].includes(k));
    let h = `<div class="card"><h3>Mould geometry</h3>${seg("mould", [["standard", "Standard test shapes"], ["custom", "Custom / import"]], u.mould)}
      <div class="row"><select id="shape" aria-label="Part shape">${shapes.map(([k, x]) => `<option value="${k}"${k === g.shape ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select><span class="pill ${hollow ? "warn" : "neutral"}">${hollow ? "core + cavity (hollow)" : "cavity only (solid)"}</span></div>`;
    if (std) h += `<h4>Do you want to modify the dimensions, gate and runner?</h4>${seg("modify", [["no", "No, use the standard"], ["yes", "Yes, modify"]], u.modify ? "yes" : "no")}`;
    h += `</div>`;
    if (edit) {
      h += `<div class="card"><h3>Part dimensions</h3>${Object.keys(g.dims).map((k) => (sh.kind === "cad" && !["L", "V", "A", "h"].includes(k) ? "" : A.fld(DL[k] || k, "geo.dims." + k))).join("")}${A.fld("Number of cavities", "geo.nCav", { step: 1, min: 1 })}<p class="note">For ceramic or metal feedstock, enlarge the cavity by the sintering scale shown in the results.</p></div>
      <div class="card"><h3>Gate</h3><div class="row"><select id="gtype" aria-label="Gate type">${Object.entries(IM.gateTypes).map(([k, x]) => `<option value="${k}"${k === gt.type ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>
      ${round ? A.fld("Gate diameter, mm", "geo.gate.D") : A.fld("Gate width, mm (0 = full width)", "geo.gate.W") + A.fld("Gate depth, mm", "geo.gate.H")}${A.fld("Gate land length, mm", "geo.gate.L")}
      <div class="f"><span>Gate positions, % of length</span><input type="text" id="gpos" value="${esc(g.gatePos.join(", "))}" aria-label="Gate positions"><span></span></div><p class="note">One value = single gate (0 = end, 50 = centre). Several values, for example 0, 100, make multiple gates.</p></div>
      <div class="card"><h3>Runner, sprue and nozzle</h3><div class="row"><select id="rtype" aria-label="Runner type"><option value="round"${g.runner.type === "round" ? " selected" : ""}>Round</option><option value="half"${g.runner.type === "half" ? " selected" : ""}>Half-round</option><option value="trap"${g.runner.type === "trap" ? " selected" : ""}>Trapezoidal</option></select><label><input type="checkbox" id="hot"${g.runner.hot ? " checked" : ""}> Hot runner</label></div>
      ${g.runner.type === "trap" ? A.fld("Runner top width, mm", "geo.runner.W") + A.fld("Runner depth, mm", "geo.runner.d") : A.fld("Runner diameter, mm", "geo.runner.D")}${A.fld("Main runner length, mm", "geo.runner.L")}${A.fld("Branch runner length, mm", "geo.runner.branchL")}${A.fld("Branch runner diameter, mm", "geo.runner.branchD")}${A.fld("Sprue small-end diameter, mm", "geo.sprue.d0")}${A.fld("Sprue length, mm", "geo.sprue.L")}${A.fld("Sprue taper half-angle, °", "geo.sprue.angle")}${A.fld("Nozzle diameter, mm", "geo.nozzle.D")}${A.fld("Nozzle length, mm", "geo.nozzle.L")}</div>`;
    } else {
      const d = Object.entries(g.dims).map(([k, v]) => `${(DL[k] || k).replace(/, .*/, "")} ${v}`).join(", ");
      h += `<div class="card"><h3>Standard values in use</h3><p class="note">Part (${esc(sh.name)}): ${d} mm, ${g.nCav} cavity. Gate: ${esc(IM.gateTypes[gt.type].name)}, ${round ? "diameter " + gt.D : "width " + gt.W + " × depth " + gt.H} mm, one gate at the end. Runner: ${g.runner.type}, diameter ${g.runner.D} mm, length ${g.runner.L} mm (${g.runner.hot ? "hot" : "cold"}). Sprue ${g.sprue.d0} mm small end, ${g.sprue.L} mm long. Nozzle ${s.geo.nozzle.D} mm.</p><p class="note">Press "Yes, modify" to change any of these.</p></div>`;
    }
    h += `<div class="card"><h3>Plan view</h3><canvas id="planCv" height="170" aria-label="Plan view of part, gate and runner"></canvas></div>`;
    if (u.mould === "custom") h += `<div class="card"><h3>Import geometry (optional)</h3>
      <h4>CAD as STL</h4><div class="row"><input type="file" id="stlf" accept=".stl"><select id="stlu" aria-label="STL units"><option value="1">mm</option><option value="25.4">inch</option><option value="1000">m</option></select></div><div id="stlInfo" class="note">Export your part from NX / SolidWorks / any CAD as STL. Volume, projected area and mean thickness are read from the mesh; the mesh is shown in 3D mode.</div>
      <h4>Outline from an image</h4><div class="row"><input type="file" id="imgf" accept="image/*"><span class="f" style="display:inline-grid;grid-template-columns:auto 90px"><span>Length, mm</span><input type="number" id="imgL" value="100" min="1"></span></div><div id="imgInfo" class="note">Dark top-view silhouette on a light background; only the width profile is taken.</div>
      <p class="note warn">STEP import and a direct NX / SolidWorks link are not available in a browser page. Use STL export.</p></div>`;
    h += `<div class="card">${nav("mould")}</div>`;
    $("#leftBody").innerHTML = h;
    const re = () => { A.renderMould(); A.touch(true); };
    $("#shape").onchange = (e) => { g.shape = e.target.value; g.dims = clone(IM.shapes[g.shape].dims); re(); };
    const gty = $("#gtype"); if (gty) gty.onchange = (e) => { gt.type = e.target.value; ["W", "H", "D", "L"].forEach((k) => delete gt[k]); Object.assign(gt, IM.gateTypes[gt.type].d); re(); };
    const gp = $("#gpos"); if (gp) gp.onchange = (e) => { const v = e.target.value.split(/[ ,;]+/).map(parseFloat).filter((x) => isFinite(x)).map((x) => Math.min(100, Math.max(0, x))); g.gatePos = v.length ? v : [0]; e.target.value = g.gatePos.join(", "); A.touch(true); A.drawPlan(); };
    const rt = $("#rtype"); if (rt) rt.onchange = (e) => { g.runner.type = e.target.value; re(); };
    const ht = $("#hot"); if (ht) ht.onchange = (e) => { g.runner.hot = e.target.checked; A.touch(true); };
    const sf = $("#stlf"); if (sf) sf.onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const v = IM.parseSTL(await f.arrayBuffer()), sc = parseFloat($("#stlu").value), m = IM.analyseMesh(v, sc); IM.cadMesh = { pos: Float32Array.from(v, (x) => x * sc) }; g.shape = "cad"; g.dims = { L: +m.L.toFixed(2), V: +m.V.toFixed(1), A: +m.A.toFixed(1), h: +Math.max(0.3, m.hMean).toFixed(2) }; re();
        $("#stlInfo").innerHTML = `Read ${m.triangles} triangles: ${m.L.toFixed(1)} × ${m.W.toFixed(1)} × ${m.T.toFixed(1)} mm, volume ${(m.V / 1000).toFixed(2)} cm³, projected area ${(m.A / 100).toFixed(1)} cm², mean thickness ${m.hMean.toFixed(2)} mm. ${m.watertight ? "Mesh is closed." : `<span class="note warn">Mesh has ${m.openEdges} open edges: the volume may be wrong.</span>`} The flow model treats the part as a plate of mean thickness; ribs and thickness changes are not resolved.`; }
      catch (err) { $("#stlInfo").innerHTML = `<span class="note warn">${esc(err.message)}</span>`; }
    };
    const imf = $("#imgf"); if (imf) imf.onchange = (e) => { const f = e.target.files[0]; if (!f) return; const im = new Image(); im.onload = () => { try { const r = IM.imageProfile(im, parseFloat($("#imgL").value) || 100, 80); g.shape = "image"; g.profile = r.profile; g.dims = { L: r.L, h: 3 }; re(); $("#imgInfo").textContent = `Outline read: maximum width ${r.Wmax.toFixed(1)} mm over ${r.L} mm.`; } catch (err) { $("#imgInfo").innerHTML = `<span class="note warn">${esc(err.message)}</span>`; } }; im.src = URL.createObjectURL(f); };
    A.drawPlan();
  };

  /* ---------------- 4. Data ---------------- */
  A.renderData = function () {
    ensureUi(); const u = S().ui;
    const top = `<div class="card"><h3>Do you have new data to add?</h3>${seg("haveData", [["no", "No, use the built-in reference data"], ["yes", "Yes, upload my data"]], u.haveData ? "yes" : "no")}</div>`;
    if (!u.haveData) {
      $("#leftBody").innerHTML = top + `<div class="card"><h3>Built-in reference data</h3><p class="note">${IM.materials.length} material records (thermoplastics, medical grades, thermosets, rubbers, fillers, binders, metal and ceramic powders), ${IM.machines.length} machine classes and ${Object.keys(IM.pairs).length} literature blend pairs. Values are family-typical from the textbooks and papers listed in the Sources tab, each tagged with its confidence. They are starting values: measured data from your own lab is always better.</p><p class="note">If a material you need is missing, choose "Yes" and add it with the template.</p></div><div class="card">${nav("data")}</div>`;
      return;
    }
    A._renderDataFull();
    $("#leftBody").insertAdjacentHTML("afterbegin", top);
    $("#leftBody").insertAdjacentHTML("beforeend", `<div class="card">${nav("data")}</div>`);
  };

  /* ---------------- 5. Process ---------------- */
  A.renderProc = function () {
    const s = S(), m = s.machine, pl = m.unit === "plunger";
    $("#leftBody").innerHTML = `
    <div class="card"><h3>Process settings</h3><p class="note">Machine: ${esc(m.name)}, ${pl ? "plunger" : "screw"} unit, ${m.clamp} t. Defaults are starting values for the chosen material; every field is editable and has its own reset.</p>
      <div class="row"><button class="primary small" id="autoP">Set from material (auto)</button><button class="small" id="resetP">Reset all process fields</button></div></div>
    <div class="card"><h3>Hopper</h3>${A.fld("Drying temperature, °C (0 = none)", "proc.dryT")}${A.fld("Drying time, h", "proc.dryH")}</div>
    <div class="card"><h3>Barrel and melting</h3>${A.fld("Barrel zone 1 (rear / feed), °C", "proc.Tb.0")}${A.fld("Barrel zone 2 (melting), °C", "proc.Tb.1")}${A.fld("Barrel zone 3 (front / metering), °C", "proc.Tb.2")}${A.fld("Nozzle / melt, °C", "proc.Tb.3")}
      ${pl ? `<p class="note">Plunger unit: there is no screw speed, back pressure or suck-back to set.</p>` : A.fld("Screw speed, rpm", "proc.rpm") + A.fld("Back pressure, MPa", "proc.back") + A.fld("Decompression (suck-back), mm", "proc.decomp")}</div>
    <div class="card"><h3>Injection, packing and cooling</h3>${A.fld("Injection rate, % of max", "proc.fillPct")}<p class="note" id="fillInfo"></p>${A.fld("Packing pressure, MPa", "proc.pPack")}${A.fld("Packing time, s", "proc.tPack")}${A.fld("Cooling / cure time, s", "proc.tCool")}${A.fld("Mould open + eject time, s", "proc.tOpen")}</div>
    <div class="card"><h3>Mould temperature</h3>${A.fld("Mould temperature, °C", "proc.Tmold")}${A.fld("Core − cavity ΔT, °C", "proc.dTcore")}${A.fld("Mould heat-transfer coeff., W/m²K", "proc.hc")}<p class="note">The results on the right update on every change.</p></div>
    <div class="card">${nav("proc")}</div>`;
    $("#autoP").onclick = () => { autoSet(); A.renderProc(); A.touch(true); };
    $("#resetP").onclick = () => { s.proc = clone(IM.defaultState().proc); A.renderProc(); A.touch(true); };
    A.fillInfo();
  };
  A.renderMachineAlias = A.renderMach;
})();
