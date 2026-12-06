/* Plainproof app: screens, workspace (editor + assistant), dialogs. All copy written for Plainproof. */
(function (FR) {
  "use strict";
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var I = FR.icon;
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  var CAT = { correctness: "Correctness", clarity: "Clarity", engagement: "Engagement", delivery: "Delivery" };
  var state = { view: "home", homeTab: "docs", query: "" };

  // ---------- toasts ----------
  function toast(msg, kind, action) {
    var t = document.createElement("div"); t.className = "toast" + (kind === "error" ? " error" : "");
    t.innerHTML = "<span>" + esc(msg) + "</span>";
    if (action) { var b = document.createElement("button"); b.textContent = action.label; b.onclick = function () { action.run(); t.remove(); }; t.appendChild(b); }
    $("#toasts").appendChild(t); setTimeout(function () { t.remove(); }, action ? 6000 : 3500);
  }
  FR.ui = { toast: toast };

  // ---------- theme ----------
  function applyTheme() {
    var th = FR.store.settings().theme, dark = th === "dark" || (th === "system" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  }

  // ---------- dialogs ----------
  var lastFocus = null;
  function openDialog(html, opts) {
    lastFocus = document.activeElement;
    var d = $("#dialog"); d.className = "dialog" + (opts && opts.wide ? " wide" : ""); d.innerHTML = html;
    $("#scrim").classList.add("on");
    var f = d.querySelector("[autofocus]") || d.querySelector("input, select, textarea, button"); if (f) f.focus();
    d.querySelectorAll("[data-close]").forEach(function (b) { b.onclick = closeDialog; });
    return d;
  }
  function closeDialog() { $("#scrim").classList.remove("on"); $("#dialog").innerHTML = ""; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  $("#scrim").addEventListener("mousedown", function (e) { if (e.target.id === "scrim") closeDialog(); });
  $("#scrim").addEventListener("keydown", function (e) {
    if (e.key !== "Tab") return;
    var f = $$("button, input, select, textarea, [tabindex]", $("#dialog")).filter(function (x) { return !x.disabled && x.offsetParent; });
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  function head(title) { return '<header><h2>' + esc(title) + '</h2><button class="btn ghost icon" data-close aria-label="Close">' + I("close") + "</button></header>"; }
  function hidePopover() { $("#popover").classList.remove("on"); }

  // ---------- navigation ----------
  function go(view) {
    state.view = view; hidePopover(); $("#bubble").classList.remove("on");
    $$(".view").forEach(function (v) { v.classList.toggle("on", v.id === "view-" + view); });
    $("#nav-home").setAttribute("aria-current", view === "home" || view === "editor" ? "page" : "false");
    $("#nav-quick").setAttribute("aria-current", view === "quick" ? "page" : "false");
    if (view === "home") renderHome();
    if (view === "editor" && doc.dirty) { doc.dirty = false; doc.editor.check(); }
    if (view === "quick") { if (quick.dirty) { quick.dirty = false; quick.editor.check(); } quick.editor.autosize(); quick.input.focus(); }
  }

  // ---------- HOME (S01) ----------
  function relTime(t) {
    var s = (Date.now() - t) / 1000;
    if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago"; if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 86400 * 7) return Math.floor(s / 86400) + " d ago"; return new Date(t).toLocaleDateString();
  }
  var countCache = new Map();
  function settingsSig() { var st = FR.store.settings(); return st.dialect + "|" + JSON.stringify(st.categories) + "|" + FR.store.dict().join(","); }
  function issueCount(d) {
    if (!state.countsReady) return null;
    var sig = d.id + "|" + d.updated_at + "|" + (d.dismissed ? d.dismissed.length : 0) + "|" + settingsSig();
    if (countCache.has(sig)) return countCache.get(sig);
    try {
      var n = FR.checker.check(d.body, { goals: d.goals, settings: FR.store.settings(), dictionary: FR.store.dict(), dismissed: d.dismissed }).suggestions.length;
      if (countCache.size > 500) countCache.clear();
      countCache.set(sig, n);
      return n;
    } catch (e) { return 0; }
  }
  function renderDocsGrid(root) {
    var all = FR.store.docs(), trash = state.homeTab === "trash";
    var q = state.query.toLowerCase();
    var list = all.filter(function (d) { return !!d.deleted_at === trash && (!q || (d.title + " " + d.body).toLowerCase().indexOf(q) >= 0); });
    var box = $("#docs", root);
    if (!list.length) {
      box.className = "";
      box.innerHTML = '<div class="empty">' + (trash ? FR.ART.trash + "<h2>Trash is empty</h2><p>Deleted documents wait here until you remove them for good.</p>" :
        q ? FR.ART.empty + "<h2>No matches</h2><p>Nothing matches “" + esc(state.query) + "”. Try another word.</p>" :
        FR.ART.empty + '<h2>Start your first document</h2><p>Write, paste or upload text and Plainproof will review it as you go.</p><button class="btn primary" id="new2">' + I("plus") + "New document</button>") + "</div>";
    } else {
      box.className = "grid";
      box.innerHTML = (trash || q ? "" : '<button class="card-doc card-new" id="new3">' + I("plus") + "New document</button>") + list.map(function (d) {
        var n = trash ? 0 : issueCount(d);
        return '<div class="card-doc" tabindex="0" role="button" data-id="' + d.id + '" aria-label="' + esc(d.title || "Untitled document") + '"><h3>' + esc(d.title || "Untitled document") + "</h3><p>" + esc(d.body.slice(0, 260) || "Empty") + "</p>" +
          "<footer>" + (trash ? "Deleted " + relTime(d.deleted_at) : n === null ? relTime(d.updated_at) : (n ? '<span class="dot bg-correctness"></span>' + n + " suggestion" + (n > 1 ? "s" : "") + " · " : '<span class="dot" style="background:var(--success)"></span>') + relTime(d.updated_at)) + "</footer>" +
          '<div class="acts">' + (trash ? '<button class="btn ghost sm icon" data-act="restore" aria-label="Restore">' + I("restore") + '</button><button class="btn ghost sm icon" data-act="destroy" aria-label="Delete forever">' + I("trash") + "</button>"
            : '<button class="btn ghost sm icon" data-act="trash" aria-label="Move to trash">' + I("trash") + "</button>") + "</div></div>";
      }).join("");
    }
    ["#new2", "#new3"].forEach(function (s) { var b = $(s, root); if (b) b.onclick = function () { openDoc(FR.store.create("", "").id); }; });
    $$(".card-doc[data-id]", root).forEach(function (c) {
      var id = c.dataset.id;
      c.onclick = function (e) {
        var act = e.target.closest("[data-act]");
        if (act) {
          e.stopPropagation();
          if (act.dataset.act === "trash") { FR.store.trash(id); renderHome(); toast("Moved to trash", null, { label: "Undo", run: function () { FR.store.restore(id); renderHome(); } }); }
          if (act.dataset.act === "restore") { FR.store.restore(id); renderHome(); toast("Document restored"); }
          if (act.dataset.act === "destroy") confirmDestroy(id);
          return;
        }
        if (!trash) openDoc(id);
      };
      c.onkeydown = function (e) { if (e.key === "Enter" && e.target === c && !trash) openDoc(id); if (e.key === "Delete" && !trash) { FR.store.trash(id); renderHome(); } };
    });
  }
  function renderHome() {
    var root = $("#view-home"), all = FR.store.docs(), trash = state.homeTab === "trash";
    var nTrash = all.filter(function (d) { return d.deleted_at; }).length;
    root.innerHTML = '<div class="home"><div class="home-head"><h1>Your documents</h1>' +
      '<div class="search">' + I("search") + '<input class="field" id="q" type="search" placeholder="Search documents" aria-label="Search documents" value="' + esc(state.query) + '"></div>' +
      '<button class="btn secondary" id="up">' + I("upload") + "Upload</button>" +
      '<button class="btn primary" id="new">' + I("plus") + "New document</button></div>" +
      '<div class="tabs" role="tablist"><button class="tab" role="tab" data-t="docs" aria-selected="' + !trash + '">Documents</button><button class="tab" role="tab" data-t="trash" aria-selected="' + trash + '">Trash' + (nTrash ? " (" + nTrash + ")" : "") + "</button></div>" +
      '<div id="docs"></div></div>';
    renderDocsGrid(root);
    $("#q", root).oninput = function (e) { state.query = e.target.value; renderDocsGrid(root); };
    $$(".tab", root).forEach(function (t) { t.onclick = function () { state.homeTab = t.dataset.t; renderHome(); }; });
    $("#new", root).onclick = function () { openDoc(FR.store.create("", "").id); };
    $("#up", root).onclick = function () { $("#file-in").click(); };
  }
  function confirmDestroy(id) {
    var d = FR.store.doc(id);
    openDialog(head("Delete forever?") + '<div class="body"><p>“' + esc(d.title || "Untitled document") + "” will be permanently removed. This can't be undone.</p></div>" +
      '<footer><button class="btn secondary" data-close>Cancel</button><button class="btn primary" id="yes" style="background:var(--danger)">Delete forever</button></footer>');
    $("#yes").onclick = function () { FR.store.destroy(id); closeDialog(); renderHome(); toast("Deleted permanently"); };
  }
  $("#file-in").addEventListener("change", async function (e) {
    var files = Array.prototype.slice.call(e.target.files), last = null;
    for (var i = 0; i < files.length; i++) {
      try { var r = await FR.files.read(files[i]); last = FR.store.create(r.title, r.body); }
      catch (err) { toast(files[i].name + ": " + err.message, "error"); }
    }
    e.target.value = "";
    if (last) { if (files.length === 1) openDoc(last.id); else { renderHome(); toast(files.length + " documents uploaded"); } }
  });

  // ---------- WORKSPACE (S02 editor + S03 sidebar + S08 AI) ----------
  function Workspace(root, quickMode) {
    var ws = this; this.root = root; this.quick = quickMode; this.filter = "all"; this.mode = "review"; this.sel = null; this.caret = 0;
    this.goals = FR.store.defaultGoals(); this.dismissed = []; this.list = []; this.aiResult = null; this.aiScope = "doc";
    root.innerHTML = '<div class="ed-layout"><div class="ed-main">' +
      '<div class="ed-top">' + (quickMode ? '<span class="crumb">Paste text from any app, fix it here, copy it back.</span>' :
        '<button class="btn ghost icon" data-k="back" aria-label="Back to documents">' + I("back") + '</button><span class="crumb">Documents</span>') +
      '<span class="grow"></span><span class="saved" data-k="saved"></span>' +
      '<button class="btn ghost sm" data-k="goals">' + I("target") + "Goals</button>" +
      '<button class="btn ghost sm" data-k="perf">' + I("chart") + "Performance</button>" +
      (quickMode ? "" : '<button class="btn ghost sm" data-k="export">' + I("download") + "Export</button>") + "</div>" +
      '<div class="ed-scroll" data-k="scroll"><div class="ed-page">' +
      (quickMode ? '<div class="qc-bar"><h1>Quick check</h1><button class="btn secondary sm" data-k="paste">' + I("paste") + 'Paste</button><button class="btn primary sm" data-k="copy">' + I("copy") + 'Copy text</button><button class="btn ghost sm" data-k="clear">Clear</button></div>'
        : '<input class="ed-title" data-k="title" placeholder="Untitled document" aria-label="Document title" maxlength="200">') +
      '<div class="ed-wrap"><div class="ed-mirror" data-k="mirror" aria-hidden="true"></div><textarea class="ed-input" data-k="input" spellcheck="false" aria-label="Document text" placeholder="' + (quickMode ? "Paste or type text here…" : "Start writing, or paste your text…") + '"></textarea></div>' +
      "</div></div>" +
      '<div class="ed-foot" data-k="foot"></div></div>' +
      '<aside class="side" aria-label="Writing assistant"><div class="side-head"><button class="ring" data-k="ring" aria-label="Open performance"><span data-k="score">—</span></button>' +
      '<div class="meta"><b data-k="headline">Overall score</b><small data-k="sub">Write 30+ words to get a score</small></div>' +
      '<button class="tone-btn" data-k="tone" aria-label="Tone detector" title="How your writing sounds">😐</button></div>' +
      '<div class="mode tabs" role="tablist"><button class="tab" role="tab" data-m="review" aria-selected="true">Review</button><button class="tab" role="tab" data-m="ai" aria-selected="false">' + I("sparkle") + " Rewrite</button></div>" +
      '<div data-k="review" style="display:flex;flex-direction:column;flex:1;min-height:0"><div class="cats" role="tablist" data-k="cats"></div><div class="side-body" data-k="cards" role="list"></div>' +
      '<div class="side-foot"><button class="btn secondary sm" data-k="fixall" hidden></button>' + "</div></div>" +
      '<div class="side-body" data-k="ai" hidden></div></aside></div>';
    var k = function (n) { return root.querySelector('[data-k="' + n + '"]'); };
    this.k = k; this.input = k("input"); this.scroll = k("scroll");
    this.editor = new FR.Editor({
      input: this.input, mirror: k("mirror"), scroller: this.scroll,
      getGoals: function () { return ws.goals; }, getDismissed: function () { return ws.dismissed; },
      onChange: function (t) { if (ws.onText) ws.onText(t); },
      onResults: function (list, text) { ws.list = list; ws.renderSide(text); },
      onSelect: function (sel) { ws.sel = sel; ws.showBubble(sel); if (ws.mode === "ai") ws.renderAI(); }
    });
    this.editor.onActive = function (s, source) {
      ws.syncActiveCard();
      if (s && source === "text") ws.showPopover(s); else hidePopover();
      if (s) {
        var c = root.querySelector('.scard[data-id="' + s.id + '"]');
        if (c) c.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    };
    this.input.addEventListener("blur", function () { ws.caret = ws.input.selectionStart; });
    this.input.addEventListener("keydown", function (e) { if (e.key === "Escape") { hidePopover(); ws.editor.setActive(null); } });
    $$(".mode .tab", root).forEach(function (t) { t.onclick = function () { ws.setMode(t.dataset.m); }; });
    k("ring").onclick = function () { ws.openPerformance(); };
    k("perf").onclick = function () { ws.openPerformance(); };
    k("goals").onclick = function () { ws.openGoals(); };
    k("tone").onclick = function (e) { ws.openTone(e.currentTarget); };
    if (k("back")) k("back").onclick = function () { go("home"); };
    if (k("export")) k("export").onclick = function () { ws.openExport(); };
    if (quickMode) {
      k("paste").onclick = async function () {
        try { var t = await navigator.clipboard.readText(); ws.editor.replaceRange(0, ws.input.value.length, t); toast("Pasted from clipboard"); }
        catch (e) { ws.input.focus(); toast("Press Ctrl+V to paste (clipboard access was blocked)."); }
      };
      k("copy").onclick = function () { copy(ws.input.value, "Text copied. Paste it back where you were writing."); };
      k("clear").onclick = function () { ws.editor.replaceRange(0, ws.input.value.length, ""); ws.dismissed = []; };
    }
    this.scroll.addEventListener("scroll", hidePopover);
  }
  Workspace.prototype.setMode = function (m) {
    this.mode = m;
    $$(".mode .tab", this.root).forEach(function (t) { t.setAttribute("aria-selected", t.dataset.m === m); });
    this.k("review").style.display = m === "review" ? "flex" : "none"; this.k("ai").hidden = m !== "ai";
    if (m === "ai") {
      this.aiScope = this.sel ? "sel" : (this.input.value.trim() ? "doc" : "new");
      if (this.aiResult && this.aiResult.srcText !== (this.aiScope === "sel" && this.sel ? this.sel.text : this.input.value)) this.aiResult = null;
      this.renderAI();
    }
  };
  Workspace.prototype.syncActiveCard = function () {
    var activeId = this.editor.active ? this.editor.active.id : null;
    $$(".scard", this.k("cards")).forEach(function (c) {
      var on = c.dataset.id === activeId;
      c.classList.toggle("open", on);
      var h = c.querySelector(".scard-head");
      if (h) h.setAttribute("aria-expanded", on ? "true" : "false");
    });
  };
  Workspace.prototype.renderSide = function (text) {
    var st = FR.stats.compute(text, this.list), k = this.k;
    k("score").textContent = st.score == null ? "—" : st.score;
    k("ring").style.setProperty("--v", st.score || 0);
    k("headline").textContent = st.score == null ? "Overall score" : st.score >= 95 ? "Polished" : st.score >= 85 ? "Strong, a few things to check" : st.score >= 70 ? "Good, worth a review" : st.score >= 50 ? "Needs some attention" : "Needs a careful edit";
    k("sub").textContent = st.score == null ? (st.words ? "Write 30+ words to get a score" : "Your score appears as you write") : st.total + " suggestion" + (st.total === 1 ? "" : "s") + (st.better != null && st.better >= 50 ? " \u00b7 better than " + st.better + "% of published writing" : "");
    k("foot").innerHTML = "<span>" + st.words + " words</span><span>" + st.characters + " characters</span><span>" + st.readingTime + " read</span><span class=\"grow\" style=\"flex:1\"></span><button data-k=\"footperf\">See performance</button>";
    var ws = this; k("foot").querySelector("button").onclick = function () { ws.openPerformance(); };
    var tone = FR.store.settings().tone ? FR.tone.detect(text) : { ready: false };
    k("tone").textContent = tone.ready ? tone.tones[0].emoji : "😐";
    k("tone").title = tone.ready ? "Sounds " + tone.tones.map(function (t) { return t.label.toLowerCase(); }).join(", ") : "Tone appears after 150 characters";
    k("tone").hidden = !FR.store.settings().tone;
    this.stats = st; this.toneRes = tone;
    this.renderCards();
    if (this.mode === "ai") {
      if (this.aiResult && !this.aiResult.loading && this.aiResult.srcText !== (this.aiScope === "sel" && this.sel ? this.sel.text : text)) this.aiResult = null;
      this.renderAI();
    }
  };
  Workspace.prototype.renderCards = function () {
    var ws = this, k = this.k, list = this.list, active = this.editor.active;
    var counts = { all: list.length, correctness: 0, clarity: 0, engagement: 0, delivery: 0 };
    list.forEach(function (s) { counts[s.cat]++; });
    var enabled = FR.store.settings().categories;
    if (ws.filter !== "all" && !enabled[ws.filter]) ws.filter = "all";
    k("cats").innerHTML = ["all", "correctness", "clarity", "engagement", "delivery"].filter(function (c) { return c === "all" || enabled[c]; }).map(function (c) {
      return '<button class="cat" role="tab" data-c="' + c + '" aria-selected="' + (ws.filter === c) + '">' + (c === "all" ? "" : '<span class="dot bg-' + c + '"></span>') + (c === "all" ? "All" : CAT[c]) + ' <span class="n">' + (counts[c] || "✓") + "</span></button>";
    }).join("");
    $$(".cat", k("cats")).forEach(function (b) { b.onclick = function () { ws.filter = b.dataset.c; ws.renderCards(); }; });
    var shown = list.filter(function (s) { return ws.filter === "all" || s.cat === ws.filter; });
    if (!this.input.value.trim()) k("cards").innerHTML = '<div class="allclear">' + FR.ART.empty + "<h3>Nothing to review yet</h3><p>Start typing and suggestions will show up here.</p></div>";
    else if (!shown.length) k("cards").innerHTML = '<div class="allclear">' + FR.ART.clear + "<h3>" + (list.length ? "Nothing in this category" : "All clear") + "</h3><p>" + (list.length ? "Switch to another category to keep going." : "No suggestions right now. Nice work.") + "</p></div>";
    else k("cards").innerHTML = shown.map(function (s) { return cardHTML(s, s === active); }).join("");
    $$(".scard", k("cards")).forEach(function (c) { bindCard(ws, c, list.filter(function (s) { return s.id === c.dataset.id; })[0], false); });
    var fixable = list.filter(function (s) { return s.cat === "correctness" && s.repl.length; });
    var fa = k("fixall");
    if (fixable.length > 1) { fa.hidden = false; fa.innerHTML = I("check") + "Fix " + fixable.length + " correctness issues"; fa.onclick = function () { var before = ws.input.value, n = ws.editor.acceptAll(function (s) { return s.cat === "correctness"; }); toast(n + " fixes applied", null, { label: "Undo", run: function () { ws.input.focus(); for (var i = 0; i < n && ws.input.value !== before; i++) document.execCommand("undo"); } }); }; }
    else fa.hidden = true;
  };
  function cardHTML(s, open) {
    var hasRepl = s.repl.length > 0, rep = hasRepl ? s.repl[0] : null;
    var snippet = !hasRepl && s.text ? ' <span class="muted">· “' + esc(s.text.slice(0, 28)) + (s.text.length > 28 ? "…" : "") + '”</span>' : "";
    var summary = hasRepl ? (rep === "" ? '<span class="old t-' + s.cat + '">' + esc(s.text.trim()) + "</span>" : (s.start === s.end ? "Add “" + esc(rep) + "”" : '<span class="old muted">' + esc(s.text) + "</span> → <b>" + esc(rep) + "</b>")) : esc(s.title) + snippet;
    var fix = !hasRepl ? '<div class="fix">' + (s.whole ? "" : '<span class="t-' + s.cat + '">' + esc(s.text) + "</span>") + "</div>" :
      '<div class="fix">' + (s.start === s.end ? "" : '<span class="old t-' + s.cat + '">' + esc(s.text) + "</span> ") +
      s.repl.map(function (r, i) { return '<button class="new" data-choice="' + i + '">' + (r === "" ? "Remove" : esc(r)) + "</button>"; }).join("") + "</div>";
    var aiLabel = s.aiAction === "shorten" ? "Shorten it" : s.aiAction === "active" ? "Make active" : s.aiAction === "vary" ? "Vary opening" : "Rewrite";
    return '<div class="scard' + (open ? " open" : "") + '" role="listitem" data-id="' + s.id + '">' +
      '<button class="scard-head" aria-expanded="' + open + '"><span class="dot bg-' + s.cat + '"></span><span class="what">' + summary + '</span><span class="rt">' + esc(s.ai ? "AI · " + CAT[s.cat] : CAT[s.cat]) + "</span></button>" +
      '<div class="scard-body"><div class="title">' + esc(s.title) + (s.ai ? ' <span class="muted">· AI</span>' : "") + "</div>" + fix +
      '<div class="why">' + esc(s.msg) + '</div><div class="row">' +
      (hasRepl ? '<button class="btn primary sm" data-a="accept">' + I("check") + "Accept</button>" : "") +
      (s.aiAction ? '<button class="btn secondary sm" data-a="ai">' + I("sparkle") + aiLabel + "</button>" : "") +
      (s.dictionaryWord ? '<button class="btn ghost sm" data-a="dict">' + I("book") + "Add to dictionary</button>" : "") +
      '<button class="btn ghost sm icon" data-a="dismiss" aria-label="Dismiss" title="Dismiss">' + I("trash") + "</button>" +
      '<button class="btn ghost sm" data-a="report" title="Tell the developers this suggestion is wrong">Wrong?</button></div></div></div>';
  }
  // Opens a pre-filled GitHub issue for a wrong suggestion. Only the sentence and the suggestion are included,
  // and only after the user agrees, because the sentence goes to GitHub in the page address.
  var REPORT_URL = "https://github.com/aranganrishikesh/plainproof/issues/new?template=wrong_suggestion.yml";
  function reportSuggestion(ws, s) {
    var text = ws.input.value, a = s.sentence ? s.sentence.start : s.start, z = s.sentence ? s.sentence.end : s.end;
    if (!s.sentence) {   // widen to the surrounding sentence: back to the previous . ! ? or line break, on to the next one
      while (a > 0 && !/[.!?\n]/.test(text[a - 1])) a--;
      while (z < text.length && !/[.!?\n]/.test(text[z])) z++;
      if (z < text.length && text[z] !== "\n") z++;
    }
    var sent = text.slice(a, z).trim().slice(0, 500);
    if (!window.confirm("Report this suggestion on GitHub?\n\nThis opens a GitHub issue form with this sentence filled in, so GitHub will receive it. You can edit or remove anything private before you submit.\n\n“" + sent + "”")) return;
    var got = s.repl.length ? "“" + s.text + "” → “" + s.repl[0] + "”" : "flagged “" + s.text.slice(0, 80) + "”";
    var expected = "Plainproof suggested: " + got + " (" + s.title + ", " + (CAT[s.cat] || s.cat) + "). This should …";
    var st = FR.store.settings() || {};
    window.open(REPORT_URL + "&sentence=" + encodeURIComponent(sent) + "&expected=" + encodeURIComponent(expected) +
      "&version=" + encodeURIComponent("0.3.0" + (st.dialect ? " (" + st.dialect + ")" : "")), "_blank", "noopener");
  }
  function bindCard(ws, el, s, inPopover) {
    if (!s) return;
    el.querySelector(".scard-head").onclick = function () {
      if (inPopover) return;
      var opening = ws.editor.active !== s;
      ws.editor.setActive(opening ? s : null, "list");
      if (opening) ws.editor.reveal(s);
    };
    $$("[data-choice]", el).forEach(function (b) { b.onclick = function () { ws.accept(s, +b.dataset.choice, el); }; });
    $$("[data-a]", el).forEach(function (b) {
      b.onclick = function () {
        var a = b.dataset.a;
        if (a === "accept") ws.accept(s, 0, el);
        if (a === "dismiss") ws.dismiss(s, el);
        if (a === "report") reportSuggestion(ws, s);
        if (a === "dict") { FR.store.addWord(s.dictionaryWord); hidePopover(); ws.editor.check(); toast("“" + s.dictionaryWord + "” added to your dictionary", null, { label: "Undo", run: function () { FR.store.removeWord(s.dictionaryWord); ws.editor.check(); } }); }
        if (a === "ai") { hidePopover(); ws.sel = { start: s.start, end: s.end, text: s.text }; if (s.sentence) ws.sel = { start: s.sentence.start, end: s.sentence.end, text: ws.input.value.slice(s.sentence.start, s.sentence.end) }; ws.setMode("ai"); ws.aiScope = "sel"; ws.renderAI(); ws.runAI(FR.rewrite.supports(s.aiAction) ? s.aiAction : "improve"); }
      };
    });
    el.onkeydown = function (e) { if (e.target.closest(".scard-body") && e.key === "Delete") ws.dismiss(s, el); };
  }
  Workspace.prototype.accept = function (s, choice, el) {
    var ws = this; hidePopover();
    if (el && el.dataset.busy) return;
    if (el && !el.closest(".popover")) {
      el.dataset.busy = "1"; el.classList.add("leaving");
      setTimeout(function () {
        var cur = ws.editor.suggestions.filter(function (x) { return x.id === s.id; })[0] || ws.editor.suggestions.filter(function (x) { return x.key === s.key; })[0] || s;
        ws.editor.accept(cur, choice);
      }, 160);
    } else ws.editor.accept(s, choice);
  };
  Workspace.prototype.dismiss = function (s, el) {
    var ws = this; hidePopover();
    if (el && el.dataset.busy) return;
    if (ws.dismissed.indexOf(s.key) < 0) ws.dismissed.push(s.key);
    this.saveDismissed();
    if (el) { el.dataset.busy = "1"; el.classList.add("leaving"); }
    setTimeout(function () { ws.editor.check(); }, 160);
    toast("Suggestion dismissed", null, { label: "Undo", run: function () { ws.dismissed = ws.dismissed.filter(function (x) { return x !== s.key; }); ws.saveDismissed(); ws.editor.check(); } });
  };
  Workspace.prototype.saveDismissed = function () { if (this.onDismissed) this.onDismissed(this.dismissed); };
  Workspace.prototype.showPopover = function (s) {
    var el = this.editor.markEl(s), pop = $("#popover");
    if (!el) return hidePopover();
    pop.innerHTML = cardHTML(s, true); bindCard(this, pop.firstChild, s, true);
    var r = el.getBoundingClientRect(), w = 340, x = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    pop.style.left = x + "px"; pop.style.top = "0px"; pop.classList.add("on");
    var h = pop.offsetHeight, y = r.bottom + 8; if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 8);
    pop.style.top = y + "px";
  };
  Workspace.prototype.showBubble = function (sel) {
    var b = $("#bubble");
    if (!sel || sel.text.trim().split(/\s+/).length < 2 || sel.x == null) { b.classList.remove("on"); return; }
    $("#bubble-btn").innerHTML = I("sparkle") + "Rewrite";
    b.style.left = Math.min(sel.x + 8, window.innerWidth - 120) + "px"; b.style.top = Math.max(8, sel.y - 46) + "px"; b.classList.add("on");
    var ws = this;
    $("#bubble-btn").onclick = function () { b.classList.remove("on"); ws.sel = sel; ws.setMode("ai"); ws.aiScope = "sel"; ws.renderAI(); };
  };

  // ---------- AI panel (S08) ----------
  Workspace.prototype.renderAI = function () {
    var ws = this, box = this.k("ai"), hasText = !!this.input.value.trim();
    if (this.aiScope === "sel" && !this.sel) this.aiScope = "doc";
    if (!this.sel && !hasText) {
      box.innerHTML = '<div class="allclear">' + FR.ART.empty + "<h3>Nothing to rewrite yet</h3><p>Write or paste some text first, then pick a rewrite option here.</p></div>";
      return;
    }
    if (this.aiScope === "new") this.aiScope = this.sel ? "sel" : "doc";
    var scopeText = this.aiScope === "sel" ? this.sel.text : this.input.value;
    var presets = FR.ai.PRESETS;
    function seg(v, label) { return '<label><input type="radio" name="scope-' + (ws.quick ? "q" : "d") + '" value="' + v + '"' + (ws.aiScope === v ? " checked" : "") + "><span>" + label + "</span></label>"; }
    box.innerHTML = '<div class="ai">' +
      '<div class="seg" role="radiogroup" aria-label="What to work on">' + (this.sel ? seg("sel", "Selection") : "") + seg("doc", "Whole text") + "</div>" +
      '<div class="ai-scope">' + (this.aiScope === "sel" ? "Selected text" : "Whole text") + " · " + scopeText.trim().split(/\s+/).filter(Boolean).length + " words<q>" + esc(scopeText.slice(0, 240)) + (scopeText.length > 240 ? "…" : "") + "</q></div>" +
      '<div class="chips">' + presets.map(function (p) { return '<button class="chip" data-p="' + p.id + '">' + I(p.icon || "pen") + esc(p.label) + "</button>"; }).join("") + "</div>" +
      '<div data-k="out"></div>' +
      '<p class="hint">Rewrites run on this computer with Plainproof\'s own rules' + (FR.model.ready() ? " and language model" : "") + '. Nothing leaves your PC.</p></div>';
    $$('input[type="radio"]', box).forEach(function (i) { i.onchange = function () { ws.aiScope = i.value; ws.aiResult = null; ws.renderAI(); }; });
    $$(".chip", box).forEach(function (c) {
      c.onclick = function () { ws.runAI(c.dataset.p); };
    });
    this.renderAIResult();
  };
  Workspace.prototype.renderAIResult = function () {
    var ws = this, out = this.k("ai").querySelector('[data-k="out"]'), r = this.aiResult; if (!out) return;
    if (!r) { out.innerHTML = ""; return; }
    if (r.loading) { out.innerHTML = '<div class="ai-out" aria-busy="true"><div class="skeleton"></div><div class="skeleton" style="width:70%"></div></div>'; return; }
    if (r.error) out.innerHTML = '<div class="ai-out"><p class="err">' + esc(r.error) + "</p>" + (r.needsKey ? '<button class="btn primary sm" data-x="key">' + I("key") + "Set up AI</button>" : '<button class="btn secondary sm" data-x="retry">' + I("retry") + "Try again</button>") + "</div>";
    else {
      out.innerHTML = '<div class="ai-out">' + "" +
        '<div class="txt">' + esc(r.text) + '</div><div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button class="btn primary sm" data-x="apply">' + I("check") + (r.scope === "new" ? "Insert" : "Replace") + "</button>" +
        '<button class="btn secondary sm" data-x="retry">' + I("retry") + "Retry</button>" +
        '<button class="btn ghost sm" data-x="copy">' + I("copy") + 'Copy</button><button class="btn ghost sm" data-x="discard">Discard</button></div></div>';
    }
    $$("[data-x]", out).forEach(function (b) {
      b.onclick = function () {
        var x = b.dataset.x;
        if (x === "key") openSettings("ai");
        if (x === "retry") ws.runAI(r.preset, r.prompt);
        if (x === "copy") copy(r.text, "Copied");
        if (x === "discard") { ws.aiResult = null; ws.renderAIResult(); }
        if (x === "apply") ws.applyAI();
      };
    });
  };
  Workspace.prototype.runAI = async function (preset, prompt) {
    var ws = this, scope = this.aiScope, sel = this.sel, text = scope === "sel" && sel ? sel.text : this.input.value;
    if (scope === "sel" && !sel) scope = "doc";
    if (scope !== "new" && !text.trim()) { toast("There's no text to work on yet."); return; }
    this.aiResult = { loading: true }; this.renderAIResult();
    var token = this.aiToken = Math.random();
    try {
      var res = await FR.ai.rewrite(preset, prompt, text, { goals: this.goals, isSelection: scope === "sel" });
      if (token !== ws.aiToken) return;
      ws.aiResult = { text: res.text, offline: res.offline, preset: preset, prompt: prompt, scope: scope, srcText: text, range: scope === "sel" ? { start: sel.start, end: sel.end, text: sel.text } : null };
      FR.store.logAi({ docId: ws.docId || "quick", prompt: prompt || preset, input: text.slice(0, 2000), output: res.text.slice(0, 4000) });
    } catch (e) { if (token === ws.aiToken) ws.aiResult = { error: e.message, needsKey: e.needsKey, preset: preset, prompt: prompt }; }
    ws.renderAIResult();
  };
  Workspace.prototype.applyAI = function () {
    var r = this.aiResult, v = this.input.value;
    if (r.scope === "sel") {
      if (v.slice(r.range.start, r.range.end) !== r.range.text) {
        var at = v.indexOf(r.range.text); if (at < 0) { toast("The selected text changed. Select it again and retry.", "error"); return; }
        r.range.start = at; r.range.end = at + r.range.text.length;
      }
      this.editor.replaceRange(r.range.start, r.range.end, r.text);
      this.sel = { start: r.range.start, end: r.range.start + r.text.length, text: r.text };
    } else if (r.scope === "doc") this.editor.replaceRange(0, v.length, r.text);
    else {
      var pos = Math.min(this.caret || v.length, v.length), before = v.slice(0, pos);
      var pre = !before || /\n\n$/.test(before) ? "" : /\n$/.test(before) ? "\n" : "\n\n";
      this.editor.replaceRange(pos, pos, pre + r.text);
    }
    this.aiResult = null; this.renderAI(); toast("Done. Press Ctrl+Z to undo.");
  };
  // ---------- Goals (S05) ----------
  var GOALS = [
    { k: "audience", t: "Audience", d: "Who will read this? Sets how strict readability checks are.", o: [["general", "General"], ["knowledgeable", "Knowledgeable"], ["expert", "Expert"]] },
    { k: "formality", t: "Formality", d: "Formal turns on contraction and casual-word checks.", o: [["informal", "Informal"], ["neutral", "Neutral"], ["formal", "Formal"]] },
    { k: "domain", t: "Domain", d: "The kind of writing. Academic is strict; casual and creative relax style rules.", o: [["general", "General"], ["academic", "Academic"], ["business", "Business"], ["technical", "Technical"], ["email", "Email"], ["casual", "Casual"], ["creative", "Creative"]] },
    { k: "intent", t: "Intent", d: "What should the reader come away with?", o: [["inform", "Inform"], ["describe", "Describe"], ["convince", "Convince"], ["story", "Tell a story"]] }
  ];
  Workspace.prototype.openGoals = function () {
    var ws = this, g = this.goals;
    var d = openDialog(head("Set goals") + '<div class="body"><p class="muted" style="margin-top:0">Plainproof tunes its suggestions to these goals' + (this.quick ? "." : " for this document.") + "</p>" +
      GOALS.map(function (grp) {
        return '<div class="goal"><h3>' + grp.t + "</h3><p>" + grp.d + '</p><div class="seg" role="radiogroup" aria-label="' + grp.t + '">' + grp.o.map(function (o) {
          return '<label><input type="radio" name="g-' + grp.k + '" value="' + o[0] + '"' + (g[grp.k] === o[0] ? " checked" : "") + "><span>" + o[1] + "</span></label>";
        }).join("") + "</div></div>";
      }).join("") + '<label style="display:flex;gap:8px;align-items:center;font-size:var(--fs-sm)"><input type="checkbox" id="g-def"> Use these goals for new documents</label></div>' +
      '<footer><button class="btn ghost" id="g-reset">Reset</button><span style="flex:1"></span><button class="btn primary" id="g-done">Done</button></footer>');
    $("#g-reset", d).onclick = function () { GOALS.forEach(function (grp) { $('input[name="g-' + grp.k + '"][value="' + FR.store.DEFAULT_GOALS[grp.k] + '"]', d).checked = true; }); };
    $("#g-done", d).onclick = function () {
      var ng = {}; GOALS.forEach(function (grp) { ng[grp.k] = $('input[name="g-' + grp.k + '"]:checked', d).value; });
      ws.goals = ng; if (ws.onGoals) ws.onGoals(ng);
      if ($("#g-def", d).checked) FR.store.saveDefaultGoals(ng);
      closeDialog(); ws.editor.check(); toast("Goals updated");
    };
  };

  // ---------- Performance (S06) ----------
  Workspace.prototype.openPerformance = function () {
    var ws = this, st = FR.stats.compute(this.input.value, this.list), byRule = {};
    this.list.forEach(function (s) { var key = s.cat + "|" + s.title; byRule[key] = (byRule[key] || 0) + 1; });
    var rows = Object.keys(byRule).sort(function (a, b) { return byRule[b] - byRule[a]; }).map(function (k) { var p = k.split("|"); return '<div class="issue-row"><span class="dot bg-' + p[0] + '"></span>' + esc(p[1]) + "<b>" + byRule[k] + "</b></div>"; }).join("");
    var tile = function (l, v, h) { return '<div class="stat"><small>' + l + "</small><b>" + v + "</b>" + (h ? '<div class="hint">' + h + "</div>" : "") + "</div>"; };
    var d = openDialog(head("Performance") + '<div class="body">' +
      '<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px"><div class="ring" style="--v:' + (st.score || 0) + ';cursor:default"><span>' + (st.score == null ? "—" : st.score) + "</span></div><div><b>" +
      (st.score == null ? "Not enough text to score yet" : "Overall score " + st.score + " / 100") + '</b><div class="hint">' + (st.better != null && st.better >= 50 ? "Fewer issues than " + st.better + "% of published passages in Plainproof\'s reference set. " : "") + '100 means no open suggestions; typical published writing scores about 92. Spelling and grammar weigh the most, style suggestions the least.</div></div></div>' +
      (st.score != null ? '<div class="sect"><h3>By category</h3></div><div class="stats">' + ["correctness", "clarity", "engagement", "delivery"].map(function (c) { return tile('<span class="dot bg-' + c + '"></span> ' + CAT[c], st.sub[c] + '<div class="meter"><i style="width:' + st.sub[c] + '%"></i></div>', st.counts[c] + " open"); }).join("") + "</div>" : "") +
      '<div class="sect"><h3>Length</h3></div><div class="stats">' + tile("Words", st.words) + tile("Characters", st.characters) + tile("Sentences", st.sentences) + tile("Paragraphs", st.paragraphs) + tile("Reading time", st.readingTime) + tile("Speaking time", st.speakingTime) + "</div>" +
      '<div class="sect"><h3>Readability</h3></div><div class="stats">' + tile("Readability", st.readability + '<div class="meter"><i style="width:' + st.readability + '%"></i></div>', st.readabilityLabel + " (Flesch reading ease)") +
      tile("Word length", st.wordLength, "average letters per word") + tile("Sentence length", st.sentenceLength, "average words per sentence") + "</div>" +
      '<div class="sect"><h3>Vocabulary</h3></div><div class="stats">' + tile("Unique words", st.uniqueWords + "%", "distinct words / total") + tile("Less-common words", st.rareWords + "%", "outside our ~1,000 frequent words") + "</div>" +
      '<div class="sect"><h3>Open suggestions</h3></div>' + (rows || '<p class="muted">None. Everything has been addressed.</p>') + "</div>" +
      '<footer><button class="btn secondary" id="p-dl">' + I("download") + 'Download report</button><button class="btn primary" data-close>Close</button></footer>', { wide: true });
    $("#p-dl", d).onclick = function () { ws.downloadReport(st, rows); };
  };
  Workspace.prototype.downloadReport = function (st, rows) {
    var title = this.title ? this.title() : "Quick check", when = new Date().toLocaleString();
    var css = "body{font:15px/1.5 Segoe UI,system-ui,sans-serif;max-width:760px;margin:40px auto;color:#1E1D1A;padding:0 20px}h1{margin:0}table{border-collapse:collapse;width:100%;margin:12px 0}td{padding:6px 8px;border-bottom:1px solid #E2E0DA}.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}.bg-correctness{background:#D8452F}.bg-clarity{background:#2B6FD6}.bg-engagement{background:#0E8A7A}.bg-delivery{background:#B7791F}.issue-row{padding:6px 0;border-bottom:1px solid #E2E0DA;display:flex;align-items:center}.issue-row b{margin-left:auto}.big{font-size:44px;font-weight:700;color:#3C3FD6}";
    var html = "<!DOCTYPE html><meta charset=utf-8><title>" + esc(title) + " report</title><style>" + css + "</style><h1>" + esc(title) + '</h1><p style="color:#5E5B53">Plainproof report · ' + esc(when) + '</p><div class="big">' + (st.score == null ? "—" : st.score) + "</div><p>Overall score</p>" +
      "<table><tr><td>Words</td><td>" + st.words + "</td><td>Characters</td><td>" + st.characters + "</td></tr><tr><td>Sentences</td><td>" + st.sentences + "</td><td>Paragraphs</td><td>" + st.paragraphs + "</td></tr><tr><td>Reading time</td><td>" + st.readingTime + "</td><td>Speaking time</td><td>" + st.speakingTime + "</td></tr><tr><td>Readability</td><td>" + st.readability + " (" + st.readabilityLabel + ")</td><td>Word length</td><td>" + st.wordLength + "</td></tr><tr><td>Sentence length</td><td>" + st.sentenceLength + "</td><td>Unique words</td><td>" + st.uniqueWords + "%</td></tr></table><h2>Open suggestions</h2>" + (rows || "<p>None.</p>");
    FR.files.save(new Blob([html], { type: "text/html" }), FR.files.safeName(title) + " - report.html");
  };

  // ---------- Tone (S07) ----------
  Workspace.prototype.openTone = function (btn) {
    var t = this.toneRes || { ready: false }, pop = $("#popover");
    if (pop.classList.contains("on") && pop.querySelector(".tone-list")) return hidePopover();
    pop.innerHTML = '<div class="tone-list"><b>How it sounds</b>' + (t.ready ? '<p class="hint" style="margin:4px 0 12px">Based on word choice, punctuation and phrasing.</p>' + t.tones.map(function (x) {
      return '<div class="tone-row"><span class="emo">' + x.emoji + '</span><span class="nm">' + x.label + '</span><div class="meter"><i style="width:' + Math.round(x.intensity * 100) + '%"></i></div></div>';
    }).join("") + (t.tones.some(function (x) { return x.id === "tentative" || x.id === "disapproving"; }) ? '<p class="hint">Want a different tone? Rewording for tone is up to you; the Review tab flags hedging and overly casual words.</p>' : "")
      : '<p class="hint">Write at least 150 characters and Plainproof will tell you how your text comes across.</p>') + "</div>";
    var r = btn.getBoundingClientRect(); pop.style.left = Math.max(8, r.right - 340) + "px"; pop.style.top = r.bottom + 8 + "px"; pop.classList.add("on");
  };

  // ---------- Export ----------
  Workspace.prototype.openExport = function () {
    var ws = this;
    var d = openDialog(head("Export") + '<div class="body"><p class="muted" style="margin-top:0">Save a copy of this document to your computer.</p>' +
      '<div style="display:grid;gap:8px"><button class="btn secondary" data-f="docx">' + I("docs") + 'Word document (.docx)</button><button class="btn secondary" data-f="txt">' + I("docs") + 'Plain text (.txt)</button><button class="btn secondary" data-f="md">' + I("docs") + 'Markdown (.md)</button><button class="btn secondary" data-f="copy">' + I("copy") + "Copy all text</button></div></div>");
    $$("[data-f]", d).forEach(function (b) { b.onclick = function () { if (b.dataset.f === "copy") copy(ws.input.value, "Text copied"); else FR.files.export(ws.doc(), b.dataset.f); closeDialog(); }; });
  };
  function copy(text, msg) {
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast(msg); }, function () {
      var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); toast(msg);
    });
  }

  // ---------- Settings (S09) + dictionary (S10) ----------
  function openSettings(tab) {
    tab = tab || "writing";
    var st = FR.store.settings();
    var tabs = [["writing", "Writing"], ["dictionary", "Dictionary"], ["about", "About"]];
    var d = openDialog(head("Settings") + '<div class="body"><div class="tabs" role="tablist">' + tabs.map(function (t) { return '<button class="tab" role="tab" data-t="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + "</button>"; }).join("") + '</div><div id="set-body"></div></div>' +
      '<footer><button class="btn primary" data-close>Done</button></footer>', { wide: true });
    $$(".tab", d).forEach(function (t) { t.onclick = function () { $$(".tab", d).forEach(function (x) { x.setAttribute("aria-selected", x === t); }); body(t.dataset.t); }; });
    function sw(id, on) { return '<button class="switch" role="switch" id="' + id + '" aria-checked="' + !!on + '"></button>'; }
    function save() { FR.store.saveSettings(st); refreshAll(); }
    function body(t) {
      var b = $("#set-body", d);
      if (t === "writing") {
        b.innerHTML = '<label class="lbl" for="s-dialect">English dialect</label><select class="field" id="s-dialect">' + Object.keys(FR.checker.DIALECTS).map(function (k) { return '<option value="' + k + '"' + (st.dialect === k ? " selected" : "") + ">" + FR.checker.DIALECTS[k] + "</option>"; }).join("") + "</select>" +
          '<div class="sect"><h3>Suggestion types</h3></div>' +
          ["correctness", "clarity", "engagement", "delivery"].map(function (c) { return '<div class="set-row"><span class="dot bg-' + c + '"></span><div class="t">' + CAT[c] + "<small>" + { correctness: "Spelling, grammar, punctuation", clarity: "Wordiness, passive voice, long sentences", engagement: "Stronger and more varied word choice", delivery: "Tone, formality, confidence and inclusive language" }[c] + "</small></div>" + sw("s-" + c, st.categories[c]) + "</div>"; }).join("") +
          '<div class="set-row"><div class="t">Detect tone<small>Show how your writing comes across (150+ characters)</small></div>' + sw("s-tone", st.tone) + "</div>" +
          '<label class="lbl" for="s-theme">Appearance</label><select class="field" id="s-theme"><option value="system">Match Windows</option><option value="light">Light</option><option value="dark">Dark</option></select>';
        $("#s-theme", b).value = st.theme;
        $("#s-dialect", b).onchange = function (e) { st.dialect = e.target.value; save(); };
        $("#s-theme", b).onchange = function (e) { st.theme = e.target.value; save(); applyTheme(); };
        ["correctness", "clarity", "engagement", "delivery"].forEach(function (c) { $("#s-" + c, b).onclick = function (e) { st.categories[c] = !st.categories[c]; e.currentTarget.setAttribute("aria-checked", st.categories[c]); save(); }; });
        $("#s-tone", b).onclick = function (e) { st.tone = !st.tone; e.currentTarget.setAttribute("aria-checked", st.tone); save(); };
      }
      if (t === "dictionary") {
        var words = FR.store.dict();
        b.innerHTML = '<p class="muted">Words here are never flagged as misspelled. Add names, product terms and jargon.</p><form id="d-add" style="display:flex;gap:8px"><input class="field" id="d-word" placeholder="Add a word" aria-label="Add a word" maxlength="60"><button class="btn primary">Add</button></form><p class="hint" id="d-err"></p>' +
          (words.length ? '<div class="dict-list">' + words.map(function (w) { return "<span>" + esc(w) + '<button data-w="' + esc(w) + '" aria-label="Remove ' + esc(w) + '">×</button></span>'; }).join("") + "</div>" : '<div class="empty" style="padding:24px">' + FR.ART.empty + "<p>Your dictionary is empty. Add a word above, or use “Add to dictionary” on a spelling card.</p></div>");
        $("#d-add", b).onsubmit = function (e) {
          e.preventDefault(); var w = $("#d-word", b).value.trim();
          if (!/^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'\-]*$/.test(w)) { $("#d-err", b).textContent = "Use a single word: letters, apostrophes and hyphens only."; return; }
          FR.store.addWord(w); body("dictionary"); refreshAll(); $("#d-word").focus();
        };
        $$("[data-w]", b).forEach(function (x) { x.onclick = function () { FR.store.removeWord(x.dataset.w); body("dictionary"); refreshAll(); }; });
      }
      if (t === "ai") {
        b.innerHTML = '<p class="muted">AI assist works offline with basic rewrites. Connect a provider with your own key for full rewrites, custom prompts, drafting and deep checks. Your key is stored only on this computer.</p>' +
          '<label class="lbl" for="a-prov">Provider</label><select class="field" id="a-prov"><option value="none">None (offline only)</option><option value="anthropic">Anthropic (Claude)</option><option value="openai">OpenAI-compatible (OpenAI, LM Studio, Ollama…)</option></select><div id="a-more"></div>';
        var prov = $("#a-prov", b); prov.value = st.ai.provider;
        var more = function () {
          var p = prov.value, m = $("#a-more", b);
          if (p === "none") { m.innerHTML = ""; return; }
          m.innerHTML = (p === "openai" ? '<label class="lbl" for="a-url">Base URL</label><input class="field" id="a-url" placeholder="https://api.openai.com/v1" value="' + esc(st.ai.baseUrl) + '"><p class="hint">For Ollama use http://localhost:11434/v1 and allow CORS (OLLAMA_ORIGINS=*). For LM Studio use http://localhost:1234/v1.</p>' : "") +
            '<label class="lbl" for="a-key">API key</label><input class="field" id="a-key" type="password" autocomplete="off" placeholder="' + (p === "anthropic" ? "sk-ant-…" : "sk-… (optional for local servers)") + '" value="' + esc(st.ai.apiKey) + '">' +
            '<label class="lbl" for="a-model">Model</label><input class="field" id="a-model" placeholder="' + (p === "anthropic" ? "claude-haiku-5-5" : "gpt-4o-mini") + '" value="' + esc(st.ai.model) + '"><p class="hint">Leave blank for the default shown.</p>' +
            '<div style="display:flex;gap:8px;align-items:center;margin-top:16px"><button class="btn secondary" id="a-test">Test connection</button><span id="a-res" class="hint"></span></div>';
          ["a-url", "a-key", "a-model"].forEach(function (id) { var el = $("#" + id, m); if (el) el.oninput = function () { st.ai.baseUrl = ($("#a-url", m) || { value: "" }).value.trim(); st.ai.apiKey = $("#a-key", m).value.trim(); st.ai.model = $("#a-model", m).value.trim(); save(); }; });
          $("#a-test", m).onclick = async function (e) {
            var btn = e.currentTarget, res = $("#a-res", m); btn.setAttribute("aria-busy", "true"); res.textContent = "";
            try { await FR.ai.test(); res.style.color = "var(--success)"; res.textContent = "Connected. AI assist is ready."; }
            catch (err) { res.style.color = "var(--danger)"; res.textContent = err.message; }
            btn.removeAttribute("aria-busy");
          };
        };
        prov.onchange = function () { st.ai.provider = prov.value; save(); more(); };
        more();
      }
      if (t === "about") {
        var kb = Math.round(FR.store.usage() / 1024);
        b.innerHTML = '<div style="display:flex;gap:16px;align-items:center;margin:8px 0 16px"><div style="width:56px">' + FR.LOGO + '</div><div><b style="font-size:var(--fs-lg)">Plainproof</b><div class="muted">Version 0.3.0 · local-first writing assistant</div></div></div>' +
          "<p>Everything stays on this computer: documents, settings and your dictionary live in this app's local storage (" + kb + " KB used). Plainproof never sends your text anywhere unless you choose to report a suggestion.</p>" + modelInfo() +
          '<p class="hint">Spelling dictionary built from SCOWL/Hunspell en_US (© Kevin Atkinson and contributors; permissive licence). See THIRD_PARTY.md.</p>' +
          '<div class="sect"><h3>Keyboard shortcuts</h3></div><div class="issue-row">New document<b>Ctrl+N</b></div><div class="issue-row">Rewrite panel<b>Ctrl+K</b></div><div class="issue-row">Goals<b>Ctrl+G</b></div><div class="issue-row">Quick check<b>Ctrl+Shift+Q</b></div><div class="issue-row">Close popups<b>Esc</b></div>' +
          '<div style="margin-top:16px;display:flex;gap:8px"><button class="btn secondary" id="bk">' + I("download") + 'Back up all documents</button><button class="btn secondary" id="rs">' + I("upload") + 'Restore backup</button><input type="file" id="rs-in" accept=".json" hidden></div>' +
          '<p class="hint" style="margin-top:16px">Found a bug or have an idea? <a href="https://github.com/aranganrishikesh/plainproof/issues/new/choose" target="_blank" rel="noopener">Send feedback on GitHub</a>.</p>';
        $("#bk", b).onclick = function () { FR.files.save(new Blob([JSON.stringify({ app: "plainproof", v: 1, docs: FR.store.docs(), dict: FR.store.dict(), at: Date.now() }, null, 1)], { type: "application/json" }), "plainproof-backup-" + new Date().toISOString().slice(0, 10) + ".json"); };
        $("#rs", b).onclick = function () { $("#rs-in", b).click(); };
        $("#rs-in", b).onchange = async function (e) {
          try {
            var data = JSON.parse(await e.target.files[0].text()); if (data.app !== "plainproof" && data.app !== "frammarly") throw new Error("Not a Plainproof backup.");
            var have = new Set(FR.store.docs().map(function (x) { return x.id; })), n = 0;
            data.docs.forEach(function (x) { if (!have.has(x.id)) { FR.store.upsert(x); n++; } });
            (data.dict || []).forEach(function (w) { FR.store.addWord(w); }); toast(n + " documents restored"); refreshAll();
          } catch (err) { toast(err.message, "error"); }
        };
      }
    }
    body(tab);
  }
  function modelInfo() {
    var m = FR.model.info();
    return '<div class="sect"><h3>Language model</h3></div>' + (m ? "<p>Trained on " + (Math.round(m.tokens / 1e5) / 10) + " million words (" + m.files + " files, " + esc(m.built) + "): " + m.words.toLocaleString() + " words, " + m.bigrams.toLocaleString() + " word pairs, " + m.trigrams.toLocaleString() + " word triples. It checks easily confused words in context and ranks spelling fixes.</p>"
      : '<p class="muted">No language model yet. Rules and spelling still work; train the model (see README) to add context checks.</p>');
  }
  function refreshAll() {
    if (state.view === "editor") { doc.dirty = false; doc.editor.check(); quick.dirty = true; }
    else if (state.view === "quick") { quick.dirty = false; quick.editor.check(); doc.dirty = true; }
    else { doc.dirty = true; quick.dirty = true; renderHome(); }
    if (doc.mode === "ai") doc.renderAI();
    if (quick.mode === "ai") quick.renderAI();
  }

  // ---------- document workspace wiring ----------
  var doc = new Workspace($("#view-editor"), false), quick = new Workspace($("#view-quick"), true);
  var current = null, saveTimer = null;
  doc.doc = function () { return current; };
  doc.title = function () { return current ? current.title || "Untitled document" : ""; };
  function persist() {
    if (!current) return;
    clearTimeout(saveTimer); doc.k("saved").textContent = "Saving…";
    saveTimer = setTimeout(function () { current.body = doc.input.value; current.title = doc.k("title").value; FR.store.upsert(current); doc.k("saved").textContent = "Saved"; }, 350);
  }
  doc.onText = persist;
  doc.onGoals = function (g) { if (current) { current.goals = g; FR.store.upsert(current); } };
  doc.onDismissed = function (list) { if (current) { current.dismissed = list.slice(-500); FR.store.upsert(current); } };
  doc.k("title").addEventListener("input", persist);
  doc.k("title").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); doc.input.focus(); } });
  function openDoc(id) {
    if (current && saveTimer) { clearTimeout(saveTimer); current.body = doc.input.value; current.title = doc.k("title").value; FR.store.upsert(current); }
    current = FR.store.doc(id); if (!current) return;
    doc.docId = id; doc.goals = Object.assign({}, FR.store.DEFAULT_GOALS, current.goals || {}); doc.dismissed = (current.dismissed || []).slice();
    doc.aiResult = null; doc.sel = null; doc.filter = "all"; doc.setMode("review");
    doc.k("title").value = current.title; doc.k("saved").textContent = "";
    doc.dirty = false; go("editor"); doc.editor.setText(current.body);
    if (!current.title && !current.body) doc.k("title").focus(); else doc.input.focus();
    doc.scroll.scrollTop = 0;
  }

  // ---------- global wiring ----------
  $("#logo").innerHTML = FR.LOGO;
  $("#nav-home").innerHTML = I("docs"); $("#nav-quick").innerHTML = I("quick"); $("#nav-settings").innerHTML = I("settings"); $("#nav-theme").innerHTML = I("sun");
  $("#nav-home").onclick = function () { go("home"); };
  $("#nav-quick").onclick = function () { go("quick"); };
  $("#nav-settings").onclick = function () { openSettings(); };
  $("#nav-theme").onclick = function () { var s = FR.store.settings(); s.theme = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"; FR.store.saveSettings(s); applyTheme(); };
  document.addEventListener("mousedown", function (e) {
    if (!e.target.closest("#popover") && !e.target.closest(".ed-input") && !e.target.closest(".tone-btn")) hidePopover();
    if (!e.target.closest("#bubble") && !e.target.closest(".ed-input")) $("#bubble").classList.remove("on");
  });
  document.addEventListener("keydown", function (e) {
    var ws = state.view === "quick" ? quick : state.view === "editor" ? doc : null;
    if (e.key === "Escape") { if ($("#scrim").classList.contains("on")) closeDialog(); hidePopover(); $("#bubble").classList.remove("on"); }
    if (!(e.ctrlKey || e.metaKey)) return;
    var key = e.key.toLowerCase();
    if (key === "n" && !e.shiftKey) { e.preventDefault(); openDoc(FR.store.create("", "").id); }
    else if (key === "q" && e.shiftKey) { e.preventDefault(); go("quick"); }
    else if (key === "k" && ws) { e.preventDefault(); ws.setMode("ai"); var c = ws.k("ai").querySelector(".chip"); if (c) c.focus(); }
    else if (key === "g" && ws) { e.preventDefault(); ws.openGoals(); }
    else if (key === "s") { e.preventDefault(); toast("Plainproof saves automatically."); }
  });
  if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
  window.addEventListener("storage", function () { if (state.view === "home") renderHome(); });
  window.addEventListener("beforeunload", function () { if (current && saveTimer) { current.body = doc.input.value; current.title = doc.k("title").value; FR.store.upsert(current); } });

  // First run: a sample document that shows off each category.
  var seeded = false; try { seeded = !!localStorage.getItem("fr.v1.seeded"); localStorage.setItem("fr.v1.seeded", "1"); } catch (e) {}
  if (!seeded && !FR.store.docs().length) FR.store.create("Welcome to Plainproof",
    "Hi there! This sample shows what Plainproof can catch. Click any underlined word, or work through the cards on the right.\n\n" +
    "Spelling and grammar first: I recieve alot of emails every week, and their is always one I forget to answer. She don't mind, but its a habit I want to fix. This is an useful example of a repeated the the word.\n\n" +
    "Clarity next. In order to make a decision about the budget, the report was reviewed by the finance team due to the fact that the numbers changed. It is important to note that this sentence is long, winding and full of extra words that make it much harder to read than it really needs to be for anyone who opens it.\n\n" +
    "Engagement and delivery: The launch was very good and the team was very happy. I just wanted to say that I think we did a nice job, and the chairman agreed.\n\n" +
    "Want help rewriting? Select a sentence and press Rewrite, or open the Rewrite tab on the right.");
  applyTheme();
  go("home");
  // Draw the window first, then load the dictionary and language model in the background.
  setTimeout(function () {
    FR.spell.load();
    var sc = document.createElement("script"); sc.src = "js/data/model.js";
    sc.onload = sc.onerror = function () { FR.model.ready(); state.countsReady = true; refreshAll(); };
    document.head.appendChild(sc);
  }, 60);
  FR.app = { go: go, openDoc: openDoc, openSettings: openSettings, doc: doc, quick: quick, state: state };
})(window.FR = window.FR || {});
