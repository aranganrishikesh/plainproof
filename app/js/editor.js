/* Plainproof editor: textarea + mirrored highlight layer. Plain-text offsets keep underlines exact. */
(function (FR) {
  "use strict";
  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  function Editor(opts) {
    var self = this;
    this.input = opts.input; this.mirror = opts.mirror; this.scroller = opts.scroller;
    this.getGoals = opts.getGoals || function () { return {}; };
    this.getDismissed = opts.getDismissed || function () { return []; };
    this.onChange = opts.onChange || function () {};
    this.onResults = opts.onResults || function () {};
    this.onSelect = opts.onSelect || function () {};
    this.suggestions = []; this.aiSuggestions = []; this.active = null; this.timer = null; this.lastText = this.input.value || "";
    this.input.addEventListener("input", function () {
      if (self.bulk) return;
      var val = self.input.value;
      self.shiftSuggestions(self.lastText, val);
      self.lastText = val;
      self.autosize(); self.render(); self.onChange(val); self.schedule();
    });
    this.input.addEventListener("click", function () { self.pickAtCaret(); });
    this.input.addEventListener("keyup", function (e) { if (/Arrow|Home|End/.test(e.key)) self.pickAtCaret(true); });
    this.input.addEventListener("mouseup", function (e) { setTimeout(function () { self.reportSelection(e); }, 0); });
    this.input.addEventListener("keyup", function (e) { if (e.shiftKey) self.reportSelection(null); });
    window.addEventListener("resize", function () { self.autosize(); });
  }
  Editor.prototype.shiftSuggestions = function (prev, next) {
    if (prev === next || (!this.suggestions.length && !this.aiSuggestions.length)) return;
    var minLen = Math.min(prev.length, next.length), p = 0, s = 0;
    while (p < minLen && prev.charCodeAt(p) === next.charCodeAt(p)) p++;
    while (s < minLen - p && prev.charCodeAt(prev.length - 1 - s) === next.charCodeAt(next.length - 1 - s)) s++;
    var editEnd = prev.length - s, delta = next.length - prev.length;
    function shiftList(arr) {
      return arr.filter(function (g) {
        if (g.de <= p) return true;
        if (g.ds >= editEnd) {
          g.start += delta; g.end += delta; g.ds += delta; g.de += delta;
          if (g.sentence) g.sentence = { start: g.sentence.start + delta, end: g.sentence.end + delta };
          return true;
        }
        return false;
      });
    }
    this.suggestions = shiftList(this.suggestions);
    this.aiSuggestions = shiftList(this.aiSuggestions);
    if (this.active && this.suggestions.indexOf(this.active) < 0) this.active = null;
  };
  Editor.prototype.setText = function (t) { this.input.value = t; this.lastText = t; this.aiSuggestions = []; this.autosize(); this.check(); };
  Editor.prototype.autosize = function () {
    var st = this.scroller ? this.scroller.scrollTop : 0;
    this.input.style.height = "auto";
    this.input.style.height = this.input.scrollHeight + 4 + "px";
    if (this.scroller) this.scroller.scrollTop = st;
  };
  Editor.prototype.schedule = function () { var self = this; clearTimeout(this.timer); this.timer = setTimeout(function () { self.check(); }, 220); };
  Editor.prototype.check = function () {
    var text = this.input.value, st = FR.store.settings();
    this.lastText = text;
    var res = FR.checker.check(text, { goals: this.getGoals(), settings: st, dictionary: FR.store.dict(), dismissed: this.getDismissed() });
    // keep AI suggestions whose text is still where it was
    var dismissed = new Set(this.getDismissed());
    this.aiSuggestions = this.aiSuggestions.filter(function (s) { return text.slice(s.start, s.end) === s.text && !dismissed.has(s.key) && st.categories[s.cat] !== false; });
    var list = res.suggestions.slice();
    this.aiSuggestions.forEach(function (a) { if (!list.some(function (s) { return s.start < a.end && a.start < s.end; })) list.push(a); });
    list.sort(function (a, b) { return a.start - b.start; });
    list.forEach(function (s, i) {
      s.id = "s" + i + "-" + s.start + "-" + s.rule;
      if (!s.key) s.key = s.rule + "|" + s.text.toLowerCase() + "|" + text.slice(Math.max(0, s.start - 16), s.start).toLowerCase();
      if (s.start === s.end) { var b = text.slice(0, s.start).match(/(\S+)\s*$/); s.ds = b ? s.start - b[0].length : s.start; s.de = b ? s.start - (b[0].length - b[1].length) : s.end; }
      else { s.ds = s.start; s.de = s.end; }
      if (s.whole) { s.ds = s.start; s.de = s.end; }
    });
    var prevKey = this.active && this.active.key;
    this.suggestions = list;
    this.active = prevKey ? list.filter(function (s) { return s.key === prevKey; })[0] || null : null;
    this.render();
    this.onResults(list, text);
  };
  Editor.prototype.render = function () {
    var text = this.input.value, out = "", pos = 0, self = this;
    var marks = this.suggestions.filter(function (s) { return !s.whole || s === self.active; }).slice().sort(function (a, b) { return a.ds - b.ds; });
    marks.forEach(function (s) {
      if (s.ds < pos || s.de > text.length || text.slice(s.start, s.end) !== s.text) return;
      out += esc(text.slice(pos, s.ds));
      var inner = text.slice(s.ds, s.de);
      out += '<mark data-id="' + s.id + '" class="c-' + s.cat + (s === self.active ? " on" : "") + (s.start === s.end ? " zero" : "") + '">' + (esc(inner) || "&#8203;") + "</mark>";
      pos = s.de;
    });
    out += esc(text.slice(pos)) + "​";
    this.mirror.innerHTML = out;
  };
  Editor.prototype.markEl = function (s) { return s && this.mirror.querySelector('mark[data-id="' + s.id + '"]'); };
  Editor.prototype.at = function (pos) {
    var hit = this.suggestions.filter(function (s) { return !s.whole && pos >= s.ds && pos <= s.de && s.de > s.ds; });
    if (!hit.length) hit = this.suggestions.filter(function (s) { return s.whole && pos >= s.start && pos <= s.end; });
    return hit[0] || null;
  };
  Editor.prototype.pickAtCaret = function (quiet) {
    if (this.input.selectionStart !== this.input.selectionEnd) return;
    var s = this.at(this.input.selectionStart);
    if (s && s.whole && quiet) return;
    this.setActive(s, s ? "text" : null);
  };
  Editor.prototype.setActive = function (s, source) {
    this.active = s; this.render();
    if (this.onActive) this.onActive(s, source);
  };
  Editor.prototype.reveal = function (s) {
    var el = this.markEl(s); if (!el || !this.scroller) return;
    var r = el.getBoundingClientRect(), sr = this.scroller.getBoundingClientRect();
    if (r.top < sr.top + 40 || r.bottom > sr.bottom - 40) this.scroller.scrollTop += r.top - sr.top - sr.height / 3;
  };
  Editor.prototype.reportSelection = function (e) {
    var a = this.input.selectionStart, b = this.input.selectionEnd;
    this.onSelect(a !== b ? { start: a, end: b, text: this.input.value.slice(a, b), x: e ? e.clientX : null, y: e ? e.clientY : null } : null);
  };
  // Replace a range through the browser's editing pipeline so Ctrl+Z works.
  Editor.prototype.replaceRange = function (start, end, text) {
    var el = this.input, top = this.scroller ? this.scroller.scrollTop : 0;
    el.focus({ preventScroll: true });
    el.setSelectionRange(start, end);
    var ok = text === "" ? document.execCommand("delete") : document.execCommand("insertText", false, text);
    if (!ok) { el.setRangeText(text, start, end, "end"); el.dispatchEvent(new Event("input", { bubbles: true })); }
    if (this.scroller) this.scroller.scrollTop = top;
  };
  Editor.prototype.accept = function (s, choice) {
    if (this.input.value.slice(s.start, s.end) !== s.text) { this.check(); return false; }
    var rep = s.repl[choice || 0];
    if (rep == null) return false;
    if (s.start === s.end && s.insertAfter != null) { var at = s.start - s.insertAfter.length; this.replaceRange(at, at, rep); }
    else this.replaceRange(s.start, s.end, rep);
    this.aiSuggestions = this.aiSuggestions.filter(function (x) { return x !== s; });
    this.active = null; this.check();
    return true;
  };
  Editor.prototype.acceptAll = function (filter) {
    // Apply every fix, then re-check and apply what the first round revealed ("Their is" -> "There is" -> "There are"). Up to 3 rounds.
    var self = this, total = 0, seen = {};
    for (var pass = 0; pass < 3; pass++) {
      var todo = this.suggestions.filter(function (s) { return s.repl.length && filter(s) && !seen[s.rule + "|" + s.text + "|" + s.start]; }).sort(function (a, b) { return b.start - a.start; });
      if (!todo.length) break;
      this.bulk = true; var last = Infinity;
      todo.forEach(function (s) {
        seen[s.rule + "|" + s.text + "|" + s.start] = 1;
        if (s.end > last) return; last = s.start;
        if (s.start === s.end && s.insertAfter != null) { var at = s.start - s.insertAfter.length; self.replaceRange(at, at, s.repl[0]); }
        else self.replaceRange(s.start, s.end, s.repl[0]);
        total++;
      });
      this.bulk = false; this.autosize(); this.onChange(this.input.value); this.check();
    }
    return total;
  };
  FR.Editor = Editor;
})(window.FR = window.FR || {});
