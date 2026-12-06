/* Plainproof store: local persistence behind one small API (swap for IndexedDB/SQLite later). */
(function (FR) {
  "use strict";
  var K = { docs: "fr.v1.docs", settings: "fr.v1.settings", dict: "fr.v1.dict", ai: "fr.v1.ai", goals: "fr.v1.defaultGoals" };
  var mem = {};
  function read(k, dflt) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : dflt; } catch (e) { return mem[k] != null ? mem[k] : dflt; } }
  function write(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { FR.ui && FR.ui.toast("Couldn't save: local storage is full or blocked.", "error"); return false; } }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  var DEFAULT_GOALS = { audience: "knowledgeable", formality: "neutral", domain: "general", intent: "inform" };
  var DEFAULT_SETTINGS = {
    dialect: "en-US", categories: { correctness: true, clarity: true, engagement: true, delivery: true }, tone: true, theme: "system",
    ai: { provider: "none", model: "", apiKey: "", baseUrl: "" }
  };
  var store = {
    docs: function () { return read(K.docs, []); },
    saveDocs: function (list) { return write(K.docs, list); },
    doc: function (id) { return store.docs().filter(function (d) { return d.id === id; })[0] || null; },
    upsert: function (doc) {
      var list = store.docs(), i = list.findIndex(function (d) { return d.id === doc.id; });
      doc.updated_at = Date.now();
      if (i >= 0) list[i] = doc; else list.unshift(doc);
      store.saveDocs(list); return doc;
    },
    create: function (title, body) {
      var now = Date.now();
      return store.upsert({ id: uid(), title: title || "", body: body || "", goals: Object.assign({}, store.defaultGoals()), dismissed: [], created_at: now, updated_at: now, deleted_at: null });
    },
    trash: function (id) { var d = store.doc(id); if (d) { d.deleted_at = Date.now(); store.upsert(d); } },
    restore: function (id) { var d = store.doc(id); if (d) { d.deleted_at = null; store.upsert(d); } },
    destroy: function (id) { store.saveDocs(store.docs().filter(function (d) { return d.id !== id; })); },
    settings: function () { var s = read(K.settings, {}); return Object.assign({}, DEFAULT_SETTINGS, s, { categories: Object.assign({}, DEFAULT_SETTINGS.categories, s.categories || {}), ai: Object.assign({}, DEFAULT_SETTINGS.ai, s.ai || {}) }); },
    saveSettings: function (s) { return write(K.settings, s); },
    dict: function () { return read(K.dict, []); },
    addWord: function (w) { var d = store.dict(); if (d.indexOf(w) < 0) { d.push(w); d.sort(function (a, b) { return a.localeCompare(b); }); write(K.dict, d); } },
    removeWord: function (w) { write(K.dict, store.dict().filter(function (x) { return x !== w; })); },
    defaultGoals: function () { return Object.assign({}, DEFAULT_GOALS, read(K.goals, {})); },
    saveDefaultGoals: function (g) { write(K.goals, g); },
    aiHistory: function () { return read(K.ai, []); },
    logAi: function (run) { var h = store.aiHistory(); h.unshift(Object.assign({ id: uid(), at: Date.now() }, run)); write(K.ai, h.slice(0, 50)); },
    usage: function () { var n = 0; try { for (var k in localStorage) if (/^fr\./.test(k)) n += (localStorage.getItem(k) || "").length; } catch (e) {} return n; },
    uid: uid, DEFAULT_GOALS: DEFAULT_GOALS
  };
  FR.store = store;
})(window.FR = window.FR || {});
