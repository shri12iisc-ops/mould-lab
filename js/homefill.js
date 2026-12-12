/* MouldLab home page: cavity-filling animation for any material or recipe, solved with the mid-plane solver. */
(function () {
  const IM = globalThis.IM, ML = (globalThis.ML = globalThis.ML || {});
  const $ = (s) => document.querySelector(s);
  const POLY = [["pp", "Polypropylene"], ["hdpe", "HDPE"], ["abs", "ABS"], ["pa6", "PA6"], ["pc", "Polycarbonate"], ["pom", "POM"], ["pmma", "PMMA"], ["pet", "PET"]];
  const F = { R: null, t: 0, playing: true, speed: 1, hold: 0, timer: 0, mat: null };
  const SHAPES = [["plate", "Plate"], ["dogbone", "Tensile bar"], ["hole", "Plate with a hole"], ["disc", "Disc"], ["ring", "Ring"], ["step", "Stepped plate"]];
  const FIELDS = { Tm: "Temperature (mean through the thickness)", p: "Pressure", fz: "Frozen layer", eEff: "Viscosity" };

  function material(v) {
    if (v.startsWith("p:")) { const p = IM.presets[+v.slice(2)], b = IM.adv.blendAsMaterial(p.parts.map((q) => ({ id: q[0], g: q[1] }))); return b.ok ? { m: b.mat, note: b.warn.join(" "), name: p.name } : null; }
    return { m: IM.byId(v), note: "", name: IM.byId(v).name };
  }
  function solve() {
    const sel = $("#fMat").value, mm = material(sel); if (!mm) return; const E = mm.m, shape = $("#fShape").value;
    const Tm = Math.round((E.Tp[0] + E.Tp[1]) / 2), Tmo = Math.round((E.Tmo[0] + E.Tmo[1]) / 2);
    try {
      F.R = IM.FE.run({ E, matId: E.id, shape, thick: 3, gateW: 8, gateTf: 0.85, dx: 4, TmeltEff: Tm, Tmold: Tmo, Qmax: 60, stages: [{ from: 0, v: 70 }], pLimit: 250e6, sw: 97, pPack: 8e6, tPack: 6, tCool: 20, flags: { visHeat: true, nonNewt: true, pDep: true, freeze: true, contact: false, compress: true } });
    } catch (e) { return; }
    F.mat = mm; F.t = 0; F.hold = 0; F.Tm = Tm; F.Tmo = Tmo;
    const R = F.R;
    $("#fInfo").innerHTML = `<b>${mm.name}</b><br>Melt ${Tm} °C, mould ${Tmo} °C, 3 mm wall. Filled in <b>${R.tFill.toFixed(2)} s</b> at <b>${R.peakP.toFixed(0)} MPa</b> (cavity). Gate freezes ${R.gateFreeze ? (R.gateFreeze - R.tFill).toFixed(1) + " s after filling" : "late"}.` + (E.feedstock ? "<br><span class='note'>Powder feedstock: the flow is solved with the feedstock viscosity; debinding and sintering are not shown here.</span>" : "") + (mm.note ? `<br><span class="note">${mm.note}</span>` : "") + (R.complete ? "" : "<br><b>Short shot: the cavity does not fill with these settings.</b>");
  }
  function draw() {
    const cv = $("#fCv"); if (!cv || !F.R) return; const R = F.R, k = $("#fFld").value, dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth || 600, L = R.shape, H = Math.max(180, Math.round((w - 80) * (L.Wy / L.Lx)) + 20);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + "px"; }
    const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, H);
    const idx = Math.min(R.snaps.length - 1, R.snaps.findIndex((s) => s.t >= F.t)); const s = R.snaps[idx < 0 ? R.snaps.length - 1 : idx];
    let lo = 1e30, hi = -1e30; R.snaps.forEach((q) => { for (let i = 0; i < R.N; i++) if (q.f[i] >= 1) { const v = q[k][i]; if (k === "eEff" && v <= 0) continue; if (v < lo) lo = v; if (v > hi) hi = v; } }); if (!(hi > lo)) hi = lo + 1;
    const lg = k === "eEff", nm = (v) => (lg ? (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) : (v - lo) / (hi - lo));
    const sc = (w - 80) / L.Lx, dx = R.dx; c.fillStyle = "#f3f0ea"; c.fillRect(6, 6, L.Lx * sc, L.Wy * sc);
    for (let i = 0; i < R.N; i++) {
      const X = 6 + R.ci[i] * dx * sc, Y = 6 + R.cj[i] * dx * sc, fr = s.f[i]; if (fr <= 0) continue;
      const col = IM.cmap(fr >= 1 ? nm(s[k][i]) : 0.97); c.globalAlpha = fr >= 1 ? 1 : 0.35 + 0.5 * fr; c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(X, Y, dx * sc + 0.7, dx * sc + 0.7);
    }
    c.globalAlpha = 1; const bx = w - 60; for (let i = 0; i < H - 24; i++) { const col = IM.cmap(1 - i / (H - 24)); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(bx, 8 + i, 12, 1.5); }
    c.fillStyle = "#555"; c.font = "13px 'Times New Roman',serif"; const fm = (v) => (Math.abs(v) >= 1e4 ? v.toExponential(0) : +v.toPrecision(3) + ""); c.fillText(fm(hi), bx + 16, 18); c.fillText(fm(lo), bx + 16, H - 14);
    const ph = { fill: "Filling", "fill-end": "Filled", pack: "Packing", cool: "Cooling", end: "Cooled" }[s.phase];
    $("#fCap").textContent = `${ph}, time ${s.t.toFixed(2)} s. ${FIELDS[k]}${k === "Tm" ? ", °C" : k === "p" ? ", MPa" : k === "fz" ? ", mm" : ", Pa·s (log scale)"}`;
  }
  function tick(now) {
    requestAnimationFrame(tick); const cv = $("#fCv"); if (!cv || !cv.offsetParent || !F.R) return; const dt = Math.min(0.05, (now - (F.last || now)) / 1000); F.last = now;
    if (F.playing) {
      const R = F.R, tEnd = Math.min(R.snaps[R.snaps.length - 1].t, R.tFill + 7), rate = (R.tFill / 4.5) * F.speed; // filling takes about 4.5 s on screen
      if (F.t < R.tFill) F.t += dt * rate; else if (F.t < tEnd) F.t += dt * rate * 3; else { F.hold += dt; if (F.hold > 1.2) { F.t = 0; F.hold = 0; } }
    }
    draw();
  }
  ML.homeFillInit = function () {
    const root = $("#fillPanel"); if (!root) return;
    root.innerHTML = `<div class="lvctl"><label class="lv"><span>Material or recipe</span><select id="fMat"><optgroup label="Polymers">${POLY.map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</optgroup><optgroup label="Blends, composites, ceramic and metal feedstocks">${IM.presets.map((p, i) => (p.parts ? `<option value="p:${i}">${p.name}</option>` : "")).join("")}</optgroup></select></label>
      <label class="lv"><span>Part geometry</span><select id="fShape">${SHAPES.map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
      <label class="lv"><span>Show</span><select id="fFld">${Object.entries(FIELDS).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
      <div class="chips"><button class="chip" id="fPlay">Pause</button><button class="chip" id="fRe">Replay</button><button class="chip" id="fSlow">Slow</button></div>
      <div id="fInfo" class="caption"></div><p><a class="btn light" href="solver.html">Open the advanced solver</a></p></div>
      <div class="lvout"><canvas data-tb="1" id="fCv" aria-label="Animation of the cavity filling" height="260"></canvas><div id="fCap" class="caption"></div></div>`;
    const redo = () => { clearTimeout(F.timer); F.timer = setTimeout(solve, 80); };
    $("#fMat").onchange = redo; $("#fShape").onchange = redo; $("#fFld").onchange = () => {};
    $("#fPlay").onclick = (e) => { F.playing = !F.playing; e.target.textContent = F.playing ? "Pause" : "Play"; };
    $("#fRe").onclick = () => { F.t = 0; F.hold = 0; F.playing = true; $("#fPlay").textContent = "Pause"; };
    $("#fSlow").onclick = (e) => { F.speed = F.speed === 1 ? 0.35 : 1; e.target.textContent = F.speed === 1 ? "Slow" : "Normal speed"; };
    solve(); requestAnimationFrame(tick);
  };
})();
