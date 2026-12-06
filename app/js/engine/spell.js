/* Plainproof speller: dictionary lookup + fast ranked corrections. */
(function (FR) {
  var words = null, lower = null, byLen = null, masks = null;
  var ALPHA = "abcdefghijklmnopqrstuvwxyz'";
  var KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
  var near = {};
  KEYS.forEach(function (row, r) {
    row.split("").forEach(function (ch, c) {
      var n = [];
      [-1, 0, 1].forEach(function (dr) {
        var rr = KEYS[r + dr]; if (!rr) return;
        [-1, 0, 1].forEach(function (dc) { var k = rr[c + dc]; if (k && k !== ch) n.push(k); });
      });
      near[ch] = n.join("");
    });
  });

  function maskOf(w) {
    var mk = 0;
    for (var i = 0; i < w.length; i++) {
      var c = w.charCodeAt(i);
      if (c >= 97 && c <= 122) mk |= 1 << (c - 97);
      else if (c >= 65 && c <= 90) mk |= 1 << (c - 65);
      else if (c === 39) mk |= 1 << 26;
      else mk |= 1 << 27;
    }
    return mk;
  }

  function popLe2(x) {
    if (x === 0) return true;
    x &= x - 1;
    if (x === 0) return true;
    return (x & (x - 1)) === 0;
  }

  function load() {
    if (words) return;
    words = new Set(); lower = new Set(); byLen = []; masks = [];
    var list = (window.FR_WORDS || "").split("\n");
    var buckets = Object.create(null);
    for (var i = 0; i < list.length; i++) {
      var w = list[i]; if (!w) continue;
      words.add(w);
      var lw = w.toLowerCase();
      if (!lower.has(lw)) {
        lower.add(lw);
        var len = lw.length;
        if (!buckets[len]) buckets[len] = [];
        buckets[len].push(lw);
      }
    }
    for (var lenKey in buckets) {
      var arr = buckets[lenKey], mk = new Uint32Array(arr.length);
      for (var j = 0; j < arr.length; j++) mk[j] = maskOf(arr[j]);
      byLen[+lenKey] = arr;
      masks[+lenKey] = mk;
    }
  }

  function normalize(w) { return w.replace(/[‘’ʼ]/g, "'"); }

  // Is the word acceptable as written?
  function known(raw, userDict) {
    load();
    var w = normalize(raw);
    if (userDict && (userDict.has(w) || userDict.has(w.toLowerCase()))) return true;
    if (words.has(w)) return true;
    if (FR.IE_WORDS && FR.IE_WORDS.has(w.toLowerCase())) return true;
    var lw = w.toLowerCase();
    if (words.has(lw)) return true;                                   // Sentence-initial capital
    if (w === w.toUpperCase() && lower.has(lw)) return true;          // SHOUTING
    // possessive of a known word or name
    if (/'s$/i.test(w) && known(w.slice(0, -2), userDict)) return true;
    if (/s'$/i.test(w) && known(w.slice(0, -1), userDict)) return true;
    // hyphenated compounds: every part known
    if (w.indexOf("-") > 0) return w.split("-").every(function (p) { return p && known(p, userDict); });
    return false;
  }

  function edits1(w) {
    var out = [], i, c;
    for (i = 0; i <= w.length; i++) {
      var a = w.slice(0, i), b = w.slice(i);
      if (b) out.push(a + b.slice(1));                                   // delete
      if (b.length > 1) out.push(a + b[1] + b[0] + b.slice(2));          // transpose
      for (c = 0; c < ALPHA.length; c++) {
        if (b) out.push(a + ALPHA[c] + b.slice(1));                      // replace
        out.push(a + ALPHA[c] + b);                                      // insert
      }
    }
    return out;
  }

  // Damerau-Levenshtein (optimal string alignment) with cheaper keyboard-neighbour substitutions.
  var dlBuf = new Float64Array(64 * 64);
  function distance(a, b) {
    var m = a.length, n = b.length, W = n + 1, i, j;
    if ((m + 1) * W > dlBuf.length) dlBuf = new Float64Array((m + 2) * (n + 2));
    for (i = 0; i <= m; i++) dlBuf[i * W] = i;
    for (j = 0; j <= n; j++) dlBuf[j] = j;
    for (i = 1; i <= m; i++) {
      var ai = a[i - 1], nbi = near[ai] || "";
      for (j = 1; j <= n; j++) {
        var bj = b[j - 1];
        var sub = ai === bj ? 0 : (nbi.indexOf(bj) >= 0 ? 0.7 : 1);
        var v = dlBuf[(i - 1) * W + j] + 1;
        var v2 = dlBuf[i * W + (j - 1)] + 1; if (v2 < v) v = v2;
        var v3 = dlBuf[(i - 1) * W + (j - 1)] + sub; if (v3 < v) v = v3;
        if (i > 1 && j > 1 && ai === b[j - 2] && a[i - 2] === bj) {
          var v4 = dlBuf[(i - 2) * W + (j - 2)] + 0.6;
          if (v4 < v) v = v4;
        }
        dlBuf[i * W + j] = v;
      }
    }
    return dlBuf[m * W + n];
  }

  // Exact unweighted OSA distance <= 2 check with zero allocations and early exit.
  var uBuf = new Uint8Array(32 * 32);
  function within2(a, b) {
    var m = a.length, n = b.length, W = n + 1, i, j;
    for (i = 0; i <= m; i++) uBuf[i * W] = i;
    for (j = 0; j <= n; j++) uBuf[j] = j;
    for (i = 1; i <= m; i++) {
      var ai = a.charCodeAt(i - 1), ai2 = i > 1 ? a.charCodeAt(i - 2) : 0, rowMin = 99;
      for (j = 1; j <= n; j++) {
        var bj = b.charCodeAt(j - 1);
        var v = uBuf[(i - 1) * W + j] + 1;
        var v2 = uBuf[i * W + (j - 1)] + 1; if (v2 < v) v = v2;
        var v3 = uBuf[(i - 1) * W + (j - 1)] + (ai === bj ? 0 : 1); if (v3 < v) v = v3;
        if (i > 1 && j > 1 && ai === b.charCodeAt(j - 2) && ai2 === bj) {
          var v4 = uBuf[(i - 2) * W + (j - 2)] + 1;
          if (v4 < v) v = v4;
        }
        uBuf[i * W + j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > 2) return false;
    }
    return uBuf[m * W + n] <= 2;
  }

  function sameShape(original, cand) {
    if (cand.indexOf(" ") < 0 && !words.has(cand) && words.has(cand[0].toUpperCase() + cand.slice(1))) return cand[0].toUpperCase() + cand.slice(1);   // proper nouns: Wednesday
    if (original === original.toUpperCase() && original.length > 1) return cand.toUpperCase();
    if (original[0] === original[0].toUpperCase()) return cand[0].toUpperCase() + cand.slice(1);
    return cand;
  }

  var FREQ_W = 0.5, NAMEY = new Set("tom ken jim tony ann kate bob mike dan sam ben ted jill meg pete jon ron ed ali liz".split(" "));
  var cache = new Map();
  function suggest(raw, max) {
    load(); max = max || 3;
    var w = normalize(raw), lw = w.toLowerCase();
    if (cache.has(lw)) return cache.get(lw).map(function (c) { return sameShape(w, c); }).slice(0, max);
    var cands = new Map();
    function consider(c, base) {
      if (cands.has(c)) return;
      var ok = lower.has(c) && (words.has(c) || words.has(c[0].toUpperCase() + c.slice(1)));
      if (!ok) return;
      var score = base + distance(lw, c), f = 0;
      if (FR.model && FR.model.ready()) { f = FR.model.freq(c); if (NAMEY.has(c)) f *= 0.02; score -= FREQ_W * Math.log10(1 + f); if (!f) score += 0.6; }
      else if (FR.COMMON.has(c)) score -= 0.9;
      if (c[0] !== lw[0]) score += 0.35;
      score += Math.abs(c.length - lw.length) * 0.1;
      if (!words.has(c)) score += (f >= 200 ? 0.05 : 0.4);               // only exists capitalised (a name)
      cands.set(c, score);
    }
    if (FR.MISSPELLINGS[lw]) cands.set(FR.MISSPELLINGS[lw], -5);
    var e1 = edits1(lw);
    for (var ei = 0; ei < e1.length; ei++) consider(e1[ei], 0);
    // split run-together words: "alot" -> "a lot", "infront" -> "in front"
    for (var i = 1; i < lw.length; i++) {
      var p = lw.slice(0, i), q = lw.slice(i);
      if ((p.length > 1 || p === "a" || p === "i") && q.length > 1 && lower.has(p) && lower.has(q) && FR.COMMON.has(p) && FR.COMMON.has(q))
        if (!cands.has(p + " " + q)) cands.set(p + " " + q, 0.9);
    }
    if (cands.size < 3 && lw.length > 3 && lw.length < 16) {
      var lm = maskOf(lw), L = lw.length;
      for (var dl = Math.max(2, L - 2); dl <= L + 2; dl++) {
        var bucket = byLen[dl], mArr = masks[dl];
        if (!bucket) continue;
        for (var k = 0; k < mArr.length; k++) {
          var m = mArr[k];
          if (popLe2(lm & ~m) && popLe2(m & ~lm)) {
            var cand = bucket[k];
            if (!cands.has(cand) && within2(lw, cand)) consider(cand, 0.5);
          }
        }
      }
    }
    var ranked = Array.from(cands.entries()).sort(function (a, b) { return a[1] - b[1]; }).map(function (e) { return e[0]; }).slice(0, 5);
    if (cache.size > 10000) cache.clear();
    cache.set(lw, ranked);
    return ranked.map(function (c) { return sameShape(w, c); }).slice(0, max);
  }

  FR.spell = { setFreqWeight: function (x) { FREQ_W = x; cache.clear(); }, known: known, suggest: suggest, load: load, size: function () { load(); return words.size; }, isCommon: function (w) { return FR.COMMON.has(w.toLowerCase()); } };
})(window.FR = window.FR || {});
