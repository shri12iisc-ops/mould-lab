/* MouldLab - Team, Careers and Admin views. Data layer: store.js. */
(function () {
  const ML = (globalThis.ML = globalThis.ML || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeImg = (u) => (/^(data:image\/(png|jpeg|webp|gif);base64,|images\/|https:\/\/)/.test(u || "") ? u : "images/avatar.svg");
  const cfg = () => globalThis.MOULDLAB_CONFIG || {};
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  /* ---------------- Team ---------------- */
  function profileCard(p, adminBtns) {
    const n = ML.counts(p);
    return `<article class="pcard reveal in" data-id="${esc(p.id)}"><div class="ph"><img src="${esc(safeImg(p.photo))}" alt="Photo of ${esc(p.name)}" loading="lazy"></div>
      <div class="bd"><h3>${esc(p.name)}</h3><div class="role">${esc(p.role)}</div>${(p.qual || []).length ? `<ul>${p.qual.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>` : ""}<p>${esc(p.bio)}</p>${p.links ? `<p><a href="${/^https?:\/\//.test(p.links) ? esc(p.links) : "#"}" target="_blank" rel="noopener">Profile link</a></p>` : ""}</div>
      <div class="votes"><button class="vote" data-v="1" aria-pressed="${n.mine === 1}" aria-label="Like ${esc(p.name)}">Like <b>${n.up}</b></button><button class="vote" data-v="-1" aria-pressed="${n.mine === -1}" aria-label="Dislike ${esc(p.name)}">Dislike <b>${n.down}</b></button></div>${adminBtns || ""}</article>`;
  }
  ML.profileCards = (list) => list.map((p) => profileCard(p)).join("");
  ML.bindVotes = function (root) {
    root.addEventListener("click", (e) => {
      const b = e.target.closest(".vote"); if (!b) return; const card = b.closest(".pcard"), p = ML.site.team.find((t) => t.id === card.dataset.id); if (!p) return;
      ML.vote(p.id, +b.dataset.v); const n = ML.counts(p);
      const [u, d] = card.querySelectorAll(".vote"); u.querySelector("b").textContent = n.up; d.querySelector("b").textContent = n.down; u.setAttribute("aria-pressed", n.mine === 1); d.setAttribute("aria-pressed", n.mine === -1);
    });
  };
  ML.renderTeam = function () {
    const o = ML.site.org, root = $("#teamBody"); if (!root) return;
    root.innerHTML = `<div class="org"><img src="${esc(safeImg(o.image || "images/logo.svg"))}" alt="${esc(o.name)}" style="width:100%;max-height:180px;object-fit:contain"><div><h2>${esc(o.name)}</h2><p><i>${esc(o.tagline)}</i></p><p>${esc(o.about)}</p><p class="note">${esc(o.email)}${o.address ? " | " + esc(o.address) : ""}</p></div></div>
      <h2>Our team</h2><div class="grid g3" id="teamGrid">${ML.site.team.length ? ML.site.team.map((p) => profileCard(p, ML.admin.logged() ? `<div class="votes"><button class="vote" data-edit="${esc(p.id)}">Edit (admin)</button></div>` : "")).join("") : '<p class="note">No profiles yet. The admin can add them.</p>'}</div>
      <p class="note">Likes and dislikes: the number shown is the count saved in the site data plus your own vote in this browser (one vote per profile; click again to undo).</p>`;
    if (!root.dataset.b) { root.dataset.b = 1; ML.bindVotes(root); root.addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) ML.adminEdit(b.dataset.edit); }); }
  };

  /* ---------------- Careers ---------------- */
  ML.renderCareers = function () {
    const root = $("#careersBody"); if (!root) return; const jobs = ML.site.jobs, max = cfg().maxCvMB || 3;
    root.innerHTML = `<div class="g2"><div><h2>Open positions</h2>${jobs.length ? jobs.map((j) => `<div class="job reveal in" style="margin-bottom:10px"><h3>${esc(j.title)}</h3><div class="note">${esc(j.type)} | ${esc(j.place)}</div><p>${esc(j.desc)}</p><button class="btn small" data-apply="${esc(j.id)}">Apply for this position</button></div>`).join("") : "<p class='note'>No open positions at the moment. You can still send a general application.</p>"}</div>
      <div class="card"><h2>Apply with your CV</h2><form class="form" id="appForm" novalidate>
        <label>Full name<input name="name" required maxlength="120" autocomplete="name"></label><label>Email<input name="email" type="email" required maxlength="160" autocomplete="email"></label><label>Phone<input name="phone" maxlength="40" autocomplete="tel"></label>
        <label>Position<select name="position"><option>General application</option>${jobs.map((j) => `<option>${esc(j.title)}</option>`).join("")}</select></label>
        <label>Message<textarea name="msg" maxlength="2000"></textarea></label><label>CV (PDF, DOC or DOCX, up to ${max} MB)<input name="cv" type="file" accept=".pdf,.doc,.docx" required></label>
        <button class="btn primary" type="submit">Submit application</button><div id="appMsg" role="status"></div></form>
        <p class="note">${cfg().applyEndpoint ? "Your application is sent to the organisation." : "This demo site has no server: the application is stored in this browser only, and the admin sees it only on the same browser. The site owner can connect a form service in config.js."}</p></div></div>`;
    root.querySelectorAll("[data-apply]").forEach((b) => (b.onclick = () => { const j = jobs.find((x) => x.id === b.dataset.apply); $("#appForm [name=position]").value = j.title; $("#appForm").scrollIntoView({ behavior: "smooth" }); }));
    $("#appForm").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, m = $("#appMsg"), say = (t, k) => (m.innerHTML = `<div class="alert ${k}">${t}</div>`);
      const file = f.cv.files[0]; if (!f.name.value.trim() || !/^\S+@\S+\.\S+$/.test(f.email.value)) return say("Please enter your name and a valid email.", "bad");
      if (!file) return say("Please choose your CV file.", "bad"); if (!/\.(pdf|docx?)$/i.test(file.name)) return say("The CV must be a PDF, DOC or DOCX file.", "bad");
      if (file.size > max * 1048576) return say(`The CV is larger than ${max} MB.`, "bad");
      const id = ML.rid("APP"), rec = { id, when: new Date().toISOString(), name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), position: f.position.value, msg: f.msg.value.trim(), cvName: file.name, cvType: file.type, cv: file };
      try {
        if (cfg().applyEndpoint) { const fd = new FormData(); ["id", "name", "email", "phone", "position", "msg"].forEach((k) => fd.append(k, rec[k])); fd.append("cv", file, file.name); const r = await fetch(cfg().applyEndpoint, { method: "POST", body: fd, headers: { Accept: "application/json" } }); if (!r.ok) throw new Error("The application service answered " + r.status); }
        else await ML.apps.put(rec);
        f.reset(); say(`Thank you. Your application ID is <b>${esc(id)}</b>. Keep it for reference.`, "ok");
      } catch (err) { say("Could not submit: " + esc(err.message), "bad"); }
    };
  };

  /* ---------------- Admin ---------------- */
  const A = { tab: "apps", edit: null };
  ML.navAdmin = () => { const n = document.getElementById("navAdmin"); if (n) n.classList.toggle("hide", !ML.admin.logged()); };
  ML.adminEdit = (id) => { A.tab = "team"; A.edit = id; location.hash = "#admin"; if (location.hash === "#admin") ML.renderAdmin(); };
  const TABS = [["apps", "Applications"], ["team", "Team profiles"], ["org", "Organisation and jobs"], ["sec", "Password"], ["data", "Data"]];
  ML.renderAdmin = async function () {
    const root = $("#adminBody"); if (!root) return; ML.navAdmin();
    if (!ML.admin.logged()) {
      root.innerHTML = `<div class="card" style="max-width:420px;margin:auto"><h2>Admin login</h2><form class="form" id="loginForm"><label>Username<input name="u" autocomplete="username" value="admin"></label><label>Password<input name="p" type="password" autocomplete="current-password"></label><button class="btn primary">Log in</button><div id="loginMsg" role="status"></div></form>
        <p class="note">${ML.admin.isDefault() ? "The default username and password are both <b>admin</b>. Change the password after logging in." : "Use the admin password you set."}</p></div>`;
      $("#loginForm").onsubmit = async (e) => { e.preventDefault(); if (await ML.admin.login(e.target.u.value, e.target.p.value)) ML.renderAdmin(); else $("#loginMsg").innerHTML = '<div class="alert bad">Wrong username or password.</div>'; };
      return;
    }
    root.innerHTML = `<div class="row" style="justify-content:space-between"><h2>Admin panel</h2><button class="btn small" id="logout">Log out</button></div>
      <div class="alert">Static-site limits: everything you change here is saved in <b>this browser</b>. To publish team, organisation and job changes, use Data, then Export site.json, and replace data/site.json in your repository. Applications from other visitors appear here only if a form service is configured in config.js. The password check runs in the browser and is not real security.</div>
      <div class="atabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-t="${k}" aria-selected="${A.tab === k}">${l}</button>`).join("")}</div><div id="aBody"></div>`;
    $("#logout").onclick = () => { ML.admin.logout(); ML.navAdmin(); location.hash = "#home"; };
    root.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { A.tab = b.dataset.t; A.edit = null; ML.renderAdmin(); }));
    const body = $("#aBody"); await ({ apps: tApps, team: tTeam, org: tOrg, sec: tSec, data: tData }[A.tab](body));
  };

  async function tApps(b) {
    let list = []; try { list = await ML.apps.all(); } catch (e) { b.innerHTML = '<div class="alert bad">Browser storage is not available: ' + esc(e.message) + "</div>"; return; }
    list.sort((x, y) => y.when.localeCompare(x.when));
    b.innerHTML = `<div class="row"><b>${list.length} application(s) in this browser</b><button class="btn small" id="aCsv"${list.length ? "" : " disabled"}>Download list (CSV)</button><button class="btn small" id="aClear"${list.length ? "" : " disabled"}>Delete all</button></div>
      ${list.length ? `<div class="scroll"><table><thead><tr><th>ID</th><th>Date</th><th>Name</th><th>Email / phone</th><th>Position</th><th>Message</th><th>CV</th><th></th></tr></thead><tbody>${list.map((r) => `<tr><td class="mono">${esc(r.id)}</td><td>${esc(r.when.slice(0, 16).replace("T", " "))}</td><td>${esc(r.name)}</td><td>${esc(r.email)}<br>${esc(r.phone)}</td><td>${esc(r.position)}</td><td>${esc(r.msg)}</td><td><button class="btn small" data-cv="${esc(r.id)}">${esc(r.cvName)}</button></td><td><button class="btn small" data-del="${esc(r.id)}">Delete</button></td></tr>`).join("")}</tbody></table></div>` : '<p class="note">No applications yet.</p>'}`;
    b.onclick = async (e) => {
      const cv = e.target.closest("[data-cv]"), del = e.target.closest("[data-del]");
      if (cv) { const r = list.find((x) => x.id === cv.dataset.cv); if (r && r.cv) ML.download(r.cvName, r.cv); }
      if (del && confirm("Delete this application?")) { await ML.apps.del(del.dataset.del); tApps(b); }
      if (e.target.id === "aClear" && confirm("Delete ALL applications in this browser?")) { await ML.apps.clear(); tApps(b); }
      if (e.target.id === "aCsv") { const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; ML.download("applications.csv", ["id,date,name,email,phone,position,message,cv_file"].concat(list.map((r) => [r.id, r.when, r.name, r.email, r.phone, r.position, r.msg, r.cvName].map(q).join(","))).join("\n"), "text/csv"); }
    };
  }

  function tTeam(b) {
    const T = ML.site.team, p = A.edit === "new" ? { id: "p" + Date.now().toString(36), name: "", role: "", qual: [], bio: "", photo: "", links: "", likes: 0, dislikes: 0, _new: 1 } : T.find((x) => x.id === A.edit);
    if (p) {
      b.innerHTML = `<form class="form card" id="pForm" style="max-width:640px"><h3>${p._new ? "Add profile" : "Edit profile"}</h3><label>Name<input name="name" required value="${esc(p.name)}"></label><label>Role<input name="role" value="${esc(p.role)}"></label>
        <label>Qualifications (one per line)<textarea name="qual">${esc((p.qual || []).join("\n"))}</textarea></label><label>Biography<textarea name="bio">${esc(p.bio)}</textarea></label><label>Link (https://...)<input name="links" value="${esc(p.links)}"></label>
        <label>Photo (image file)<input type="file" name="photo" accept="image/*"></label><img id="pPrev" src="${esc(safeImg(p.photo))}" alt="Photo preview" style="max-width:160px;border-radius:8px">
        <div class="row"><label>Base likes<input name="likes" type="number" min="0" value="${+p.likes || 0}"></label><label>Base dislikes<input name="dislikes" type="number" min="0" value="${+p.dislikes || 0}"></label></div>
        <div class="row"><button class="btn primary">Save</button><button type="button" class="btn" id="pCancel">Cancel</button></div><div id="pMsg"></div></form>`;
      let photo = p.photo;
      $("#pForm [name=photo]").onchange = async (e) => { try { photo = await ML.resizeImage(e.target.files[0], 600); $("#pPrev").src = photo; } catch (err) { $("#pMsg").innerHTML = '<div class="alert bad">' + esc(err.message) + "</div>"; } };
      $("#pCancel").onclick = () => { A.edit = null; ML.renderAdmin(); };
      $("#pForm").onsubmit = (e) => { e.preventDefault(); const f = e.target; Object.assign(p, { name: f.name.value.trim(), role: f.role.value.trim(), qual: f.qual.value.split("\n").map((s) => s.trim()).filter(Boolean), bio: f.bio.value.trim(), links: f.links.value.trim(), photo, likes: +f.likes.value || 0, dislikes: +f.dislikes.value || 0 }); if (p._new) { delete p._new; T.push(p); } if (!ML.saveSite()) { $("#pMsg").innerHTML = '<div class="alert bad">The browser storage is full. Use a smaller photo.</div>'; return; } A.edit = null; ML.renderAdmin(); };
      return;
    }
    b.innerHTML = `<div class="row"><button class="btn primary" id="pAdd">Add profile</button></div><div class="grid g3">${T.map((x) => profileCard(x, `<div class="votes"><button class="vote" data-e="${esc(x.id)}">Edit</button><button class="vote" data-d="${esc(x.id)}">Delete</button></div>`).replace(/<div class="votes"><button class="vote" data-v="1"[\s\S]*?<\/div>/, (m) => m)).join("")}</div>`;
    b.onclick = (e) => {
      if (e.target.id === "pAdd") { A.edit = "new"; ML.renderAdmin(); return; }
      const ed = e.target.closest("[data-e]"), de = e.target.closest("[data-d]");
      if (ed) { A.edit = ed.dataset.e; ML.renderAdmin(); }
      if (de && confirm("Delete this profile?")) { ML.site.team = ML.site.team.filter((x) => x.id !== de.dataset.d); ML.saveSite(); ML.renderAdmin(); }
    };
  }

  function tOrg(b) {
    const o = ML.site.org, J = ML.site.jobs;
    b.innerHTML = `<form class="form card" id="oForm" style="max-width:700px"><h3>Organisation</h3><label>Name<input name="name" value="${esc(o.name)}"></label><label>Tagline<input name="tagline" value="${esc(o.tagline)}"></label><label>About<textarea name="about">${esc(o.about)}</textarea></label><label>Email<input name="email" value="${esc(o.email)}"></label><label>Address<input name="address" value="${esc(o.address)}"></label>
      <label>Logo or image<input type="file" name="image" accept="image/*"></label><button class="btn primary">Save organisation</button><div id="oMsg"></div></form>
      <h3>Job openings</h3><div id="jobs">${J.map((j) => `<div class="job" style="margin-bottom:8px"><b>${esc(j.title)}</b> <span class="note">${esc(j.type)} | ${esc(j.place)}</span><div class="row"><button class="btn small" data-je="${esc(j.id)}">Edit</button><button class="btn small" data-jd="${esc(j.id)}">Delete</button></div></div>`).join("") || '<p class="note">No jobs.</p>'}</div>
      <form class="form card" id="jForm" style="max-width:700px"><h3 id="jH">Add a job</h3><input type="hidden" name="id"><label>Title<input name="title" required></label><div class="row"><label>Type<input name="type" value="Full time"></label><label>Place<input name="place" value="On site"></label></div><label>Description<textarea name="desc"></textarea></label><div class="row"><button class="btn primary">Save job</button><button type="button" class="btn" id="jReset">Clear</button></div></form>`;
    $("#oForm").onsubmit = async (e) => { e.preventDefault(); const f = e.target; Object.assign(o, { name: f.name.value, tagline: f.tagline.value, about: f.about.value, email: f.email.value, address: f.address.value }); try { if (f.image.files[0]) o.image = await ML.resizeImage(f.image.files[0], 700); } catch (err) { $("#oMsg").innerHTML = '<div class="alert bad">' + esc(err.message) + "</div>"; return; } ML.saveSite(); $("#oMsg").innerHTML = '<div class="alert ok">Saved in this browser.</div>'; ML.footer && ML.footer(); };
    const jf = $("#jForm");
    $("#jReset").onclick = () => { jf.reset(); jf.id.value = ""; $("#jH").textContent = "Add a job"; };
    jf.onsubmit = (e) => { e.preventDefault(); const rec = { id: jf.id.value || "j" + Date.now().toString(36), title: jf.title.value.trim(), type: jf.type.value, place: jf.place.value, desc: jf.desc.value }; const i = J.findIndex((x) => x.id === rec.id); if (i >= 0) J[i] = rec; else J.push(rec); ML.saveSite(); tOrg(b); };
    b.querySelectorAll("[data-je]").forEach((x) => (x.onclick = () => { const j = J.find((q) => q.id === x.dataset.je); jf.id.value = j.id; jf.title.value = j.title; jf.type.value = j.type; jf.place.value = j.place; jf.desc.value = j.desc; $("#jH").textContent = "Edit job"; jf.scrollIntoView(); }));
    b.querySelectorAll("[data-jd]").forEach((x) => (x.onclick = () => { if (confirm("Delete this job?")) { ML.site.jobs = J.filter((q) => q.id !== x.dataset.jd); ML.saveSite(); tOrg(b); } }));
  }

  function tSec(b) {
    b.innerHTML = `<form class="form card" id="sForm" style="max-width:420px"><h3>Change admin password</h3><label>Old password<input name="o" type="password" autocomplete="current-password" required></label><label>New password (at least 4 characters)<input name="n" type="password" autocomplete="new-password" required></label><label>Repeat new password<input name="r" type="password" autocomplete="new-password" required></label><button class="btn primary">Change password</button><div id="sMsg" role="status"></div></form>
      <p class="note">The username stays <b>admin</b>. The password is stored as a SHA-256 hash in this browser. On another browser or device the default (admin) applies again, because a static site has no server to keep it. Clearing the browser data resets it.</p>`;
    $("#sForm").onsubmit = async (e) => { e.preventDefault(); const f = e.target, m = $("#sMsg"); if (f.n.value !== f.r.value) { m.innerHTML = '<div class="alert bad">The new passwords do not match.</div>'; return; } const err = await ML.admin.change(f.o.value, f.n.value); m.innerHTML = err ? `<div class="alert bad">${esc(err)}</div>` : '<div class="alert ok">Password changed.</div>'; if (!err) f.reset(); };
  }

  function tData(b) {
    b.innerHTML = `<div class="card"><h3>Publish your changes</h3><p>1. Click <b>Export site.json</b>. 2. Replace <code>data/site.json</code> in your GitHub repository with it. 3. Commit. GitHub Pages will then show your team, organisation and jobs to every visitor.</p><div class="row"><button class="btn primary" id="dEx">Export site.json</button><label class="btn">Import site.json<input type="file" id="dIm" accept=".json,application/json" hidden></label><button class="btn" id="dRs">Discard local changes</button></div><div id="dMsg"></div></div>`;
    $("#dEx").onclick = () => ML.download("site.json", JSON.stringify(ML.site, null, 2), "application/json");
    $("#dIm").onchange = async (e) => { try { const d = JSON.parse(await e.target.files[0].text()); if (!d.org || !Array.isArray(d.team) || !Array.isArray(d.jobs)) throw new Error("Not a valid site.json"); ML.site = d; ML.saveSite(); $("#dMsg").innerHTML = '<div class="alert ok">Imported.</div>'; } catch (err) { $("#dMsg").innerHTML = '<div class="alert bad">' + esc(err.message) + "</div>"; } };
    $("#dRs").onclick = () => { if (confirm("Discard all local edits and use data/site.json again?")) { ML.resetSite(); $("#dMsg").innerHTML = '<div class="alert ok">Reset.</div>'; } };
  }
})();
