/* Plainproof gibberish detector: letter-pattern model (data/charmodel.js) + sentence plausibility from the language model. */
(function (FR) {
  "use strict";
  var A = null, P = null, S = 0, ix = {};
  function load() {
    if (P) return true; var c = window.FR_CHARS; if (!c) return false;
    A = c.a; S = A.length; for (var i = 0; i < S; i++) ix[A[i]] = i;
    var bin = atob(c.p); P = new Uint8Array(bin.length); for (i = 0; i < bin.length; i++) P[i] = bin.charCodeAt(i);
    return true;
  }
  // Average surprise per letter in bits: real English words ~2.5-3.5, keyboard mashing much higher.
  function wordBits(w) {
    if (!load()) return 0; w = w.toLowerCase().replace(/[^a-z']/g, ""); if (w.length < 2) return 0;
    var s = "^^" + w + "$", bits = 0;
    for (var k = 2; k < s.length; k++) bits += P[(ix[s[k - 2]] * S + ix[s[k - 1]]) * S + ix[s[k]]] / 8;
    return bits / (s.length - 2);
  }
  function isGibberishWord(w) {
    if (w.length < 4) return false;
    if (/(.)\1\1/.test(w.toLowerCase()) && !/^(.)\1+$/.test(w)) return wordBits(w) > T_WORD - 0.6;   // "jjjk", repeated keys
    if (!/[aeiouy]/i.test(w) && w.length >= 4) return true;                                          // no vowels at all
    return wordBits(w) > T_WORD;
  }
  var T_WORD = 5.2, T_SENT = -4.1;
  FR.gibberish = { wordBits: wordBits, isGibberishWord: isGibberishWord, set: function (tw, ts) { if (tw) T_WORD = tw; if (ts) T_SENT = ts; }, sentT: function () { return T_SENT; }, ready: load };
})(window.FR = window.FR || {});
