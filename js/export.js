/* MouldLab - exports: save or copy any chart as an image, results as PDF and CSV. */
(function () {
  const ML = (globalThis.ML = globalThis.ML || {}), IM = globalThis.IM;
  const E = (ML.exp = {});
  const bgColor = () => getComputedStyle(document.documentElement).getPropertyValue("--panel").trim() || "#fff";
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const toBlob = (cv) => new Promise((r) => cv.toBlob(r, "image/png"));
  const tick = (ms) => new Promise((r) => setTimeout(r, ms));
  const canvasBlob = (el, bg) => { const t = document.createElement("canvas"); t.width = el.width; t.height = el.height; const c = t.getContext("2d"); c.fillStyle = bg || bgColor(); c.fillRect(0, 0, t.width, t.height); c.drawImage(el, 0, 0); return toBlob(t); };
  /* re-render the results panel at higher resolution, grab one canvas, restore */
  async function hiresRight(id) {
    const A = IM.app; IM.plotBoost = 3; try { A.renderRight(); await tick(40); const el = document.getElementById(id); return el && el.width ? await canvasBlob(el) : null; } finally { IM.plotBoost = 1; A.renderRight(); }
  }
  async function svgBlob(el) {
    const vb = el.viewBox.baseVal, w = vb.width * 2.5, h = vb.height * 2.5, x = new XMLSerializer().serializeToString(el);
    const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(x); });
    const t = document.createElement("canvas"); t.width = w; t.height = h; const c = t.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); c.drawImage(img, 0, 0, w, h); return toBlob(t);
  }
  async function blobOf(el) {
    if (el.tagName && el.tagName.toLowerCase() === "svg") return svgBlob(el);
    if (el.tagName === "CANVAS") { if (el.id && el.closest("#rightBody")) { const b = await hiresRight(el.id); if (b) return b; } return canvasBlob(el, bgColor()); }
    const url = IM.view3d && IM.view3d.snapshot ? IM.view3d.snapshot() : null; if (!url) throw new Error("The 3D view is not ready.");
    return (await fetch(url)).blob();
  }
  function toast(btn, msg) { const o = btn.dataset.o || btn.textContent; btn.dataset.o = o; btn.textContent = msg; setTimeout(() => (btn.textContent = o), 1600); }
  const copyBlob = (blob) => navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);

  /* ---- enlarge window ---- */
  function zoomWin() {
    let z = document.getElementById("zoomWin"); if (z) return z;
    z = document.createElement("div"); z.id = "zoomWin"; z.className = "zoomwin hide"; z.setAttribute("role", "dialog"); z.setAttribute("aria-modal", "true");
    z.innerHTML = '<div class="zbar"><b id="zTitle">Enlarged view</b><span class="grow"></span><button data-z="fit">Fit</button><button data-z="1">100%</button><button data-z="2">200%</button><button data-z="3">300%</button><button data-z="close" aria-label="Close">Close</button></div><div class="zbody" id="zBody"></div>';
    document.body.appendChild(z);
    z.onclick = (e) => { const b = e.target.closest("[data-z]"); if (b) { if (b.dataset.z === "close") z.classList.add("hide"); else z.querySelectorAll("img.zimg").forEach((im) => (im.style.width = b.dataset.z === "fit" ? "100%" : (im.naturalWidth / (im.dataset.px || 1)) * +b.dataset.z + "px")); } if (e.target === z) z.classList.add("hide"); };
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") z.classList.add("hide"); });
    return z;
  }
  function item(title, blob, note) {
    const url = URL.createObjectURL(blob), d = document.createElement("figure"); d.className = "zfig";
    d.innerHTML = `<figcaption><b>${title}</b><span class="grow"></span><button class="small" data-a="save">Save image</button><button class="small" data-a="copy">Copy image</button></figcaption><img class="zimg" src="${url}" alt="${title}" style="width:100%">${note ? `<p class="note">${note}</p>` : ""}`;
    d.querySelector('[data-a=save]').onclick = () => ML.download(`mouldlab-${slug(title)}-${stamp()}.png`, blob);
    d.querySelector('[data-a=copy]').onclick = async (e) => { try { await copyBlob(blob); toast(e.target, "Copied"); } catch (er) { toast(e.target, "Copy not allowed here"); } };
    return d;
  }
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  function show(title, figs) { const z = zoomWin(); z.querySelector("#zTitle").textContent = title; const b = z.querySelector("#zBody"); b.innerHTML = ""; figs.forEach((f) => b.appendChild(f)); z.classList.remove("hide"); z.querySelector("[data-z=close]").focus(); }
  E.enlarge = async function (el, title) { show(title, [item(title, await blobOf(el))]); };
  E.allSections = async function () {
    const A = IM.app, st = A.prof, keep = st.sec, res = A.res, out = [];
    const names = [...document.querySelectorAll("#pSec option")].map((o) => [o.value, o.textContent]), q = document.querySelector("#pQ").selectedOptions[0].textContent;
    IM.plotBoost = 3;
    try { for (const [k, n] of names) { st.sec = k; A.renderRight(); await tick(30); const cv = document.getElementById("pCv"), note = (document.getElementById("pNote") || {}).textContent || ""; if (cv && cv.style.display !== "none" && cv.width) out.push(item(n + " (" + q + ")", await canvasBlob(cv), note)); else out.push(note ? (() => { const d = document.createElement("figure"); d.className = "zfig"; d.innerHTML = `<figcaption><b>${n}</b></figcaption><p class="note">${note.replace(/</g, "&lt;")}</p>`; return d; })() : document.createElement("span")); } }
    finally { IM.plotBoost = 1; st.sec = keep; A.renderRight(); }
    show("Profiles in every section: " + q, out);
  };
  E.attach = function (root) {
    root.querySelectorAll("canvas:not([data-tb]):not([aria-hidden]), .stage:not([data-tb]), svg[data-drawing]:not([data-tb])").forEach((el) => {
      el.dataset.tb = "1";
      const d = document.createElement("div"); d.className = "cvtb";
      const title = (el.closest(".card, .tile, .panel") && (el.closest(".card, .tile, .panel").querySelector("h3, h2") || {}).textContent) || "Chart";
      d.innerHTML = '<button class="small" data-a="big">Enlarge</button><button class="small" data-a="save">Save image</button><button class="small" data-a="copy">Copy image</button>';
      el.insertAdjacentElement("afterend", d);
      d.onclick = async (e) => {
        const b = e.target.closest("button"); if (!b) return;
        try {
          if (b.dataset.a === "big") await E.enlarge(el, title);
          else if (b.dataset.a === "save") { ML.download(`mouldlab-${slug(title)}-${stamp()}.png`, await blobOf(el)); toast(b, "Saved"); }
          else { await copyBlob(await blobOf(el)); toast(b, "Copied"); }
        } catch (er) { toast(b, b.dataset.a === "copy" ? "Copy not allowed here" : "Could not do that"); }
      };
    });
    const row = root.querySelector("#pSec") && root.querySelector("#pSec").closest(".row");
    if (row && !row.querySelector("#pAll")) { const b = document.createElement("button"); b.id = "pAll"; b.className = "small"; b.textContent = "Show every section, large"; b.onclick = () => E.allSections(); row.appendChild(b); }
  };
  new MutationObserver(() => { clearTimeout(E._t); E._t = setTimeout(() => { ["#rightBody", "#explorer", "#view-home", ".exp-root"].forEach((s) => { const r = document.querySelector(s); if (r) E.attach(r); }); }, 120); }).observe(document.body, { childList: true, subtree: true });

  /* ---- CSV ---- */
  E.csv = function (res, S) {
    const q = (v) => '"' + String(v).replace(/"/g, '""') + '"', rows = [["item", "value", "unit_or_note"]];
    const P = S.proc, sh = res.shrink;
    rows.push(["material", res.E.name, ""], ["machine", S.machine.name, S.machine.unit || "screw"], ["part", IM.shapes[S.geo.shape].name, ""]);
    rows.push(["melt_temperature", P.Tb[3], "C"], ["mould_temperature", P.Tmold, "C"], ["packing_pressure", P.pPack, "MPa"], ["packing_time", P.tPack, "s"], ["cooling_time_set", P.tCool, "s"]);
    rows.push(["cycle_time", res.tCycle.toFixed(2), "s"], ["fill_time", res.tFill.toFixed(3), "s"], ["cooling_time_needed", res.tCoolReq.toFixed(1), "s"], ["gate_freeze", res.tGate.toFixed(2), "s"], ["injection_pressure", (res.dP.total / 1e6).toFixed(2), "MPa"], ["clamp_force", res.clamp.Freq_t.toFixed(2), "t"], ["shot_mass", res.mass.shot.toFixed(2), "g"]);
    rows.push(["shrinkage_flow", sh.linFlow.toFixed(3), "%"], ["shrinkage_cross", sh.linCross.toFixed(3), "%"], ["shrinkage_mean", sh.lin.toFixed(3), "%"], ["warpage_bow", res.warp.bow.toFixed(3), "mm"], ["max_shear_rate", res.gMax.toExponential(2), "1/s"]);
    const rg = (a) => (a ? a[0].toFixed(2) + " to " + a[1].toFixed(2) : "");
    rows.push(["elastic_modulus", rg(res.props.E), "GPa"], ["tensile_strength", rg(res.props.uts), "MPa"], ["elongation_at_break", rg(res.props.eb), "%"]);
    res.checks.forEach((c) => rows.push(["check: " + c.label, c.value + " (limit " + c.limit + ")", c.status + "; " + c.msg]));
    res.defects.forEach((d) => rows.push(["defect: " + d.name, d.sev.toFixed(2), d.level]));
    return rows.map((r) => r.map(q).join(",")).join("\n");
  };

  /* ---- PDF ---- */
  function loadPdf() {
    if (globalThis.jspdf) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"; s.onload = res; s.onerror = () => rej(new Error("The PDF library could not be loaded (offline?).")); document.head.appendChild(s); });
  }
  E.pdf = async function (res, S) {
    await loadPdf();
    const doc = new globalThis.jspdf.jsPDF({ unit: "mm", format: "a4" }), W = 210, M = 16; let y = M;
    doc.setFont("times", "normal");
    const room = (n) => { if (y + n > 285) { doc.addPage(); y = M; } };
    const txt = (s, size, bold, color) => { doc.setFont("times", bold ? "bold" : "normal"); doc.setFontSize(size || 11); doc.setTextColor(...(color || [20, 25, 40])); const L = doc.splitTextToSize(String(s), W - 2 * M); L.forEach((l) => { room(size * 0.45 + 1); doc.text(l, M, y); y += (size || 11) * 0.42 + 0.9; }); };
    const head = (s) => { y += 3; txt(s, 13, true, [31, 58, 110]); doc.setDrawColor(184, 137, 45); doc.line(M, y - 1.5, W - M, y - 1.5); y += 1; };
    const [lvl, verdict] = IM.app.overall(res), P = S.proc, sh = res.shrink;
    txt("MouldLab simulation report", 20, true, [14, 31, 63]); txt(new Date().toLocaleString() + "   |   family-typical data; validate with your experiments", 10, false, [90, 100, 120]);
    head("Set-up");
    txt("Material: " + res.E.name); txt(`Machine: ${S.machine.name}, ${S.machine.unit === "plunger" ? "plunger" : "screw"} unit, clamp ${S.machine.clamp} t`); txt(`Part: ${IM.shapes[S.geo.shape].name}; gate ${S.geo.gate.type}; ${S.geo.nCav} cavity`);
    txt(`Barrel ${P.Tb.join(" / ")} C; mould ${P.Tmold} C; pack ${P.pPack} MPa for ${P.tPack} s; cooling ${P.tCool} s; injection rate ${P.fillPct} %`);
    head("Verdict"); txt(verdict, 12, true, lvl === "ok" ? [47, 125, 74] : lvl === "warn" ? [154, 98, 0] : [179, 38, 30]);
    head("Key results");
    const kv = [["Cycle time", res.tCycle.toFixed(1) + " s"], ["Fill time", res.tFill.toFixed(2) + " s"], ["Cooling time needed", res.tCoolReq.toFixed(1) + " s"], ["Gate freeze", res.tGate.toFixed(1) + " s"], ["Injection pressure", (res.dP.total / 1e6).toFixed(1) + " MPa"], ["Clamp force", res.clamp.Freq_t.toFixed(1) + " t"], ["Shot mass", res.mass.shot.toFixed(1) + " g"], ["Shrinkage flow / cross", sh.linFlow.toFixed(2) + " / " + sh.linCross.toFixed(2) + " %"], ["Warpage bow (indicative)", res.warp.bow.toFixed(2) + " mm"], ["Max shear rate", res.gMax.toExponential(1) + " 1/s"]];
    const rg = (a, d) => (a ? a[0].toFixed(d) + " to " + a[1].toFixed(d) : "-");
    kv.push(["Elastic modulus", rg(res.props.E, 2) + " GPa"], ["Tensile strength", rg(res.props.uts, 0) + " MPa"], ["Elongation at break", rg(res.props.eb, 0) + " %"]);
    kv.forEach(([a, b]) => { room(6); doc.setFontSize(11); doc.setFont("times", "normal"); doc.text(a, M, y); doc.text(b, M + 70, y); y += 5.2; });
    txt(`Shrinkage literature range for this material: ${sh.lit ? sh.lit[0].toFixed(1) + " to " + sh.lit[1].toFixed(1) + " %" : "-"} (${sh.inLit ? "prediction inside range" : "prediction outside range, calibrate"})`, 10, false, [90, 100, 120]);
    head("Feasibility checks"); res.checks.forEach((c) => txt(`[${c.status.toUpperCase()}] ${c.label}: ${c.value} (limit ${c.limit}). ${c.msg}`, 10));
    head("Predicted defects"); if (!res.defects.length) txt("None above the reporting threshold."); res.defects.forEach((d) => txt(`${d.name}: ${d.level} (${d.sev.toFixed(2)}). ${d.where || ""} ${d.why || ""}`, 10));
    // charts: render the Profiles and Cooling tabs, capture their canvases, restore the user's tab
    const A = IM.app, keep = A.rightTab, shots = [], pal0 = document.documentElement.dataset.palette; document.documentElement.dataset.palette = "crimson";
    try { for (const [tab, name] of [["prof", "Profiles"], ["cool", "Cooling and solidification"]]) { A.rightTab = tab; A.renderRight(); await new Promise((r) => setTimeout(r, 60)); document.querySelectorAll("#rightBody canvas").forEach((cv, k) => { if (!cv.width) return; const t = document.createElement("canvas"); t.width = cv.width; t.height = cv.height; const c = t.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, t.width, t.height); c.drawImage(cv, 0, 0); shots.push({ n: name + " " + (k + 1), url: t.toDataURL("image/jpeg", 0.92), w: t.width, h: t.height }); }); } } finally { document.documentElement.dataset.palette = pal0; A.rightTab = keep; A.renderRight(); }
    if (shots.length) { doc.addPage(); y = M; head("Charts"); }
    shots.forEach((im) => { const w = W - 2 * M, h = Math.min(110, (im.h / im.w) * w); room(h + 8); txt(im.n, 10, true); doc.addImage(im.url, "JPEG", M, y, w, h); y += h + 3; });
    head("Assumptions and limits"); (res.assumptions || []).forEach((a) => txt("- " + a, 9.5));
    doc.save(`mouldlab-report-${stamp()}.pdf`);
  };
})();
