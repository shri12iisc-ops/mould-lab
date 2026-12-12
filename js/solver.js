/* MouldLab advanced solver page: machine, geometry, composition, user materials, mesh solver, profiles. */
(function () {
  const IM = globalThis.IM, FE = IM.FE, ADV = IM.adv, ML = (globalThis.ML = globalThis.ML || {});
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const f1 = (v, d) => (isFinite(v) ? (+v).toFixed(d) : "-");
  const PI = Math.PI;

  /* ---------------- machine presets ---------------- */
  const MACH = {
    hyd: { name: "Hydraulic screw machine, toggle clamp", clamp: "toggle", D: 40, vmax: 65, stroke: 140, LD: 20, comp: 2.5, ton: 150, Pmax: 140, caps: { screw: true, multistage: true } },
    ele: { name: "All-electric screw machine, toggle clamp", clamp: "toggle", D: 35, vmax: 100, stroke: 120, LD: 22, comp: 2.6, ton: 100, Pmax: 180, caps: { screw: true, multistage: true } },
    two: { name: "Hydraulic screw machine, two-platen clamp", clamp: "two-platen", D: 60, vmax: 45, stroke: 220, LD: 20, comp: 2.4, ton: 400, Pmax: 160, caps: { screw: true, multistage: true } },
    ram: { name: "Plunger (ram) machine, simple control", clamp: "toggle", D: 32, vmax: 55, stroke: 90, LD: 12, comp: 1, ton: 60, Pmax: 160, caps: { screw: false, multistage: false } }
  };

  /* ---------------- input registry ----------------
     model "solver": used in the calculation; "stored": recorded in the report and drawings only.
     opt: has an include switch. dep: only active when that switch is on. showFor: only for those shapes. */
  const SH = Object.entries(FE.shapes);
  const REG = [
    { g: "Machine", id: "preset", label: "Machine type", type: "sel", opts: Object.entries(MACH).map(([k, v]) => [k, v.name]), def: "hyd", model: "solver", note: "Sets which inputs exist. A plunger machine has no screw speed, back pressure, compression ratio or multi-stage speed." },
    { g: "Machine", id: "clampType", label: "Clamp type", type: "sel", opts: [["toggle", "Toggle"], ["hyd", "Hydraulic"], ["two-platen", "Two-platen"]], def: "toggle", model: "stored", note: "Shown in the drawing and report." },
    { g: "Machine", id: "ton", label: "Clamp tonnage", unit: "t", type: "num", def: 150, min: 20, max: 3000, step: 10, model: "solver", note: "The calculated clamp force is checked against it." },
    { g: "Machine", id: "screwD", label: "Screw (plunger) diameter", unit: "mm", type: "num", def: 40, min: 12, max: 120, step: 1, model: "solver", note: "Sets shot volume, maximum injection rate and barrel length." },
    { g: "Machine", id: "vmax", label: "Maximum injection velocity", unit: "mm/s", type: "num", def: 65, min: 10, max: 400, step: 5, model: "solver", note: "100 % injection speed = this screw velocity." },
    { g: "Machine", id: "stroke", label: "Maximum stroke (shot length)", unit: "mm", type: "num", def: 140, min: 20, max: 500, step: 5, model: "solver", note: "Shot volume = area x stroke." },
    { g: "Machine", id: "LD", label: "Screw L/D ratio", type: "num", def: 20, min: 10, max: 30, step: 0.5, needs: "screw", model: "solver", note: "Barrel length = diameter x L/D. Used for residence time." },
    { g: "Machine", id: "comp", label: "Screw compression ratio", type: "num", def: 2.5, min: 1.5, max: 4, step: 0.1, needs: "screw", model: "stored", note: "Feed channel depth / metering depth. Drawn; plasticising model planned." },
    { g: "Machine", id: "feedPct", label: "Feed section", unit: "% of L", type: "num", def: 50, min: 20, max: 70, step: 5, needs: "screw", model: "stored", note: "Drawn." },
    { g: "Machine", id: "compPct", label: "Compression section", unit: "% of L", type: "num", def: 25, min: 10, max: 50, step: 5, needs: "screw", model: "stored", note: "Metering section = the rest." },
    { g: "Machine", id: "Pmax", label: "Maximum injection pressure (at the screw)", unit: "MPa", type: "num", def: 140, min: 40, max: 250, step: 5, opt: true, model: "solver", note: "A real limit. When reached the machine slows down.", off: "No pressure limit: the fill is purely speed controlled." },
    { g: "Machine", id: "c_qmax", label: "Maximum injection rate (calculated)", type: "calc", calc: () => f1(qmax(), 1) + " cm³/s", note: "Area x velocity." },
    { g: "Machine", id: "c_shot", label: "Shot volume (calculated)", type: "calc", calc: () => f1(shotVol(), 0) + " cm³", note: "Area x stroke." },
    { g: "Machine", id: "c_barrel", label: "Barrel length (calculated)", type: "calc", calc: () => f1(val.screwD * val.LD, 0) + " mm", note: "Diameter x L/D." },

    { g: "Hopper, barrel and nozzle", id: "hopperD", label: "Hopper throat diameter", unit: "mm", type: "num", def: 120, min: 30, max: 400, step: 5, model: "stored", note: "Drawn; bridging check planned." },
    { g: "Hopper, barrel and nozzle", id: "Tz0", label: "Barrel feed zone", unit: "°C", type: "num", def: 185, min: 20, max: 450, step: 5, model: "stored", note: "Shown in the barrel profile." },
    { g: "Hopper, barrel and nozzle", id: "Tz1", label: "Barrel zone 1", unit: "°C", type: "num", def: 200, min: 20, max: 450, step: 5, model: "stored", note: "" },
    { g: "Hopper, barrel and nozzle", id: "Tz2", label: "Barrel zone 2", unit: "°C", type: "num", def: 215, min: 20, max: 450, step: 5, model: "stored", note: "" },
    { g: "Hopper, barrel and nozzle", id: "Tz3", label: "Barrel zone 3 (front)", unit: "°C", type: "num", def: 225, min: 20, max: 450, step: 5, model: "stored", note: "" },
    { g: "Hopper, barrel and nozzle", id: "Tnoz", label: "Nozzle / melt temperature (set)", unit: "°C", type: "num", def: 230, min: 100, max: 450, step: 5, model: "solver", note: "Melt temperature entering the runner. Screw shear heating is added." },
    { g: "Hopper, barrel and nozzle", id: "rpm", label: "Screw speed", unit: "rpm", type: "num", def: 80, min: 10, max: 300, step: 10, opt: true, needs: "screw", model: "solver", note: "Shear heating in the screw raises the melt temperature.", off: "No shear-heating uplift of the melt temperature." },
    { g: "Hopper, barrel and nozzle", id: "back", label: "Back pressure", unit: "MPa", type: "num", def: 5, min: 0, max: 30, step: 1, opt: true, needs: "screw", model: "solver", note: "Higher back pressure gives a hotter, more homogeneous melt.", off: "Back pressure taken as zero." },
    { g: "Hopper, barrel and nozzle", id: "decomp", label: "Decompression (suck-back)", unit: "mm", type: "num", def: 3, min: 0, max: 20, step: 1, opt: true, needs: "screw", model: "stored", note: "Reduces nozzle drool. Recorded.", off: "None." },
    { g: "Hopper, barrel and nozzle", id: "dryT", label: "Drying temperature", unit: "°C", type: "num", def: 80, min: 0, max: 200, step: 5, opt: true, model: "stored", note: "Moisture effects are reported, not yet simulated.", off: "No drying assumed." },
    { g: "Hopper, barrel and nozzle", id: "nozD", label: "Nozzle orifice diameter", unit: "mm", type: "num", def: 3.5, min: 1, max: 12, step: 0.5, model: "solver", note: "Pressure drop and shear in the nozzle." },
    { g: "Hopper, barrel and nozzle", id: "nozL", label: "Nozzle land length", unit: "mm", type: "num", def: 30, min: 5, max: 120, step: 5, model: "solver", note: "" },

    { g: "Sprue and runner", id: "sprueD", label: "Sprue mean diameter", unit: "mm", type: "num", def: 5, min: 2, max: 14, step: 0.5, model: "solver", note: "" },
    { g: "Sprue and runner", id: "sprueL", label: "Sprue length", unit: "mm", type: "num", def: 50, min: 10, max: 200, step: 5, model: "solver", note: "" },
    { g: "Sprue and runner", id: "runType", label: "Runner system", type: "sel", opts: [["cold", "Cold runner"], ["hot", "Hot runner"]], def: "cold", model: "solver", note: "A cold runner adds shot volume (scrap)." },
    { g: "Sprue and runner", id: "runD", label: "Runner diameter", unit: "mm", type: "num", def: 6, min: 2, max: 14, step: 0.5, model: "solver", note: "" },
    { g: "Sprue and runner", id: "runL", label: "Runner length", unit: "mm", type: "num", def: 60, min: 5, max: 300, step: 5, model: "solver", note: "" },

    { g: "Injection", id: "v1", label: "Injection speed, stage 1", unit: "% of max", type: "num", def: 70, min: 5, max: 100, step: 5, model: "solver", note: "Speed from 0 % of the cavity volume." },
    { g: "Injection", id: "s2", label: "Stage 2 starts at", unit: "% filled", type: "num", def: 60, min: 5, max: 95, step: 5, opt: true, needs: "multistage", model: "solver", note: "Multi-stage speed profile.", off: "Stage 1 speed is used for the whole fill." },
    { g: "Injection", id: "v2", label: "Injection speed, stage 2", unit: "% of max", type: "num", def: 40, min: 5, max: 100, step: 5, opt: true, needs: "multistage", model: "solver", note: "Slowing near the end reduces pressure peaks and flash.", off: "Not used." },
    { g: "Injection", id: "sw", label: "Switch-over to packing at", unit: "% filled", type: "num", def: 97, min: 80, max: 100, step: 1, opt: true, model: "solver", note: "Velocity-to-pressure switch-over position.", off: "Switch-over after the cavity is 100 % full." },

    { g: "Packing", id: "pPack", label: "Packing (holding) pressure (at the screw)", unit: "MPa", type: "num", def: 20, min: 5, max: 160, step: 5, opt: true, model: "solver", note: "Compensates shrinkage until the gate freezes. Above the fill pressure it makes the flow surge at switch-over.", off: "No packing: pressure is released after filling and melt can flow back." },
    { g: "Packing", id: "tPack", label: "Packing (holding) time", unit: "s", type: "num", def: 8, min: 0.5, max: 60, step: 0.5, opt: true, model: "solver", note: "Should be about the gate freeze time.", off: "No packing time." },

    { g: "Cooling and cycle", id: "tCool", label: "Cooling time (set)", unit: "s", type: "num", def: 20, min: 2, max: 200, step: 1, model: "solver", note: "Compared with the cooling time the part needs." },
    { g: "Cooling and cycle", id: "Tmold", label: "Mould temperature (set)", unit: "°C", type: "num", def: 40, min: 10, max: 200, step: 5, model: "solver", note: "Wall temperature for the cooling calculation." },
    { g: "Cooling and cycle", id: "tOpen", label: "Mould open, eject and close time", unit: "s", type: "num", def: 6, min: 1, max: 40, step: 1, model: "solver", note: "Added to the cycle time." },
    { g: "Cooling and cycle", id: "coolDerive", label: "Calculate mould temperature from the cooling channels", type: "sw", def: 0, model: "solver", note: "Uses the channel data below (estimate of the mean wall temperature).", off: "The mould temperature above is used." },
    { g: "Cooling and cycle", id: "Tcool", label: "Coolant temperature", unit: "°C", type: "num", def: 30, min: 5, max: 90, step: 1, dep: "coolDerive", model: "solver", note: "" },
    { g: "Cooling and cycle", id: "dCh", label: "Cooling channel diameter", unit: "mm", type: "num", def: 10, min: 4, max: 25, step: 1, dep: "coolDerive", model: "solver", note: "" },
    { g: "Cooling and cycle", id: "pitch", label: "Channel pitch (spacing)", unit: "mm", type: "num", def: 30, min: 10, max: 100, step: 1, dep: "coolDerive", model: "solver", note: "" },
    { g: "Cooling and cycle", id: "depthB", label: "Channel distance to the cavity wall", unit: "mm", type: "num", def: 15, min: 5, max: 50, step: 1, dep: "coolDerive", model: "solver", note: "" },
    { g: "Cooling and cycle", id: "flowL", label: "Coolant flow per channel", unit: "L/min", type: "num", def: 8, min: 1, max: 40, step: 0.5, dep: "coolDerive", model: "solver", note: "Turbulent flow (Reynolds above 4000) cools much better." },

    { g: "Part geometry", id: "shape", label: "Geometry", type: "sel", opts: SH.map(([k, v]) => [k, v.name]), def: "plate", model: "solver", note: "Mid-plane mesh. Import of STL or CAD is planned for the mesh generator." },
    { g: "Part geometry", id: "L", label: "Length", unit: "mm", type: "num", def: 100, min: 20, max: 300, step: 5, showFor: ["plate", "dogbone", "hole", "step"], model: "solver", note: "" },
    { g: "Part geometry", id: "W", label: "Width", unit: "mm", type: "num", def: 40, min: 10, max: 150, step: 2, showFor: ["plate", "dogbone", "hole", "step"], model: "solver", note: "Dog-bone: grip width (gauge is half)." },
    { g: "Part geometry", id: "D", label: "Diameter", unit: "mm", type: "num", def: 18, min: 4, max: 200, step: 1, showFor: ["hole", "disc", "ring"], model: "solver", note: "Hole diameter for a plate with a hole; outer diameter for a disc or ring." },
    { g: "Part geometry", id: "D2", label: "Inner diameter", unit: "mm", type: "num", def: 24, min: 4, max: 150, step: 1, showFor: ["ring"], model: "solver", note: "" },
    { g: "Part geometry", id: "thick", label: "Wall thickness", unit: "mm", type: "num", def: 3, min: 0.8, max: 8, step: 0.2, model: "solver", note: "Stepped plate: thick half, the other half is 50 %." },
    { g: "Part geometry", id: "gateW", label: "Gate width", unit: "mm", type: "num", def: 8, min: 2, max: 40, step: 1, model: "solver", note: "Edge gate at the left." },
    { g: "Part geometry", id: "gateTf", label: "Gate thickness / wall thickness", type: "num", def: 0.8, min: 0.3, max: 1, step: 0.05, model: "solver", note: "A thin gate freezes early." },
    { g: "Part geometry", id: "mesh", label: "Mesh size", type: "sel", opts: [["4", "Coarse, 4 mm (fast)"], ["3", "Medium, 3 mm"], ["2.5", "Fine, 2.5 mm"]], def: "3", model: "solver", note: "Finer meshes cost more time. Results vary with the mesh: check convergence." },

    { g: "Physics switches", id: "visHeat", label: "Viscous (shear) heating", type: "sw", def: 1, model: "solver", note: "Energy equation source term.", off: "No heat from shear." },
    { g: "Physics switches", id: "nonNewt", label: "Shear thinning (non-Newtonian)", type: "sw", def: 1, model: "solver", note: "Cross model.", off: "Newtonian viscosity at 100 1/s." },
    { g: "Physics switches", id: "pDep", label: "Pressure-dependent viscosity", type: "sw", def: 1, model: "solver", note: "Viscosity rises with pressure.", off: "Viscosity independent of pressure." },
    { g: "Physics switches", id: "freeze", label: "Solidification (frozen layer)", type: "sw", def: 1, model: "solver", note: "Material below the no-flow temperature does not flow.", off: "Material never freezes: gate and walls stay open." },
    { g: "Physics switches", id: "compress", label: "Melt compressibility", type: "sw", def: 1, model: "solver", note: "Packing flow and pressure decay.", off: "Incompressible melt." },
    { g: "Physics switches", id: "contact", label: "Thermal contact resistance at the wall", type: "sw", def: 0, model: "solver", note: "Finite heat transfer coefficient (2500 W/m²K).", off: "Perfect contact: wall at mould temperature." }
  ];
  const val = {}, inc = {};
  const resetVals = () => REG.forEach((r) => { val[r.id] = r.def; inc[r.id] = r.type === "sw" ? !!r.def : true; });
  resetVals();
  const caps = () => MACH[val.preset].caps;
  const qmax = () => PI / 4 * (val.screwD / 10) ** 2 * (val.vmax / 10);
  const shotVol = () => PI / 4 * (val.screwD / 10) ** 2 * (val.stroke / 10);
  const avail = (r) => (!r.needs || caps()[r.needs]) && (!r.showFor || r.showFor.includes(val.shape));
  const active = (r) => r.type === "calc" ? true : avail(r) && (!r.dep || inc[r.dep]) && (r.type === "sw" ? inc[r.id] : !r.opt || inc[r.id]);
  const A_ = (id) => active(REG.find((r) => r.id === id));

  /* ---------------- material: composition -> effective material ---------------- */
  let comps = [{ id: "pp", g: 100 }], EFF = null, EFFINFO = null;
  function computeEff() {
    const list = comps.filter((c) => c.g > 0 && IM.byId(c.id));
    EFFINFO = { warn: [], build: null };
    if (!list.length) { EFF = IM.byId("pp"); EFFINFO.warn.push("No component with a positive mass: polypropylene is used."); return; }
    if (list.length === 1 && IM.byId(list[0].id).cls === "thermoplastic" && !IM.byId(list[0].id).role) { EFF = IM.byId(list[0].id); return; }
    const b = ADV.blendAsMaterial(list);
    if (!b.ok) { EFF = IM.byId("pp"); EFFINFO.warn.push(b.notes.join(" ") + " Polypropylene is used until this is fixed."); return; }
    EFF = b.mat; EFFINFO.warn = b.warn; EFFINFO.build = b.build;
  }
  function matOptions() {
    const g = { t: [], f: [], p: [], o: [] };
    IM.materials.forEach((m) => { (m.role === "filler" ? g.f : m.role === "powder" ? g.p : m.cls === "thermoplastic" ? g.t : g.o).push(m); });
    const og = (n, a) => (a.length ? `<optgroup label="${n}">${a.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</optgroup>` : "");
    return og("Thermoplastics (and your own materials)", g.t) + og("Fillers and fibres", g.f) + og("Ceramic and metal powders (feedstock)", g.p) + og("Thermosets and rubbers", g.o);
  }
  function renderComp() {
    const tot = comps.reduce((s, c) => s + (+c.g || 0), 0) || 1, opts = matOptions();
    $("#comp").innerHTML = `<div class="bar2"><select id="recipe"><option value="">Recipe presets (blends, composites, feedstocks)…</option>${IM.presets.map((p, i) => (p.parts ? `<option value="${i}">${esc(p.name)}</option>` : "")).join("")}</select></div><div class="note">One component = a pristine material. Add more for a blend or composite. Amounts in grams (any total); the weight % is shown.</div>` +
      comps.map((c, i) => `<div class="crow"><select data-ci="${i}" data-k="id">${opts}</select><input type="number" min="0" step="1" value="${c.g}" data-ci="${i}" data-k="g" aria-label="grams"><span class="u">g = ${f1((100 * (+c.g || 0)) / tot, 1)} wt%</span>${comps.length > 1 ? `<button class="small" data-del="${i}" aria-label="remove">✕</button>` : ""}</div>`).join("") +
      `<div class="bar2"><button id="addP" class="small">+ add polymer</button><button id="addF" class="small">+ add filler / fibre</button><button id="addC" class="small">+ add ceramic / metal powder</button></div><div id="compOut"></div>`;
    $$("#comp select[data-ci]").forEach((s) => (s.value = comps[+s.dataset.ci].id));
    $("#recipe").onchange = (e) => { if (e.target.value === "") return; comps = IM.presets[+e.target.value].parts.map((q) => ({ id: q[0], g: q[1] })); compChanged(); };
    $("#addP").onclick = () => { comps.push({ id: "pa6", g: 30 }); compChanged(); }; $("#addF").onclick = () => { comps.push({ id: "gf", g: 20 }); compChanged(); }; $("#addC").onclick = () => { const p = IM.materials.find((m) => m.role === "powder"); comps.push({ id: p.id, g: 100 }); compChanged(); };
    $$("#comp [data-del]").forEach((b) => (b.onclick = () => { comps.splice(+b.dataset.del, 1); compChanged(); }));
    $$("#comp [data-ci]").forEach((e) => (e.onchange = () => { const c = comps[+e.dataset.ci]; if (e.dataset.k === "id") c.id = e.value; else c.g = +e.value; compChanged(e.dataset.k === "id"); }));
    compOut();
  }
  function compOut() {
    const m = EFF, v = m.verdict, rows = [["Density (solid / melt)", `${f1(m.rs, 3)} / ${f1(m.rm, 3)} g/cm³`], ["Melt window", `${f1(m.Tp[0], 0)} to ${f1(m.Tp[1], 0)} °C`], ["Mould window", `${f1(m.Tmo[0], 0)} to ${f1(m.Tmo[1], 0)} °C`], ["No-flow / ejection / degradation", `${f1(m.Tnf, 0)} / ${f1(m.Tej, 0)} / ${f1(m.Tdeg, 0)} °C`], ["Viscosity at 1000 1/s, melt temp.", `${IM.crossEta(m.rheo, (m.Tp[0] + m.Tp[1]) / 2, 1000).toExponential(2)} Pa·s`], ["Shrinkage (literature range)", Array.isArray(m.sh) ? `${f1(m.sh[0], 2)} to ${f1(m.sh[1], 2)} %` : "-"]];
    let h = `<table class="mini"><tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td class="mono">${b}</td></tr>`).join("")}</tbody></table>`;
    if (v) h += `<div class="banner ${["ok", "usable"].includes(v.level) ? "" : "fail"}" style="margin:8px 0"><b>Miscibility and feasibility: ${esc(v.level)}.</b> ${esc((v.reasons || []).join(" "))}${(v.pairs || []).length ? `<ul>${v.pairs.map((p) => `<li>${esc(p.a)} + ${esc(p.b)}: ${esc(p.th)} (${esc(p.pr)}). ${esc(p.note)}</li>`).join("")}</ul>` : ""}${(v.advice || []).length ? `<div class="note">${esc(v.advice.join(" "))}</div>` : ""}</div>`;
    if (EFFINFO.warn.length) h += `<div class="banner fail" style="margin:8px 0">${EFFINFO.warn.map(esc).join(" ")}</div>`;
    h += `<div class="note">The effective material for the flow solver is "${esc(m.name)}". Blend viscosity is a log-additive mixing rule and the Krieger-Dougherty relation for solids, fitted to a Cross-Arrhenius curve here.</div>`;
    $("#compOut").innerHTML = h;
  }
  function compChanged(newMat) { computeEff(); if (newMat !== false) applyMaterialDefaults(); renderComp(); refreshAll(); schedule(); }
  function applyMaterialDefaults() {
    const Tn = Math.round((EFF.Tp[0] + EFF.Tp[1]) / 2 / 5) * 5; val.Tnoz = Tn; val.Tz3 = Tn - 5; val.Tz2 = Tn - 15; val.Tz1 = Tn - 30; val.Tz0 = Tn - 45;
    val.Tmold = Math.round((EFF.Tmo[0] + EFF.Tmo[1]) / 2 / 5) * 5; if (EFF.dry) val.dryT = EFF.dry.T;
  }

  /* ---------------- user materials ---------------- */
  function renderCust() {
    const cl = ADV.customList();
    $("#custList").innerHTML = cl.length ? `<table class="mini"><tbody>${cl.map((m) => `<tr><td>${esc(m.name)}</td><td class="mono">η0 ${m.rheo.eta0.toFixed(0)} Pa·s @ ${m.rheo.Tref} °C</td><td><button class="small" data-use="${m.id}">Use</button> <button class="small" data-rm="${m.id}">Remove</button></td></tr>`).join("")}</tbody></table>` : '<div class="note">No user materials yet.</div>';
    $$("#custList [data-use]").forEach((b) => (b.onclick = () => { comps = [{ id: b.dataset.use, g: 100 }]; compChanged(); }));
    $$("#custList [data-rm]").forEach((b) => (b.onclick = () => { ADV.remove(b.dataset.rm); comps = comps.filter((c) => IM.byId(c.id)); if (!comps.length) comps = [{ id: "pp", g: 100 }]; renderCust(); compChanged(false); }));
  }
  function custForm() {
    $("#custForm").innerHTML = ADV.FIELDS.map((f) => `<label class="cf"><span>${esc(f[1])}</span><input data-f="${f[0]}" value="${esc(f[2])}"></label>`).join("");
  }
  const say = (t, bad) => { const e = $("#custMsg"); e.textContent = t; e.className = "note" + (bad ? " off" : ""); };
  function wireCust() {
    custForm(); renderCust();
    $("#custAdd").onclick = () => { try { const o = {}; $$("#custForm [data-f]").forEach((i) => (o[i.dataset.f] = i.value)); const m = ADV.makeMaterial(o); ADV.register(m); ADV.save(); say("Added: " + m.name + ". It is now in the material lists."); renderCust(); renderComp(); } catch (e) { say(e.message, true); } };
    $("#custFile").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const ms = ADV.parseFile(await f.text(), f.name); ms.forEach((m) => ADV.register(m)); ADV.save(); say(ms.length + " material(s) added from " + f.name + "."); renderCust(); renderComp(); } catch (er) { say("Could not read the file: " + er.message, true); } e.target.value = ""; };
    $("#tplJson").onclick = () => ML.download("mouldlab-material-template.json", JSON.stringify([ADV.template()], null, 2), "application/json");
    $("#tplCsv").onclick = () => ML.download("mouldlab-material-template.csv", ADV.templateCSV(), "text/csv");
    $("#visTpl").onclick = () => { $("#visTxt").value = "T_C, shear_rate_1_per_s, viscosity_Pa_s\n200,10,1400\n200,100,800\n200,1000,260\n200,10000,60\n230,10,800\n230,100,520\n230,1000,200\n230,10000,52\n260,10,470\n260,100,340\n260,1000,150\n260,10000,44"; };
    $("#visFile").onchange = async (e) => { const f = e.target.files[0]; if (f) $("#visTxt").value = await f.text(); e.target.value = ""; };
    $("#visFit").onclick = () => {
      try {
        const rows = $("#visTxt").value.split(/\n/).map((l) => l.split(/[,;\t ]+/).map(Number)).filter((a) => a.length >= 3 && a.every((x) => isFinite(x))).map(([T, g, eta]) => ({ T, g, eta })), r = ADV.fitCross(rows);
        window._fit = r; $("#visOut").innerHTML = `<div class="banner" style="margin:6px 0">Fitted from ${r.n_pts} points: η0 = ${r.eta0.toFixed(0)} Pa·s at ${r.Tref} °C, activation energy ${r.Ea.toFixed(1)} kJ/mol, n = ${r.n.toFixed(2)}, τ* = ${r.tau.toFixed(0)} Pa. Mean log error ${(r.rmsLog * 100).toFixed(1)} % . <button class="small" id="visUse">Put these in the form</button></div>`;
        $("#visUse").onclick = () => { const set = (k, v) => ($(`#custForm [data-f=${k}]`).value = v); set("eta0", r.eta0.toFixed(1)); set("Tref", r.Tref); set("Ea", r.Ea.toFixed(1)); set("n", r.n.toFixed(3)); set("tau", r.tau.toFixed(0)); say("Viscosity parameters copied to the form above. Fill in the other properties and press Add."); };
      } catch (e) { $("#visOut").innerHTML = `<div class="note off">${esc(e.message)}</div>`; }
    };
  }

  /* ---------------- inputs panel ---------------- */
  function buildInputs() {
    const groups = []; REG.forEach((r) => { if (!groups.includes(r.g)) groups.push(r.g); });
    $("#inputs").innerHTML = groups.map((g, gi) => `<details ${gi < 1 ? "open" : ""}><summary>${g} <span class="cnt"></span></summary>${REG.filter((r) => r.g === g).map(row).join("")}</details>`).join("");
    $("#inputs").oninput = onInput; $("#inputs").onchange = onInput; refreshInputs();
  }
  function row(r) {
    if (r.type === "calc") return `<div class="irow calc" data-row="${r.id}"><span class="nosw"></span><div class="il"><label>${esc(r.label)}</label><div class="ic"><b class="cv"></b></div></div></div>`;
    const tag = r.model === "solver" ? '<i class="tag on" title="Used by the solver">●</i>' : '<i class="tag" title="Recorded and drawn; solver hook planned">○</i>';
    const sw = r.type === "sw" || r.opt ? `<input type="checkbox" data-i="${r.id}" data-k="inc" aria-label="Include ${esc(r.label)}">` : '<span class="nosw"></span>';
    let ctl = "";
    if (r.type === "num") ctl = `<input type="number" data-i="${r.id}" data-k="val" min="${r.min}" max="${r.max}" step="${r.step}"><span class="u">${r.unit || ""}</span>`;
    else if (r.type === "sel") ctl = `<select data-i="${r.id}" data-k="val">${r.opts.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("")}</select>`;
    return `<div class="irow" data-row="${r.id}">${sw}<div class="il"><label>${esc(r.label)} ${tag}</label><div class="ic">${ctl}</div><div class="note">${esc(r.note)}</div><div class="off note"></div></div></div>`;
  }
  function refreshInputs() {
    REG.forEach((r) => {
      const el = $(`[data-row="${r.id}"]`); if (!el) return;
      if (r.type === "calc") { el.querySelector(".cv").textContent = r.calc(); return; }
      const a = avail(r), on = active(r); el.classList.toggle("hide", !!r.showFor && !a); el.classList.toggle("dim", !on);
      const chk = el.querySelector('[data-k="inc"]'); if (chk) { chk.checked = r.dep ? inc[r.id] !== false && on : a && inc[r.id]; chk.disabled = !a || !!r.dep; if (r.dep) chk.style.visibility = "hidden"; }
      const v = el.querySelector('[data-k="val"]'); if (v) { if (document.activeElement !== v) v.value = val[r.id]; v.disabled = !on; }
      const off = el.querySelector(".off"); off.textContent = !a ? "Not available on this machine." : r.dep && !inc[r.dep] ? "Off: switch on the cooling-channel calculation above." : !on && r.off ? "Excluded. " + r.off : "";
    });
    $$("#inputs details").forEach((d) => { const ids = $$("[data-row]", d).map((e) => e.dataset.row), n = REG.filter((r) => ids.includes(r.id) && r.type !== "calc" && !active(r) && !(r.showFor && !avail(r))).length; d.querySelector(".cnt").textContent = n ? `(${n} off)` : ""; });
  }
  let auto = true, timer = 0;
  function schedule() { drawDrawings(); if (auto) { clearTimeout(timer); timer = setTimeout(run, 500); } }
  function onInput(e) {
    const t = e.target, id = t.dataset.i; if (!id) return; const r = REG.find((x) => x.id === id);
    if (t.dataset.k === "inc") inc[id] = t.checked; else val[id] = r.type === "num" ? +t.value : t.value;
    if (id === "preset") { const m = MACH[val.preset]; Object.assign(val, { screwD: m.D, vmax: m.vmax, stroke: m.stroke, LD: m.LD, comp: m.comp, ton: m.ton, Pmax: m.Pmax, clampType: m.clamp }); }
    if (id === "shape") { Object.assign(val, FE.defaultDims[val.shape]); }
    if (/^Tnoz$/.test(id)) { const d = val.Tnoz - 230; /* keep zones relative */ }
    refreshInputs(); schedule();
  }

  /* ---------------- configuration ---------------- */
  const geomObj = (g) => ({ nozD: g("nozD"), nozL: g("nozL"), sprueD: g("sprueD"), sprueL: g("sprueL"), runD: g("runD"), runL: g("runL"), gateW: g("gateW"), thick: g("thick"), gateTf: g("gateTf") });
  function buildCfg(over) {
    const g = (id) => (over && over[id] !== undefined ? over[id] : val[id]);
    const D = g("screwD"), vmax = g("vmax"), Qmax = PI / 4 * (D / 10) ** 2 * (vmax / 10);
    const dT = A_("rpm") ? 0.35 * Math.sqrt(g("rpm")) * (1 + (A_("back") ? g("back") : 0) / 15) : 0, Tmelt = g("Tnoz") + dT;
    const st = [{ from: 0, v: g("v1") }]; if (A_("s2")) st.push({ from: g("s2"), v: g("v2") });
    const pk = A_("pPack") && A_("tPack");
    const Q1 = (Qmax * g("v1")) / 100 * 1e-6, path = FE_path(Q1, Tmelt, g), sys = path.slice(0, 3).reduce((s, x) => s + x.dP, 0), sysPk = FE_path(0.15 * Q1, Tmelt, g).slice(0, 3).reduce((s, x) => s + x.dP, 0);
    let Tmold = g("Tmold"), cool = null;
    if (A_("coolDerive")) { cool = ADV.coolEst({ dCh: g("dCh"), flow: g("flowL"), pitch: g("pitch"), depth: g("depthB"), ks: 30, Tcool: g("Tcool"), rho: EFF.rm * 1000, cp: EFF.cp, thick: g("thick"), Tmelt, Tej: EFF.Tej, tcycle: (pk ? g("tPack") : 0) + g("tCool") + g("tOpen") + 1 }); Tmold = cool.Tw; }
    const dims = {}; ["L", "W", "D", "D2"].forEach((k) => { if (val[k] !== undefined) dims[k] = g(k); });
    return { E: EFF, matId: EFF.id, shape: g("shape"), dims, thick: g("thick"), gateW: g("gateW"), gateTf: g("gateTf"), dx: +g("mesh"), TmeltEff: Tmelt, Tmold, Qmax, stages: st, pLimit: A_("Pmax") ? Math.max(5e6, g("Pmax") * 1e6 - sys) : null, sw: A_("sw") ? g("sw") : null, pPack: pk ? Math.max(2e6, g("pPack") * 1e6 - sysPk) : 0, tPack: pk ? g("tPack") : 0, tCool: g("tCool"), flags: { visHeat: A_("visHeat"), nonNewt: A_("nonNewt"), pDep: A_("pDep"), freeze: A_("freeze"), contact: A_("contact"), compress: A_("compress") }, dT, path, sysP: sys, cool, Q1 };
  }
  const FE_path = (Q1, T, g) => ADV.flowPath(EFF, Q1, T, geomObj(g));

  /* ---------------- drawings ---------------- */
  function machObj() {
    const m = MACH[val.preset];
    return { screwD: val.screwD, LD: val.LD, hopperD: val.hopperD, nozD: val.nozD, nozL: val.nozL, comp: val.comp, feedPct: val.feedPct, compPct: val.compPct, zones: [val.Tz0, val.Tz1, val.Tz2, val.Tz3], sprueD: val.sprueD, sprueL: val.sprueL, runD: val.runD, runL: val.runL, hot: val.runType === "hot", ton: val.ton, clampName: val.clampType, title: m.name, shotVol: shotVol(), stroke: val.stroke, qmax: qmax(), plunger: !caps().screw };
  }
  function drawDrawings() {
    const dims = {}; ["L", "W", "D", "D2"].forEach((k) => (dims[k] = val[k]));
    $("#geo").innerHTML = ADV.drawPart({ shape: val.shape, gateW: val.gateW, thick: val.thick, gateTf: val.gateTf }, dims).replace("<svg ", "<svg data-drawing=\"1\" ");
    $("#mach").innerHTML = ADV.drawMachine(machObj()).replace("<svg ", "<svg data-drawing=\"1\" ");
    drawBarrel();
  }
  function drawBarrel() {
    const cv = $("#pBar"); if (!cv) return; const z = [val.Tz0, val.Tz1, val.Tz2, val.Tz3, val.Tnoz], x = [], y = [];
    z.forEach((T, i) => { x.push(i / z.length, (i + 1) / z.length); y.push(T, T); });
    const ser = [{ x, y, label: "set temperature (feed → nozzle)", w: 2.4 }, { x: [0, 1], y: [EFF.Tdeg, EFF.Tdeg], label: "degradation limit", dash: [6, 4], w: 1.4 }, { x: [0, 1], y: [EFF.Tnf, EFF.Tnf], label: "no-flow temperature", dash: [3, 4], w: 1.4 }];
    if (EFF.Tm) ser.push({ x: [0, 1], y: [EFF.Tm, EFF.Tm], label: "melting point", dash: [8, 3], w: 1.2 });
    IM.plotLines(cv, { series: ser, xlabel: "position along the barrel (0 = hopper, 1 = nozzle)", ylabel: "Temperature, °C", height: 230, title: "Barrel temperature profile" });
  }

  /* ---------------- run ---------------- */
  let R = null, CFG = null, snapIdx = 0, sel = null, playTimer = 0, ranges = {}, view = "2d";
  function run() {
    $("#busy").classList.remove("hide");
    requestAnimationFrame(() => setTimeout(() => { try { CFG = buildCfg(); R = FE.run(CFG); } catch (e) { $("#kpis").innerHTML = `<div class="banner fail wide">Solver error: ${esc(e.message)}</div>`; console.error(e); $("#busy").classList.add("hide"); return; } afterRun(); $("#busy").classList.add("hide"); }, 20));
  }
  function afterRun() {
    stopPlay(); let i = -1; R.snaps.forEach((s, k) => { if (s.phase === "fill" && s.mode === "speed") i = k; }); if (i < 0) i = R.snaps.findIndex((s) => s.phase === "fill-end"); if (i < 0) i = R.snaps.length - 1; snapIdx = i;
    $("#tl").max = R.snaps.length - 1; $("#tl").value = snapIdx;
    if (sel === null || sel >= R.N || R.cfg.shape !== lastShape) { sel = pickCenter(); lastShape = R.cfg.shape; }
    ranges = {}; kpis(); drawAll(); report(); $("#sugOut").innerHTML = "";
  }
  let lastShape = "";
  const pickCenter = () => { let best = 0, bd = 1e9; const cx = R.shape.Lx * 0.55, cy = R.shape.Wy / 2; for (let c = 0; c < R.N; c++) { if (R.isGate[c]) continue; const d = Math.hypot((R.ci[c] + 0.5) * R.dx - cx, (R.cj[c] + 0.5) * R.dx - cy); if (d < bd) { bd = d; best = c; } } return best; };

  /* ---------------- KPIs ---------------- */
  function kpis() {
    const E = R.E, c = R.cfg, cycle = R.tFill + c.tPack + val.tCool + val.tOpen, st = (ok, warn) => (ok ? "ok" : warn ? "warn" : "fail"), K = [];
    const screwP = R.peakP + c.sysP / 1e6, runnerV = val.runType === "cold" ? PI / 4 * (val.sprueD ** 2 * val.sprueL + val.runD ** 2 * val.runL) / 1000 : 0, partV = R.Vpart * 1e6, used = partV + runnerV, shot = shotVol();
    const tRes = (3 * shot / Math.max(used, 1)) * cycle / 60, Tz = Math.max(val.Tz0, val.Tz1, val.Tz2, val.Tz3, val.Tnoz);
    K.push(["Fill time", f1(R.tFill, 2) + " s", R.complete ? "ok" : "fail", R.complete ? "cavity filled" : "short shot"]);
    K.push(["Injection pressure at the screw", f1(screwP, 1) + " MPa", R.pLimited ? "warn" : "ok", `cavity ${f1(R.peakP, 1)} + nozzle/runner ${f1(c.sysP / 1e6, 1)}` + (c.pLimit ? `; limit ${val.Pmax}` : "")]);
    K.push(["Clamp force", f1(R.peakClamp, 1) + " t", st(R.peakClamp < val.ton * 0.9, R.peakClamp < val.ton), "machine " + val.ton + " t"]);
    K.push(["Shot size used", f1((100 * used) / shot, 0) + " %", used / shot > 0.2 && used / shot < 0.8 ? "ok" : used / shot <= 1 ? "warn" : "fail", `${f1(used, 0)} of ${f1(shot, 0)} cm³; 20 to 80 % is good`]);
    K.push(["Gate freeze", R.gateFreeze ? f1(R.gateFreeze - R.tFill, 1) + " s after fill" : "not frozen", !R.gateFreeze ? "fail" : R.gateFreeze < R.tPackEnd - 0.2 ? "warn" : "ok", c.tPack ? (R.gateFreeze && R.gateFreeze < R.tPackEnd - 0.2 ? "packing continues after freeze: wasted" : "packing time vs freeze") : "no packing"]);
    K.push(["Cooling time needed", R.coolNeeded === null ? "> 160 s" : f1(R.coolNeeded + c.tPack, 1) + " s", R.coolNeeded !== null && R.coolNeeded + c.tPack <= val.tCool + c.tPack + 0.01 ? "ok" : "warn", "set " + f1(val.tCool + c.tPack, 0) + " s (packing plus cooling)"]);
    K.push(["Cycle time", f1(cycle, 1) + " s", "ok", "fill + pack + cool + open"]);
    K.push(["Shrinkage (indicator)", f1(R.shrinkMean, 2) + " %", R.shMax - R.shMin < 0.6 ? "ok" : "warn", `range ${f1(R.shMin, 2)} to ${f1(R.shMax, 2)} %`]);
    K.push(["Maximum shear rate (filling)", R.gmaxAll.toExponential(1) + " 1/s", R.gmaxAll < (E.gmax || 1e5) ? "ok" : "fail", "limit " + (E.gmax || 1e5).toExponential(0)]);
    K.push(["Hottest melt", f1(R.Tmax, 0) + " °C", R.Tmax < E.Tdeg ? "ok" : "fail", `degradation ${f1(E.Tdeg, 0)} °C; at gate ${f1(c.TmeltEff, 0)} °C`]);
    K.push(["Residence time in barrel", f1(tRes, 1) + " min", E.tres ? (tRes < E.tres * 0.7 ? "ok" : tRes < E.tres ? "warn" : "fail") : "ok", `limit ${E.tres || 10} min; barrel ${f1(Tz, 0)} °C max`]);
    if (c.cool) K.push(["Mould wall (cooling channels)", f1(c.cool.Tw, 1) + " °C", c.cool.turbulent ? "ok" : "warn", `Re ${f1(c.cool.Re, 0)} ${c.cool.turbulent ? "turbulent" : "laminar: poor cooling"}; h ${f1(c.cool.h, 0)} W/m²K`]);
    $("#kpis").innerHTML = K.map(([l, v, s, n]) => `<div class="kpi ${s}"><small>${l}</small><b>${v}</b><small>${n}</small></div>`).join("") + (R.notes.length ? `<div class="banner fail wide">${R.notes.map(esc).join(" ")}</div>` : "") + `<div class="note wide">Solved ${R.N} cells in ${R.ms} ms (${R.steps} flow steps). ${c.dT ? "Melt temperature includes +" + f1(c.dT, 1) + " K screw shear heating. " : ""}Pressure at the screw = cavity pressure + pressure drop in nozzle, sprue and runner (see the flow path below).</div>`;
    drawPath();
  }

  /* ---------------- flow path ---------------- */
  function drawPath() {
    const segs = R.cfg.path, tot = segs.reduce((s, x) => s + x.dP, 0) + R.peakP * 1e6, W = 560;
    let x = 0, bars = ""; const cols = ["#7a8fa6", "#8fa67a", "#c0a35a", "#a51c30"];
    const all = segs.map((s) => ({ n: s.name, v: s.dP })).concat([{ n: "Cavity (solver)", v: R.peakP * 1e6 }]);
    all.forEach((s, i) => { const w = (s.v / tot) * W; bars += `<g><rect x="${x}" y="6" width="${Math.max(1, w)}" height="30" fill="${cols[Math.min(i, 3)]}" stroke="#fff"/><text x="${x + w / 2}" y="26" text-anchor="middle" font-size="12" fill="#fff" font-family="Times New Roman,serif">${w > 50 ? f1(s.v / 1e6, 1) : ""}</text><text x="${x + w / 2}" y="54" text-anchor="middle" font-size="11" fill="#444" font-family="Times New Roman,serif">${s.n}</text></g>`; x += w; });
    $("#path").innerHTML = `<svg viewBox="0 0 ${W} 64" width="100%" role="img" aria-label="Pressure drop by section">${bars}</svg><div class="note">Pressure drop by section in MPa; the whole bar is the pressure at the screw (${f1(tot / 1e6, 1)} MPa).</div>` +
      `<table><thead><tr><th>Section</th><th>Size</th><th>Melt T, °C</th><th>Wall shear rate, 1/s</th><th>Viscosity, Pa·s</th><th>Velocity, m/s</th><th>Pressure drop, MPa</th></tr></thead><tbody>${segs.map((s) => `<tr><td>${s.name}</td><td>${s.dim}</td><td class="mono">${f1(s.T, 0)}</td><td class="mono">${s.gam.toExponential(1)}</td><td class="mono">${s.eta.toFixed(0)}</td><td class="mono">${f1(s.v, 2)}</td><td class="mono">${f1(s.dP / 1e6, 2)}</td></tr>`).join("")}</tbody></table><div class="note">Straight-tube (Hagen-Poiseuille) and slit-flow formulas with the Cross viscosity, evaluated at stage-1 speed. Hopper and barrel are not flow-solved: see the barrel temperature profile.</div>`;
  }

  /* ---------------- maps ---------------- */
  const FIELDS = { fill: ["Fill time, s", false], p: ["Pressure, MPa", false], Tm: ["Mean temperature through the thickness, °C", false], Tc: ["Core temperature, °C", false], eEff: ["Effective viscosity, Pa·s", true], gmax: ["Maximum shear rate, 1/s", true], fz: ["Frozen layer per side, mm", false], shrink: ["Shrinkage indicator, %", false] };
  function rangeOf(k) {
    if (ranges[k]) return ranges[k]; let lo = 1e30, hi = -1e30;
    const take = (v) => { if (FIELDS[k][1] && v <= 0) return; if (v < lo) lo = v; if (v > hi) hi = v; };
    if (k === "fill") R.tFillCell.forEach((v) => v >= 0 && take(v)); else if (k === "shrink") { for (let c = 0; c < R.N; c++) if (!R.isGate[c] && R.tFillCell[c] >= 0) take(R.shrink[c]); } else R.snaps.forEach((s) => { for (let c = 0; c < R.N; c++) if (s.f[c] >= 1) take(s[k][c]); });
    if (!(hi > lo)) hi = lo + 1; return (ranges[k] = [lo, hi]);
  }
  const cellVal = (k, s, c) => (k === "fill" ? R.tFillCell[c] : k === "shrink" ? R.shrink[c] : s[k][c]);
  function drawMap() {
    const cv = $("#map"), k = $("#fld").value, s = R.snaps[snapIdx], dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth || 700, L = R.shape, H = view === "3d" ? 340 : Math.max(200, (w - 90) * (L.Wy / L.Lx) + 30);
    cv.width = w * dpr; cv.height = H * dpr; cv.style.height = H + "px"; const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, H);
    const [lo, hi] = rangeOf(k), lg = FIELDS[k][1], norm = (v) => (lg ? (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) : (v - lo) / (hi - lo));
    const pw = w - 90, sc = view === "3d" ? (pw - 60) / (L.Lx + 0.45 * L.Wy) : pw / L.Lx, ox = 8, oy = view === "3d" ? H - 34 : 10;
    const proj = (x, y, h) => (view === "3d" ? [ox + (x + 0.45 * y) * sc, oy - 0.38 * y * sc - h] : [ox + x * sc, oy + y * sc]);
    const order = [...Array(R.N).keys()]; if (view === "3d") order.sort((a, b) => R.cj[b] - R.cj[a] || R.ci[a] - R.ci[b]);
    const dx = R.dx;
    order.forEach((i) => {
      const x = R.ci[i] * dx, y = R.cj[i] * dx, present = k === "fill" ? R.tFillCell[i] >= 0 && R.tFillCell[i] <= s.t + 1e-9 : k === "shrink" ? R.tFillCell[i] >= 0 : s.f[i] >= 1;
      const v = present ? cellVal(k, s, i) : null, col = v === null || (lg && v <= 0) ? null : IM.cmap(norm(v)), hgt = view === "3d" && col ? 6 + 70 * norm(v) : 0;
      if (view === "3d") { const [X, Y] = proj(x, y, hgt), wpx = dx * sc + 0.5, d = dx * 0.38 * sc + 1; if (!col) { c.fillStyle = "rgba(150,150,150,.18)"; c.fillRect(X, Y, wpx, d + 0.5); return; } c.fillStyle = `rgb(${col[0] * 0.65},${col[1] * 0.65},${col[2] * 0.65})`; c.fillRect(X, Y + d, wpx, hgt); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(X, Y, wpx, d + 0.5); }
      else { const [X, Y] = proj(x, y, 0); c.fillStyle = col ? `rgb(${col[0]},${col[1]},${col[2]})` : "rgba(150,150,150,.18)"; c.fillRect(X, Y, dx * sc + 0.6, dx * sc + 0.6); if (i === sel) { c.strokeStyle = "#000"; c.lineWidth = 2; c.strokeRect(X, Y, dx * sc, dx * sc); } }
    });
    if (view === "3d" && sel !== null) { const [X, Y] = proj(R.ci[sel] * dx, R.cj[sel] * dx, 0); c.fillStyle = "#000"; c.beginPath(); c.arc(X + dx * sc / 2, Y, 4, 0, 7); c.fill(); }
    const bx = w - 70, by = 12, bh = H - 40; for (let i = 0; i < bh; i++) { const col = IM.cmap(1 - i / bh); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(bx, by + i, 14, 1.5); }
    c.fillStyle = "#666"; c.font = "13px 'Times New Roman',serif"; c.textAlign = "left"; const fmt = (v) => (Math.abs(v) >= 1e4 || (Math.abs(v) < 0.01 && v !== 0) ? v.toExponential(1) : +v.toPrecision(3) + ""); c.fillText(fmt(hi), bx + 18, by + 10); c.fillText(fmt(lo), bx + 18, by + bh); if (lg) c.fillText("log scale", bx - 8, by + bh + 16);
    $("#mapCap").textContent = `${FIELDS[k][0]}   |   time ${f1(s.t, 2)} s (${{ fill: "filling", "fill-end": "end of filling", pack: "packing", cool: "cooling", end: "end of cycle" }[s.phase]})`; $("#tlv").textContent = f1(s.t, 2) + " s";
  }
  function pickFromMap(e) {
    const cv = $("#map"), r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, L = R.shape, pw = cv.clientWidth - 90; let best = null, bd = 1e9; const sc = view === "3d" ? (pw - 60) / (L.Lx + 0.45 * L.Wy) : pw / L.Lx;
    for (let c = 0; c < R.N; c++) { const px = view === "3d" ? 8 + (R.ci[c] * R.dx + 0.45 * R.cj[c] * R.dx) * sc : 8 + R.ci[c] * R.dx * sc, py = view === "3d" ? cv.clientHeight - 34 - 0.38 * R.cj[c] * R.dx * sc : 10 + R.cj[c] * R.dx * sc, d = Math.hypot(px + R.dx * sc / 2 - x, py + R.dx * sc / 2 - y); if (d < bd) { bd = d; best = c; } }
    if (best !== null && bd < R.dx * sc * 2) { sel = best; drawAll(); }
  }

  /* ---------------- profiles across the thickness, and histories ---------------- */
  function drawProfiles() {
    const s = R.snaps[snapIdx], NZ = R.nz, rad = +$("#zr").value, dx = R.dx; $("#zrv").textContent = rad + " mm";
    const inside = [], outside = [], cx = (R.ci[sel] + 0.5) * dx, cy = (R.cj[sel] + 0.5) * dx;
    for (let c = 0; c < R.N; c++) { if (s.f[c] < 1 || R.isGate[c] || R.isInlet[c]) continue; (Math.hypot((R.ci[c] + 0.5) * dx - cx, (R.cj[c] + 0.5) * dx - cy) <= rad ? inside : outside).push(c); }
    const z = Array.from({ length: NZ }, (_, k) => (k + 0.5) / NZ), nu = new Float32Array(s.u.length), ng = new Float32Array(s.u.length);
    for (let c = 0; c < R.N; c++) { if (s.f[c] < 1) continue; let mu = 0, mg = 0; for (let k = 0; k < NZ; k++) { mu += s.u[c * NZ + k]; mg = Math.max(mg, s.gam[c * NZ + k]); } mu /= NZ; for (let k = 0; k < NZ; k++) { nu[c * NZ + k] = mu > 0 ? s.u[c * NZ + k] / mu : 0; ng[c * NZ + k] = mg > 0 ? s.gam[c * NZ + k] / mg : 0; } }
    const S2 = { T: s.T, eta: s.eta, u: nu, gam: ng };
    const avg = (arr, key, lg) => z.map((_, k) => { if (!arr.length) return null; let a = 0, n = 0; arr.forEach((c) => { const v = S2[key][c * NZ + k]; if (!lg || v > 0) { a += lg ? Math.log10(v) : v; n++; } }); return n ? (lg ? Math.pow(10, a / n) : a / n) : null; });
    const one = (key) => z.map((_, k) => S2[key][sel * NZ + k]);
    [["pT", "T", "Temperature, °C", false], ["pU", "u", "Velocity / mean velocity (shape)", false], ["pE", "eta", "Viscosity, Pa·s", true], ["pG", "gam", "Shear rate / peak (shape)", false]].forEach(([id, key, lab, lg]) => {
      const ser = []; if (inside.length) ser.push({ x: z, y: avg(inside, key, lg), label: "selected zone (" + inside.length + " cells)", w: 2.6 }); if (outside.length) ser.push({ x: z, y: avg(outside, key, lg), label: "rest of the part", dash: [5, 4], w: 1.6 }); ser.push({ x: z, y: one(key), label: "clicked cell", w: 1.2 });
      IM.plotLines($("#" + id), { series: ser, logy: lg, xlabel: "across the half thickness (0 = centre, 1 = mould wall)", ylabel: lab, height: 230, title: lab.split(",")[0] });
    });
    if (s.f[sel] >= 1) {
      const h = R.hz[sel] * 1e3, T = one("T"), g = one("gam"), e = one("eta"), u = one("u"), E = R.E, gi = g.indexOf(Math.max(...g)), plug = z.findIndex((_, k) => g[k] > 0.1), nF = T.filter((v) => v < E.Tnf).length;
      $("#bl").innerHTML = `<div class="blg"><div><small>Frozen layer (each side)</small><b>${f1((nF / NZ) * h, 2)} mm</b><small>${f1((nF / NZ) * 100, 0)} % of half thickness</small></div><div><small>Wall / core temperature</small><b>${f1(T[NZ - 1], 0)} / ${f1(T[0], 0)} °C</b><small>cold-wall boundary layer</small></div><div><small>Peak shear at</small><b>z/h = ${f1(z[gi], 2)}</b><small>normalised profile</small></div><div><small>Plug-flow core</small><b>z/h < ${f1(z[Math.max(plug, 0)], 2)}</b><small>shear below 10 % of the peak</small></div><div><small>Viscosity wall / core</small><b>${(e[NZ - 1] / e[0]).toExponential(1)}</b><small>large ratio = frozen skin</small></div><div><small>Centre-line / mean velocity</small><b>${f1(Math.max(...u), 2)} ×</b><small>1.5 for parabolic Newtonian</small></div></div>`;
    } else $("#bl").innerHTML = '<div class="note">The selected cell is not filled at this time. Move the time slider or click another cell.</div>';
  }
  function drawHistory() {
    const NZ = R.nz, t = R.snaps.map((s) => s.t), g = (f) => R.snaps.map(f), h = R.hz[sel] * 1e3;
    const wall = g((s) => (s.f[sel] >= 1 ? s.T[sel * NZ + NZ - 1] : null)), core = g((s) => (s.f[sel] >= 1 ? s.Tc[sel] : null)), mean = g((s) => (s.f[sel] >= 1 ? s.Tm[sel] : null));
    IM.plotLines($("#hT"), { series: [{ x: t, y: core, label: "core", w: 2.4 }, { x: t, y: mean, label: "mean", dash: [5, 4], w: 1.6 }, { x: t, y: wall, label: "layer next to the wall", w: 1.6 }, { x: [0, t[t.length - 1]], y: [R.E.Tnf, R.E.Tnf], label: "no-flow T", dash: [2, 4], w: 1.2 }, { x: [0, t[t.length - 1]], y: [R.E.Tej, R.E.Tej], label: "ejection T", dash: [8, 3], w: 1.2 }], xlabel: "time, s", ylabel: "Temperature, °C", height: 230, title: "Cooling history at the clicked cell" });
    IM.plotLines($("#hF"), { series: [{ x: t, y: g((s) => (s.f[sel] >= 1 ? s.fz[sel] : null)), label: "frozen layer per side", w: 2.4 }, { x: [0, t[t.length - 1]], y: [h, h], label: "half thickness", dash: [6, 4], w: 1.2 }], xlabel: "time, s", ylabel: "Frozen layer, mm", height: 230, title: "Solidification at the clicked cell" });
    IM.plotLines($("#hP"), { series: [{ x: t, y: g((s) => (s.f[sel] >= 1 ? s.p[sel] : null)), label: "pressure", w: 2.4 }, ...(R.gateFreeze ? [{ x: [R.gateFreeze, R.gateFreeze], y: [0, Math.max(1, ...g((s) => s.p[sel]))], label: "gate freeze", dash: [6, 4], w: 1.4 }] : [])], xlabel: "time, s", ylabel: "Pressure, MPa", height: 230, title: "Pressure history at the clicked cell" });
  }
  function drawAll() { if (!R) return; drawMap(); drawProfiles(); drawHistory(); }

  /* ---------------- report ---------------- */
  function report() {
    const rows = [`<tr class="used"><td>Material</td><td>Composition</td><td class="mono">${esc(EFF.name)}</td><td>used</td><td>${esc(comps.length > 1 ? "Blend or composite: effective viscosity, density and temperatures from the mixing rules." : "Pristine material.")}</td></tr>`];
    REG.filter((r) => r.type !== "calc").forEach((r) => {
      const a = avail(r), on = active(r); if (r.showFor && !a) return; let status, eff;
      if (!a) { status = "not on machine"; eff = "Not available on this machine type."; } else if (!on) { status = "excluded"; eff = r.off || "Not considered."; } else if (r.model === "stored") { status = "recorded"; eff = "Stored and drawn; solver hook planned."; } else { status = "used"; eff = r.note; }
      const v = r.type === "sw" ? (inc[r.id] ? "on" : "off") : r.type === "sel" ? (r.opts.find((o) => o[0] === val[r.id]) || [0, val[r.id]])[1] : val[r.id] + " " + (r.unit || "");
      rows.push(`<tr class="${status.replace(" ", "-")}"><td>${esc(r.g)}</td><td>${esc(r.label)}</td><td class="mono">${a && on ? esc(v) : "-"}</td><td>${status}</td><td>${esc(eff)}</td></tr>`);
    });
    $("#rep").innerHTML = `<table><thead><tr><th>Group</th><th>Input</th><th>Value</th><th>Status</th><th>Effect in this run</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
    const act = REG.filter((r) => r.type !== "calc" && active(r)), nUsed = act.filter((r) => r.model === "solver").length;
    $("#repsum").textContent = `${REG.filter((r) => r.type !== "calc").length} inputs: ${nUsed} drive the solver now, ${act.filter((r) => r.model === "stored").length} are recorded and drawn only, ${REG.filter((r) => r.type !== "calc" && !active(r) && !(r.showFor && !avail(r))).length} are off or not available.`;
  }

  /* ---------------- suggestions ---------------- */
  const score = (r) => (r.complete ? 0 : 100) + (r.pLimited ? 20 : 0) + (r.peakClamp > val.ton ? 20 : 0) + 8 * (r.shMax - r.shMin) + 0.15 * (r.tFill + r.cfg.tPack + val.tCool) + (r.coolNeeded === null ? 10 : Math.max(0, val.tCool - r.coolNeeded - r.cfg.tPack) * 0.4) + (r.gateFreeze && r.cfg.tPack ? Math.abs(r.gateFreeze - r.tPackEnd) * 0.8 : 0) + (r.surge > 1.5 ? 10 : 0) + (r.gmaxAll > (r.E.gmax || 1e5) ? 15 : 0);
  async function suggest() {
    const btn = $("#sugBtn"); btn.disabled = true; const out = $("#sugOut"); out.innerHTML = '<span class="note">Testing candidate changes…</span>';
    const base = score(R), cands = [], tryit = (label, ov) => cands.push([label, ov]);
    tryit("Raise melt temperature by 15 °C", { Tnoz: val.Tnoz + 15 }); tryit("Lower melt temperature by 15 °C", { Tnoz: val.Tnoz - 15 }); tryit("Raise mould temperature by 15 °C", { Tmold: val.Tmold + 15 }); tryit("Lower mould temperature by 10 °C", { Tmold: Math.max(10, val.Tmold - 10) });
    tryit("Injection speed, stage 1, at 100 %", { v1: 100 }); tryit("Injection speed, stage 1, at 40 %", { v1: 40 });
    if (A_("pPack")) { tryit("Packing pressure +10 MPa", { pPack: val.pPack + 10 }); tryit("Packing pressure −10 MPa", { pPack: Math.max(5, val.pPack - 10) }); }
    if (R.gateFreeze && A_("tPack")) tryit(`Packing time = gate freeze (${f1(R.gateFreeze - R.tFill, 1)} s)`, { tPack: Math.round((R.gateFreeze - R.tFill) * 2) / 2 });
    if (R.coolNeeded !== null) tryit(`Cooling time = needed + 1 s (${f1(R.coolNeeded + 1, 0)} s)`, { tCool: Math.max(2, Math.ceil(R.coolNeeded + 1)) });
    tryit("Gate width +4 mm", { gateW: val.gateW + 4 }); tryit("Gate thickness ratio 0.9", { gateTf: 0.9 }); tryit("Runner diameter +2 mm", { runD: val.runD + 2 });
    const res = []; for (const [label, ov] of cands) { await new Promise((r) => setTimeout(r, 15)); try { const c = buildCfg(ov), rr = FE.run(c); res.push({ label, ov, rr, d: score(rr) - base }); } catch (e) { /* skip */ } out.innerHTML = `<span class="note">Testing candidate changes… ${res.length} of ${cands.length}</span>`; }
    res.sort((a, b) => a.d - b.d); const top = res.filter((x) => x.d < -0.05).slice(0, 5);
    out.innerHTML = top.length ? `<div class="scroll"><table><thead><tr><th>Change</th><th>Fill</th><th>Pressure (cavity)</th><th>Shrinkage range</th><th>Cycle</th><th>Score</th><th></th></tr></thead><tbody>${top.map((x, i) => `<tr><td>${esc(x.label)}</td><td class="mono">${f1(x.rr.tFill, 2)} s</td><td class="mono">${f1(x.rr.peakP, 1)} MPa</td><td class="mono">${f1(x.rr.shMin, 2)} to ${f1(x.rr.shMax, 2)} %</td><td class="mono">${f1(x.rr.tFill + x.rr.cfg.tPack + (x.ov.tCool || val.tCool) + val.tOpen, 1)} s</td><td class="mono">${f1(score(x.rr), 1)} (now ${f1(base, 1)})</td><td><button class="small" data-apply="${i}">Apply</button></td></tr>`).join("")}</tbody></table></div><p class="note">The score penalises short shot, pressure or clamp limits, shrinkage spread, shear above the material limit, flow surge at switch-over, long cycle, cooling time far from need, and packing time far from gate freeze. Only single changes are tested; a full optimiser would search combinations.</p>` : '<p class="note">No single change improves the score: the set-up is near a local optimum for these moves.</p>';
    out.querySelectorAll("[data-apply]").forEach((b) => (b.onclick = () => { Object.assign(val, top[+b.dataset.apply].ov); refreshInputs(); drawDrawings(); run(); })); btn.disabled = false;
  }

  /* ---------------- playback and wiring ---------------- */
  function stopPlay() { clearInterval(playTimer); playTimer = 0; const b = $("#play"); if (b) b.textContent = "Play"; }
  function refreshAll() { refreshInputs(); drawDrawings(); }
  function init() {
    ADV.load(); computeEff(); applyMaterialDefaults(); Object.assign(val, FE.defaultDims.plate);
    buildInputs(); renderComp(); wireCust(); $("#fld").innerHTML = Object.entries(FIELDS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join(""); $("#fld").value = "Tm";
    $("#tl").oninput = (e) => { snapIdx = +e.target.value; drawAll(); };
    $("#play").onclick = () => { if (playTimer) return stopPlay(); if (snapIdx >= R.snaps.length - 1) snapIdx = 0; $("#play").textContent = "Pause"; playTimer = setInterval(() => { snapIdx++; if (snapIdx >= R.snaps.length) { snapIdx = R.snaps.length - 1; stopPlay(); } $("#tl").value = snapIdx; drawAll(); }, 70); };
    $("#fld").onchange = drawAll; $("#zr").oninput = drawProfiles;
    $("#v2d").onclick = () => { view = "2d"; $("#v2d").setAttribute("aria-pressed", true); $("#v3d").setAttribute("aria-pressed", false); drawAll(); }; $("#v3d").onclick = () => { view = "3d"; $("#v3d").setAttribute("aria-pressed", true); $("#v2d").setAttribute("aria-pressed", false); drawAll(); };
    $("#map").onclick = pickFromMap; $("#runBtn").onclick = run; $("#auto").onchange = (e) => (auto = e.target.checked); $("#sugBtn").onclick = suggest;
    $("#resetBtn").onclick = () => { resetVals(); comps = [{ id: "pp", g: 100 }]; computeEff(); applyMaterialDefaults(); Object.assign(val, FE.defaultDims.plate); renderComp(); refreshAll(); run(); };
    addEventListener("resize", () => { clearTimeout(ML._rz); ML._rz = setTimeout(drawAll, 150); });
    refreshInputs(); drawDrawings(); run();
  }
  ML.solver = { init, run, val, inc, comps: () => comps, getR: () => R, buildCfg, sel: (c) => { sel = c; drawAll(); }, setSnap: (i) => { snapIdx = i; $("#tl").value = i; drawAll(); }, suggest, setComps: (c) => { comps = c; compChanged(); } };
})();
