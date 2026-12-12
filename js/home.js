/* MouldLab - front-page animations: moulding cycle, material structure, live parameter panel. */
(function () {
  const IM = globalThis.IM, ML = (globalThis.ML = globalThis.ML || {});
  const $ = (s) => document.querySelector(s);
  const css = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
  const rgb = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a == null ? 1 : a})`;
  function fit(cv, W, H) { const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth || W; cv.width = w * dpr; cv.height = (w * H / W) * dpr; cv.style.height = (w * H / W) + "px"; const c = cv.getContext("2d"); c.setTransform(dpr * w / W, 0, 0, dpr * w / W, 0, 0); return c; }
  let running = false, last = 0;

  /* =================== 1. moulding cycle =================== */
  const PH = [["Plasticising", 3.5, "The screw rotates and retracts. Friction and heater bands melt the granules; melt collects in front of the screw."], ["Injection", 3, "The screw advances and pushes the melt through the nozzle and gate. The velocity is parabolic across the gap, with a fountain flow at the front."], ["Packing", 1.6, "Pressure is held while more melt enters to offset shrinkage, until the gate freezes."], ["Cooling", 4, "Heat is conducted into the mould. Solid layers grow from both walls towards the centre."], ["Ejection", 2, "The mould opens and the part is ejected once its core is below the ejection temperature."]];
  const TOT = PH.reduce((s, p) => s + p[1], 0);
  const proc = { t: 0, play: true, pts: [] };
  for (let i = 0; i < 70; i++) proc.pts.push({ u: Math.random(), y: Math.random() * 2 - 1, s: Math.random() });
  function phaseAt(t) { let a = 0; for (let i = 0; i < PH.length; i++) { if (t < a + PH[i][1]) return [i, (t - a) / PH[i][1]]; a += PH[i][1]; } return [PH.length - 1, 1]; }
  function drawProc(c, W, H) {
    const ink = css("--ink", "#222"), line = css("--line", "#ccc"), acc = css("--accent", "#a51c30"), panel = css("--panel", "#fff"), soft = css("--soft", "#f4f4f4");
    const [ph, u] = phaseAt(proc.t), HOT = [200, 60, 40], WARM = [236, 160, 60], COLD = [90, 130, 190];
    c.clearRect(0, 0, W, H); c.save(); c.translate(0, -62); c.lineWidth = 1.5; c.font = "13px 'Times New Roman',serif";
    // barrel
    const bx = 40, by = 150, bw = 250, bh = 46; const heat = ph === 0 ? u : 1;
    const g = c.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, rgb(mix(COLD, WARM, 0.25))); g.addColorStop(0.55, rgb(mix(WARM, HOT, heat * 0.6))); g.addColorStop(1, rgb(mix(WARM, HOT, 0.3 + heat * 0.7)));
    c.fillStyle = g; c.strokeStyle = ink; c.beginPath(); c.rect(bx, by, bw, bh); c.fill(); c.stroke();
    // heater bands
    c.fillStyle = "#b9552f"; [70, 140, 210].forEach((x) => c.fillRect(x, by - 7, 36, 7)); [70, 140, 210].forEach((x) => c.fillRect(x, by + bh, 36, 7));
    // hopper + pellets
    c.fillStyle = soft; c.strokeStyle = ink; c.beginPath(); c.moveTo(50, 90); c.lineTo(110, 90); c.lineTo(95, by); c.lineTo(65, by); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = ink; for (let i = 0; i < 9; i++) { const f = (proc.t * 0.6 + i / 9) % 1; const x = 66 + ((i * 37) % 38), y = 96 + f * 48 * (ph === 0 ? 1 : 0.3) + (i % 3) * 4; c.beginPath(); c.arc(x, Math.min(y, by - 4), 2.6, 0, 7); c.fill(); }
    // screw
    const off = ph === 0 ? -34 * u : ph === 1 ? -34 * (1 - u) : ph === 2 ? 0 : -0, sx = bx + 4 + off * 0 ;
    const sOff = ph === 0 ? 34 * u : ph === 1 ? 34 * (1 - u) : ph === 2 ? 0 : (ph === 3 || ph === 4) ? 0 : 0;
    c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip(); c.strokeStyle = ink; c.lineWidth = 2; const sh = 12, shaftY = by + bh / 2;
    c.fillStyle = "#9aa3ad"; c.fillRect(bx - 20 - sOff, shaftY - 9, bw - 20, 18);
    const spin = ph === 0 ? proc.t * 7 : 0; for (let x = bx - 10 - sOff; x < bx + bw; x += 13) { const xx = x + (spin % 13); c.beginPath(); c.moveTo(xx, shaftY - 9); c.lineTo(xx + 8, shaftY + 9); c.stroke(); }
    c.restore(); c.lineWidth = 1.5;
    // melt reservoir in front of screw
    const frontX = bx + bw - 6 - (ph === 0 ? 0 : 0); const shot = ph === 0 ? u : ph === 1 ? 1 - u : 0;
    if (shot > 0) { c.fillStyle = rgb(HOT, 0.95); const w = 8 + shot * 34; c.fillRect(bx + bw - w - 2, by + 3, w, bh - 6); }
    // nozzle
    c.fillStyle = rgb(mix(WARM, HOT, 0.6)); c.strokeStyle = ink; c.beginPath(); c.moveTo(bx + bw, by + 8); c.lineTo(bx + bw + 40, by + bh / 2 - 6); c.lineTo(bx + bw + 40, by + bh / 2 + 6); c.lineTo(bx + bw, by + bh - 8); c.closePath(); c.fill(); c.stroke();
    // mould
    const open = ph === 4 ? clamp(u * 3, 0, 1) * 46 : 0, mx = 335, my = 108, mw = 100, mh = 138;
    const cav = { x0: mx + 18, x1: mx + mw + 90 + 0, y: by + bh / 2, h: 34 };
    c.fillStyle = soft; c.strokeStyle = ink;
    c.beginPath(); c.rect(mx, my, mw + 20, mh); c.fill(); c.stroke();
    c.beginPath(); c.rect(mx + mw + 20 + open, my, 100, mh); c.fill(); c.stroke();
    // cooling channels
    c.strokeStyle = rgb(COLD, 0.9); c.lineWidth = 3; [my + 14, my + mh - 14].forEach((y) => { c.beginPath(); c.moveTo(mx + 6, y); c.lineTo(mx + mw + 12, y); c.stroke(); c.beginPath(); c.moveTo(mx + mw + 26 + open, y); c.lineTo(mx + mw + 114 + open, y); c.stroke(); }); c.lineWidth = 1.5;
    // cavity geometry
    const cx0 = mx + 20, cx1 = mx + mw + 20 + 76, cy = by + bh / 2, ch = 36, gate = 22;
    c.fillStyle = panel; c.strokeStyle = ink; c.beginPath(); c.rect(cx0, cy - 3, gate, 6); c.fill(); c.stroke(); c.beginPath(); c.rect(cx0 + gate, cy - ch / 2, cx1 - cx0 - gate, ch); c.fill(); c.stroke();
    const fillFrac = ph === 1 ? u : ph >= 2 ? 1 : 0, cavW = cx1 - cx0 - gate, front = cx0 + gate + cavW * fillFrac;
    let frozen = 0; if (ph === 3) frozen = u; if (ph === 4) frozen = 1; if (ph === 2) frozen = 0.05 * u;
    const gateFrozen = ph >= 3 || (ph === 2 && u > 0.7);
    if (ph >= 1) {
      // melt in gate and cavity
      const coreT = ph === 3 ? u : ph === 4 ? 1 : 0.1 * (ph === 2 ? u : 0), coreC = mix(HOT, [150, 170, 200], Math.min(1, coreT * 1.1));
      c.fillStyle = rgb(gateFrozen ? COLD : HOT, 0.95); c.fillRect(cx0 + 1, cy - 2.5, gate - 1, 5);
      c.fillStyle = rgb(coreC, 0.97); c.beginPath(); const r = ch / 2 - 1;
      c.moveTo(cx0 + gate, cy - r); c.lineTo(Math.max(cx0 + gate, front - r), cy - r); c.quadraticCurveTo(front + (ph === 1 ? 4 : 0), cy, Math.max(cx0 + gate, front - r), cy + r); c.lineTo(cx0 + gate, cy + r); c.closePath(); c.fill();
      // frozen skin growing from both walls
      if (frozen > 0) { const t = Math.sqrt(frozen) * (ch / 2 - 1); c.fillStyle = rgb(COLD, 0.95); c.fillRect(cx0 + gate + 1, cy - ch / 2 + 1, Math.max(0, front - cx0 - gate - 2), t); c.fillRect(cx0 + gate + 1, cy + ch / 2 - 1 - t, Math.max(0, front - cx0 - gate - 2), t); }
      // tracer particles with parabolic velocity
      if (ph === 1 || ph === 2) { c.fillStyle = "rgba(255,255,255,.9)"; proc.pts.forEach((p) => { const v = 1 - p.y * p.y, span = Math.max(8, front - cx0 - gate), px = cx0 + gate + ((p.u + proc.t * (ph === 1 ? 0.5 : 0.08) * (0.3 + v)) % 1) * span, py = cy + p.y * (ch / 2 - 4); if (px < front - 6) { c.beginPath(); c.arc(px, py, 1.5, 0, 7); c.fill(); } }); }
    }
    // gate-to-nozzle melt jet during injection
    if (ph === 1 || ph === 2) { c.fillStyle = rgb(HOT, 0.95); c.fillRect(bx + bw + 40, cy - 6, mx + 20 - (bx + bw + 40), 12); }
    // ejection: part leaves
    if (ph === 4 && u > 0.35) { const k = clamp((u - 0.35) / 0.65, 0, 1); c.fillStyle = rgb(COLD, 0.95); c.strokeStyle = ink; c.beginPath(); c.rect(cx0 + gate, cy - ch / 2 + k * 90, cavW, ch); c.fill(); c.stroke(); }
    // labels
    c.fillStyle = ink; c.textAlign = "center"; c.fillText("hopper", 80, 82); c.fillText("heated barrel and screw", 165, 224); c.fillText("mould", mx + 100, my - 8); c.textAlign = "left";
    // temperature legend
    const lg = c.createLinearGradient(500, 0, 590, 0); lg.addColorStop(0, rgb(COLD)); lg.addColorStop(0.5, rgb(WARM)); lg.addColorStop(1, rgb(HOT)); c.fillStyle = lg; c.fillRect(500, 278, 100, 8); c.fillStyle = ink; c.fillText("cold", 500, 300); c.textAlign = "right"; c.fillText("hot", 600, 300); c.textAlign = "left";
    // timeline
    let a = 0; const tx = 20, tw = 580, ty = 330; PH.forEach((p, i) => { const w = (p[1] / TOT) * tw; c.fillStyle = i === ph ? acc : soft; c.fillRect(tx + a, ty, w - 2, 10); c.strokeStyle = line; c.strokeRect(tx + a, ty, w - 2, 10); a += w; });
    c.fillStyle = ink; c.fillRect(tx + (proc.t / TOT) * tw - 1, ty - 4, 2, 18); c.restore();
  }
  function setProcText(ph) { const t = $("#procCap"); if (t) t.innerHTML = `<b>${PH[ph][0]}.</b> ${PH[ph][2]}`; document.querySelectorAll("#steps .step").forEach((e, k) => e.classList.toggle("on", k === ph)); }

  /* =================== 2. material structure =================== */
  const MS = { kind: "polymer", stage: 0, p: 0, chains: [], parts: [], seed: 1 };
  const KINDS = { polymer: ["Polymer", ["Melt at rest", "Shear flow (injection)", "Solidified (cooling)"]], ceramic: ["Ceramic powder feedstock", ["Moulding (binder molten)", "Debinding", "Sintering"]], metal: ["Metal powder feedstock", ["Moulding (binder molten)", "Debinding", "Sintering"]] };
  const TEXT = {
    polymer: ["At rest the chains are coiled and entangled, so the melt is viscous. Segments move by thermal motion (reptation).", "Under shear the chains disentangle and align with the flow. Fewer entanglements mean lower viscosity: this is shear thinning, and the reason fast injection needs less pressure.", "Below the glass transition (amorphous) or the melting point (semi-crystalline) the chains freeze in place. Chain orientation frozen into the skin causes anisotropic shrinkage and strength."],
    ceramic: ["Ceramic particles (about 50 to 60 % by volume) are suspended in a molten polymer-wax binder. The binder carries the particles into the cavity; viscosity rises steeply with solids loading.", "The binder is removed by solvent or heat. The particles stay in contact and leave open pores. The part is fragile at this stage (brown part).", "Near 1400 to 1600 °C for alumina, necks grow between particles by diffusion and the pores close. The part shrinks about 15 to 20 % linearly, so the cavity is made larger."],
    metal: ["Fine metal powder (about 60 % by volume) is carried by a polymer-wax binder. Each powder particle is a single crystal or a few grains, shown with its lattice orientation.", "The binder is extracted in stages (solvent, then thermal). The metal particles keep their shape; the open porosity allows binder vapour to escape.", "Atoms diffuse across the contacts, necks grow, grain boundaries form and the pores close. Linear shrinkage is typically 12 to 18 %; final density can exceed 96 %."]
  };
  function seedStructure() {
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    MS.chains = []; for (let i = 0; i < 36; i++) { const a = []; for (let k = 0; k < 26; k++) a.push(rnd() * 6.28); MS.chains.push({ x: rnd() * 640, y: 28 + rnd() * 284, a, ph: rnd() * 6, v: 0.6 + rnd() * 0.8, cr: rnd() < 0.5 }); }
    MS.parts = []; let tries = 0; while (MS.parts.length < 62 && tries++ < 6000) { const r = 17 + rnd() * 12, x = r + rnd() * (640 - 2 * r), y = r + rnd() * (340 - 2 * r); if (MS.parts.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + r + 2.5)) MS.parts.push({ x, y, r, ang: rnd() * 1.57, x0: x, y0: y, ph: rnd() * 6 }); }
  }
  function drawStructure(c, W, H, t) {
    const ink = css("--ink", "#222"), acc = css("--accent", "#a51c30"), soft = css("--soft", "#f4f4f4"), mut = css("--muted", "#666"), line = css("--line", "#ccc");
    c.clearRect(0, 0, W, H); c.fillStyle = soft; c.fillRect(0, 0, W, H); c.font = "13px 'Times New Roman',serif";
    if (MS.kind === "polymer") {
      const st = MS.stage;
      MS.chains.forEach((ch, i) => {
        const align = st === 1 ? 0.88 : st === 2 ? 0.1 : 0.0, amp = st === 2 ? 0.05 : 0.55, speed = st === 1 ? 1 : st === 0 ? 0.6 : 0;
        const prof = 1 - Math.pow((ch.y / H) * 2 - 1, 2); if (st === 1) ch.x += (1.2 + 3.2 * prof) * ch.v; else if (st === 0) ch.x += Math.sin(t * 0.3 + ch.ph) * 0.15; if (ch.x > W + 130) ch.x = -130;
        const cr = st === 2 && ch.cr; let x = ch.x, y = ch.y; c.beginPath(); c.moveTo(x, y);
        for (let k = 0; k < ch.a.length; k++) { let ang = cr ? (k % 4 < 2 ? 0 : Math.PI) : ch.a[k] * (1 - align) + (k % 2 ? 0.25 : -0.25) * align + Math.sin(t * 2 * speed + ch.ph + k * 0.7) * amp * (1 - align * 0.7); if (cr) { x += 9 * Math.cos(k % 4 < 2 ? 0 : 3.14); } else { x += 10 * Math.cos(ang); y += 10 * Math.sin(ang); } if (cr) { y += (k % 4 === 1 || k % 4 === 3) ? 6 : 0; } c.lineTo(x, y); }
        c.strokeStyle = cr ? acc : st === 2 ? css("--muted", "#777") : ink; c.globalAlpha = st === 1 ? 0.9 : 0.8; c.lineWidth = 2; c.stroke(); c.globalAlpha = 1;
        c.fillStyle = acc; c.beginPath(); c.arc(ch.x, ch.y, 2.6, 0, 7); c.fill();
      });
      if (st === 1) { c.strokeStyle = mut; c.fillStyle = mut; c.lineWidth = 1; [60, 170, 280].forEach((y) => { c.beginPath(); c.moveTo(20, y); c.lineTo(80, y); c.stroke(); c.beginPath(); c.moveTo(80, y); c.lineTo(72, y - 4); c.lineTo(72, y + 4); c.fill(); }); c.fillText("flow direction (parabolic velocity profile)", 20, 20); }
      if (st === 2) { c.fillStyle = acc; c.fillText("red: ordered (crystalline) segments, grey: frozen amorphous chains", 20, 20); }
      const eta = st === 0 ? "1 (reference)" : st === 1 ? "about 0.05 to 0.2 (shear thinning)" : "solid";
      c.fillStyle = ink; c.fillText("Relative melt viscosity: " + eta, 20, H - 14);
    } else {
      const metal = MS.kind === "metal", st = MS.stage, p = MS.p, shrink = st === 2 ? p * 0.17 : 0, k = 1 - shrink, cxm = W / 2, cym = H / 2;
      const binder = st === 0 ? 1 : st === 1 ? 1 - p : 0;
      c.fillStyle = rgb([240, 200, 120], 0.35 * binder); c.fillRect(0, 0, W, H);
      // binder chains
      if (binder > 0.02) { c.strokeStyle = rgb([200, 120, 40], 0.8 * binder); c.lineWidth = 1.3; MS.chains.forEach((ch) => { c.beginPath(); let x = ch.x * 0.98 % W, y = ch.y; c.moveTo(x, y); for (let q = 0; q < 12; q++) { x += 8 * Math.cos(ch.a[q] + Math.sin(t + ch.ph) * 0.5); y += 8 * Math.sin(ch.a[q] + Math.sin(t + ch.ph) * 0.5); c.lineTo(x, y); } c.stroke(); }); }
      // particles
      const flow = st === 0; MS.parts.forEach((q) => { if (flow) { const prof = 1 - Math.pow((q.y0 / H) * 2 - 1, 2); q.x = q.x0 + ((t * 14 * prof * 0.9) % 30); } else q.x = q.x0; q.y = q.y0 + (flow ? Math.sin(t + q.ph) * 1.5 : 0); });
      const X = (q) => cxm + (q.x - cxm) * k, Y = (q) => cym + (q.y - cym) * k;
      if (st === 2) { c.fillStyle = metal ? rgb([120, 130, 145], 0.95) : rgb([185, 190, 200], 0.95); c.strokeStyle = "transparent"; MS.parts.forEach((a, i) => { for (let j = i + 1; j < MS.parts.length; j++) { const b = MS.parts[j], d = Math.hypot(a.x0 - b.x0, a.y0 - b.y0); if (d < a.r + b.r + 9) { const w = (a.r + b.r) * 0.05 + 7 * p; c.lineWidth = w * k; c.strokeStyle = metal ? rgb([120, 130, 145]) : rgb([185, 190, 200]); c.beginPath(); c.moveTo(X(a), Y(a)); c.lineTo(X(b), Y(b)); c.stroke(); } } }); }
      MS.parts.forEach((q) => {
        const r = q.r * k * (1 + (st === 2 ? p * 0.12 : 0)); c.beginPath(); c.arc(X(q), Y(q), r, 0, 7);
        c.fillStyle = metal ? rgb([132, 142, 156]) : rgb([200, 204, 212]); c.fill(); c.strokeStyle = ink; c.lineWidth = st === 2 && p > 0.6 ? 0.6 : 1.2; c.globalAlpha = st === 2 && p > 0.75 ? 0.35 : 1; c.stroke(); c.globalAlpha = 1;
        if (metal) { c.fillStyle = "rgba(255,255,255,.85)"; const s = 6.5 * k, ca = Math.cos(q.ang), sa = Math.sin(q.ang); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = i * s, y = j * s; if (x * x + y * y < (r - 3) * (r - 3)) { c.beginPath(); c.arc(X(q) + x * ca - y * sa, Y(q) + x * sa + y * ca, 1.1, 0, 7); c.fill(); } } }
        else { c.strokeStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.arc(X(q) - r * 0.25, Y(q) - r * 0.25, r * 0.45, 3.4, 4.9); c.stroke(); }
      });
      c.fillStyle = ink; c.textAlign = "left";
      const info = st === 0 ? "Binder fraction: about 40 % by volume" : st === 1 ? `Binder removed: ${Math.round(p * 100)} %` : `Linear shrinkage: ${(shrink * 100).toFixed(1)} % (typical, depends on powder and density)`;
      c.fillText(info, 20, H - 14); if (st === 1 && p > 0.3) c.fillText("open pores between particles", 20, 22);
      if (metal) c.fillText("dots: atomic lattice, rotated per grain", W - 250, 22);
    }
  }
  function setKind(k) { MS.kind = k; MS.stage = 0; MS.p = 0; renderStageBtns(); }
  function renderStageBtns() {
    const k = KINDS[MS.kind]; $("#msKinds").innerHTML = Object.entries(KINDS).map(([id, v]) => `<button class="chip" data-k="${id}" aria-pressed="${id === MS.kind}">${v[0]}</button>`).join("");
    $("#msStages").innerHTML = k[1].map((s, i) => `<button class="chip" data-s="${i}" aria-pressed="${i === MS.stage}">${i + 1}. ${s}</button>`).join("");
    $("#msText").textContent = TEXT[MS.kind][MS.stage]; $("#msSlideRow").style.visibility = MS.kind !== "polymer" && MS.stage > 0 ? "visible" : "hidden"; $("#msSlide").value = MS.p * 100;
  }

  /* =================== 3. live parameter panel =================== */
  const LV = { st: null, res: null, id: "pp", t: 0 };
  const MATS = [["pp", "Polypropylene"], ["hdpe", "HDPE"], ["abs", "ABS"], ["pa6", "PA6"], ["pc", "Polycarbonate"], ["pom", "POM"], ["pmma", "PMMA"], ["pet", "PET"]];
  function liveInit() {
    const root = $("#livePanel"); if (!root) return;
    const mk = (id, label, min, max, step, unit) => `<label class="lv"><span>${label}: <b id="${id}V"></b> ${unit}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></label>`;
    root.innerHTML = `<div class="lvctl"><label class="lv"><span>Material</span><select id="lvMat">${MATS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>${mk("lvT", "Melt temperature", 150, 340, 5, "°C")}${mk("lvM", "Mould temperature", 10, 140, 5, "°C")}${mk("lvF", "Injection speed", 10, 100, 5, "% of maximum")}${mk("lvP", "Packing pressure", 5, 120, 5, "MPa")}${mk("lvC", "Cooling time", 5, 120, 1, "s")}<button class="btn light small" id="lvAuto">Reset to recommended settings</button><p class="note">Part: ISO dog-bone, 4 mm thick, 35 t machine. Every change re-runs the flow, packing and cooling model in your browser.</p></div>
    <div class="lvout"><div id="lvVerdict" class="pill"></div><div class="grid2" id="lvKpi"></div><div class="lvplots"><div><h4>Temperature through the thickness (°C)</h4><canvas id="lvHeat" height="230"></canvas></div><div><h4>Centre, mean and surface temperature against time</h4><canvas id="lvLines" height="230"></canvas></div></div></div>`;
    const apply = (reset) => { LV.st = IM.defaultState(); LV.st.comps = [{ id: LV.id, g: 100 }]; IM.autoProcess2(LV.st); const P = LV.st.proc; if (reset) { $("#lvT").value = P.Tb[3]; $("#lvM").value = P.Tmold; $("#lvF").value = P.fillPct; $("#lvP").value = P.pPack; $("#lvC").value = P.tCool; } liveRun(); };
    $("#lvMat").onchange = (e) => { LV.id = e.target.value; apply(true); }; $("#lvAuto").onclick = () => apply(true);
    ["lvT", "lvM", "lvF", "lvP", "lvC"].forEach((id) => ($("#" + id).oninput = () => liveRun()));
    apply(true);
  }
  function liveRun() {
    const P = LV.st.proc, T = +$("#lvT").value; P.Tb = [T - 35, T - 20, T - 5, T]; P.Tmold = +$("#lvM").value; P.fillPct = +$("#lvF").value; P.pPack = +$("#lvP").value; P.tCool = +$("#lvC").value;
    ["lvT", "lvM", "lvF", "lvP", "lvC"].forEach((id) => ($("#" + id + "V").textContent = $("#" + id).value));
    let r; try { r = IM.simulate(LV.st); } catch (e) { return; } LV.res = r; if (r.error) { $("#lvVerdict").textContent = r.error; return; }
    const [lv, txt] = IM.app.overall(r), pill = $("#lvVerdict"); pill.className = "pill " + lv; pill.textContent = txt.charAt(0).toUpperCase() + txt.slice(1);
    const f = (v, d) => (+v).toFixed(d), kp = (l, v) => `<div class="kpi"><small>${l}</small><b>${v}</b></div>`;
    $("#lvKpi").innerHTML = kp("Cycle time", f(r.tCycle, 1) + " s") + kp("Fill time", f(r.tFill, 2) + " s") + kp("Injection pressure", f(r.dP.total / 1e6, 0) + " MPa") + kp("Clamp force", f(r.clamp.Freq_t, 1) + " t") + kp("Shrinkage (mean)", f(r.shrink.lin, 2) + " %") + kp("Gate freeze", f(r.tGate, 1) + " s");
    const c = r.cool, sn = c.snaps, N = sn[0].T.length, data = []; for (let j = 0; j < N; j++) data.push(sn.map((s) => s.T[j]));
    IM.plotHeat($("#lvHeat"), { data, xr: [0, sn[sn.length - 1].t], yr: [0, 1], xlabel: "time, s", ylabel: "position (0 centre, 1 wall)", clabel: "°C", height: 230 });
    IM.plotLines($("#lvLines"), { series: [{ x: c.t, y: c.Tc, label: "centre" }, { x: c.t, y: c.Tavg, label: "mean" }, { x: c.t, y: c.Ts || c.Tc, label: "surface" }], xlabel: "time, s", ylabel: "°C", height: 230 });
  }

  /* =================== loop and init =================== */
  let pc, sc, pcx, scx;
  function frame(now) {
    if (!running) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (proc.play && pcx) { proc.t = (proc.t + dt) % TOT; const [ph] = phaseAt(proc.t); if (ph !== proc.ph) { proc.ph = ph; setProcText(ph); } }
    if (pcx) drawProc(pcx, 620, 290);
    if (scx) { MS.t = (MS.t || 0) + dt; if (MS.kind !== "polymer" && MS.stage > 0 && !MS.hold) { MS.p += dt / 6; if (MS.p > 1) MS.p = 0; $("#msSlide").value = MS.p * 100; } drawStructure(scx, 640, 340, MS.t); }
    requestAnimationFrame(frame);
  }
  ML.homeStart = function () {
    if (!$("#procCv")) return; pc = $("#procCv"); sc = $("#msCv"); if (!pc.clientWidth) return;
    pcx = fit(pc, 620, 290); scx = fit(sc, 640, 340);
    if (reduce) { drawProc(pcx, 620, 290); drawStructure(scx, 640, 340, 0); return; }
    if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame);
  };
  ML.homeStop = () => { running = false; };
  ML.homeResize = () => { if (pc && pc.clientWidth) { pcx = fit(pc, 620, 290); scx = fit(sc, 640, 340); } };
  ML.homeLive = () => { if (LV.st) liveRun(); };
  ML.homeInit = function () {
    if (!$("#procCv")) return;
    seedStructure(); renderStageBtns(); proc.ph = -1;
    $("#procPlay").onclick = (e) => { proc.play = !proc.play; e.target.textContent = proc.play ? "Pause" : "Play"; };
    $("#steps").addEventListener("click", (e) => { const b = e.target.closest(".step"); if (!b) return; let a = 0; for (let i = 0; i < +b.dataset.i; i++) a += PH[i][1]; proc.t = a + 0.01; setProcText(+b.dataset.i); if (!running || reduce) drawProc(pcx || fit(pc, 620, 290), 620, 290); });
    $("#msKinds").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) { setKind(b.dataset.k); } };
    $("#msStages").onclick = (e) => { const b = e.target.closest("[data-s]"); if (b) { MS.stage = +b.dataset.s; MS.p = 0; MS.hold = false; renderStageBtns(); } };
    $("#msSlide").oninput = (e) => { MS.p = +e.target.value / 100; MS.hold = true; };
    liveInit();
  };
  ML.homeProcPhases = PH;
})();
