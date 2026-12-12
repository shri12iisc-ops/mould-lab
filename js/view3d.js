/* MouldLab - 3-D viewer (three.js). Renders the solved 1-D/2-D fields on the 3-D part with a liquid-metal look.
   This is a visualisation of the solved fields, not a 3-D flow solver. */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});
  const V = (IM.view3d = { ready: false });
  let THREE_ = null, renderer, scene, camera, root, partMesh, partCols, partX, meltMeshes = [], el, cam = { th: 0.9, ph: 1.05, d: 260, tx: 0, ty: 0, tz: 0 }, drag = null, raf = 0;

  V.init = function (container) {
    el = container;
    THREE_ = globalThis.THREE;
    if (!THREE_) { container.innerHTML = '<p class="note">The 3-D library could not be loaded in this view. The 2-D view shows the same fields.</p>'; return false; }
    try {
      renderer = new THREE_.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) { container.innerHTML = '<p class="note">WebGL is not available in this browser, so 3-D mode cannot be shown. The 2-D view shows the same fields.</p>'; return false; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    container.innerHTML = ""; container.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%"; renderer.domElement.style.touchAction = "none";
    scene = new THREE_.Scene();
    camera = new THREE_.PerspectiveCamera(35, 1, 1, 5000);
    scene.add(new THREE_.HemisphereLight(0xdfe9f5, 0x303840, 0.9));
    const d1 = new THREE_.DirectionalLight(0xffffff, 1.5); d1.position.set(200, -150, 300); scene.add(d1);
    const d2 = new THREE_.DirectionalLight(0xbcd4ff, 0.8); d2.position.set(-250, 200, 120); scene.add(d2);
    const d3 = new THREE_.DirectionalLight(0xffe2c0, 0.6); d3.position.set(0, 300, -150); scene.add(d3);
    root = new THREE_.Group(); scene.add(root);
    const cv = renderer.domElement;
    cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, b: e.button }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; if (drag.b === 2 || e.shiftKey) { cam.tx -= dx * cam.d * 0.0015; cam.tz += dy * cam.d * 0.0015; } else { cam.th -= dx * 0.008; cam.ph = Math.min(3.0, Math.max(0.15, cam.ph - dy * 0.008)); } V.render(); });
    cv.addEventListener("pointerup", () => { drag = null; });
    cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.d = Math.min(2500, Math.max(30, cam.d * (1 + Math.sign(e.deltaY) * 0.1))); V.render(); }, { passive: false });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    new ResizeObserver(() => V.resize()).observe(container);
    V.ready = true; V.resize();
    return true;
  };
  V.resize = function () {
    if (!V.ready) return; const w = el.clientWidth || 600, h = el.clientHeight || 380;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); V.render();
  };
  V.render = function () {
    if (!V.ready) return;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const x = cam.d * Math.sin(cam.ph) * Math.cos(cam.th), y = cam.d * Math.sin(cam.ph) * Math.sin(cam.th), z = cam.d * Math.cos(cam.ph);
      camera.up.set(0, 0, 1);
      camera.position.set(cam.tx + x, cam.ty + y, cam.tz + z); camera.lookAt(cam.tx, cam.ty, cam.tz);
      renderer.render(scene, camera);
    });
  };
  V.snapshot = function () { if (!V.ready) return null; const x = cam.d * Math.sin(cam.ph) * Math.cos(cam.th), y = cam.d * Math.sin(cam.ph) * Math.sin(cam.th), z = cam.d * Math.cos(cam.ph); camera.up.set(0, 0, 1); camera.position.set(cam.tx + x, cam.ty + y, cam.tz + z); camera.lookAt(cam.tx, cam.ty, cam.tz); renderer.render(scene, camera); return renderer.domElement.toDataURL("image/png"); };
  function clear() { while (root.children.length) { const o = root.children.pop(); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } meltMeshes = []; }
  const mat = () => new THREE_.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.65, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.25, side: THREE_.DoubleSide });

  /* build the 3-D scene for the current geometry */
  V.build = function (res, S) {
    if (!V.ready) return;
    clear();
    const G = res.G, geo = S.geo, h = G.h * 1e3, L = G.L * 1e3;
    let g;
    if (IM.cadMesh && S.geo.shape === "cad") {
      g = new THREE_.BufferGeometry(); g.setAttribute("position", new THREE_.BufferAttribute(IM.cadMesh.pos, 3)); g.computeVertexNormals();
    } else if (G.kind === "tube") {
      const d = geo.dims, shp = new THREE_.Shape(); shp.absarc(0, 0, d.OD / 2, 0, Math.PI * 2, false);
      const hole = new THREE_.Path(); hole.absarc(0, 0, d.ID / 2, 0, Math.PI * 2, true); shp.holes.push(hole);
      g = new THREE_.ExtrudeGeometry(shp, { depth: d.L, bevelEnabled: false, curveSegments: 40, steps: 24 });
      g.rotateY(Math.PI / 2); g.translate(0, 0, d.OD / 2);
    } else {
      const shp = new THREE_.Shape(); const xs = G.xs, Ws = G.Ws, n = xs.length;
      shp.moveTo(xs[0] * 1e3, Ws[0] * 5e2);
      for (let i = 1; i < n; i++) shp.lineTo(xs[i] * 1e3, Ws[i] * 5e2);
      for (let i = n - 1; i >= 0; i--) shp.lineTo(xs[i] * 1e3, -Ws[i] * 5e2);
      if (G.hole) { const p = new THREE_.Path(); p.absarc(G.hole.x, 0, G.hole.d / 2, 0, Math.PI * 2, true); shp.holes.push(p); }
      g = new THREE_.ExtrudeGeometry(shp, { depth: h, bevelEnabled: false, curveSegments: 24 });
    }
    g = g.index ? g.toNonIndexed() : g;
    g.computeBoundingBox(); const bb = g.boundingBox;
    const pos = g.attributes.position, nV = pos.count;
    partX = new Float32Array(nV);
    const span = Math.max(1e-6, bb.max.x - bb.min.x);
    const useAxis = IM.cadMesh && S.geo.shape === "cad" ? "x" : "x";
    for (let i = 0; i < nV; i++) partX[i] = ((pos.getX(i) - bb.min.x) / span) * L;
    g.setAttribute("color", new THREE_.BufferAttribute(new Float32Array(nV * 3), 3));
    partMesh = new THREE_.Mesh(g, mat()); root.add(partMesh);
    // runner system (schematic from the real dimensions)
    const gx = (geo.gatePos && geo.gatePos.length ? geo.gatePos[0] : 0) / 100 * L, Wg = (G.Ws[Math.round(clampN(gx / L, 0, 1) * G.nx)] || 0.01) * 1e3;
    const r = geo.runner, rr = Math.max(1.2, r.D / 2), Lr = Math.min(Math.max(r.L, 12), 80), sp = geo.sprue;
    const yEdge = -(G.kind === "tube" ? geo.dims.OD / 2 : Wg / 2);
    const rn = new THREE_.Mesh(new THREE_.CylinderGeometry(rr, rr, Lr, 24), mat()); rn.position.set(bb.min.x + gx, yEdge - 2 - Lr / 2, h / 2); root.add(rn);
    const sprueH = Math.min(sp.L, 60), sg = new THREE_.CylinderGeometry(Math.max(sp.d0, 3) / 2 + 2, Math.max(sp.d0, 3) / 2, sprueH, 24);
    sg.rotateX(Math.PI / 2); const sm = new THREE_.Mesh(sg, mat()); sm.position.set(bb.min.x + gx, yEdge - 2 - Lr, h / 2 + sprueH / 2); root.add(sm);
    meltMeshes = [rn, sm];
    [rn, sm].forEach((m) => { m.geometry = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry; m.geometry.setAttribute("color", new THREE_.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 3), 3)); });
    // centre the camera
    cam.tx = (bb.min.x + bb.max.x) / 2; cam.ty = (bb.min.y + bb.max.y) / 2 - 10; cam.tz = h / 2 + 10; cam.d = Math.max(120, span * 1.7);
    V.render();
  };
  const clampN = (x, a, b) => Math.min(b, Math.max(a, x));

  /* colour the scene: fieldFn(x_mm) -> value; fillFn(x_mm) -> time front arrives (s); t = current time (s) */
  V.paint = function (fieldFn, fillFn, t, lo, hi, runVal) {
    if (!V.ready || !partMesh) return;
    const col = partMesh.geometry.attributes.color;
    for (let i = 0; i < partX.length; i++) {
      const x = partX[i]; let r = 0.32, g = 0.34, b = 0.38;
      if (fillFn(x) <= t) { const c = IM.cmap((fieldFn(x) - lo) / (hi - lo || 1)); r = c[0] / 255; g = c[1] / 255; b = c[2] / 255; }
      col.setXYZ(i, r, g, b);
    }
    col.needsUpdate = true;
    const c2 = IM.cmap((runVal - lo) / (hi - lo || 1));
    meltMeshes.forEach((m) => { const a = m.geometry.attributes.color; for (let i = 0; i < a.count; i++) a.setXYZ(i, c2[0] / 255, c2[1] / 255, c2[2] / 255); a.needsUpdate = true; });
    V.render();
  };

  /* ---------------- machine scene (barrel, screw / plunger, mould, part) ---------------- */
  let M = null;
  V.buildMachine = function (res, S) {
    if (!V.ready) return;
    clear(); partMesh = null; const T = THREE_, unit = S.machine.unit, Rb = 26, Lb = 260, x0 = -30 - Lb;
    const g = new T.Group(); root.add(g);
    const metal = (c, o) => new T.MeshPhysicalMaterial(Object.assign({ color: c, metalness: 0.6, roughness: 0.35 }, o || {}));
    // barrel (vertex colours from the temperature profile, set later)
    const bg = new T.CylinderGeometry(Rb, Rb, Lb, 40, 40, true); bg.rotateZ(Math.PI / 2); bg.translate(x0 + Lb / 2, 0, 0);
    bg.setAttribute("color", new T.BufferAttribute(new Float32Array(bg.attributes.position.count * 3), 3));
    const barrel = new T.Mesh(bg, new T.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.5, transparent: true, opacity: 0.5, side: T.DoubleSide })); g.add(barrel);
    const noz = new T.Mesh(new T.CylinderGeometry(7, Rb, 30, 32), metal(0x9aa6b0)); noz.rotation.z = Math.PI / 2; noz.position.set(-15, 0, 0); g.add(noz);
    // heater bands
    for (let k = 0; k < 3; k++) { const hb = new T.Mesh(new T.CylinderGeometry(Rb + 2.5, Rb + 2.5, Lb * 0.22, 32), new T.MeshStandardMaterial({ color: 0xc0653a })); hb.rotation.z = Math.PI / 2; hb.position.set(x0 + Lb * (0.14 + k * 0.3), 0, 0); g.add(hb); }
    // hopper
    const hop = new T.Mesh(new T.CylinderGeometry(34, 14, 70, 28, 1, true), new T.MeshStandardMaterial({ color: 0x8a96a2, transparent: true, opacity: 0.5, side: T.DoubleSide })); hop.rotation.x = Math.PI; hop.position.set(x0 + Lb * 0.12, 0, Rb + 35); g.add(hop);
    // screw or plunger
    const sg = new T.Group(); g.add(sg);
    const core = new T.Mesh(new T.CylinderGeometry(Rb * 0.55, Rb * 0.55, Lb - 50, 24), metal(0x66727d)); core.rotation.z = Math.PI / 2; core.position.x = -(Lb - 50) / 2; sg.add(core);
    if (unit === "plunger") { const ram = new T.Mesh(new T.CylinderGeometry(Rb * 0.8, Rb * 0.8, 20, 24), metal(0x4f5a64)); ram.rotation.z = Math.PI / 2; ram.position.x = -2; sg.add(ram); const tp = new T.Mesh(new T.SphereGeometry(Rb * 0.6, 24, 16), metal(0x39434b)); tp.scale.set(2.2, 1, 1); tp.position.set(x0 + Lb * 0.8, 0, 0); g.add(tp); }
    else {
      class Helix extends T.Curve { getPoint(t, tg) { const a = t * Math.PI * 2 * 9; return (tg || new T.Vector3()).set(-t * (Lb - 60), Math.cos(a) * Rb * 0.78, Math.sin(a) * Rb * 0.78); } }
      const fl = new T.Mesh(new T.TubeGeometry(new Helix(), 240, 2.6, 8, false), metal(0x8fa2b4)); sg.add(fl);
    }
    // melt chamber in front of the screw
    const chamber = new T.Mesh(new T.CylinderGeometry(Rb * 0.92, Rb * 0.92, 1, 28), new T.MeshStandardMaterial({ color: 0xcc5533, emissive: 0x331100 })); chamber.rotation.z = Math.PI / 2; g.add(chamber);
    // mould halves (transparent) and part
    const blk = () => new T.Mesh(new T.BoxGeometry(60, 150, 150), new T.MeshStandardMaterial({ color: 0x6f7f8f, transparent: true, opacity: 0.12 }));
    const fixed = blk(); fixed.position.set(30, 0, 0); g.add(fixed);
    const mov = new T.Group(); const mb = blk(); mb.position.set(30, 0, 0); mov.add(mb); g.add(mov);
    const sprue = new T.Mesh(new T.CylinderGeometry(3, 4, 60, 12), new T.MeshStandardMaterial({ color: 0xcc5533 })); sprue.rotation.z = Math.PI / 2; sprue.position.set(30, 0, 0); g.add(sprue);
    // part geometry (plan x -> axis y, plan y -> z, thickness -> x)
    const G = res.G, h = G.h * 1e3, L = G.L * 1e3; let pg;
    if (IM.cadMesh && S.geo.shape === "cad") { pg = new T.BufferGeometry(); pg.setAttribute("position", new T.BufferAttribute(IM.cadMesh.pos.slice(), 3)); pg.computeVertexNormals(); }
    else if (G.kind === "tube") { const d = S.geo.dims, shp = new T.Shape(); shp.absarc(0, 0, d.OD / 2, 0, Math.PI * 2, false); const ho = new T.Path(); ho.absarc(0, 0, d.ID / 2, 0, Math.PI * 2, true); shp.holes.push(ho); pg = new T.ExtrudeGeometry(shp, { depth: d.L, bevelEnabled: false, curveSegments: 32 }); pg.rotateY(Math.PI / 2); }
    else { const shp = new T.Shape(), xs = G.xs, Ws = G.Ws, n = xs.length; shp.moveTo(xs[0] * 1e3, Ws[0] * 5e2); for (let i = 1; i < n; i++) shp.lineTo(xs[i] * 1e3, Ws[i] * 5e2); for (let i = n - 1; i >= 0; i--) shp.lineTo(xs[i] * 1e3, -Ws[i] * 5e2); if (G.hole) { const ho = new T.Path(); ho.absarc(G.hole.x, 0, G.hole.d / 2, 0, Math.PI * 2, true); shp.holes.push(ho); } pg = new T.ExtrudeGeometry(shp, { depth: h, bevelEnabled: false, curveSegments: 20 }); }
    pg = pg.index ? pg.toNonIndexed() : pg; pg.computeBoundingBox(); const bb = pg.boundingBox, span = Math.max(1e-6, bb.max.x - bb.min.x), pos = pg.attributes.position, nV = pos.count, px = new Float32Array(nV);
    const ymax = Math.max(bb.max.y - bb.min.y, 1e-6), sc = Math.min(120 / span, 110 / ymax);
    const cx = (bb.min.x + bb.max.x) / 2, cyy = (bb.min.y + bb.max.y) / 2, cz = (bb.min.z + bb.max.z) / 2;
    for (let i = 0; i < nV; i++) { px[i] = ((pos.getX(i) - bb.min.x) / span) * L; const x = pos.getX(i) - cx, y = pos.getY(i) - cyy, z = pos.getZ(i) - cz; pos.setXYZ(i, z * Math.max(1, 2.5) * (h < 2 ? 1 : 1), x * sc, y * sc); }
    pg.setAttribute("color", new T.BufferAttribute(new Float32Array(nV * 3), 3)); pg.computeVertexNormals();
    const part = new T.Mesh(pg, new T.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.35, side: T.DoubleSide })); const partG = new T.Group(); partG.position.x = 60; partG.add(part); mov.add(partG); partG.position.x = 0; partG.position.x = 0;
    // moving half is a group at x=0; the part sits at the parting plane x = 60 in group coordinates
    part.position.x = 60;
    M = { g, barrel, bg, sg, chamber, mov, partG, part, px, nV, unit, Lb, x0, Rb };
    cam.tx = -60; cam.ty = 0; cam.tz = 10; cam.d = 600; cam.th = -0.85; cam.ph = 1.2;
    V.render();
  };
  V.setMachine = function (f) {
    if (!V.ready || !M) return; const st = f.st, T = THREE_;
    // barrel colours
    const col = M.bg.attributes.color, pos = M.bg.attributes.position, br = f.barrel, Thi = Math.max(...br.T) + 10;
    for (let i = 0; i < pos.count; i++) { const fr = Math.min(1, Math.max(0, (pos.getX(i) - M.x0) / M.Lb)), T0 = br.T[Math.round(fr * 40)], c = f.cmap((T0 - 20) / (Thi - 20)); col.setXYZ(i, c[0] / 255, c[1] / 255, c[2] / 255); }
    col.needsUpdate = true;
    // screw / plunger position and chamber
    const stroke = 90, sOff = (st.screw / Math.max(st.shot, 1e-6)) * stroke * Math.min(1, st.shot * 2.2);
    M.sg.position.x = -40 - sOff; M.sg.rotation.x = st.rot;
    const len = 10 + sOff; M.chamber.scale.set(1, len, 1); M.chamber.position.x = -30 - len / 2;
    // mould opening and part
    M.mov.position.x = st.open * 90;
    M.partG.position.z = -st.eject * 150; M.partG.position.x = 0;
    const c = M.part.geometry.attributes.color, hot = f.Thi, cold = f.Tlo;
    const uni = f.cmap((st.partT - cold) / (hot - cold || 1));
    for (let i = 0; i < M.nV; i++) {
      let r, g, b;
      if (st.i === 0) { if (f.fillT(M.px[i]) <= st.fillT) { const q = f.cmap((f.field(M.px[i]) - cold) / (hot - cold || 1)); r = q[0]; g = q[1]; b = q[2]; } else { r = 70; g = 76; b = 84; } }
      else { r = uni[0]; g = uni[1]; b = uni[2]; }
      c.setXYZ(i, r / 255, g / 255, b / 255);
    }
    c.needsUpdate = true; V.render();
  };
})();
