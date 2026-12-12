/* MouldLab - site shell: router, themes, font size, hero animation, home page. */
(function () {
  const IM = globalThis.IM, ML = (globalThis.ML = globalThis.ML || {}), A = IM.app;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const root = document.documentElement, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- settings ---------- */
  const pal = ML.ls.get("palette", "crimson"), anim = ML.ls.get("anim", reduce ? "off" : "flow"); let fs = ML.ls.get("fs", 16);
  function applyPal(p) { root.dataset.palette = p; ML.ls.set("palette", p); $("#selPalette").value = p; document.dispatchEvent(new Event("mlthemechange")); }
  function applyFs(v) { fs = Math.max(12, Math.min(24, v)); root.style.setProperty("--fs", fs + "px"); ML.ls.set("fs", fs); document.dispatchEvent(new Event("mlthemechange")); }
  $("#selPalette").onchange = (e) => applyPal(e.target.value);
  $("#selAnim").value = anim; $("#selAnim").onchange = (e) => { ML.ls.set("anim", e.target.value); heroStart(); };
  $("#fsDown").onclick = () => applyFs(fs - 1); $("#fsUp").onclick = () => applyFs(fs + 1);
  root.dataset.palette = pal; $("#selPalette").value = pal; root.style.setProperty("--fs", fs + "px");

  /* ---------- router ---------- */
  const VIEWS = ["home", "simulator", "materials", "team", "careers", "admin"];
  function route() {
    const r = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
    VIEWS.forEach((v) => $("#view-" + v).classList.toggle("hide", v !== r));
    $$(".site-nav a").forEach((a) => (a.dataset.r === r ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    window.scrollTo(0, 0); document.title = "MouldLab: " + r;
    if (r === "simulator") { A.refreshLeft(); A.refreshRightTabs && A.refreshRightTabs(); A.renderRight(); }
    if (r === "materials") ML.renderExplorer();
    if (r === "team") ML.renderTeam();
    if (r === "careers") ML.renderCareers();
    if (r === "admin") ML.renderAdmin();
    if (r === "home") { heroStart(); ML.homeStart(); ML.homeLive(); }
    else { heroStop(); ML.homeStop(); }
    ML.navAdmin();
    setTimeout(reveal, 30);
  }
  window.addEventListener("hashchange", route);

  /* ---------- reveal on scroll ---------- */
  let io = null;
  function reveal() {
    if (!("IntersectionObserver" in window)) return $$(".reveal").forEach((e) => e.classList.add("in"));
    io = io || new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$(".reveal:not(.in)").forEach((e) => io.observe(e));
  }

  /* ---------- hero animation ---------- */
  let raf = 0, parts = [];
  function heroStop() { cancelAnimationFrame(raf); raf = 0; }
  function heroStart() {
    heroStop(); const cv = $("#heroCv"), mode = ML.ls.get("anim", anim); if (!cv) return;
    const c = cv.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
    cv.width = w * dpr; cv.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (mode === "off") { c.clearRect(0, 0, w, h); return; }
    const N = Math.round(Math.min(120, w / 9)); parts = []; for (let i = 0; i < N; i++) parts.push({ x: Math.random() * w, y: Math.random() * h, s: 0.4 + Math.random() * 1.6, p: Math.random() * 6.3, a: Math.random() });
    let t = 0;
    const gold = () => getComputedStyle(root).getPropertyValue("--accent").trim() || "#a51c30";
    const frame = () => {
      t += 0.016; c.clearRect(0, 0, w, h); const g = gold();
      if (mode === "flow") { // parabolic (Poiseuille) velocity across a channel: fast in the middle, slow at the walls
        parts.forEach((p) => { const y = (p.y / h) * 2 - 1, v = 1 - y * y; p.x += (0.4 + v * 2.2) * p.s; if (p.x > w + 5) { p.x = -5; p.y = Math.random() * h; } c.fillStyle = g; c.globalAlpha = 0.25 + 0.5 * v; c.beginPath(); c.arc(p.x, p.y, 1.4 + v * 1.8, 0, 7); c.fill(); });
      } else if (mode === "chains") { // wiggling polymer chains
        c.strokeStyle = g; c.lineWidth = 1.6;
        for (let k = 0; k < 9; k++) { c.globalAlpha = 0.18 + (k % 3) * 0.1; c.beginPath(); const y0 = ((k + 0.5) / 9) * h; for (let x = 0; x <= w; x += 8) { const y = y0 + Math.sin(x * 0.02 + t * (0.8 + k * 0.1) + k) * 16 + Math.sin(x * 0.007 + t * 0.4 + k * 2) * 22; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
        c.globalAlpha = 0.5; c.fillStyle = g; parts.slice(0, 40).forEach((p) => { c.beginPath(); c.arc((p.x + t * 20 * p.s) % w, p.y, 2, 0, 7); c.fill(); });
      } else { // waves: heat diffusing in a cooling part
        for (let k = 0; k < 6; k++) { c.globalAlpha = 0.1 + k * 0.04; c.fillStyle = g; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 10) c.lineTo(x, h * (0.45 + k * 0.08) + Math.sin(x * 0.012 + t * (0.6 + k * 0.2)) * (14 + k * 4)); c.lineTo(w, h); c.fill(); }
      }
      c.globalAlpha = 1; raf = requestAnimationFrame(frame);
    };
    frame();
  }
  new ResizeObserver(() => { if (!$("#view-home").classList.contains("hide")) { clearTimeout(ML._rs); ML._rs = setTimeout(() => { heroStart(); ML.homeResize(); }, 150); } }).observe(document.body);

  /* ---------- home content ---------- */
  const STEPS = [
    ["Plasticising", "melting in the barrel"],
    ["Injection", "filling the cavity"],
    ["Packing", "compensating shrinkage"],
    ["Cooling", "solidification"],
    ["Ejection", "removing the part"]
  ];
  function homeStatic() {
    const nMat = IM.materials.length, nPre = IM.presets.length, nMach = IM.machines.length;
    $("#stats").innerHTML = [[nMat, "material records"], [nPre, "ready-made blends and composites"], [nMach, "machine sizes"], [7, "result views"]].map(([n, l]) => `<div class="stat reveal"><b data-n="${n}">0</b><span>${l}</span></div>`).join("");
    $$("#stats [data-n]").forEach((b) => { const n = +b.dataset.n, t0 = performance.now(); (function tick(t) { const k = Math.min(1, (t - t0) / 1100); b.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); })(t0); });
    $("#steps").innerHTML = STEPS.map((s, i) => `<button class="step" data-i="${i}"><i>${i + 1}</i><div><b>${s[0]}</b><span>${s[1]}</span></div></button>`).join("");
    $("#steps").firstElementChild && $("#steps").firstElementChild.classList.add("on");
    const T = [["thermoplastic", "Thermoplastics", "PE, PP, PS, ABS, PA, PC, PET, POM, PEEK, UHMWPE and more", "images/polymer-chain.svg"], ["thermoset", "Thermosets and rubbers", "Epoxy, phenolic, silicone, EPDM with cure kinetics", "images/process-cycle.svg"], ["composite", "Blends and composites", "Mixtures in grams with a miscibility check, fibre and filler effects", "images/neural-net.svg"], ["ceramic", "Ceramic powder feedstock", "Alumina, zirconia and others with binder systems, debinding and sintering shrinkage", "images/dogbone.svg"], ["metal", "Metal powder feedstock", "Steels, titanium, tungsten and more for metal injection moulding", "images/hero-machine.svg"], ["all", "Everything in one place", "Search, compare and plot every property", "images/logo.svg"]];
    $("#matTiles").innerHTML = T.map(([k, t, d, im]) => `<a class="tile" href="#materials" data-cls="${k}" style="text-decoration:none;color:inherit"><img src="${im}" alt="" style="height:90px;object-fit:contain"><h3>${t}</h3><p>${d}</p></a>`).join("");
    $("#matTiles").onclick = (e) => { const a = e.target.closest("[data-cls]"); if (a) ML.exploreClass = a.dataset.cls; };
    homeTeam();
  }
  function homeTeam() { const t = ML.site ? ML.site.team.slice(0, 3) : []; const el = $("#homeTeam"); if (!el) return; el.innerHTML = t.length ? ML.profileCards(t) : '<p class="note">Team profiles appear here.</p>'; if (!el.dataset.b) { el.dataset.b = 1; ML.bindVotes(el); } }
  ML.footer = () => { const f = $("#footOrg"); if (f && ML.site) f.textContent = ML.site.org.name + (ML.site.org.email ? " | " + ML.site.org.email : ""); };

  /* ---------- start ---------- */
  (async function init() {
    await ML.loadSite(); ML.footer(); homeStatic(); ML.homeInit(); if (ML.homeFillInit) ML.homeFillInit(); route();
  })();
})();
