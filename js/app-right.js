/* MouldLab - results panel (Summary, Profiles, Cooling, Fill map / 3D, Properties, Research, Sources). */
(function () {
  const IM = globalThis.IM, A = IM.app, $ = A.$, esc = A.esc, f1 = A.f1, clone = A.clone;
  const SEV = { high: "fail", medium: "warn", low: "ok" };
  const rng = (a, d) => (a ? `${f1(a[0], d)} – ${f1(a[1], d)}` : "-");

  /* ---------------- Summary ---------------- */
  A.overall = function (res) {
    if (!res || res.error) return ["fail", res && res.error ? "cannot run" : "no result"];
    const f = res.checks.filter((c) => c.status === "fail").length, w = res.checks.filter((c) => c.status === "warn").length, hi = res.defects.filter((d) => d.level === "high").length, me = res.defects.filter((d) => d.level === "medium").length;
    if (f || hi) return ["fail", `not feasible as set (${f} failed checks, ${hi} severe defects)`];
    if (w || me) return ["warn", `feasible with warnings (${w} warnings, ${me} medium defects)`];
    return ["ok", "feasible: all checks passed"];
  };
  const LVL = { ok: ["ok", "Feasible"], usable: ["warn", "Usable, not ideal"], compat: ["warn", "Needs compatibiliser"], poor: ["fail", "Poor"], infeasible: ["fail", "Not practical"] };
  const THL = { miscible: "miscible", partial: "partially miscible", immiscible: "immiscible" };
  function miscCard(res) {
    const v = res.bm.verdict; if (!v || res.bm.items.length < 2) return "";
    const L = LVL[v.level] || ["warn", v.level];
    return `<div class="card"><h3>Miscibility (physics) and practical feasibility</h3><div class="row"><span class="pill ${L[0]}">${L[1]}</span><span class="note">${esc(v.explain || "")}</span></div>${v.pairs && v.pairs.length ? `<div class="scroll"><table><thead><tr><th>Pair</th><th>Physics</th><th>In practice</th></tr></thead><tbody>${v.pairs.map((p) => `<tr><td>${esc(p.a)} / ${esc(p.b)}</td><td>${THL[p.th] || p.th}<div class="note" style="margin:0">χ ${p.chi.toFixed(3)} vs χc ${p.chic.toFixed(3)}</div></td><td><span class="pill ${(LVL[p.pr] || ["warn"])[0]}">${(LVL[p.pr] || [0, p.pr])[1]}</span><div class="note" style="margin:0">${esc(p.note)}</div></td></tr>`).join("")}</tbody></table></div>` : ""}${(v.reasons || []).length ? `<ul class="note">${v.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}</div>`;
  }
  function sumTab(res) {
    if (res.error) return `<div class="banner fail"><b>Cannot run</b><div>${esc(res.error)}</div></div>`;
    const [lv, txt] = A.overall(res), P = A.S.proc, sh = res.shrink;
    const kp = (l, v, u) => `<div class="kpi"><small>${l}</small><b>${v}</b><small>${u || ""}</small></div>`;
    let h = `<div class="banner ${lv}"><b>${esc(txt)}</b><div class="note" style="margin:4px 0 0">${esc(res.E.name)} in ${esc(A.S.machine.name)}, ${esc(IM.shapes[A.S.geo.shape].name)}.</div></div>
    <div class="card"><h3>Key results</h3><div class="grid2">
      ${kp("Cycle time", f1(res.tCycle, 1) + " s", `fill ${f1(res.tFill, 2)} + pack ${f1(P.tPack, 1)} + cool ${f1(P.tCool, 1)} + open ${f1(P.tOpen, 1)}`)}
      ${kp(res.E.hasCure ? "Cure time needed" : "Cooling time needed", f1(res.tCoolReq, 1) + " s", "after packing, to ejection")}
      ${kp("Gate freeze", f1(res.tGate, 1) + " s", "core freezes " + f1(res.tCoreFreeze, 1) + " s")}
      ${kp("Injection pressure", f1(res.dP.total / 1e6, res.dP.total / 1e6 < 10 ? 1 : 0) + " MPa", "machine max " + A.S.machine.Pmax)}
      ${kp("Clamp force", f1(res.clamp.Freq_t, 1) + " t", "machine " + A.S.machine.clamp + " t")}
      ${kp("Shot mass", f1(res.mass.shot, 1) + " g", "part " + f1(res.mass.part, 1) + " g")}
      ${kp("Shrinkage flow / cross", f1(sh.linFlow, 2) + " / " + f1(sh.linCross, 2) + " %", "mean linear " + f1(sh.lin, 2) + " %")}
      ${kp("Warpage (indicative)", f1(res.warp.bow, 2) + " mm", "bow over length")}
      ${kp("Max shear / strain rate", res.gMax.toExponential(1), "1/s (limit " + res.E.gmax.toExponential(0) + ")")}
      ${kp("Viscosity at the gate", (+res.sections.gate.etaMean[res.sections.gate.etaMean.length - 1]).toPrecision(3) + " Pa·s", "gate shear " + res.gGate.toExponential(1) + " 1/s")}
      ${kp("Elastic modulus", rng(res.props.E, 2) + " GPa", res.props.stage || "")}
      ${kp("Tensile strength", rng(res.props.uts, 0) + " MPa", "break strain " + rng(res.props.eb, 0) + " %")}</div>
      <p class="note">Computed in ${res.ms} ms.</p></div>`;
    h += miscCard(res);
    h += `<div class="card"><h3>Shrinkage against literature</h3><p class="note" style="margin:0">Predicted mean linear shrinkage <b>${f1(sh.lin, 2)} %</b>; literature range for this material about <b>${rng(sh.lit, 1)} %</b>. ${sh.inLit ? '<span class="pill ok">within range</span>' : '<span class="pill warn">outside range: calibrate</span> The shrinkage model is generic (not fitted to this grade). Enter a measured shrinkage and compare, or fit your own data in the Data tab.'}</p>`;
    if (res.sinter) { const s = res.sinter; h += `<p class="note">Powder feedstock: green (moulded) shrinkage ${f1(s.green * 100, 2)} % plus sintering shrinkage ${f1(s.lin * 100, 1)} % gives total ${f1(s.total * 100, 1)} %. Make the cavity <b>${f1((s.cavityScale - 1) * 100, 1)} %</b> larger in every direction (scale ${s.cavityScale.toFixed(3)}). ${esc(res.props.sinterNote || "")}</p>`; }
    h += `</div><div class="card"><h3>Feasibility checks</h3><div class="scroll"><table><thead><tr><th></th><th>Check</th><th>Value</th><th>Limit</th></tr></thead><tbody>${res.checks.map((c) => `<tr title="${esc(c.msg)}"><td><span class="dot ${c.status}"></span></td><td>${esc(c.label)}<div class="note" style="margin:0">${esc(c.msg)}</div></td><td class="mono">${esc(c.value)}</td><td class="mono">${esc(c.limit)}</td></tr>`).join("")}</tbody></table></div></div>`;
    h += `<div class="card"><h3>Predicted defects</h3>${res.defects.length ? `<div class="scroll"><table><thead><tr><th>Defect</th><th>Severity</th><th>Where / why</th></tr></thead><tbody>${res.defects.map((d) => `<tr><td>${esc(d.name)}</td><td><div class="bar ${SEV[d.level]}"><i style="width:${Math.round(d.sev * 100)}%"></i></div><span class="note">${d.level} (${d.sev.toFixed(2)})</span></td><td><b>${esc(d.where)}</b><div class="note" style="margin:0">${esc(d.why)}</div></td></tr>`).join("")}</tbody></table></div>` : `<p class="note">No defect indicators above the reporting threshold.</p>`}
      <p class="note">Defect severities are rule-based indicators from the solved flow, thermal and pressure results, not full 3D defect simulations.</p></div>
    <div class="card"><h3>Download</h3><div class="row"><button class="small" id="dlPdf">Report (PDF)</button><button class="small" id="dlCsv">Results (CSV)</button><span id="dlMsg" class="note"></span></div><p class="note">Every chart in the other tabs has Save image and Copy image buttons under it.</p></div>
    <div class="card"><h3>Suggested modifications</h3><div class="row"><button class="primary small" id="sugBtn">Suggest changes</button><button class="small" id="autoBtn">Auto set-up from material</button><span id="sugProg" class="note"></span></div><div id="sugOut"></div>
      <p class="note">Each suggestion is tried by re-running the simulation; only changes that improve the overall defect/check score are shown. Apply one, or change values by hand; the tool re-runs.</p></div>`;
    return h;
  }
  function bindSum() {
    const sb = $("#sugBtn"); if (!sb) return;
    const dm = (t) => { const e = $("#dlMsg"); if (e) e.textContent = t; };
    $("#dlPdf").onclick = async () => { if (!globalThis.ML || !ML.exp) return; dm("building the PDF…"); try { await ML.exp.pdf(A.res, A.S); dm("PDF created."); } catch (e) { dm("PDF failed: " + e.message); } };
    $("#dlCsv").onclick = () => { try { ML.download("mouldlab-results.csv", ML.exp.csv(A.res, A.S), "text/csv"); dm("CSV created."); } catch (e) { dm("CSV failed: " + e.message); } };
    $("#autoBtn").onclick = () => { IM.autoProcess2(A.S); A.refreshLeft(); A.touch(true); };
    sb.onclick = async () => {
      const out = $("#sugOut"), pr = $("#sugProg"); out.innerHTML = ""; sb.disabled = true;
      const list = await IM.suggest(A.S, A.res, (f) => (pr.textContent = `testing… ${Math.round(f * 100)} %`));
      pr.textContent = ""; sb.disabled = false;
      out.innerHTML = list.length ? `<div class="scroll"><table><thead><tr><th>Change</th><th>Score before → after</th><th></th></tr></thead><tbody>${list.map((s, i) => `<tr><td>${esc(s.label)}${s.newTop ? `<div class="note" style="margin:0">Largest remaining defect: ${esc(s.newTop.name)} (${s.newTop.sev.toFixed(2)})</div>` : ""}</td><td class="mono">${s.before.toFixed(2)} → ${s.after.toFixed(2)}</td><td><button class="small" data-apply="${i}">Apply</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="note">No single change from the built-in list improves the result. Try a combination by hand, or a different gate, material or machine.</p>`;
      out.querySelectorAll("[data-apply]").forEach((b) => (b.onclick = () => { A.S = list[+b.dataset.apply].state; IM.cadMesh = IM.cadMesh; A.refreshLeft(); A.touch(true); }));
    };
  }

  /* ---------------- Profiles ---------------- */
  const QTY = { T: ["Temperature, °C", false], v: ["Velocity, m/s", false], g: ["Shear rate, 1/s", true], eta: ["Viscosity, Pa·s", true], P: ["Pressure, MPa", false] };
  function secList(res) {
    const s = res.sections, L = [["hopper", "Hopper"], ["barrel", "Barrel and screw"], ["nozzle", "Nozzle"], ["sprue", "Sprue"], ["runner", "Main runner"]];
    if (s.branch) L.push(["branch", "Branch runner"]); L.push(["gate", "Gate"], ["cavity", "Cavity (along flow path / mid-section)"], ["ejection", "Part at ejection"]); return L;
  }
  function profTab(res) {
    const st = A.prof || (A.prof = { sec: "cavity", q: "T", view: "axial" });
    return `<div class="card"><h3>Profiles in every section</h3><div class="row">
      <label>Section <select id="pSec">${secList(res).map(([k, n]) => `<option value="${k}"${k === st.sec ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      <label>Quantity <select id="pQ">${Object.entries(QTY).map(([k, v]) => `<option value="${k}"${k === st.q ? " selected" : ""}>${v[0]}</option>`).join("")}</select></label>
      <label>View <select id="pV"><option value="axial"${st.view === "axial" ? " selected" : ""}>Along the flow path</option><option value="cross"${st.view === "cross" ? " selected" : ""}>Across the section (centre to wall)</option></select></label></div>
      <canvas id="pCv" height="300" aria-label="Profile plot"></canvas><div id="pNote" class="note"></div><div id="pTab"></div></div>`;
  }
  function drawProf(res) {
    const st = A.prof, cv = $("#pCv"); if (!cv) return;
    const note = $("#pNote"), tab = $("#pTab"); tab.innerHTML = ""; note.textContent = "";
    const sec = res.sections[st.sec], q = st.q, [ql, logy] = QTY[q];
    if (st.sec === "hopper") { cv.style.display = "none"; note.textContent = `${sec.note} Temperature ${f1(sec.T, 0)} °C; moisture state: ${sec.moisture}.`; return; }
    cv.style.display = "block";
    if (st.sec === "barrel") {
      const x = sec.z; let ser;
      if (q === "T") ser = [{ x, y: sec.Tset, label: "set-point", dash: [4, 3] }, { x, y: sec.T, label: "material" }]; else if (q === "g") ser = [{ x, y: sec.g, label: "metering-zone shear" }]; else if (q === "eta") ser = [{ x, y: sec.eta, label: "melt viscosity" }]; else if (q === "P") ser = [{ x, y: sec.P, label: "back pressure" }]; else ser = [{ x, y: sec.v, label: "screw surface speed" }];
      IM.plotLines(cv, { series: ser, logy, xlabel: "position along the screw (x D from the feed end)", ylabel: ql, height: 300 });
      note.textContent = `${sec.note} Melt fraction reaches ${f1(sec.meltFrac[40] * 100, 0)} % at the screw tip; estimated shear heating ≈ ${f1(sec.dTshear, 1)} K. Viscosity and shear rate are only plotted where the material is molten.`; return;
    }
    if (st.sec === "ejection") {
      const e = sec; if (q !== "T") { cv.style.display = "none"; note.textContent = "At ejection the material is solid or cured: only the temperature profile is meaningful."; return; }
      IM.plotLines(cv, { series: [{ x: e.r.map((r) => r), y: e.T, label: "t = " + f1(e.t, 1) + " s" }], xlabel: "position through half-thickness (0 = centre, 1 = wall)", ylabel: ql, marks: [], height: 300 });
      note.textContent = `Centre ${f1(e.T[0], 0)} °C, wall ${f1(e.T[e.T.length - 1], 0)} °C at ${f1(e.t, 1)} s; ejection limit ${f1(res.E.Tej, 0)} °C.`; return;
    }
    let segs = [], plan = null;
    if (st.sec === "cavity") {
      const main = sec.main; if (!main) { note.textContent = "No flow front."; return; }
      plan = main.plan; const fr = main.segOut || main.segs.map((s) => s.sg);
      const picks = [0, Math.floor(fr.length / 2), fr.length - 1].filter((v, i, a) => a.indexOf(v) === i);
      segs = picks.map((i, k) => ({ sg: fr[i], label: k === 0 ? "start of cavity" : i === fr.length - 1 ? "end of flow" : "middle" }));
    } else segs = [{ sg: sec, label: "" }];
    if (st.view === "axial") {
      let ser;
      if (plan) {
        const o = plan.x.map((v, i) => i).sort((a, b) => plan.x[a] - plan.x[b]), X = o.map((i) => plan.x[i]), pick = (arr) => o.map((i) => arr[i]);
        ser = { T: [{ x: X, y: pick(plan.Tb), label: "bulk melt" }], v: [{ x: X, y: pick(plan.vmean), label: "mean" }], g: [{ x: X, y: pick(plan.gmax), label: "maximum" }], eta: [{ x: X, y: pick(plan.eta), label: "mean" }], P: [{ x: X, y: pick(plan.P), label: "pressure (front = 0)" }] }[q];
        if (q === "T") ser.push({ x: X, y: pick(plan.frozen).map(() => res.E.Tnf), label: "no-flow temperature", dash: [4, 3], w: 1 });
        IM.plotLines(cv, { series: ser, logy, xlabel: "position along part, mm", ylabel: ql, height: 300 });
      } else {
        const z = sec.z.map((v) => v * 1e3);
        ser = { T: [{ x: z, y: sec.Tb, label: "bulk" }, { x: z, y: sec.Tcenter, label: "centre" }, { x: z, y: sec.Twall, label: "wall side" }], v: [{ x: z, y: sec.vmean, label: "mean" }], g: [{ x: z, y: sec.gmax, label: "maximum" }, { x: z, y: sec.gwall, label: "wall" }], eta: [{ x: z, y: sec.etaMean, label: "mean (wall layer)" }], P: [{ x: z, y: sec.P.map((p) => p / 1e6), label: "pressure" }] }[q];
        IM.plotLines(cv, { series: ser, logy, xlabel: "length along the section, mm", ylabel: ql, height: 300 });
      }
    } else {
      const ser = []; const key = { T: "T", v: "v", g: "g", eta: "eta" }[q];
      if (!key) { cv.style.display = "none"; note.textContent = "Pressure is uniform across a section (thin-gap approximation); choose another quantity."; return; }
      segs.forEach((sg) => { const pr = sg.sg.profiles; if (!pr) return; Object.keys(pr).map(parseFloat).sort((a, b) => a - b).forEach((k) => { const p = pr[k]; if (!p[key]) return; ser.push({ x: p.r, y: p[key], label: (sg.label ? sg.label + ", " : "") + Math.round(k * 100) + "% of length" }); }); });
      IM.plotLines(cv, { series: ser, logy, xlabel: "position across the section (0 = centre, 1 = wall)", ylabel: ql, height: 300 });
      note.textContent = "Near the wall the melt is coldest and most viscous (frozen layer); shear rate peaks between the centre and the wall.";
    }
    // key numbers table
    const rows = [];
    segs.forEach((sg) => { const s = sg.sg; if (!s || !s.Tb) return; const n = s.Tb.length - 1; rows.push(`<tr><td>${esc(sg.label || "section")}</td><td class="mono">${f1(s.Tb[0], 0)} → ${f1(s.Tb[n], 0)}</td><td class="mono">${f1(s.dP / 1e6, 1)}</td><td class="mono">${(+s.vmean[n]).toPrecision(3)}</td><td class="mono">${Math.max(...s.gmax).toExponential(1)}</td><td class="mono">${f1(s.tauw[n] / 1e3, 0)}</td><td class="mono">${f1(s.frozen[n] * 1e3, 2)}</td></tr>`); });
    if (rows.length) tab.innerHTML = `<div class="scroll"><table><thead><tr><th>Position</th><th>Bulk T in → out, °C</th><th>ΔP, MPa</th><th>v mean, m/s</th><th>γ̇ max, 1/s</th><th>Wall stress, kPa</th><th>Frozen layer, mm</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  }

  /* ---------------- Cooling ---------------- */
  function coolTab(res) {
    return `<div class="card"><h3>Through-thickness temperature history</h3><canvas id="cHeat" height="300"></canvas><p class="note">Centre (0) to mould wall (1) against time from the end of filling. White dashed lines: gate freeze, set ejection time and the time the part actually reaches the ejection temperature.</p></div>
    <div class="card"><h3>Centre, mean and surface temperature</h3><canvas id="cLines" height="260"></canvas></div>
    <div class="card"><h3>Heat diffusion into the melt</h3><canvas id="cDiff" height="230"></canvas><p class="note">Thermal penetration depth 2√(αt) from each mould wall compared with the half-thickness. When it reaches the half-thickness the whole section feels the wall. Molecular (mass) diffusion across weld lines or between blend phases is not solved; weld-line strength uses a knock-down factor.</p></div>
    <div class="card"><h3>${res.E.hasCure ? "Cure degree" : "Solidified (frozen) layer"}</h3><canvas id="cFr" height="230"></canvas><p class="note" id="cNote"></p></div>`;
  }
  function drawCool(res) {
    const c = res.cool, P = A.S.proc, tE = P.tPack + P.tCool;
    const sn = c.snaps, N = sn[0].T.length;
    const data = []; for (let j = 0; j < N; j++) data.push(sn.map((s) => s.T[j]));
    const tmax = sn[sn.length - 1].t, mk = [{ x: Math.min(res.tGate, tmax), label: "gate freeze" }, { x: Math.min(tE, tmax), label: "set eject", row: 1 }];
    if (res.tReq && res.tReq <= tmax) mk.push({ x: res.tReq, label: res.E.hasCure ? "90% cure" : "reaches T eject", row: 2 });
    IM.plotHeat($("#cHeat"), { data, xr: [0, tmax], yr: [0, 1], xlabel: "time, s", ylabel: "position (0 centre, 1 wall)", clabel: "°C", marks: mk, height: 300 });
    const lim = (v) => c.t.map(() => v);
    IM.plotLines($("#cLines"), { series: [{ x: c.t, y: c.Tc, label: "centre" }, { x: c.t, y: c.Tavg, label: "mean" }, { x: c.t, y: c.Ts || c.Tc, label: "surface" }, { x: c.t, y: lim(res.E.Tnf), label: "no-flow", dash: [4, 3], w: 1 }, { x: c.t, y: lim(res.E.Tej), label: "eject limit", dash: [2, 3], w: 1 }], xlabel: "time, s", ylabel: "°C", marks: mk.slice(0, 2), height: 260 });
    { const E = res.E, al = E.k / (E.rhoM * E.cpEff(A.S.proc.Tb[3])), hh = (res.G.h / 2) * 1e3; IM.plotLines($("#cDiff"), { series: [{ x: c.t, y: c.t.map((t) => 2 * Math.sqrt(al * t) * 1e3), label: "heat penetration depth, mm" }, { x: c.t, y: c.t.map(() => hh), label: "half thickness", dash: [4, 3], w: 1 }], xlabel: "time, s", ylabel: "mm", marks: mk.slice(0, 1), height: 230 }); }
    if (res.E.hasCure) { IM.plotLines($("#cFr"), { series: [{ x: c.t, y: c.aC.map((v) => v * 100), label: "centre" }, { x: c.t, y: c.aAvg.map((v) => v * 100), label: "mean" }], xlabel: "time, s", ylabel: "cure degree, %", yr: [0, 100], marks: mk.slice(0, 2), height: 230 }); $("#cNote").textContent = `Centre reaches 90 % cure at ${f1(res.tReq, 1)} s after the end of filling.`; }
    else { IM.plotLines($("#cFr"), { series: [{ x: c.t, y: c.frozen.map((v) => v * 1e3), label: "frozen layer per side, mm" }, { x: c.t, y: c.t.map(() => (res.G.h / 2) * 1e3), label: "half thickness", dash: [4, 3], w: 1 }], xlabel: "time, s", ylabel: "mm", marks: mk.slice(0, 2), height: 230 }); $("#cNote").textContent = `Core stays molten until ${f1(res.tCoreFreeze, 1)} s. A gate that freezes first (${f1(res.tGate, 1)} s) seals the cavity before the core has solidified: shrinkage then draws on the core and can cause sink or voids.`; }
  }

  /* ---------------- Fill map / 3D ---------------- */
  const FQ = { T: ["Bulk temperature, °C", "Tb"], Pp: ["Packing (hold) pressure, MPa", "Pp"], g: ["Shear rate, 1/s", "gmax"], eta: ["Viscosity, Pa·s", "eta"], P: ["Pressure, MPa", "P"], v: ["Velocity, m/s", "vmean"], fz: ["Frozen layer, mm", "frozen"] };
  function fieldFns(res, q) {
    if (q === "Pp") {
      const G = res.G, L = G.L * 1e3, gp = (A.S.geo.gatePos.length ? A.S.geo.gatePos : [0]).map((p) => (p / 100) * L), pk = res.pack, hi = pk.PholdGate / 1e6, lo = pk.PholdEnd / 1e6;
      const dist = (x) => Math.min(...gp.map((g) => Math.abs(x - g))); let dm = 1; for (let i = 0; i <= 100; i++) dm = Math.max(dm, dist((i / 100) * L));
      return { fn: (x) => hi - (hi - lo) * Math.min(1, dist(x) / dm), lo: Math.min(lo, hi), hi: Math.max(lo, hi) + 1e-6, rv: A.S.proc.pPack };
    }
    const key = FQ[q][1], pts = [];
    res.primary.fronts.forEach((f) => { const p = f.plan; p.x.forEach((x, i) => pts.push([x, p[key][i]])); });
    pts.sort((a, b) => a[0] - b[0]);
    const off = q === "P" ? (res.dP.total - res.dP.cavity) / 1e6 : 0;
    const fn = (x) => { if (!pts.length) return 0; let lo = 0, hi = pts.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][0] < x) lo = m; else hi = m; } const a = pts[lo], b = pts[hi]; const t = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return a[1] + t * (b[1] - a[1]) + off; };
    const vals = pts.map((p) => p[1] + off), lo = Math.min(...vals), hi = Math.max(...vals);
    const runner = res.sections.runner;
    const rv = { T: runner.Tb.reduce((s, v) => s + v, 0) / runner.Tb.length, g: Math.max(...runner.gmax), eta: runner.etaMean[Math.floor(runner.etaMean.length / 2)], P: res.dP.total / 1e6 * 0.9, v: runner.vmean[0], fz: runner.frozen[0] * 1e3 }[q];
    return { fn, lo: Math.min(lo, rv), hi: Math.max(hi, rv), rv };
  }
  function fillTab(res) {
    const st = A.fill || (A.fill = { q: "T", t: 1, mode: "2D", playing: false });
    return `<div class="card"><h3>Fill and field map</h3><div class="row">
      <label>Field <select id="fQ">${Object.entries(FQ).map(([k, v]) => `<option value="${k}"${k === st.q ? " selected" : ""}>${v[0]}</option>`).join("")}</select></label>
      <span class="tabs" style="border:0"><button id="m2" aria-selected="${st.mode === "2D"}">2D</button><button id="m3" aria-selected="${st.mode === "3D"}">3D</button></span>
      <button class="small" id="fPlay">▶ Play</button></div>
      <div class="row"><label style="flex:1">Time <input type="range" id="fT" min="0" max="1" step="0.005" value="${st.t}" style="width:100%"></label><span class="mono" id="fTv"></span></div>
      <canvas id="fCv" height="260" class="${st.mode === "2D" ? "" : "hide"}" aria-label="2D field map"></canvas><div id="stage" class="stage ${st.mode === "3D" ? "" : "hide"}" aria-label="3D view"></div>
      <p class="note" id="fNote"></p></div>`;
  }
  function drawFill(res) {
    const st = A.fill, q = st.q, F = fieldFns(res, q), tF = res.tFill, tt = st.t * tF;
    $("#fTv").textContent = `${f1(tt, 2)} s of ${f1(tF, 2)} s fill`;
    const tm = res.tmap, fillT = (x) => { let lo = 0, hi = tm.x.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tm.x[m] < x) lo = m; else hi = m; } const a = tm.t[lo], b = tm.t[hi], dx = tm.x[hi] - tm.x[lo]; return dx > 0 ? a + (b - a) * Math.min(1, Math.max(0, (x - tm.x[lo]) / dx)) : a; };
    $("#fNote").textContent = `${FQ[q][0]}: scale ${(+F.lo).toPrecision(3)} to ${(+F.hi).toPrecision(3)}. The colour shows the solved field at the flow position; unfilled regions are grey. The runner/sprue colour is the mean runner value.`;
    if (st.mode === "2D") {
      const cv = $("#fCv"), w = cv.clientWidth || 600, h = 260, dpr = window.devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      const G = res.G, L = G.L * 1e3, Wm = Math.max(...G.Ws) * 1e3, sc = Math.min((w - 90) / L, (h - 90) / Wm), ox = 20, oy = 16;
      const grey = getComputedStyle(document.documentElement).getPropertyValue("--line").trim() || "#ccc";
      const nx = 160;
      for (let i = 0; i < nx; i++) {
        const x0 = (i / nx) * L, x1 = ((i + 1) / nx) * L, xm = (x0 + x1) / 2, idx = Math.round((xm / L) * G.nx), W = G.Ws[Math.min(G.nx, idx)] * 1e3;
        if (fillT(xm) <= tt) { const col = IM.cmap((F.fn(xm) - F.lo) / (F.hi - F.lo || 1)); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; } else c.fillStyle = grey;
        c.fillRect(ox + x0 * sc, oy + (Wm - W) / 2 * sc, (x1 - x0) * sc + 0.6, W * sc);
      }
      const rc = IM.cmap((F.rv - F.lo) / (F.hi - F.lo || 1)); c.fillStyle = `rgb(${rc[0]},${rc[1]},${rc[2]})`;
      A.S.geo.gatePos.forEach((p) => { const x = ox + (p / 100) * L * sc, y = oy + Wm * sc; c.fillRect(x - 3, y, 6, 36); c.fillRect(x - 7, y + 36, 14, 6); });
      for (let k = 0; k < 40; k++) { const col = IM.cmap(1 - k / 40); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(w - 30, 16 + k * 4.5, 12, 4.5); }
      c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(); c.font = "14px 'Times New Roman',Times,serif"; c.textAlign = "right"; c.fillText((+F.hi).toPrecision(3), w - 34, 26); c.fillText((+F.lo).toPrecision(3), w - 34, 194);
    } else {
      if (!IM.view3d.ready) { if (!IM.view3d.init($("#stage"))) return; }
      if (A._built !== res) { IM.view3d.build(res, A.S); A._built = res; }
      IM.view3d.paint(F.fn, fillT, tt, F.lo, F.hi, F.rv);
    }
  }
  function bindFill(res) {
    const st = A.fill;
    $("#fQ").onchange = (e) => { st.q = e.target.value; drawFill(A.res); };
    $("#fT").oninput = (e) => { st.t = +e.target.value; drawFill(A.res); };
    $("#m2").onclick = () => { st.mode = "2D"; A.renderRight(); };
    $("#m3").onclick = () => { st.mode = "3D"; A.renderRight(); };
    $("#fPlay").onclick = (e) => {
      if (st.playing) { st.playing = false; e.target.textContent = "▶ Play"; return; }
      st.playing = true; e.target.textContent = "❚❚ Pause"; if (st.t >= 1) st.t = 0;
      const step = () => { if (!st.playing || !$("#fT")) { st.playing = false; return; } st.t = Math.min(1, st.t + 0.012); $("#fT").value = st.t; drawFill(A.res); if (st.t >= 1) { st.playing = false; const b = $("#fPlay"); if (b) b.textContent = "▶ Play"; return; } requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
  }

  /* ---------------- Properties ---------------- */
  function propTab(res) {
    const p = res.props, E = res.E, bar = (r, scale) => (r ? `<div class="rng" aria-hidden="true"><i style="left:${Math.min(95, (r[0] / scale) * 100)}%;width:${Math.max(3, ((r[1] - r[0]) / scale) * 100)}%"></i></div>` : "");
    const row = (name, r, unit, d, scale) => (r ? `<tr><td>${name}</td><td class="mono">${rng(r, d)} ${unit}</td><td>${bar(r, scale || r[1] * 1.15)}</td></tr>` : "");
    let h = `<div class="card"><h3>Predicted properties of the finished part (${esc(p.stage || "as moulded")})</h3><div class="scroll"><table><thead><tr><th>Property</th><th>Range</th><th></th></tr></thead><tbody>
      ${row("Elastic modulus", p.E, "GPa", 2)}${p.Eflow ? `<tr><td>Modulus along flow</td><td class="mono">${rng(p.Eflow, 2)} GPa</td><td></td></tr>` : ""}${p.Etrans ? `<tr><td>Modulus across flow</td><td class="mono">${rng(p.Etrans, 2)} GPa</td><td></td></tr>` : ""}
      ${row("Yield strength", p.ys, "MPa", 0)}${row("Tensile strength", p.uts, "MPa", 0)}${p.utsWeld ? row("Tensile strength at a weld line", p.utsWeld, "MPa", 0) : ""}${row("Elongation at break", p.eb, "%", 1)}</tbody></table></div>
      <p class="note">${esc(p.basis)}</p></div>`;
    h += `<div class="card"><h3>How to read these numbers</h3><ul class="note"><li>Ranges are family-typical values combined with the mixing rules named above. They are not a grade datasheet.</li>${p.weldKnock && p.weldKnock[0] < 1 ? `<li>A weld line is present: strength knock-down factor ${p.weldKnock[0].toFixed(2)}–${p.weldKnock[1].toFixed(2)} applied.</li>` : ""}<li>Moulding conditions (crystallinity, orientation, moisture) change real properties; this version does not feed the process history back into modulus or strength except through fibre orientation.</li>${E.sinter ? `<li>${esc(p.sinterNote)}</li>` : ""}</ul></div>`;
    return h;
  }

  /* ---------------- Research ---------------- */
  const PARAMS = [["Tmelt", "Melt temperature, °C", 0], ["proc.Tmold", "Mould temperature, °C", 0], ["proc.pPack", "Packing pressure, MPa", 0], ["proc.tPack", "Packing time, s", 0], ["proc.tCool", "Cooling / cure time, s", 0], ["proc.fillPct", "Injection rate, %", 0], ["geo.dims.h", "Part thickness, mm", 0], ["geo.gate.H", "Gate depth, mm", 0], ["geo.gate.D", "Gate diameter, mm", 0], ["geo.runner.D", "Runner diameter, mm", 0], ["proc.rpm", "Screw speed, rpm", 0]];
  const OUTS = { lin: ["Mean linear shrinkage, %", (r) => r.shrink.lin], flow: ["Shrinkage along flow, %", (r) => r.shrink.linFlow], cycle: ["Cycle time, s", (r) => r.tCycle], dP: ["Injection pressure, MPa", (r) => r.dP.total / 1e6], clamp: ["Clamp force, t", (r) => r.clamp.Freq_t], tReq: ["Cooling time needed, s", (r) => r.tCoolReq], tGate: ["Gate freeze time, s", (r) => r.tGate], bow: ["Warpage bow, mm", (r) => r.warp.bow], gmax: ["Max shear rate, 1/s", (r) => r.gMax], score: ["Defect/check score", (r) => IM.score(r)], Tfront: ["Melt temperature at flow end, °C", (r) => r.Tfront] };
  function setParam(S, key, v) { if (key === "Tmelt") { const d = v - S.proc.Tb[3]; S.proc.Tb = S.proc.Tb.map((x) => x + d); } else A.setP(S, key, v); }
  function getParam(S, key) { return key === "Tmelt" ? S.proc.Tb[3] : A.getP(S, key); }
  function resTab() {
    const opts = (sel) => PARAMS.map(([k, n]) => `<option value="${k}"${k === sel ? " selected" : ""}>${n}</option>`).join("");
    const oo = (sel) => Object.entries(OUTS).map(([k, v]) => `<option value="${k}"${k === sel ? " selected" : ""}>${v[0]}</option>`).join("");
    const rs = A.rs || (A.rs = { p1: "Tmelt", p2: "proc.Tmold", out: "lin" });
    return `<div class="card"><h3>Parameter sweep (design of experiments)</h3>
      <div class="row"><label>Parameter 1 <select id="s1">${opts(rs.p1)}</select></label><label>from <input type="number" id="s1a" style="width:90px"></label><label>to <input type="number" id="s1b" style="width:90px"></label><label>steps <input type="number" id="s1n" value="9" min="3" max="25" style="width:64px"></label></div>
      <div class="row"><label>Parameter 2 (optional) <select id="s2"><option value="">none</option>${opts(rs.p2)}</select></label><label>from <input type="number" id="s2a" style="width:90px"></label><label>to <input type="number" id="s2b" style="width:90px"></label><label>steps <input type="number" id="s2n" value="7" min="3" max="15" style="width:64px"></label></div>
      <div class="row"><label>Output <select id="sO">${oo(rs.out)}</select></label><button class="primary small" id="sGo">Run sweep</button><button class="small" id="sCopy">Copy table as CSV</button></div>
      <canvas id="sCv" height="280" class="hide"></canvas><div id="sMsg" class="note"></div></div>
    <div class="card"><h3>Compare runs</h3><div class="row"><button class="small" id="svRun">Save current run</button><button class="small" id="svCopy">Copy CSV</button><button class="small danger" id="svClr">Clear</button></div><div id="svTab" class="scroll"></div></div>
    <div class="card"><h3>Simple optimiser</h3><p class="note">Hill-climbing search over melt and mould temperature, packing pressure, injection rate and cooling time to minimise the defect/check score first and the cycle time second. A hint, not a guarantee; check the result.</p><div class="row"><button class="primary small" id="opGo">Optimise</button><span id="opProg" class="note"></span></div><div id="opOut"></div></div>`;
  }
  function bindRes() {
    const S = A.S, rs = A.rs;
    const init = (sel, a, b) => { const k = $(sel).value; if (!k) return; const v = getParam(S, k); if (v == null) return; $(a).value = +(v * 0.85).toPrecision(4); $(b).value = +(v * 1.15).toPrecision(4); };
    init("#s1", "#s1a", "#s1b"); $("#s1").onchange = () => init("#s1", "#s1a", "#s1b"); $("#s2").onchange = () => init("#s2", "#s2a", "#s2b");
    let last = null;
    $("#sGo").onclick = () => {
      const k1 = $("#s1").value, k2 = $("#s2").value, o = $("#sO").value, n1 = +$("#s1n").value, n2 = k2 ? +$("#s2n").value : 1, msg = $("#sMsg");
      const a1 = +$("#s1a").value, b1 = +$("#s1b").value, a2 = +$("#s2a").value, b2 = +$("#s2b").value;
      rs.p1 = k1; rs.p2 = k2 || rs.p2; rs.out = o; const g = [], X = [], Y = [];
      for (let i = 0; i < n1; i++) X.push(a1 + ((b1 - a1) * i) / (n1 - 1));
      if (k2) for (let j = 0; j < n2; j++) Y.push(a2 + ((b2 - a2) * j) / (n2 - 1));
      let bad = 0;
      const ev = (v1, v2) => { const t = clone(S); setParam(t, k1, v1); if (k2) setParam(t, k2, v2); const r = IM.simulate(t); if (r.error) { bad++; return NaN; } return OUTS[o][1](r); };
      if (!k2) { const y = X.map((x) => ev(x)); last = { csv: `${k1},${o}\n` + X.map((x, i) => x + "," + y[i]).join("\n") }; $("#sCv").classList.remove("hide"); IM.plotLines($("#sCv"), { series: [{ x: X, y, label: OUTS[o][0] }], xlabel: PARAMS.find((p) => p[0] === k1)[1], ylabel: OUTS[o][0], height: 280 }); }
      else { const data = Y.map((y2) => X.map((x) => ev(x, y2))); last = { csv: `${k2}\\${k1},` + X.join(",") + "\n" + Y.map((y, j) => y + "," + data[j].join(",")).join("\n") }; $("#sCv").classList.remove("hide"); IM.plotHeat($("#sCv"), { data: data.map((r) => r.map((v) => (isFinite(v) ? v : 0))), xr: [a1, b1], yr: [a2, b2], xlabel: PARAMS.find((p) => p[0] === k1)[1], ylabel: PARAMS.find((p) => p[0] === k2)[1], clabel: OUTS[o][0], height: 280 }); }
      msg.textContent = `${OUTS[o][0]}${bad ? `; ${bad} points could not be simulated.` : "."} Other parameters stay at the current setup.`;
    };
    $("#sCopy").onclick = (e) => { if (last) A.copy(last.csv, e.target); };
    const drawSaved = () => {
      const t = $("#svTab"); if (!A.saved.length) { t.innerHTML = `<p class="note">No saved runs yet.</p>`; return; }
      t.innerHTML = `<table><thead><tr><th>Name</th><th>Cycle s</th><th>ΔP MPa</th><th>Clamp t</th><th>Shrink %</th><th>Bow mm</th><th>Worst defect</th></tr></thead><tbody>${A.saved.map((r) => `<tr><td>${esc(r.name)}</td><td class="mono">${f1(r.cycle)}</td><td class="mono">${f1(r.dP, 0)}</td><td class="mono">${f1(r.clamp)}</td><td class="mono">${f1(r.shr, 2)}</td><td class="mono">${f1(r.bow, 2)}</td><td>${esc(r.def)}</td></tr>`).join("")}</tbody></table>`;
    };
    drawSaved();
    $("#svRun").onclick = () => { const r = A.res; if (!r || r.error) return; A.saved.push({ name: `#${A.saved.length + 1} ${r.E.name.slice(0, 40)}, melt ${A.S.proc.Tb[3]} °C, mould ${A.S.proc.Tmold} °C`, cycle: r.tCycle, dP: r.dP.total / 1e6, clamp: r.clamp.Freq_t, shr: r.shrink.lin, bow: r.warp.bow, def: r.defects[0] ? r.defects[0].name + " " + r.defects[0].sev.toFixed(2) : "none" }); drawSaved(); };
    $("#svClr").onclick = () => { A.saved = []; drawSaved(); };
    $("#svCopy").onclick = (e) => A.copy("name,cycle_s,dP_MPa,clamp_t,shrink_pct,bow_mm,worst_defect\n" + A.saved.map((r) => [`"${r.name}"`, r.cycle, r.dP, r.clamp, r.shr, r.bow, `"${r.def}"`].join(",")).join("\n"), e.target);
    $("#opGo").onclick = async () => {
      const b = $("#opGo"), pr = $("#opProg"), out = $("#opOut"); b.disabled = true;
      let best = clone(S), bestR = IM.simulate(best); const J = (r) => (r.error ? 1e9 : IM.score(r) * 20 + r.tCycle / 10);
      let bj = J(bestR); const win = A.res.E, m = S.machine;
      const clampv = (t) => { t.proc.fillPct = Math.min(95, Math.max(5, t.proc.fillPct)); t.proc.pPack = Math.min(m.Pmax * 0.9, Math.max(5, t.proc.pPack)); t.proc.tCool = Math.max(3, t.proc.tCool); t.proc.Tmold = Math.max(10, t.proc.Tmold); };
      for (let it = 0; it < 70; it++) {
        if (it % 5 === 0) { await new Promise((r) => setTimeout(r, 0)); pr.textContent = `iteration ${it} of 70`; }
        const t = clone(best), sc = 1 - it / 90;
        const d = (Math.random() - 0.5) * 2;
        const k = Math.floor(Math.random() * 5);
        if (k === 0) { const dT = d * 12 * sc; t.proc.Tb = t.proc.Tb.map((x) => x + dT); if (t.proc.Tb[3] < win.Tp[0] - 5 || t.proc.Tb[3] > win.Tp[1] + 5) continue; }
        else if (k === 1) t.proc.Tmold += d * 12 * sc; else if (k === 2) t.proc.pPack *= 1 + d * 0.3 * sc; else if (k === 3) t.proc.fillPct *= 1 + d * 0.4 * sc; else t.proc.tCool *= 1 + d * 0.3 * sc;
        clampv(t); const r = IM.simulate(t), j = J(r);
        if (j < bj) { bj = j; best = t; bestR = r; }
      }
      pr.textContent = ""; b.disabled = false;
      const o = bestR, p = best.proc;
      out.innerHTML = `<div class="banner ${A.overall(o)[0]}"><b>Best found: ${esc(A.overall(o)[1])}</b><div class="note" style="margin:4px 0 0">melt ${f1(p.Tb[3], 0)} °C, mould ${f1(p.Tmold, 0)} °C, packing ${f1(p.pPack, 0)} MPa, rate ${f1(p.fillPct, 0)} %, cooling ${f1(p.tCool, 0)} s → cycle ${f1(o.tCycle)} s, score ${IM.score(o).toFixed(2)} (before ${IM.score(A.res).toFixed(2)}).</div></div><div class="row"><button class="primary small" id="opApply">Apply</button></div>`;
      $("#opApply").onclick = () => { A.S = best; A.refreshLeft(); A.touch(true); };
    };
  }

  /* ---------------- Sources ---------------- */
  function srcTab(res) {
    const ids = [...new Set((res.E.sources || []).concat(["osswald", "tadmor", "hieber", "macosko", "kamal", "castro"]))].filter((i) => IM.refs[i]);
    const prs = (res.bm.verdict.pairs || []).flatMap((p) => p.refs || []);
    const all = [...new Set(ids.concat(prs))].filter((i) => IM.refs[i]);
    return `<div class="card"><h3>Where the data come from</h3><p class="note">The built-in database (about ${IM.materials.length} records) holds <b>family-typical</b> values compiled from the handbooks and papers below. It is not a collection of thousands of supplier datasheets and it does not copy any supplier's data. Each record carries a confidence tag (typical or estimated). Where a value is missing or uncertain, the tool says so; replace values with your measurements through the Data tab.</p></div>
    <div class="card"><h3>References used for the current setup</h3><ol>${all.map((i) => { const r = IM.refs[i]; return `<li class="note" style="margin:6px 0">${esc(r.t)}${r.doi ? ` <a href="https://doi.org/${r.doi}" target="_blank" rel="noopener">doi:${r.doi}</a>` : ""}</li>`; }).join("")}</ol></div>
    <div class="card"><h3>Model assumptions and limits</h3><ul class="note">${res.assumptions.map((a) => `<li>${esc(a)}</li>`).join("")}</ul><div class="row"><button class="primary small" id="valGo">Run validation against literature shrinkage</button><span id="valProg" class="note"></span></div><div id="valOut"></div><p class="note">Validate predictions against your own experiments before relying on them for design. Shrinkage is calibrated only loosely: run the validation above to see which materials currently fall outside their literature range.</p></div>`;
  }

  /* ---------------- Validation ---------------- */
  function bindVal() {
    const b = $("#valGo"); if (!b) return;
    b.onclick = async () => {
      b.disabled = true; const out = $("#valOut"), pr = $("#valProg");
      const list = IM.materials.filter((m) => m.cls === "thermoplastic" && !m.role && !m.notInjectable && !m.medical && m.sh);
      const rows = []; let inN = 0;
      for (let i = 0; i < list.length; i++) {
        await new Promise((r) => setTimeout(r, 0)); pr.textContent = `${i + 1} / ${list.length}`;
        const m = list[i], S0 = IM.defaultState(); S0.comps = [{ id: m.id, g: 100 }];
        try { const r = IM.autoProcess2(S0); if (!r || r.error) { rows.push({ m, err: true }); continue; } const ok = r.shrink.inLit; if (ok) inN++; rows.push({ m, lin: r.shrink.lin, lit: m.sh, ok, tReq: r.tCoolReq, fails: r.checks.filter((c) => c.status === "fail").length }); } catch (e) { rows.push({ m, err: true }); }
      }
      pr.textContent = ""; b.disabled = false;
      const n = rows.filter((r) => !r.err).length;
      out.innerHTML = `<p class="note"><b>${inN} of ${n}</b> thermoplastics fall inside their literature shrinkage range (±30 % margin) with the automatic set-up on the standard ISO 1A bar, 35 t machine. Those outside need calibration with your own measurements.</p><div class="scroll"><table><thead><tr><th>Material</th><th>Predicted %</th><th>Literature %</th><th></th><th>Cooling needed, s</th></tr></thead><tbody>${rows.filter((r) => !r.err).map((r) => `<tr><td>${esc(r.m.name)}</td><td class="mono">${f1(r.lin, 2)}</td><td class="mono">${rng(r.lit, 1)}</td><td><span class="pill ${r.ok ? "ok" : "warn"}">${r.ok ? "in range" : "calibrate"}</span></td><td class="mono">${f1(r.tReq, 0)}</td></tr>`).join("")}</tbody></table></div>`;
    };
  }

  /* ---------------- Machine view (2D + 3D, whole cycle) ---------------- */
  function phases(res) {
    const P = A.S.proc, L = [["Filling", res.tFill], ["Packing", P.tPack], ["Cooling and plasticising", P.tCool], ["Mould open and eject", P.tOpen]];
    const tot = L.reduce((s, x) => s + x[1], 0); let w = L.map((x) => Math.max(x[1] / tot, 0.14)); const sw = w.reduce((s, x) => s + x, 0); w = w.map((x) => x / sw);
    return { L, w, tot };
  }
  function stateAt(res, u) {
    const ph = phases(res), P = A.S.proc; let acc = 0, i = 0;
    for (; i < 4; i++) { if (u <= acc + ph.w[i] + 1e-9) break; acc += ph.w[i]; }
    i = Math.min(i, 3); const p = Math.min(1, Math.max(0, (u - acc) / ph.w[i]));
    const t0 = [0, res.tFill, res.tFill + P.tPack, res.tFill + P.tPack + P.tCool][i], tReal = t0 + p * ph.L[i][1];
    const shot = Math.min(1, res.vol.shotPct / 100), st = { i, name: ph.L[i][0], p, tReal, screw: 0, rot: 0, fillT: Infinity, tAfter: 0, open: 0, eject: 0, pressure: 0, plasticising: false, ph };
    if (i === 0) { st.screw = shot * (1 - p); st.fillT = p * res.tFill; st.pressure = (res.dP.total / 1e6) * Math.min(1, p * 1.15); }
    else if (i === 1) { st.screw = 0; st.tAfter = p * P.tPack; st.pressure = P.pPack; }
    else if (i === 2) { st.tAfter = P.tPack + p * P.tCool; const f = Math.min(1, (p * P.tCool) / Math.max(res.plast.time, 0.1)); st.screw = shot * f; st.plasticising = f < 1; st.rot = p * P.tCool * 2 * Math.PI * (P.rpm / 60) * 0.02; st.pressure = f < 1 && A.S.machine.unit !== "plunger" ? P.back : 0; }
    else { st.screw = shot; st.tAfter = P.tPack + P.tCool; st.open = p < 0.5 ? p * 2 : 1; st.eject = p > 0.6 ? (p - 0.6) / 0.4 : 0; }
    st.partT = Math.min(res.cool.Tavg[0], IM.avgAt(res.cool, Math.max(0, st.tAfter)));
    st.shot = shot;
    return st;
  }
  function machTab(res) {
    const st = A.mach || (A.mach = { u: 0, mode: "2D", playing: false });
    return `<div class="card"><h3>Injection moulding machine: one full cycle</h3><div class="row"><span class="tabs" style="border:0"><button id="mm2" aria-selected="${st.mode === "2D"}">2D</button><button id="mm3" aria-selected="${st.mode === "3D"}">3D</button></span><button class="small" id="mPlay">▶ Play cycle</button></div>
      <div class="row"><label style="flex:1">Cycle position <input type="range" id="mU" min="0" max="1" step="0.001" value="${st.u}" style="width:100%"></label></div><div id="mPh" style="display:flex;gap:2px;font-size:11px"></div><div class="mono" id="mTv" style="margin:4px 0"></div>
      <canvas id="mCv" height="340" class="${st.mode === "2D" ? "" : "hide"}" aria-label="2D machine view"></canvas><div id="mStage" class="stage ${st.mode === "3D" ? "" : "hide"}" style="height:440px" aria-label="3D machine view"></div>
      <p class="note">Barrel colours show the temperature profile along the barrel, the part colour its mean temperature through the cycle. Part thickness is exaggerated in 3D. The time axis is stretched so that short phases (filling) stay visible; the clock shows real seconds. ${A.S.machine.unit === "plunger" ? "Plunger unit: the ram pushes pellets through the heated torpedo gap." : "Screw unit: the screw rotates and retreats during cooling to prepare the next shot, then moves forward to inject."}</p></div>`;
  }
  function drawMach(res) {
    const ms = A.mach, st = stateAt(res, ms.u), P = A.S.proc;
    $("#mPh").innerHTML = st.ph.L.map((x, i) => `<div style="width:${st.ph.w[i] * 100}%;padding:3px 4px;border-radius:4px;background:${i === st.i ? "var(--accent)" : "var(--soft)"};color:${i === st.i ? "var(--accent-ink)" : "var(--ink)"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${x[0]}: ${f1(x[1], 2)} s">${x[0]} ${f1(x[1], 1)} s</div>`).join("");
    $("#mTv").textContent = `${st.name}: cycle time ${f1(st.tReal, 2)} s of ${f1(res.tCycle, 1)} s | pressure ≈ ${f1(st.pressure, 0)} MPa | part mean ${f1(st.partT, 0)} °C | ${A.S.machine.unit === "plunger" ? "ram" : "screw"} stroke ${f1((st.screw / Math.max(st.shot, 1e-6)) * 100, 0)} % back`;
    if (ms.mode === "2D") draw2D(res, st); else {
      if (!IM.view3d.ready) { if (!IM.view3d.init($("#mStage"))) return; }
      if (A._mb !== res) { IM.view3d.buildMachine(res, A.S); A._mb = res; }
      IM.view3d.setMachine(machineFields(res, st));
    }
  }
  function machineFields(res, st) {
    const F = fieldFns(res, "T"), tm = res.tmap, Tm = A.S.proc.Tmold, Th = A.S.proc.Tb[3];
    const fillT = (x) => { let lo = 0, hi = tm.x.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tm.x[m] < x) lo = m; else hi = m; } const a = tm.t[lo], b = tm.t[hi], dx = tm.x[hi] - tm.x[lo]; return dx > 0 ? a + (b - a) * Math.min(1, Math.max(0, (x - tm.x[lo]) / dx)) : a; };
    return { st, fillT, Tlo: Tm, Thi: Th, barrel: res.sections.barrel, plunger: A.S.machine.unit === "plunger", cmap: IM.cmap, field: F.fn, tFill: res.tFill };
  }
  function draw2D(res, st) {
    const cv = $("#mCv"), w = cv.clientWidth || 700, h = 340, dpr = window.devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement), ink = cs.getPropertyValue("--ink").trim(), mut = cs.getPropertyValue("--muted").trim(), line = cs.getPropertyValue("--line").trim(), acc = cs.getPropertyValue("--accent").trim();
    const P = A.S.proc, pl = A.S.machine.unit === "plunger", br = res.sections.barrel, Th = P.Tb[3], Tm = P.Tmold, col = (T, lo, hi) => { const q = IM.cmap((T - lo) / (hi - lo || 1)); return `rgb(${q[0]},${q[1]},${q[2]})`; };
    const mw = w * 0.62, x0 = 24, x1 = mw * 0.78, cy = 200, R = 24;
    // barrel with temperature colours
    for (let i = 0; i < 40; i++) { c.fillStyle = col(br.T[i], 20, Th + 10); c.fillRect(x0 + ((x1 - x0) * i) / 40, cy - R, (x1 - x0) / 40 + 1, 2 * R); }
    c.strokeStyle = ink; c.lineWidth = 2; c.strokeRect(x0, cy - R, x1 - x0, 2 * R);
    // heater bands + set points
    c.font = "14px 'Times New Roman',Times,serif"; c.textAlign = "center";
    [0, 1, 2].forEach((z) => { const bx = x0 + (x1 - x0) * (0.08 + z * 0.3), bw = (x1 - x0) * 0.24; c.fillStyle = "rgba(190,90,40,.55)"; c.fillRect(bx, cy - R - 6, bw, 6); c.fillRect(bx, cy + R, bw, 6); c.fillStyle = mut; c.fillText(P.Tb[z] + " °C", bx + bw / 2, cy + R + 20); });
    // nozzle
    c.fillStyle = col(P.Tb[3], 20, Th + 10); c.beginPath(); c.moveTo(x1, cy - R); c.lineTo(x1 + 26, cy - 6); c.lineTo(x1 + 26, cy + 6); c.lineTo(x1, cy + R); c.closePath(); c.fill(); c.stroke(); c.fillStyle = mut; c.fillText(Th + " °C", x1 + 12, cy - R - 8);
    // hopper
    const hx = x0 + (x1 - x0) * 0.1; c.fillStyle = "rgba(120,130,140,.35)"; c.beginPath(); c.moveTo(hx - 34, cy - R - 90); c.lineTo(hx + 34, cy - R - 90); c.lineTo(hx + 14, cy - R); c.lineTo(hx - 14, cy - R); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = mut; c.fillText(P.dryT ? `hopper ${P.dryT} °C` : "hopper", hx, cy - R - 96);
    if (st.plasticising || st.i === 2) { c.fillStyle = ink; for (let k = 0; k < 9; k++) { const ph = (st.p * 6 + k / 9) % 1, px = hx - 12 + ((k * 7) % 24), py = cy - R - 85 + ph * 80; if (st.plasticising) c.fillRect(px, py, 3, 3); } }
    // screw / plunger and melt
    const travel = (x1 - x0) * 0.38, sOff = (st.screw / Math.max(st.shot, 1e-6)) * travel * Math.min(1, st.shot * 2.2), frontX = x1 - 6 - sOff;
    const meltCol = col(Th, 20, Th + 10); c.fillStyle = meltCol; c.fillRect(frontX, cy - R + 3, x1 - frontX, 2 * R - 6);
    if (pl) { c.fillStyle = "#7d8791"; c.fillRect(x0 + 4, cy - R + 8, frontX - x0 - 4, 2 * R - 16); c.fillStyle = "#4b555e"; c.beginPath(); c.ellipse(x1 - (x1 - x0) * 0.2, cy, 26, 9, 0, 0, 7); c.fill(); }
    else { c.fillStyle = "#7d8791"; c.fillRect(x0 + 4, cy - 10, frontX - x0 - 4, 20); c.strokeStyle = "#39434b"; c.lineWidth = 3; for (let x = x0 + 8; x < frontX - 6; x += 14) { const o = (st.rot * 4) % 14; c.beginPath(); c.moveTo(x + o, cy - 18); c.lineTo(x + o + 9, cy + 18); c.stroke(); } c.lineWidth = 2; c.strokeStyle = ink; }
    c.fillStyle = ink; c.textAlign = "left"; c.fillText(pl ? "plunger (ram)" : st.plasticising ? "screw: rotating and retreating" : "screw", x0, cy + R + 40);
    // mould (side view)
    const mx = x1 + 34, gap = st.open * 46, mh = 150, my = cy - mh / 2, mwid = 44;
    c.fillStyle = "rgba(110,125,140,.55)"; c.fillRect(mx, my, mwid, mh); c.fillRect(mx + mwid + gap, my, mwid, mh); c.strokeStyle = ink; c.lineWidth = 2; c.strokeRect(mx, my, mwid, mh); c.strokeRect(mx + mwid + gap, my, mwid, mh);
    c.fillStyle = meltCol; c.fillRect(x1 + 26, cy - 3, mx - x1 - 26 + mwid / 2, 6); // sprue
    const filled = st.i > 0 || st.p > 0.02, pc = st.i === 0 ? meltCol : col(st.partT, Tm, Th); c.fillStyle = pc;
    const drop = st.eject * 170;
    if (filled) c.fillRect(mx + mwid + gap - 3, my + 10 + drop, 6, mh - 20);
    c.fillStyle = mut; c.textAlign = "center"; c.fillText(`mould ${Tm} °C`, mx + mwid + gap / 2, my - 8);
    // plan inset
    const G = res.G, L = G.L * 1e3, Wm = Math.max(...G.Ws) * 1e3, ix = mw + 40, iw = w - ix - 20, sc = Math.min(iw / L, 120 / Wm), iy = 60;
    c.fillStyle = mut; c.textAlign = "left"; c.fillText("Part in the cavity (plan view)", ix, 40);
    const tm = res.tmap, fillT = (x) => { let lo = 0, hi = tm.x.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tm.x[m] < x) lo = m; else hi = m; } const a = tm.t[lo], b = tm.t[hi], dx = tm.x[hi] - tm.x[lo]; return dx > 0 ? a + (b - a) * Math.min(1, Math.max(0, (x - tm.x[lo]) / dx)) : a; };
    const F = fieldFns(res, "T"), nx = 100;
    for (let i = 0; i < nx; i++) { const xm = ((i + 0.5) / nx) * L, W = G.Ws[Math.min(G.nx, Math.round((xm / L) * G.nx))] * 1e3; let fc = line; if (st.i === 0) { if (fillT(xm) <= st.fillT) fc = col(F.fn(xm), Tm, Th); } else fc = col(st.partT, Tm, Th); c.fillStyle = fc; c.fillRect(ix + (i / nx) * L * sc, iy + ((Wm - W) / 2) * sc + st.eject * 40, (L * sc) / nx + 0.6, W * sc); }
    c.strokeStyle = line; c.lineWidth = 1; c.strokeRect(ix - 1, iy - 1, L * sc + 2, Wm * sc + 2);
    c.fillStyle = mut; c.fillText(`${f1(Tm, 0)} °C`, ix, iy + Wm * sc + 30); c.fillStyle = col(Tm, Tm, Th); c.fillRect(ix + 44, iy + Wm * sc + 20, 20, 10); c.fillStyle = col(Th, Tm, Th); c.fillRect(ix + 100, iy + Wm * sc + 20, 20, 10); c.fillStyle = mut; c.fillText(`${f1(Th, 0)} °C`, ix + 124, iy + Wm * sc + 30);
    c.fillStyle = acc; c.font = "600 16px 'Times New Roman',Times,serif"; c.fillText(st.name, 24, 26);
  }
  function bindMach(res) {
    const ms = A.mach;
    $("#mU").oninput = (e) => { ms.u = +e.target.value; drawMach(A.res); };
    $("#mm2").onclick = () => { ms.mode = "2D"; A.renderRight(); };
    $("#mm3").onclick = () => { ms.mode = "3D"; A.renderRight(); };
    $("#mPlay").onclick = (e) => {
      if (ms.playing) { ms.playing = false; e.target.textContent = "▶ Play cycle"; return; }
      ms.playing = true; e.target.textContent = "❚❚ Pause"; if (ms.u >= 1) ms.u = 0;
      const step = () => { if (!ms.playing || !$("#mU")) { ms.playing = false; return; } ms.u = Math.min(1, ms.u + 0.0035); $("#mU").value = ms.u; drawMach(A.res); if (ms.u >= 1) { ms.playing = false; const b = $("#mPlay"); if (b) b.textContent = "▶ Play cycle"; return; } requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
  }

  /* ---------------- tab switch ---------------- */
  const RT = [["sum", "Summary"], ["prof", "Profiles"], ["cool", "Cooling"], ["fill", "Fill map / 3D"], ["mach", "Machine view"], ["prop", "Properties"], ["resr", "Research"], ["src", "Sources"]];
  A.rightTabs = RT;
  A.renderRight = function () {
    const res = A.res, body = $("#rightBody"), t = A.rightTab;
    if (!res) { body.innerHTML = ""; return; }
    if (res.error) { body.innerHTML = sumTab(res); return; }
    A.fill && (A.fill.playing = false); A.mach && (A.mach.playing = false);
    if (t === "sum") { body.innerHTML = sumTab(res); bindSum(); }
    else if (t === "prof") { body.innerHTML = profTab(res); const st = A.prof; $("#pSec").onchange = (e) => { st.sec = e.target.value; drawProf(A.res); }; $("#pQ").onchange = (e) => { st.q = e.target.value; drawProf(A.res); }; $("#pV").onchange = (e) => { st.view = e.target.value; drawProf(A.res); }; drawProf(res); }
    else if (t === "cool") { body.innerHTML = coolTab(res); drawCool(res); }
    else if (t === "fill") { body.innerHTML = fillTab(res); IM.view3d.ready = false; A._built = null; bindFill(res); drawFill(res); }
    else if (t === "mach") { body.innerHTML = machTab(res); IM.view3d.ready = false; A._mb = null; bindMach(res); drawMach(res); }
    else if (t === "prop") body.innerHTML = propTab(res);
    else if (t === "resr") { body.innerHTML = resTab(); bindRes(); }
    else { body.innerHTML = srcTab(res); bindVal(); }
  };
  /* light refresh on each run: avoid rebuilding the research tab (keeps its inputs) */
  A.refreshRight = function () {
    const t = A.rightTab, res = A.res;
    if (t === "resr" && res && !res.error) return;
    if (t === "fill" && res && !res.error && A.fill.mode === "3D") { A._built = null; drawFill(res); return; }
    if (t === "mach" && res && !res.error && A.mach.mode === "3D") { A._mb = null; drawMach(res); return; }
    A.renderRight();
  };
})();
