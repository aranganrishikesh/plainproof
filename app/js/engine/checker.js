/* Plainproof checker: runs every rule, then filters, de-overlaps and ranks suggestions. */
(function (FR) {
  "use strict";
  var DIALECTS = { "en-US": "American English", "en-GB": "British English", "en-CA": "Canadian English", "en-AU": "Australian English", "en-IN": "Indian English" };
  var ukToUs = {}, ukForms = new Set();
  Object.keys(FR.US_UK).forEach(function (us) { ukToUs[FR.US_UK[us]] = us; ukForms.add(FR.US_UK[us]); });
  var ABBR = /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|approx|dept|est|fig|inc|ltd|no|vol|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|a\.m|p\.m|U\.S|U\.K)\.$/i;

  function splitSentences(text) {
    var out = [], start = 0, rx = /([.!?]+["')”’]*)(\s+)|(\n+)/g, m;
    // a single line break inside a sentence (hard-wrapped text) is not a sentence end
    function wrapped(at, nl) {
      if (/\n\s*\n/.test(nl)) return false;
      var prevLine = text.slice(text.lastIndexOf("\n", at - 1) + 1, at), next = text.slice(at + nl.length, at + nl.length + 2);
      return prevLine.trim().length > 40 && /^[a-z(]/.test(next) && !/[.!?:;]["')\u201d]?\s*$/.test(prevLine);
    }
    while ((m = rx.exec(text))) {
      if (m[1]) {
        var endPunct = m.index + m[1].length;
        var before = text.slice(Math.max(start, m.index - 12), endPunct);
        if (ABBR.test(before) || /\b[A-Z]\.$/.test(before) || /\d\.$/.test(before) && /^\d/.test(text.slice(rx.lastIndex))) continue;
        push(start, endPunct); start = rx.lastIndex;
      } else { if (wrapped(m.index, m[3])) continue; push(start, m.index); start = rx.lastIndex; }
    }
    push(start, text.length);
    function push(s, e) {
      while (s < e && /\s/.test(text[s])) s++;
      while (e > s && /\s/.test(text[e - 1])) e--;
      if (e > s) out.push({ start: s, end: e });
    }
    return out;
  }

  function skipRanges(text) {
    var ranges = [], rx = /(https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.]+|`[^`\n]*`|\b[\w-]+\.(?:com|org|net|io|dev|co|uk|js|py|html|css|json|md|txt|pdf|docx)\b|\b\w*\d\w*\b)/g, m;
    while ((m = rx.exec(text))) ranges.push([m.index, m.index + m[0].length]);
    return ranges;
  }

  function keyOf(text, s) {
    return s.rule + "|" + s.text.toLowerCase() + "|" + text.slice(Math.max(0, s.start - 16), s.start).toLowerCase();
  }

  var PRIORITY = { correctness: 0, clarity: 1, delivery: 2, engagement: 3 };

  function check(text, opts) {
    opts = opts || {};
    var settings = opts.settings || {}, goals = Object.assign({ audience: "knowledgeable", formality: "neutral", domain: "general", intent: "inform" }, opts.goals || {});
    var enabled = Object.assign({ correctness: true, clarity: true, engagement: true, delivery: true }, settings.categories || {});
    var dialect = settings.dialect || "en-US";
    var userDict = new Set((opts.dictionary || []).map(function (w) { return w.toLowerCase(); }).concat(opts.dictionary || []));
    var sentences = splitSentences(text), skips = skipRanges(text);
    var starts = new Set(sentences.map(function (s) { return s.start; }));
    var ctx = {
      text: text, out: [], goals: goals, sentences: sentences, userDict: userDict, dialect: dialect, dialectName: DIALECTS[dialect],
      ukToUs: ukToUs, ukForms: ukForms,
      inSkip: function (i) { for (var k = 0; k < skips.length; k++) if (i >= skips[k][0] && i < skips[k][1]) return true; return false; },
      isSentenceStart: function (i) { if (starts.has(i)) return true; var b = text.slice(Math.max(0, i - 3), i); return /^["'(“]$/.test(b.slice(-1)) && starts.has(i - 1); }
    };
    var t0 = Date.now();
    FR.rules.list.forEach(function (r) {
      if (!enabled[r.cat]) return;
      if (opts.disabledRules && opts.disabledRules.indexOf(r.id) >= 0) return;
      try { r.fn(ctx); } catch (e) { if (typeof console !== "undefined") console.error("rule failed", r.id, e); }
    });
    // Model veto: drop single-word grammar fixes the language model finds clearly worse than the original.
    if (FR.model && FR.model.ready()) ctx.out = ctx.out.filter(function (s) {
      if (!/^(confused|agreement|a-an)$/.test(s.rule) || s.repl.length !== 1) return true;
      var r = FR.model.compare(text, s.start, s.end, s.repl[0]);
      return !r || !(r.delta < -2 && r.hitsOrig >= 2 && r.hits === 0);   // veto only with real evidence
    });
    var dismissed = new Set(opts.dismissed || []);
    var list = ctx.out.filter(function (s) {
      if (s.start < 0 || s.end > text.length || s.end < s.start) return false;
      if (s.rule !== "long-sentence" && s.rule !== "indian-usage") {
        if (ctx.inSkip(s.start) || (s.end > s.start && ctx.inSkip(s.end - 1))) return false;
      }
      if (s.repl.length && s.repl.every(function (r) { return r === s.text; })) return false;
      s.key = keyOf(text, s);
      return !dismissed.has(s.key);
    });
    // De-overlap: keep the higher-priority suggestion where spans overlap (whole-sentence infos never block others).
    var rank = function (x) { return PRIORITY[x.cat] + (x.repl.length || x.whole ? 0 : 10); };   // a card with a fix beats an info-only card on the same words
    list.sort(function (a, b) { return rank(a) - rank(b) || a.start - b.start || (b.end - b.start) - (a.end - a.start); });
    var kept = [];
    list.forEach(function (s) {
      if (!s.whole) {
        for (var i = 0; i < kept.length; i++) {
          var k = kept[i]; if (k.whole) continue;
          var overlap = s.start < k.end && k.start < s.end;
          var sameInsert = s.start === s.end && k.start === k.end && s.start === k.start;
          if (overlap || sameInsert) return;
        }
      }
      kept.push(s);
    });
    kept.sort(function (a, b) { return a.start - b.start || PRIORITY[a.cat] - PRIORITY[b.cat]; });
    kept.forEach(function (s, i) { s.id = "s" + i + "-" + s.start; });
    return { suggestions: kept, sentences: sentences, ms: Date.now() - t0 };
  }

  // Apply a suggestion to text (used by tests, the offline rewriter and "accept all").
  function apply(text, s, choice) {
    var rep = s.repl.length ? s.repl[choice || 0] : null;
    if (rep == null) return text;
    if (s.start === s.end && s.insertAfter != null) {
      // intro-comma insert: put the comma before the whitespace
      var ws = s.insertAfter.length;
      return text.slice(0, s.start - ws) + rep + text.slice(s.start - ws);
    }
    return text.slice(0, s.start) + rep + text.slice(s.end);
  }
  function applyAll(text, list, filter) {
    var todo = list.filter(function (s) { return s.repl.length && (!filter || filter(s)); }).sort(function (a, b) { return b.start - a.start; });
    todo.forEach(function (s) { text = apply(text, s, 0); });
    return text;
  }

  FR.checker = { check: check, apply: apply, applyAll: applyAll, splitSentences: splitSentences, DIALECTS: DIALECTS };
})(window.FR = window.FR || {});
