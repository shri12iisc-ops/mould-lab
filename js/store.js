/* MouldLab - site data layer.
   Static hosting has no server, so data lives in the visitor's browser:
   - site content (organisation text, jobs, team) ships in data/site.json; the admin can override it locally and export a new data/site.json;
   - votes, admin password hash and applications are stored in the browser (localStorage / IndexedDB).
   This is NOT real security: anything in a browser can be read or changed by its user. */
(function () {
  const ML = (globalThis.ML = globalThis.ML || {});
  const ls = {
    get(k, d) { try { const v = localStorage.getItem("ml_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("ml_" + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem("ml_" + k); } catch (e) { /* ignore */ } }
  };
  ML.ls = ls;
  const mem = { pass: null };

  /* ---- hashing ---- */
  async function sha(text) {
    try { if (globalThis.crypto && crypto.subtle) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); } } catch (e) { /* fall through */ }
    let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0; return "weak" + (h >>> 0).toString(16);
  }
  ML.sha = sha;
  ML.rid = (prefix) => { const a = new Uint32Array(2); (globalThis.crypto || { getRandomValues: (x) => x.fill(Math.random() * 4e9) }).getRandomValues(a); return prefix + "-" + a[0].toString(36).toUpperCase().slice(0, 4) + a[1].toString(36).toUpperCase().slice(0, 4); };

  /* ---- admin ---- (single admin; username fixed; default password "admin") */
  const DEFAULT_PASS = "admin";
  ML.admin = {
    user: "admin",
    async check(u, p) {
      if (u !== "admin") return false;
      const saved = ls.get("adminhash", null), h = await sha("mouldlab:" + p);
      if (saved) return saved === h;
      return p === DEFAULT_PASS;
    },
    async login(u, p) { const ok = await ML.admin.check(u, p); if (ok) { try { sessionStorage.setItem("ml_sess", "1"); } catch (e) { mem.pass = true; } } return ok; },
    logged() { try { return sessionStorage.getItem("ml_sess") === "1"; } catch (e) { return !!mem.pass; } },
    logout() { try { sessionStorage.removeItem("ml_sess"); } catch (e) { /* ignore */ } mem.pass = null; },
    async change(oldP, newP) {
      if (!(await ML.admin.check("admin", oldP))) return "The old password is wrong.";
      if (!newP || newP.length < 4) return "The new password must have at least 4 characters.";
      ls.set("adminhash", await sha("mouldlab:" + newP)); return "";
    },
    isDefault() { return !ls.get("adminhash", null); }
  };

  /* ---- site content ---- */
  ML.site = null;
  ML.loadSite = async function () {
    let base = { org: { name: "", tagline: "", about: "", email: "", address: "", image: "" }, jobs: [], team: [] };
    try { const r = await fetch("data/site.json", { cache: "no-cache" }); if (r.ok) base = await r.json(); } catch (e) { /* offline or file:// */ }
    const local = ls.get("site", null);
    ML.base = base; ML.site = local || JSON.parse(JSON.stringify(base)); ML.local = !!local;
    return ML.site;
  };
  ML.saveSite = () => ls.set("site", ML.site);
  ML.resetSite = () => { ls.del("site"); ML.site = JSON.parse(JSON.stringify(ML.base)); ML.local = false; };

  /* ---- votes (one per profile per browser) ---- */
  ML.votes = () => ls.get("votes", {});
  ML.vote = (id, v) => { const all = ML.votes(); if (all[id] === v) delete all[id]; else all[id] = v; ls.set("votes", all); return all[id] || 0; };
  ML.counts = (p) => { const v = ML.votes()[p.id] || 0; return { up: (+p.likes || 0) + (v === 1 ? 1 : 0), down: (+p.dislikes || 0) + (v === -1 ? 1 : 0), mine: v }; };

  /* ---- applications in IndexedDB ---- */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!globalThis.indexedDB) return rej(new Error("IndexedDB is not available"));
      const r = indexedDB.open("mouldlab", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("apps", { keyPath: "id" });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("apps", mode), s = t.objectStore("apps"), q = fn(s); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  ML.apps = {
    put: (rec) => tx("readwrite", (s) => s.put(rec)),
    all: async () => (await tx("readonly", (s) => s.getAll())) || [],
    del: (id) => tx("readwrite", (s) => s.delete(id)),
    clear: () => tx("readwrite", (s) => s.clear())
  };

  /* ---- images: resize to keep data small ---- */
  ML.resizeImage = (file, maxW) => new Promise((res, rej) => {
    const im = new Image(), url = URL.createObjectURL(file);
    im.onload = () => { const k = Math.min(1, maxW / im.width), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.85)); };
    im.onerror = () => rej(new Error("The file is not a readable image.")); im.src = url;
  });
  ML.download = (name, blobOrText, type) => {
    const blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type: type || "text/plain" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
})();
