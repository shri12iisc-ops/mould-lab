/* MouldLab - tiny canvas plotting helpers (no dependencies). Colours follow the page theme tokens. */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || "#888";
  const SER = ["#0b6e8a", "#d4572a", "#6a8f2a", "#8a4fb0", "#c79a12", "#c23a6b"];
  IM.cmap = function (t) { // blue -> cyan -> green -> yellow -> red
    t = Math.min(1, Math.max(0, t));
    const st = [[0, [44, 68, 160]], [0.25, [30, 150, 200]], [0.5, [70, 175, 90]], [0.75, [240, 200, 50]], [1, [210, 50, 35]]];
    for (let i = 1; i < st.length; i++) if (t <= st[i][0]) { const f = (t - st[i - 1][0]) / (st[i][0] - st[i - 1][0]); const a = st[i - 1][1], b = st[i][1]; return [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * f)); }
    return st[4][1];
  };
  function setup(cv, h) {
    const dpr = (window.devicePixelRatio || 1) * (IM.plotBoost || 1), w = cv.clientWidth || 400;
    cv.width = Math.round(w * dpr); cv.height = Math.round((h || cv.clientHeight || 260) * dpr);
    cv.style.height = (h || cv.clientHeight || 260) + "px";
    const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { c, w, h: h || cv.clientHeight || 260 };
  }
  function nice(lo, hi, n) {
    if (!(hi > lo)) { hi = lo + 1; }
    const span = hi - lo, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const s = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= step0) || mag * 10;
    const a = Math.floor(lo / s) * s, b = Math.ceil(hi / s) * s, t = [];
    for (let v = a; v <= b + s * 1e-6; v += s) t.push(+v.toPrecision(10));
    return { a, b, t };
  }
  const fmt = (v) => (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-2 && v !== 0) ? v.toExponential(0) : +v.toPrecision(3) + "");
  IM.plotLines = function (cv, o) {
    const { c, w, h } = setup(cv, o.height);
    const ink = css("--ink"), mut = css("--muted"), line = css("--line");
    const m = { l: 64, r: 14, t: o.title ? 28 : 12, b: 44 };
    c.clearRect(0, 0, w, h); c.font = "14px 'Times New Roman',Times,serif";
    let xs = [], ys = [];
    const S = o.series.filter((s) => s.x && s.x.length);
    S.forEach((s) => s.y.forEach((v, i) => { if (v !== null && isFinite(v) && (!o.logy || v > 0)) { xs.push(s.x[i]); ys.push(o.logy ? Math.log10(v) : v); } }));
    if (!xs.length) { c.fillStyle = mut; c.fillText("no data for this selection", m.l, h / 2); return; }
    const xr = o.xr || [Math.min(...xs), Math.max(...xs)];
    let yl = Math.min(...ys), yh = Math.max(...ys); if (yh - yl < 1e-12) { yh += 1; yl -= 1; }
    const pad = (yh - yl) * 0.06; const yr0 = o.yr || [yl - pad, yh + pad];
    const nx = nice(xr[0], xr[1], 6), ny = o.logy ? { a: Math.floor(yr0[0]), b: Math.ceil(yr0[1]), t: [] } : nice(yr0[0], yr0[1], 5);
    if (o.logy) for (let v = ny.a; v <= ny.b; v++) ny.t.push(v);
    const X = (x) => m.l + ((x - nx.a) / (nx.b - nx.a || 1)) * (w - m.l - m.r);
    const Y = (y) => h - m.b - ((y - ny.a) / (ny.b - ny.a || 1)) * (h - m.t - m.b);
    c.strokeStyle = line; c.lineWidth = 1; c.fillStyle = mut; c.textAlign = "center";
    nx.t.forEach((v) => { const x = X(v); c.beginPath(); c.moveTo(x, m.t); c.lineTo(x, h - m.b); c.stroke(); c.fillText(fmt(v), x, h - m.b + 14); });
    c.textAlign = "right";
    ny.t.forEach((v) => { const y = Y(v); c.beginPath(); c.moveTo(m.l, y); c.lineTo(w - m.r, y); c.stroke(); c.fillText(o.logy ? "1e" + v : fmt(v), m.l - 6, y + 4); });
    c.fillStyle = ink; c.textAlign = "center";
    if (o.xlabel) c.fillText(o.xlabel, (m.l + w - m.r) / 2, h - 6);
    if (o.ylabel) { c.save(); c.translate(12, (m.t + h - m.b) / 2); c.rotate(-Math.PI / 2); c.fillText(o.ylabel, 0, 0); c.restore(); }
    if (o.title) { c.textAlign = "left"; c.font = "600 15px 'Times New Roman',Times,serif"; c.fillText(o.title, m.l, 14); c.font = "14px 'Times New Roman',Times,serif"; }
    c.save(); c.beginPath(); c.rect(m.l, m.t, w - m.l - m.r, h - m.t - m.b); c.clip();
    S.forEach((s, k) => {
      c.strokeStyle = s.color || SER[k % SER.length]; c.lineWidth = s.w || 2; c.setLineDash(s.dash || []);
      c.beginPath(); let first = true;
      s.y.forEach((v, i) => { if (v === null || !isFinite(v) || (o.logy && v <= 0)) { first = true; return; } const x = X(s.x[i]), y = Y(o.logy ? Math.log10(v) : v); if (first) { c.moveTo(x, y); first = false; } else c.lineTo(x, y); });
      c.stroke(); c.setLineDash([]);
    });
    (o.marks || []).forEach((mk) => { const x = X(mk.x); if (x < m.l || x > w - m.r) return; c.strokeStyle = mk.color || css("--accent"); c.setLineDash([4, 3]); c.beginPath(); c.moveTo(x, m.t); c.lineTo(x, h - m.b); c.stroke(); c.setLineDash([]); });
    c.restore();
    (o.marks || []).forEach((mk) => { const x = X(mk.x); if (x < m.l || x > w - m.r) return; c.fillStyle = mk.color || css("--accent"); c.textAlign = "left"; c.fillText(mk.label, Math.min(x + 3, w - 90), m.t + 10 + (mk.row || 0) * 12); });
    // legend
    if (S.length > 1 || (S[0] && S[0].label)) {
      let lx = m.l + 6, ly = m.t + 8; c.textAlign = "left";
      S.forEach((s, k) => { if (!s.label) return; c.fillStyle = s.color || SER[k % SER.length]; c.fillRect(lx, ly - 7, 12, 3); c.fillStyle = ink; c.fillText(s.label, lx + 16, ly - 3); lx += 24 + c.measureText(s.label).width; if (lx > w - 110) { lx = m.l + 6; ly += 13; } });
    }
  };
  IM.plotHeat = function (cv, o) {
    const { c, w, h } = setup(cv, o.height);
    const ink = css("--ink"), mut = css("--muted");
    const m = { l: 62, r: 70, t: 12, b: 42 };
    c.clearRect(0, 0, w, h); c.font = "14px 'Times New Roman',Times,serif";
    const ny = o.data.length, nx = o.data[0].length;
    let lo = Infinity, hi = -Infinity; o.data.forEach((r) => r.forEach((v) => { if (v < lo) lo = v; if (v > hi) hi = v; }));
    if (o.vmin !== undefined) lo = o.vmin; if (o.vmax !== undefined) hi = o.vmax;
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    const img = c.createImageData(Math.max(1, Math.round(pw)), Math.max(1, Math.round(ph)));
    for (let j = 0; j < img.height; j++) for (let i = 0; i < img.width; i++) {
      const fx = (i / (img.width - 1)) * (nx - 1), fy = (1 - j / (img.height - 1)) * (ny - 1);
      const i0 = Math.min(nx - 2, Math.floor(fx)), j0 = Math.min(ny - 2, Math.floor(fy));
      const a = fx - i0, b = fy - j0;
      const v = nx < 2 || ny < 2 ? o.data[0][0] : o.data[j0][i0] * (1 - a) * (1 - b) + o.data[j0][i0 + 1] * a * (1 - b) + o.data[j0 + 1][i0] * (1 - a) * b + o.data[j0 + 1][i0 + 1] * a * b;
      const col = IM.cmap((v - lo) / (hi - lo || 1)), p = (j * img.width + i) * 4;
      img.data[p] = col[0]; img.data[p + 1] = col[1]; img.data[p + 2] = col[2]; img.data[p + 3] = 255;
    }
    c.putImageData(img, m.l * (window.devicePixelRatio || 1) * 0 + 0, 0, 0, 0, 0, 0);
    const off = document.createElement("canvas"); off.width = img.width; off.height = img.height; off.getContext("2d").putImageData(img, 0, 0);
    c.drawImage(off, m.l, m.t, pw, ph);
    const nxx = nice(o.xr[0], o.xr[1], 6), nyy = nice(o.yr[0], o.yr[1], 5);
    c.fillStyle = mut; c.textAlign = "center";
    nxx.t.forEach((v) => { if (v < o.xr[0] - 1e-9 || v > o.xr[1] + 1e-9) return; c.fillText(fmt(v), m.l + ((v - o.xr[0]) / (o.xr[1] - o.xr[0])) * pw, h - m.b + 14); });
    c.textAlign = "right";
    nyy.t.forEach((v) => { if (v < o.yr[0] - 1e-9 || v > o.yr[1] + 1e-9) return; c.fillText(fmt(v), m.l - 6, m.t + (1 - (v - o.yr[0]) / (o.yr[1] - o.yr[0])) * ph + 4); });
    c.fillStyle = ink; c.textAlign = "center"; if (o.xlabel) c.fillText(o.xlabel, m.l + pw / 2, h - 6);
    if (o.ylabel) { c.save(); c.translate(12, m.t + ph / 2); c.rotate(-Math.PI / 2); c.fillText(o.ylabel, 0, 0); c.restore(); }
    (o.marks || []).forEach((mk) => { const x = m.l + ((mk.x - o.xr[0]) / (o.xr[1] - o.xr[0])) * pw; c.strokeStyle = "#fff"; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(x, m.t); c.lineTo(x, m.t + ph); c.stroke(); c.setLineDash([]); c.fillStyle = "#fff"; c.textAlign = "left"; c.fillText(mk.label, x + 3, m.t + 11 + (mk.row || 0) * 12); });
    // colour bar
    const bx = w - m.r + 16, bw = 12;
    for (let j = 0; j < ph; j++) { const col = IM.cmap(1 - j / ph); c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fillRect(bx, m.t + j, bw, 1); }
    c.fillStyle = mut; c.textAlign = "left"; c.fillText(fmt(hi), bx + bw + 3, m.t + 8); c.fillText(fmt(lo), bx + bw + 3, m.t + ph); if (o.clabel) c.fillText(o.clabel, bx - 2, m.t - 2 + 0);
  };
})();
