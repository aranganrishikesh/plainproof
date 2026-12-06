/* Plainproof language model: word n-grams trained on a plain-English corpus (tools/train_model.py).
   Used to (1) catch commonly confused words from context, (2) rank spelling corrections,
   (3) veto rule suggestions the model finds unlikely. Works without it, just less precisely. */
(function (FR) {
  "use strict";
  var M = null, vid, uni, bi, tri, N;
  var TOK = /[a-z]+(?:'[a-z]+)?|[0-9]+|[.!?]/g;
  var SETS = [
    "their there they're", "your you're", "its it's", "then than", "to too", "affect effect", "accept except", "lose loose", "weather whether",
    "whose who's", "quite quiet", "advice advise", "principal principle", "peace piece", "passed past", "lead led", "breath breathe", "hear here",
    "new knew", "know no", "were where we're", "by buy", "right write", "break brake", "through threw", "of off", "form from", "desert dessert",
    "stationary stationery", "compliment complement", "council counsel", "personal personnel", "later latter", "whole hole", "week weak",
    "sight site cite", "fourth forth", "aloud allowed", "are our", "an and"
  ];
  var CONF = new Map();
  SETS.forEach(function (s) { var ws = s.split(" "); ws.forEach(function (w) { CONF.set(w, ws.filter(function (x) { return x !== w; })); }); });
  var THRESH = 1.98;                                   // log10 margin needed to flag a confused word

  var NB = null, V3 = false;                                       // word-choice classifier: Map(word -> {labels, n, f: Map(key -> counts)})
  function b64(str, Type) { var bin = atob(str), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new Type(u8.buffer); }
  function load() {
    if (M !== null) return M;
    var raw = window.FR_MODEL;
    if (!raw || !raw.v) { if (raw === null) M = false; return false; }      // undefined = still loading in the background
    var words = raw.v.split("\n"); vid = new Map(); words.forEach(function (w, i) { vid.set(w, i); });
    N = raw.n; bi = new Map(); tri = new Map();
    if (raw.fmt === 4) {
      V3 = true; uni = b64(raw.u, Uint32Array);
      var POW4 = new Float64Array(256); for (var q4 = 0; q4 < 256; q4++) POW4[q4] = Math.round(Math.pow(1.07, q4));
      var unv = function (str, n) {                                   // gaps between sorted keys, LEB128 varints
        var bin = atob(str), out = new Float64Array(n), acc = 0, k = 0, val = 0, mul = 1;
        for (var i = 0; i < bin.length; i++) { var b = bin.charCodeAt(i); val += (b & 127) * mul; if (b & 128) mul *= 128; else { acc += val; out[k++] = acc; val = 0; mul = 1; } }
        return out;
      };
      var bkf = unv(raw.bk, raw.bn), BK4 = new Uint32Array(bkf.length); for (var i4 = 0; i4 < bkf.length; i4++) BK4[i4] = bkf[i4];
      var tkf = unv(raw.tk, raw.tn), TH4 = new Uint32Array(tkf.length), TL4 = new Uint16Array(tkf.length);
      for (i4 = 0; i4 < tkf.length; i4++) { var hi4 = Math.floor(tkf[i4] / 65536); TH4[i4] = hi4; TL4[i4] = tkf[i4] - hi4 * 65536; }
      var BQ4 = b64(raw.bq, Uint8Array), TQ4 = b64(raw.tq, Uint8Array);
      var fB = function (key) { var lo = 0, hi = BK4.length - 1; while (lo <= hi) { var mid = (lo + hi) >> 1, v = BK4[mid]; if (v === key) return mid; if (v < key) lo = mid + 1; else hi = mid - 1; } return -1; };
      var fT = function (h, l) { var lo = 0, hi = TH4.length - 1; while (lo <= hi) { var mid = (lo + hi) >> 1, v = TH4[mid], w = TL4[mid]; if (v === h && w === l) return mid; if (v < h || (v === h && w < l)) lo = mid + 1; else hi = mid - 1; } return -1; };
      var cB = new Map(), cT = new Map();
      var gB = function (k) { var v = cB.get(k); if (v !== undefined) return v; var i = fB(k); v = i < 0 ? 0 : POW4[BQ4[i]]; if (cB.size > 300000) cB.clear(); cB.set(k, v); return v; };
      var gT = function (k) { var v = cT.get(k); if (v !== undefined) return v; var i = fT(Math.floor(k / 65536), k % 65536); v = i < 0 ? 0 : POW4[TQ4[i]]; if (cT.size > 300000) cT.clear(); cT.set(k, v); return v; };
      bi = { size: BK4.length, get: function (k) { return gB(k) || undefined; }, has: function (k) { return gB(k) > 0; } };
      tri = { size: TH4.length, get: function (k) { return gT(k) || undefined; } };
      NB = new Map();
      Object.keys(raw.c || {}).forEach(function (set) {
        var labels = set.split(" "), e = raw.c[set], K = unv(e.k, e.m), C = b64(e.c, Uint8Array), L = labels.length;
        var f = { get: function (key) { var lo = 0, hi = K.length - 1; while (lo <= hi) { var mid = (lo + hi) >> 1, v = K[mid]; if (v === key) { var r = new Float64Array(L); for (var j = 0; j < L; j++) r[j] = POW4[C[mid * L + j]]; return r; } if (v < key) lo = mid + 1; else hi = mid - 1; } return undefined; } };
        var entry = { labels: labels, n: e.n, f: f };
        labels.forEach(function (w) { if (!NB.has(w)) NB.set(w, []); NB.get(w).push(entry); });
      });
    } else if (raw.fmt === 3) {
      V3 = true;
      uni = b64(raw.u, Uint32Array);
      var POW = new Float64Array(256); for (var q = 0; q < 256; q++) POW[q] = Math.round(Math.pow(1.07, q));
      var BK = b64(raw.bk, Uint32Array), BQ = b64(raw.bq, Uint8Array), TH = b64(raw.th, Uint32Array), TL = b64(raw.tl, Uint16Array), TQ = b64(raw.tq, Uint8Array);
      var findB = function (key) { var lo = 0, hi = BK.length - 1; while (lo <= hi) { var mid = (lo + hi) >> 1, v = BK[mid]; if (v === key) return mid; if (v < key) lo = mid + 1; else hi = mid - 1; } return -1; };
      var findT = function (h, l) { var lo = 0, hi = TH.length - 1; while (lo <= hi) { var mid = (lo + hi) >> 1, v = TH[mid], w = TL[mid]; if (v === h && w === l) return mid; if (v < h || (v === h && w < l)) lo = mid + 1; else hi = mid - 1; } return -1; };
      var cacheB = new Map(), cacheT = new Map();                          // recent lookups: typing re-checks the same pairs again and again
      var getB = function (k) { var v = cacheB.get(k); if (v !== undefined) return v; var i = findB(k); v = i < 0 ? 0 : POW[BQ[i]]; if (cacheB.size > 300000) cacheB.clear(); cacheB.set(k, v); return v; };
      var getT = function (k) { var v = cacheT.get(k); if (v !== undefined) return v; var i = findT(Math.floor(k / 65536), k % 65536); v = i < 0 ? 0 : POW[TQ[i]]; if (cacheT.size > 300000) cacheT.clear(); cacheT.set(k, v); return v; };
      bi = { size: BK.length, get: function (k) { return getB(k) || undefined; }, has: function (k) { return getB(k) > 0; } };
      tri = { size: TH.length, get: function (k) { return getT(k) || undefined; } };
      NB = new Map();
      Object.keys(raw.c || {}).forEach(function (set) {
        var labels = set.split(" "), e = raw.c[set], K = b64(e.k, Float64Array), C = b64(e.c, Uint16Array), L = labels.length;
        var f = { get: function (key) { var lo = 0, hi = K.length - 1; while (lo <= hi) { var mid = (lo + hi) >> 1, v = K[mid]; if (v === key) return C.subarray(mid * L, mid * L + L); if (v < key) lo = mid + 1; else hi = mid - 1; } return undefined; } };
        var entry = { labels: labels, n: e.n, f: f };
        labels.forEach(function (w) { if (!NB.has(w)) NB.set(w, []); NB.get(w).push(entry); });
      });
    } else if (raw.fmt === 2) {
      uni = b64(raw.u, Uint32Array);
      var b = b64(raw.b, Uint16Array); for (var i = 0; i < b.length; i += 3) bi.set(b[i] * 65536 + b[i + 1], b[i + 2]);
      var t = b64(raw.t, Uint16Array); for (i = 0; i < t.length; i += 4) tri.set((t[i] * 65536 + t[i + 1]) * 65536 + t[i + 2], t[i + 3]);
      NB = new Map();
      Object.keys(raw.c || {}).forEach(function (set) {
        var labels = set.split(" "), e = raw.c[set], f = new Map();
        Object.keys(e.f).forEach(function (k) { f.set(parseInt(k, 16), e.f[k]); });
        var entry = { labels: labels, n: e.n, f: f };
        labels.forEach(function (w) { if (!NB.has(w)) NB.set(w, []); NB.get(w).push(entry); });
      });
    } else {
      uni = raw.u.split(",").map(function (x) { return parseInt(x, 36); });
      raw.b.split(";").forEach(function (e) { var p = e.split(","); bi.set(parseInt(p[0], 36) * 65536 + parseInt(p[1], 36), parseInt(p[2], 36)); });
      if (raw.t) raw.t.split(";").forEach(function (e) { var p = e.split(","); tri.set((parseInt(p[0], 36) * 65536 + parseInt(p[1], 36)) * 65536 + parseInt(p[2], 36), parseInt(p[3], 36)); });
    }
    M = { words: words.length, tokens: N, bigrams: bi.size, trigrams: tri.size, built: raw.built, files: raw.files, classifier: NB ? NB.size : 0 };
    window.FR_MODEL = null;
    return M;
  }
  // Naive Bayes over 5 context features (word before, word after, two before, two after, both sides).
  var P40 = Math.pow(2, 40);
  function nbScores(text, start, end, w) {
    if (!NB || !NB.has(w)) return null;
    var ctx = context(text, start, end), L1 = ctx.before.length ? ctx.before[ctx.before.length - 1] : 0, L2 = ctx.before.length > 1 ? ctx.before[ctx.before.length - 2] : 0;
    var R1 = ctx.after.length ? ctx.after[0] : 0, R2 = ctx.after.length > 1 ? ctx.after[1] : 0;
    var L3 = ctx.before3.length > 2 ? ctx.before3[ctx.before3.length - 3] : 0, R3 = ctx.after3.length > 2 ? ctx.after3[2] : 0;
    var keys = [1 * P40 + L1, 2 * P40 + R1, 3 * P40 + (L2 * 65536 + L1), 4 * P40 + (R1 * 65536 + R2), 5 * P40 + (L1 * 65536 + R1)];
    if (V3) keys.push(6 * P40 + L3, 7 * P40 + R3);
    return NB.get(w).map(function (e) {
      var tot = e.n.reduce(function (a, b) { return a + b; }, 0), sc = e.labels.map(function (l, i) { return Math.log((e.n[i] + 1) / (tot + 2)); }), seen = 0;
      keys.forEach(function (k) { var c = e.f.get(k); if (!c) return; seen++; e.labels.forEach(function (l, i) { sc[i] += Math.log((c[i] + 0.5) / (e.n[i] + 1)); }); });
      return { labels: e.labels, sc: sc, seen: seen };
    });
  }
  function toks(s) { return s.toLowerCase().replace(/[‘’]/g, "'").match(TOK) || []; }
  function id(w) { return /^[0-9]+$/.test(w) ? 2 : (vid.has(w) ? vid.get(w) : 1); }
  function lp(a, b, c) {                               // log10 stupid-backoff score of c after (a, b)
    if (a != null) { var t = tri.get((a * 65536 + b) * 65536 + c); if (t) { var bc = bi.get(a * 65536 + b); if (bc) return Math.log10(t / bc); } }
    var bb = bi.get(b * 65536 + c); if (bb) return Math.log10(0.4 * bb / (uni[b] || 1));
    return Math.log10(0.16 * ((uni[c] || 0) + 0.5) / N);
  }
  // Context around [start,end): up to 2 tokens before and 2 after, stopping at sentence boundaries.
  function context(text, start, end) {
    var pre = text.slice(Math.max(0, start - 100), start), post = text.slice(end, end + 100), bound = start <= 100;
    var nl = pre.lastIndexOf("\n"); if (nl >= 0) { pre = pre.slice(nl + 1); bound = true; }
    var pt = toks(pre), k = -1; pt.forEach(function (w, i) { if (/[.!?]/.test(w)) k = i; });
    if (k >= 0) { pt = pt.slice(k + 1); bound = true; }
    var before = pt.slice(-2).map(id); if (bound && pt.length <= 2) before.unshift(0);
    var before3 = pt.slice(-3).map(id); if (bound && pt.length <= 3) before3.unshift(0);
    var nl2 = post.indexOf("\n"); if (nl2 >= 0) post = post.slice(0, nl2);
    var after = [], qt = toks(post);
    var after3 = [];
    for (var i = 0; i < qt.length && after3.length < 3; i++) { if (/[.!?]/.test(qt[i])) break; after3.push(id(qt[i])); }
    after = after3.slice(0, 2);
    return { before: before, after: after, before3: before3, after3: after3 };
  }
  function score(ctx, mid) {
    var seq = ctx.before.concat(mid, ctx.after), s = 0, hits = 0;
    for (var i = Math.max(1, ctx.before.length); i < seq.length; i++) {
      var v = lp(i > 1 ? seq[i - 2] : null, seq[i - 1], seq[i]); s += v;
      if (bi.has(seq[i - 1] * 65536 + seq[i])) hits++;
    }
    return { s: s, hits: hits };
  }
  // Positive = the replacement fits the context better than the original. null if not comparable.
  var memo = new Map();
  function compare(text, start, end, rep) {
    if (!load()) return null;
    var w0 = Math.max(0, start - 100), key = text.slice(w0, end + 100) + "\u0001" + (start - w0) + "\u0001" + (end - start) + "\u0001" + rep;
    if (memo.has(key)) return memo.get(key);
    if (memo.size > 20000) memo.clear();
    var res = compare0(text, start, end, rep); memo.set(key, res); return res;
  }
  function compare0(text, start, end, rep) {
    var a = toks(text.slice(start, end)).map(id), b = toks(rep).map(id);
    if (!a.length || a.length !== b.length) return null;
    var ctx = context(text, start, end);
    if (!ctx.before.length && !ctx.after.length) return null;
    var so = score(ctx, a), sr = score(ctx, b);
    return { delta: sr.s - so.s, hits: sr.hits, hitsOrig: so.hits, positions: b.length + ctx.after.length, tail: ctx.after.length };
  }
  // Commonly confused words judged by context.
  var W_NB = 0.35, W_LM = 0.65, AGREE = 0.3;                         // tuned on the first half of the held-out sentences
  function confusions(text, thresh) {
    var out = []; if (!load()) return out;
    var rx = /[A-Za-z]+(?:['\u2019][A-Za-z]+)?/g, m;
    while ((m = rx.exec(text))) {
      var w = m[0].toLowerCase().replace("\u2019", "'"), alts = new Set(CONF.get(w) || []);
      var nb = nbScores(text, m.index, m.index + m[0].length, w);
      if (nb) nb.forEach(function (e) { e.labels.forEach(function (l) { if (l !== w) alts.add(l); }); });
      if (w === "in" || w === "into") continue;                                   // in/into/to depend on meaning, not neighbours
      alts.delete("in"); alts.delete("into");
      if (!alts.size) continue;
      var nextWord = (text.slice(m.index + m[0].length).match(/^\s+([A-Za-z']+)/) || [])[1];
      var prevWords = text.slice(Math.max(0, m.index - 40), m.index).toLowerCase(), best = null;
      alts.forEach(function (alt) {
        if (alt.indexOf(" ") >= 0 || (nextWord && nextWord.toLowerCase() === alt)) return;
        var r0 = null;
        if (w === "off" && /\b(better|worse|worst|best|well|badly)\s*$/.test(prevWords)) return;
        if (/^(than|that|fewer|less|among|between|may|maybe|who|whom|lay|lie|everyday|every|anyway|any|into|in)$/.test(w) && /^(than|that|fewer|less|among|between|may|maybe|who|whom|lay|lie|everyday|every|anyway|any|into|in)$/.test(alt)) return;   // usage debates, not errors
        var pw0 = (prevWords.match(/([a-z']+)\s*$/) || [])[1] || "", nx0 = (nextWord || "").toLowerCase();
        if (w === "too" && alt === "to") {
          if (/^(far|much|way)$/.test(pw0)) return;
          var adjish = pair("very", nx0) + pair("so", nx0) + 2 * pair("too", nx0) + pair("more", nx0);
          if (!nx0 || adjish >= 0.25 * pair("to", nx0)) return;                 // "too" before an adjective or adverb is right
        }
        // the original forms a well-attested phrase with a neighbour: leave it ("rain of blood", "two other", "sum 41")
        var wl = w.toLowerCase(), aw = pair(wl, nx0), ab = pair(alt, nx0), pa = pair(pw0, wl), pb = pair(pw0, alt);
        var core = CONF.has(wl) && CONF.get(wl).indexOf(alt) >= 0;        // the original, well-tested pairs keep their behaviour
        if (!core && nx0 && aw >= 3 && aw >= 0.3 * ab) return;
        if (!core && pw0 && pa >= 3 && pa >= 0.3 * pb) return;
        if (w === "two" && alt === "to" && nx0 && pair("two", nx0) >= 3) return;
        var nextChars = text.slice(m.index + m[0].length, m.index + m[0].length + 30), prevChar = text[m.index - 1] || "";
        if (w !== "to" && w !== "too" && /^[,;:)!?\u2014]/.test(nextChars)) return;                  // "and, no, the lunch", "the drought there, new"
        if (prevChar === "-" || /^-[A-Za-z]/.test(nextChars)) return;                                   // "worker-hour"
        if (w === "were" && /^\s+(he|she|it|they|we|i|you)\s+(not|to)\b/i.test(nextChars)) return;    // "were he not ..."
        if (w === "know" && pw0 === "the") return;                                                   // "in the know"
        if (w === "from" && /^\s+[A-Z]/.test(nextChars)) return;                                      // "This from Reuters"
        if (w === "wear" && alt === "were" && !/^\s+(not|going|being|very|so|all|also|still|just|told|asked|given|made|done|seen|in|on|at|to|[a-z]+ing|[a-z]+ed)\b/i.test(nextChars)) return;
        if (w === "and" && alt === "an" && pw0 && !/^(is|was|be|been|of|for|with|as|have|had|has|made|take|took|saw|give|gave|get|got|need|want|like|about|from|into|in|on|at|by|such|quite|what|half|once|become|became|are|were|not|only|just|also|almost|nearly|still|even|now|then|than|without|within|during|under|over|after|before|between|through|against|toward|towards|much|very|rather|using|found|bought|wrote|sent|built|read|held|kept|ate|drank|needs|wants|makes|takes|gives|gets|sees|creates|created|offers|offered|provides|provided|requires|required|includes|included|received|receive|assembled|called|named|considered|there's|here's|it's|that's)$/.test(pw0)) return;
        if (/^\s+(<num>|[0-9])/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 3))) return;
        if (w === "of" && alt === "off" && !/^(turn|turns|turned|turning|take|takes|took|taking|taken|log|logged|kick|kicked|show|showed|showing|cut|cuts|pay|paid|put|puts|putting|call|called|calling|get|got|gets|getting|drop|dropped|back|backed|cool|cooled|finish|finished|hold|held|lay|laid|pull|pulled|round|rounded|sign|signed|start|started|switch|switched|ward|warding|write|wrote|written|shut|shake|shook|tip|tipped|top|topped|wipe|wiped|laugh|laughed|nod|nodded|doze|dozed|dust|dusted|brush|brushed|fend|fended|head|headed|kill|killed|knock|knocked|live|lived|peel|peeled|rip|ripped|scare|scared|seal|sealed|shrug|shrugged|split|tear|tore|trail|trailed|wash|washed|wear|wore|worn|set|sets|setting|went|go|goes|going|come|came|coming|run|ran|fall|fell|falls|jump|jumped|break|broke|broken|kept|keep)$/.test(pw0)) return;
        if (w === "off" && alt === "of") {
          var listed = /^(one|some|all|most|many|none|each|both|any|out|because|instead|kind|sort|lot|lots|full|part|front|top|rest|number|couple|piece|pair|series|end|middle|half|few|several|plenty|majority|member|members|first|last|either|neither|outside|inside|think|thought)$/.test(pw0);
          var po = pair(pw0, "of"), pf = pair(pw0, "off"), tail2 = (text.slice(m.index + m[0].length).match(/^\s+(?:the|a|an|his|her|their|its|my|your|our)\s+([a-z]+)/i) || [])[1];
          var phrasal = tail2 && /^(table|ground|side|coast|shore|hook|list|radar|road|street|record|court|field|screen|stage|air|floor|wall|bed|mark|track|map|grid|line|charts|limits|guard|balance|duty|course|base|island|bench|plane|bus|train|boat|ship|shelf|rack|page|top|edge|cliff|roof|leash|grid|books)$/i.test(tail2);
          var offWord = /^(far|well|better|worse|best|worst|right|just|way|miles|days|years|weeks|hours|minutes|percent|all|on|hands|hats|time|set|get|got|take|took|turn|put|cut|keep|kept|fall|fell|break|broke|pull|drop|kick|sign|log|cool|back|ward|rip|peel|wipe|brush|shake|hold|run|ran|walk|drive|fly|ride|send|call|lay|shut|switch|went|go|come|came|let|made|pay|paid|tip|top|head|knock|live|scare|seal|shrug|split|tear|trail|wash|wear|wore|finish|round|start)$/i.test(pw0);
          var strongOf = !offWord && po >= 10 && po > 12 * (pf + 1) && nx0 && pair("of", nx0) > 20 * (pair("off", nx0) + 1);
          if (phrasal || !(listed || strongOf || (po >= 50 && po > 40 * (pf + 1)))) return;
        }
        if (!/^\s+[A-Za-z]/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 4)) && /^(it's|its|they're|their|you're|your|who's|whose)$/.test(w)) return;   // quote or punctuation follows
        var modal = /^(to|will|would|can|could|should|must|might|may|did|didn't|don't|doesn't|never|you|we|i|they|he|she)$/;
        if ((w === "buy" || w === "expect" || w === "accept" || w === "lose" || w === "advise" || w === "affect" || w === "breathe" || w === "choose" || w === "write" || w === "hear" || w === "know") && modal.test(pw0)) return;
        if (w === "were" && alt === "where" && !/^(i|we|you|they|he|she|it|the|a|an|there|this|that|my|your|our|his|her|people|is|are|was|can|do|did|does|no|everyone|nobody)$/.test(nx0) && (/(ed|ing|ly)$/.test(nx0) || pair("were", nx0) >= 3)) return;
        var FUNC = /^(is|are|was|were|will|would|has|have|had|can|could|may|might|must|should|seems|seem|appears|and|or|but|of|in|on|at|to|for|with|from|by|as|be|been|being|going|not|no|so|too|again|now|then|here|today|tomorrow|yesterday|before|after|until|when|if)$/;
        if (w === "their" && alt === "there" && nx0 && !FUNC.test(nx0) && pair("the", nx0) >= 20 && (pair("their", nx0) >= 1 || pair("there", nx0) < 5 * pair("their", nx0) + 10)) return;     // "their teeth": a noun follows
        if (/^(they're|you're|it's|who's)$/.test(w) && nx0 && (pair("are", nx0) + pair("is", nx0) >= 3 * (pair(alt, nx0) + 1) && pair(pw0, alt) <= pair(pw0, w) + 2 || /(ed|en|ing|ly)$/.test(nx0) || /-/.test(text.slice(m.index + m[0].length + 1, m.index + m[0].length + 1 + nx0.length + 1)))) return;
        var nxl = (nextWord || "").toLowerCase(), after1 = text.slice(m.index + m[0].length, m.index + m[0].length + 2);
        if (w === "and" && alt === "an" && nxl && !/^[aeiou]/.test(nxl) && !/^(hour|honest|honor|honour|heir|herb)/.test(nxl)) return;
        if (w === "an" && alt === "and" && nxl && /^[aeiou]/.test(nxl) && ((pair("an", nxl) > 0 && !/^(is|are|was|were|am|has|have|had|will|would|can|could|should|may|might|must|do|does|did|i|it|its|in|on|at|of|as|or|if|also|even|all|us|out|up|off|other|others|over|under|after)$/.test(nxl)) || /^(a|the|an|in|on|at|of|for|with|as|into|from|by|is|was|are|were|be|been|become|becomes|became|called|named|such)$/.test(pw0))) return;
        if (w === "then" && alt === "than" && !/\b(more|less|rather|other|[a-z]{3,}er)\b(\s+[a-z']+){0,3}\s*$/.test(prevWords)) return;
        if ((w === "it's" || w === "its") && /^\s+[0-9]/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 3))) return;
        if (w === "than" && alt === "then" && /\b(more|less|rather|other|fewer|[a-z]{3,}er)\b(\s+[a-z']+){0,2}\s*$/.test(prevWords)) return;
        if (w === "hear" && /\b(i|we|you|they|he|she|can|could|to|will|would|did|didn't|don't|cannot|can't)\s*$/.test(prevWords)) return;
        if (w === "right" && /^\s+((the|a|all|its|their|what)\s+){1,2}(wrong|wrongs|ship|balance)/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 30))) return;
        if ((w === "too" || w === "to") && /^[),;:\u2014-]/.test(after1)) return;
        var pw = (prevWords.match(/([a-z']+)\s*$/) || [])[1];
        if (w === "off" && pw && pair(pw, "off") >= 5 && !(alt === "of" && pair(pw, "of") >= 25 * pair(pw, "off"))) return;                               // phrasal verb: "warding off"
        if (w === "we're" && alt === "were" && !/^(they|you|there|who|which|that|these|those|people|it|he|she)$/.test(pw || "")) return;
        if (w === "off" && /\b(pull|pulls|pulled|pulling|take|took|taken|taking|cut|cuts|cutting|turn|turned|turning|get|got|getting|put|putting|knock|knocked|wipe|wiped|shake|shook|kick|kicked|tear|tore|torn|break|broke|fall|fell|drop|dropped|peel|peeled|rip|ripped|brush|brushed|keep|kept|lift|lifted|scrape|scraped)\b(\s+\w+){0,3}\s*$/.test(prevWords)) return;
        var r = compare(text, m.index, m.index + m[0].length, alt);
        if (!r) return;
        var nbd = 0, seen = 0;
        if (nb) nb.forEach(function (e) { var a = e.labels.indexOf(alt), o = e.labels.indexOf(w); if (a >= 0 && o >= 0) { nbd = (e.sc[a] - e.sc[o]) / Math.LN10; seen = e.seen; } });
        var score = W_LM * r.delta + W_NB * nbd;
        if (!r.tail && (w === "too" || w === "to") && nbd < 2) return;
        if (r.hits >= Math.min(2, r.positions) && (r.hits > r.hitsOrig || seen >= 3) && (!best || score > best.delta)) best = { alt: alt, delta: score, lm: r.delta, nb: nbd };
      });
      if (best && best.delta > (thresh || THRESH) && best.lm > AGREE && best.nb > AGREE) out.push({ start: m.index, end: m.index + m[0].length, word: m[0], alt: best.alt, delta: best.delta });
    }
    return out;
  }
  // Re-rank spelling candidates using the words around them.
  var RK_POS = 1.0, RK_LM = 0.8, RK_CL = 4;
  function rank(text, start, end, cands, pin) {
    if (!load() || cands.length < 2) return cands;
    return cands.map(function (c, i) {
      var r = compare(text, start, end, c);
      var oov = c.indexOf(" ") < 0 && !vid.has(c.toLowerCase());
      return { c: c, s: (oov ? -2.5 : 0) + (i === 0 && pin ? 99 : 0) - i * RK_POS + (r && (r.hits || r.hitsOrig) ? Math.max(-RK_CL, Math.min(RK_CL, r.delta)) * RK_LM : 0) };
    }).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.c; });
  }
  function pair(a, b) { if (!load()) return 0; var i = vid.get(a), j = vid.get(b); return i == null || j == null ? 0 : bi.get(i * 65536 + j) || 0; }
  function sentenceScore(sentence) {
    if (!load()) return null;
    var t = toks(sentence).filter(function (x) { return !/[.!?]/.test(x); }); if (t.length < 2) return null;
    var ids = [0].concat(t.map(id)), sum = 0, unk = 0;
    var seen = 0, pairs = 0;
    for (var i = 1; i < ids.length; i++) {
      sum += lp(i > 1 ? ids[i - 2] : null, ids[i - 1], ids[i]); if (ids[i] === 1) unk++;
      if (i > 1 && ids[i] > 2 && ids[i - 1] > 2) { pairs++; if (bi.has(ids[i - 1] * 65536 + ids[i])) seen++; }
    }
    return { avg: sum / (ids.length - 1), words: t.length, unknown: unk / t.length, seen: pairs ? seen / pairs : 1 };
  }
  function freq(w) { if (!load()) return 0; var i = vid.get(w); return i == null ? 0 : uni[i]; }
  FR.model = { sentenceScore: sentenceScore, freq: freq, nbScores: nbScores, setWeights: function (a, b, t, g) { W_NB = a; W_LM = b; if (t) THRESH = t; if (g != null) AGREE = g; }, pair: pair, load: load, ready: function () { return !!load(); }, compare: compare, confusions: confusions, rank: rank, setRank: function (p, l, c) { RK_POS = p; RK_LM = l; RK_CL = c; }, info: function () { return load() || null; }, THRESH: THRESH };
})(window.FR = window.FR || {});
