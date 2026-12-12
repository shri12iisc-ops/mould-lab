/* MouldLab - wiring: tabs, run loop, theme, save/load. */
(function () {
  const IM = globalThis.IM, A = IM.app, $ = A.$, esc = A.esc;
  const LT = A.STEPS.map((k) => [k, A.STEPNAMES[k]]);
  const tabs = (el, list, cur, cb) => {
    el.innerHTML = list.map(([k, n]) => `<button role="tab" data-k="${k}" aria-selected="${k === cur}">${n}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => cb(b.dataset.k)));
  };
  A.refreshLeft = function () {
    tabs($("#leftTabs"), LT, A.leftTab, (k) => { A.leftTab = k; A.refreshLeft(); });
    ({ mat: A.renderMat, mach: A.renderMach, proc: A.renderProc, mould: A.renderMould, data: A.renderData }[A.leftTab])();
  };
  function refreshRightTabs() { A.refreshRightTabs = refreshRightTabs; tabs($("#rightTabs"), A.rightTabs, A.rightTab, (k) => { A.rightTab = k; refreshRightTabs(); A.renderRight(); }); }
  A.run = function () {
    let res;
    try { res = IM.simulate(A.S); } catch (e) { res = { error: "Internal error: " + e.message, checks: [], defects: [] }; if (globalThis.console) console.error(e); }
    A.res = res;
    const [lv, txt] = A.overall(res), pill = $("#topVerdict");
    pill.className = "pill " + lv; pill.textContent = txt; $("#topMs").textContent = res.ms != null ? res.ms + " ms" : "";
    if (A.leftTab === "mat") A.fillMatCards(); else if (A.leftTab === "proc") A.fillInfo(); else if (A.leftTab === "mould") A.drawPlan();
    A.refreshRight();
  };
  document.addEventListener('mlthemechange', () => { if (A.res) { if (A.leftTab === 'mould') A.drawPlan(); A.renderRight(); } });
  /* save / load setup */
  $("#btnSetup").onclick = () => {
    const m = $("#modal"); $("#modalBody").innerHTML = `<h3 style="margin:0 0 8px">Save or load setup</h3><p class="note">Copy this text to keep your setup, or paste a saved setup and press Load. Uploaded materials are not included.</p><textarea id="setupTa" style="min-height:220px">${esc(JSON.stringify(A.S, null, 1))}</textarea><div class="row"><button class="small" id="stCopy">Copy</button><button class="primary small" id="stLoad">Load</button><button class="small" id="stClose">Close</button></div><div id="stMsg" class="note"></div>`;
    m.classList.remove("hide");
    $("#stCopy").onclick = (e) => A.copy($("#setupTa").value, e.target);
    $("#stClose").onclick = () => m.classList.add("hide");
    $("#stLoad").onclick = () => { try { const s = JSON.parse($("#setupTa").value); if (!s.comps || !s.proc || !s.geo || !s.machine) throw new Error("Not a MouldLab setup."); A.S = s; A.refreshLeft(); A.touch(true); m.classList.add("hide"); try { localStorage.setItem("mouldlab.setup", JSON.stringify(s)); } catch (e) { /* storage may be unavailable */ } } catch (e) { $("#stMsg").innerHTML = `<span class="note warn">${esc(e.message)}</span>`; } };
  };
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") e.currentTarget.classList.add("hide"); });
  window.addEventListener("resize", () => { clearTimeout(A._rz); A._rz = setTimeout(() => { if (A.res && !A.res.error && A.rightTab !== "resr") A.refreshRight(); if (A.leftTab === "mould") A.drawPlan(); }, 200); });
  /* start: a sensible PP dog-bone set-up, auto process */
  A.rightTab = "sum"; A.leftTab = "mat"; A.ensureUi(); A.refreshRightTabs = refreshRightTabs;
  try { IM.autoProcess2(A.S); } catch (e) { if (globalThis.console) console.error(e); }
  refreshRightTabs(); A.refreshLeft(); A.run();
})();
