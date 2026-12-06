/* Plainproof stats: counts, times, readability, vocabulary, overall score. */
(function (FR) {
  "use strict";
  function syllables(word) {
    var w = word.toLowerCase().replace(/[^a-z]/g, "");
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
    var m = w.match(/[aeiouy]{1,2}/g);
    return Math.max(1, m ? m.length : 1);
  }
  function fmtTime(sec) {
    sec = Math.round(sec);
    if (sec < 60) return sec + " sec";
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + " min" + (s ? " " + s + " sec" : "");
  }
  // Issue weight by type: how much each open suggestion costs (published writing calibrates the scale).
  var W = { correctness: 1, clarity: 0.45, engagement: 0.2, delivery: 0.35 };
  var RW = { "long-sentence": 0.35, passive: 0.25, filler: 0.3, "simpler-word": 0.3, "sentence-starts": 0.2, hedging: 0.3, formality: 0.35, inclusive: 0.4, "intro-comma": 0.6, "which-comma": 0.5, spacing: 0.6 };
  function density(text, sug, nW) {
    nW = nW || (text.match(/\b[A-Za-z0-9][\w'\u2019-]*\b/g) || []).length;
    var d = { overall: 0, correctness: 0, clarity: 0, engagement: 0, delivery: 0 };
    sug.forEach(function (s) { var w = RW[s.rule] != null ? RW[s.rule] : W[s.cat]; d[s.cat] += w; d.overall += w; });
    Object.keys(d).forEach(function (k) { d[k] = nW ? d[k] / nW * 100 : 0; });
    return d;
  }
  // Score: 100 with no open issues; published writing's median issue level maps to ~92; twice that to ~84; four times to ~70.
  function scale(cat) { var c = window.FR_CALIB; if (!c || !c[cat]) return { overall: 1.2, correctness: 0.25, clarity: 0.6, engagement: 0.15, delivery: 0.15 }[cat]; return Math.max(c[cat][50], (c[cat][75] || 0) / 2, { overall: 0.6, correctness: 0.25, clarity: 0.4, engagement: 0.15, delivery: 0.15 }[cat]); }
  function scoreFrom(d, cat) { if (d <= 0) return 100; return Math.max(1, Math.min(99, Math.round(100 * Math.exp(-0.09 * d / scale(cat))))); }
  function percentile(d, cat) {                         // share of published passages with MORE issues than this text
    var c = window.FR_CALIB; if (!c || !c[cat]) return null;
    var q = c[cat], below = 0; for (var i = 0; i <= 100; i++) if (q[i] > d) below++; return Math.round(below / 101 * 100);
  }
  function compute(text, suggestions) {
    var words = text.match(/\b[A-Za-z0-9][\w'’-]*\b/g) || [];
    var sentences = FR.checker.splitSentences(text).filter(function (s) { return /\w/.test(text.slice(s.start, s.end)); });
    var nW = words.length, nS = Math.max(1, sentences.length);
    var syl = 0, letters = 0, freq = {};
    words.forEach(function (w) { syl += syllables(w); letters += w.replace(/[^A-Za-z]/g, "").length; var l = w.toLowerCase(); freq[l] = (freq[l] || 0) + 1; });
    var distinct = Object.keys(freq);
    var rare = distinct.filter(function (w) { return /^[a-z]/.test(w) && !FR.COMMON.has(w) && w.length > 3; }).length;
    var flesch = nW ? 206.835 - 1.015 * (nW / nS) - 84.6 * (syl / nW) : 0;
    flesch = Math.max(0, Math.min(100, Math.round(flesch)));
    var counts = { correctness: 0, clarity: 0, engagement: 0, delivery: 0 };
    (suggestions || []).forEach(function (s) { counts[s.cat]++; });
    var score = null, sub = {}, better = null, dn = density(text, suggestions || [], nW);
    if (nW >= 30) {
      score = scoreFrom(dn.overall, "overall"); better = percentile(dn.overall, "overall");
      ["correctness", "clarity", "engagement", "delivery"].forEach(function (c) { sub[c] = scoreFrom(dn[c], c); });
    }
    return {
      characters: text.length, words: nW, sentences: sentences.length, paragraphs: (text.split(/\n\s*\n|\n/).filter(function (p) { return p.trim(); })).length,
      readingTime: fmtTime(nW / 238 * 60), speakingTime: fmtTime(nW / 183 * 60),
      wordLength: nW ? +(letters / nW).toFixed(1) : 0, sentenceLength: +(nW / nS).toFixed(1),
      readability: flesch, readabilityLabel: flesch >= 70 ? "Easy to read" : flesch >= 50 ? "Fairly readable" : flesch >= 30 ? "Takes some effort" : "Hard to read",
      uniqueWords: nW ? Math.round(distinct.length / nW * 100) : 0, rareWords: distinct.length ? Math.round(rare / distinct.length * 100) : 0,
      counts: counts, total: (suggestions || []).length, score: score, sub: sub, better: better, density: dn
    };
  }
  FR.stats = { density: density, scoreFrom: scoreFrom, percentile: percentile, compute: compute, syllables: syllables, fmtTime: fmtTime };
})(window.FR = window.FR || {});
