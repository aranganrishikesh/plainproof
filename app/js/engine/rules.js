/* Plainproof rule engine: grammar, clarity, engagement and delivery checks. Original rules. */
(function (FR) {
  "use strict";
  var R = [];                       // registered rules
  function rule(id, cat, fn) { R.push({ id: id, cat: cat, fn: fn }); }

  // ---------- helpers ----------
  function sug(ctx, id, cat, start, end, repl, title, msg, extra) {
    var s = { rule: id, cat: cat, start: start, end: end, text: ctx.text.slice(start, end),
      repl: repl == null ? [] : (Array.isArray(repl) ? repl : [repl]), title: title, msg: msg };
    if (extra) for (var k in extra) s[k] = extra[k];
    ctx.out.push(s);
  }
  function matchCase(src, rep) {
    if (!rep) return rep;
    if (src.length > 1 && src === src.toUpperCase() && /[A-Z]/.test(src)) return rep.toUpperCase();
    if (/^[A-Z]/.test(src)) return rep[0].toUpperCase() + rep.slice(1);
    return rep;
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  // Build a case-insensitive whole-phrase regex from a phrase map.
  function phraseRx(map) {
    var keys = Object.keys(map).sort(function (a, b) { return b.length - a.length; }).map(esc);
    return new RegExp("\\b(" + keys.join("|") + ")\\b", "gi");
  }
  function each(rx, text, fn) { rx.lastIndex = 0; var m; while ((m = rx.exec(text))) { fn(m); if (m[0] === "") rx.lastIndex++; } }
  // Delete a phrase and tidy the surrounding space / capitalisation.
  function deletion(ctx, start, end) {
    var t = ctx.text, s = start, e = end;
    if (t.slice(s - 2, s) === ", " && t[e] === ",") { s -= 2; e += 1; }              // ", in my opinion," -> ""
    else if (t[e] === "," && t[e + 1] === " ") e += 2;                               // "Basically, it" -> "it"
    else if (t[e] === " ") e++;
    else if (t[s - 1] === " ") s--;
    var atStart = s === 0 || /[.!?]["')\u201d]?\s*$/.test(t.slice(Math.max(0, s - 3), s)) || t[s - 1] === "\n";
    var next = t.slice(e).match(/^[a-z][\w']*/);
    if (atStart && next) return { start: s, end: e + next[0].length, repl: next[0][0].toUpperCase() + next[0].slice(1) };
    return { start: s, end: e, repl: "" };
  }

  // ---------- CORRECTNESS ----------
  rule("spelling", "correctness", function (ctx) {
    var rx = /[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'\u2019]*(?:-[A-Za-z\u00C0-\u024F'\u2019]+)*/g;
    each(rx, ctx.text, function (m) {
      var w = m[0].replace(/['’-]+$/, ""), start = m.index, end = start + w.length;
      if (w.length < 2 || ctx.inSkip(start)) return;
      if (/[A-Z]/.test(w.slice(1)) && w !== w.toUpperCase()) return;         // camelCase / McNames
      if (w === w.toUpperCase() && w.length <= 5) return;                      // acronyms
      var prev = ctx.text[start - 1], nextc = ctx.text[end];
      if (prev === "@" || prev === "#" || prev === "/" || prev === "_" || nextc === "_" || /\d/.test(prev || "")) return;
      var lw = w.toLowerCase().replace(/’/g, "'");
      var possM = lw.match(/^(.{3,})('s)$/), lwc = possM ? possM[1] : lw, possS = possM ? w.slice(-2) : "", wc = possM ? w.slice(0, -2) : w;
      // dialect handling
      var capMidD = /^[A-Z]/.test(w) && !ctx.isSentenceStart(start);
      if (ctx.dialect !== "en-US" && !capMidD) {
        if (ctx.ukForms.has(lw) || ctx.ukForms.has(lwc)) return;
        if (FR.US_UK[lwc] && !FR.US_UK_SKIP_IN_UK.has(lwc)) {
          sug(ctx, "dialect", "correctness", start, end, matchCase(wc, FR.US_UK[lwc]) + possS, "Spelling for your dialect", "This is the American spelling. You chose " + ctx.dialectName + ".");
          return;
        }
        var ize = ctx.dialect === "en-IN" ? null : lw.match(/^(.{3,})iz(e|es|ed|ing|ation|ations|er|ers)$/);
        if (ize && !FR.IZE_EXCEPTIONS.has(lw) && FR.spell.known(w)) {
          sug(ctx, "dialect", "correctness", start, end, matchCase(w, ize[1] + "is" + ize[2]), "Spelling for your dialect", "In " + ctx.dialectName + " this is usually spelled with -ise.");
          return;
        }
      } else if (ctx.ukToUs[lwc] && !capMidD && !/^(cancell(ed|ing)|dialogue|dialogues|catalogue|catalogues|analogue|judgement|ageing|fulfil)$/.test(lwc)) {
        sug(ctx, "dialect", "correctness", start, end, matchCase(wc, ctx.ukToUs[lwc]) + possS, "Spelling for your dialect", "This is the British spelling. You chose American English.");
        return;
      }
      if (FR.spell.known(w, ctx.userDict)) return;
      var gibCand = FR.gibberish && !(/^[A-Z]/.test(w) && !ctx.isSentenceStart(start)) && FR.gibberish.isGibberishWord(w) && !FR.MISSPELLINGS[lw];
      if (gibCand && FR.spell.suggest(w, 1).length && FR.gibberish.wordBits(w) < 7) gibCand = false;      // a real word is within easy reach: treat as a typo
      if (gibCand) {
        var near = FR.spell.suggest(w, 3);
        sug(ctx, "gibberish", "correctness", start, end, near.length && near[0].length > 2 ? near : [], "Check this word", "This doesn\u2019t look like a real word. It may be a slip on the keyboard.", { dictionaryWord: w });
        return;
      }
      var capital = /^[A-Z]/.test(w) && w !== w.toUpperCase(), capMid = capital && !ctx.isSentenceStart(start);
      if (capMid && !FR.MISSPELLINGS[lw]) return;                                 // probably a name or brand
      var list = FR.spell.suggest(w, 5);
      if (FR.model && FR.model.ready()) list = FR.model.rank(ctx.text, start, end, list, !!FR.MISSPELLINGS[lw]);
      list = list.slice(0, 3);
      if (capital && !FR.MISSPELLINGS[lw] && !(list.length && FR.COMMON.has(list[0].toLowerCase()))) return;  // a name at sentence start
      sug(ctx, "spelling", "correctness", start, end, list, "Correct your spelling", list.length ? "This word isn't in the dictionary. Did you mean one of these?" : "This word isn't in the dictionary.", { dictionaryWord: w });
    });
  });

  rule("repeated-word", "correctness", function (ctx) {
    each(/\b([A-Za-z']+)(\s+)\1\b/gi, ctx.text, function (m) {
      var w = m[1].toLowerCase();
      if (w === "is" && /\b(what|whatever|all|thing|problem|point|truth|fact|issue|question|reason)\b[^.!?]{0,25}$/i.test(ctx.text.slice(Math.max(0, m.index - 40), m.index))) return;
      if (w === "that" || w === "had" || w === "do" || w === "bye" || w === "no" || w === "very" || w === "so") return;
      if (m[2].indexOf("\n") >= 0 || m[1] !== m[0].slice(m[0].length - m[1].length) || /^[A-Z]/.test(m[0].slice(m[0].length - m[1].length))) return;
      sug(ctx, "repeated-word", "correctness", m.index + m[1].length, m.index + m[0].length, "", "Remove the repeated word", "“" + m[1] + "” appears twice in a row.");
    });
  });

  var AN_EXCEPT = /^(hour|honest|honor|honour|heir|herb(?!al)|mba|mri|fbi|faq|fyi|html|http|hr\b|sql|x-?ray|nda|llc|mp3|rsvp|seo|sms|8|11|18)/i;
  var A_EXCEPT = /^(uni(?!nformed|nterest|mport|ntend|nvit|nspir|nsur|njur|nhabit|ntellig|magin|dentif|mpress|mpair|nitial)|use|usu|usa|user|util|euro|eu\b|ewe|one\b|once|uk\b|us\b|ufo|url|unanim|ubiq|ukrain|uran|uter|utop)/i;
  rule("a-an", "correctness", function (ctx) {
    each(/\b(a|an)(\s+)([A-Za-z0-9][\w-]*)/gi, ctx.text, function (m) {
      var art = m[1], next = m[3], vowelSound;
      if (/[&.\w]/.test(ctx.text[m.index - 1] || "") || /^(is|was|and|or|of|to|in)$/i.test(next)) return;
      if (/^[A-Z]{2,5}$/.test(next) && !AN_EXCEPT.test(next) && !A_EXCEPT.test(next) && !FR.spell.known(next.toLowerCase())) return;   // initialisms: "a NYT op-ed" vs "an NYT op-ed" both seen
      if (/^[A-Z]{3,}$/.test(next) && FR.spell.known(next.toLowerCase())) next = next.toLowerCase();
      if (/^[aeiou]/i.test(next)) vowelSound = !A_EXCEPT.test(next);
      else vowelSound = AN_EXCEPT.test(next) || (/^[A-Z]{2,}/.test(next) && /^[AEFHILMNORSX]/.test(next));
      if (/^\d/.test(next)) return;
      var want = vowelSound ? "an" : "a";
      if (art.toLowerCase() !== want) sug(ctx, "a-an", "correctness", m.index, m.index + art.length, matchCase(art, want), "Fix the article", "Use “" + want + "” before a word that starts with a " + (vowelSound ? "vowel" : "consonant") + " sound.");
    });
  });

  rule("lowercase-i", "correctness", function (ctx) {
    each(/(^|[\s"(])(i)(?=(?:['’'](?:m|ve|d|ll))?\b)(?![-.]\w)/g, ctx.text, function (m) {
      var at = m.index + m[1].length;
      sug(ctx, "lowercase-i", "correctness", at, at + 1, "I", "Capitalize “I”", "The pronoun “I” is always capitalized.");
    });
  });

  rule("sentence-capital", "correctness", function (ctx) {
    ctx.sentences.forEach(function (s) {
      var m = ctx.text.slice(s.start, s.end).match(/^["'(“]?([a-z])/);
      if (!m) return;
      var at = s.start + m[0].length - 1, word = ctx.text.slice(at).match(/^[a-z][\w'-]*/)[0];
      if (ctx.inSkip(at) || /^(e\.g|i\.e|etc|vs|iphone|ipad|ebay|http)/i.test(word)) return;
      if (s.start > 0 && !/[.!?]["')”]?\s+$|\n\s*$/.test(ctx.text.slice(Math.max(0, s.start - 4), s.start))) return;
      if (word === "i" || /^i'/.test(word)) return;
      var pre = ctx.text.slice(Math.max(0, s.start - 6), s.start);
      if (/(\.\s?\.\s?\.|\u2026|[!?]["'\u201d]|\bcf\.|\(|[!?]\s*["'\u201d])\s*$/.test(pre) || ctx.text[at - 1] === "(" || ctx.text[at - 1] === "\"") return;
      sug(ctx, "sentence-capital", "correctness", at, at + word.length, word[0].toUpperCase() + word.slice(1), "Capitalize the first word", "Sentences start with a capital letter.");
    });
  });

  rule("spacing", "correctness", function (ctx) {
    each(/[^\S\n]{2,}(?=\S)/g, ctx.text, function (m) {
      if (m.index === 0 || ctx.text[m.index - 1] === "\n") return;            // indentation
      sug(ctx, "spacing", "correctness", m.index, m.index + m[0].length, " ", "Remove extra space", "There are extra spaces here.");
    });
    each(/(\w)[^\S\n]+([,;!?]|\.(?=\s|$))/g, ctx.text, function (m) {
      if ((m[2] === "." && /^\s?\./.test(ctx.text.slice(m.index + m[0].length, m.index + m[0].length + 2))) || /\.\s$/.test(ctx.text.slice(m.index - 1, m.index + 2))) return;
      var s = m.index + 1, e = m.index + m[0].length - 1;
      sug(ctx, "spacing", "correctness", s, e, "", "Remove space before punctuation", "Punctuation sits right after the word.");
    });
    each(/([a-z]{2,})([,;])([A-Za-z]{2,})/g, ctx.text, function (m) {
      var at = m.index + m[1].length;
      sug(ctx, "spacing", "correctness", at, at + 1, m[2] + " ", "Add a space after punctuation", "Add a space after the " + (m[2] === "," ? "comma" : "semicolon") + ".");
    });
    each(/([a-z]{3,})\.([A-Z]\w*)/g, ctx.text, function (m) {
      if (ctx.inSkip(m.index)) return;
      var at = m.index + m[1].length;
      sug(ctx, "spacing", "correctness", at, at + 1, ". ", "Add a space after the period", "Start the next sentence after a space.");
    });
    each(/([!?])\1+|\.{5,}|,{2,}/g, ctx.text, function (m) {
      var one = m[0][0] === "." ? "..." : m[0][0];
      sug(ctx, "punct-repeat", "correctness", m.index, m.index + m[0].length, one, "Fix repeated punctuation", "One mark is enough.");
    });
  });

  // Commonly confused words (context patterns, conservative).
  var CONFUSED = [
    [/\b(could|would|should|must|might|may)\s+(of)\b(?!\s+course)/gi, 2, "have", "Use “have”", "After could/would/should, write “have”, not “of”."],
    [/\b(your)\s+(welcome|going|doing|being|not|probably|definitely|gonna)\b/gi, 1, "you're", "Use “you're”", "“You're” is short for “you are”."],
    [/\b(you're)\s+(own|car|house|name|email|team|company|family|account|order|message|phone|work|help|time|feedback)\b/gi, 1, "your", "Use “your”", "“Your” shows ownership; “you're” means “you are”."],
    [/\b(its)\s+(a|an|the|not|been|going|gonna|raining|snowing|getting)\b/gi, 1, "it's", "Use “it's”", "“It's” is short for “it is” or “it has”."],
    [/\b(it's)\s+(own|way|best|own\b|purpose|value|users|place|name|size|color|colour|goal|goals|team|members)\b/gi, 1, "its", "Use “its”", "“Its” (no apostrophe) shows ownership."],
    [/\b(their)\s+(is|are|was|were|will be|has been|have been)\b/gi, 1, "there", "Use “there”", "“There is/are” points to something existing."],
    [/\b(their)(?=\s*[.!?,;:]|\s+(?:at|on|in|into|for|with|by|from|now|then|tomorrow|today|tonight|yesterday|soon|again|yet|already|before|after|until|when|while|because|if|instead|anyway|either|too|as well)\b)/gi, 1, "there", "Use \u201cthere\u201d", "\u201cTheir\u201d must be followed by the thing they own; for a place, use \u201cthere\u201d."],
    [/\b(there|their)\s+(going|coming|doing|being|not|always|never|trying|working|looking)\b/gi, 1, "they're", "Use “they're”", "“They're” is short for “they are”."],
    [/\b(they're)\s+(own|car|house|team|company|work|names|names|kids|children|office|parents|friends)\b/gi, 1, "their", "Use “their”", "“Their” shows ownership."],
    [/\b(more|less|better|worse|rather|greater|fewer|bigger|smaller|faster|slower|higher|lower|older|younger|other|larger|longer|shorter|easier|harder)\s+(then)\b/gi, 2, "than", "Use “than”", "Use “than” for comparisons; “then” is about time."],
    [/\b(to|will|might|could|can|not|don't|never)\s+(loose)\b/gi, 2, "lose", "Use “lose”", "“Lose” means to misplace or fail to win; “loose” means not tight."],
    [/\b(an|the|positive|negative|big|significant|side|no|any|great|lasting)\s+(affect)\b/gi, 2, "effect", "Use “effect”", "As a noun, the word is usually “effect”."],
    [/\b(weather)\s+(or not)\b/gi, 1, "whether", "Use “whether”", "“Whether” introduces alternatives; “weather” is rain and sun."],
    [/\b(whose)\s+(going|coming|there|here|ready|available|responsible|in charge)\b/gi, 1, "who's", "Use “who's”", "“Who's” is short for “who is”."],
    [/\b(piece)\s+(of mind)\b/gi, 1, "peace", "Use “peace of mind”", "The phrase is “peace of mind”."],
    [/\b(all intensive)\s+(purposes)\b/gi, 1, "all intents and", "Fix the idiom", "The phrase is “for all intents and purposes”."],
    [/\b(case)\s+(and point)\b/gi, 2, "in point", "Fix the idiom", "The phrase is “case in point”."],
    [/\b(irregardless)\b/gi, 1, "regardless", "Use “regardless”", "“Irregardless” is nonstandard."],
    [/\b(supposably)\b/gi, 1, "supposedly", "Use “supposedly”", "The standard word is “supposedly”."],
    [/\b(alot)\b/gi, 1, "a lot", "Use “a lot”", "“A lot” is two words."],
    [/\b(\w+\s+)(everyday)(?=[.!?,]|\s*$)/gi, 2, "every day", "Use “every day”", "“Everyday” is an adjective; for “each day” write two words."],
    [/\b(less)\s+(people|things|items|mistakes|errors|options|cars|books|hours|days|words|calories|employees|students|questions|friends|reasons|issues|problems|steps|tasks|emails|messages|meetings|customers|clients|users|members|children|kids|ways|chances|jobs|pages|lines|files|ideas|plans|tests|rules|details|examples)\b/gi, 1, "fewer", "Use “fewer”", "Use “fewer” with things you can count."],
    [/\b(advise)\s+(on|about)\b/gi, 0, null, null, null],
    [/\b(some|any|good|bad|great|sound|your|my|his|her|their|our|of|for|expert|legal|financial|medical|professional|career|helpful|useful|practical|the best)\s+(advise)\b/gi, 2, "advice", "Use \u201cadvice\u201d", "\u201cAdvice\u201d is the noun; \u201cadvise\u201d is the verb."],
    [/\b(to|will|can|could|would|should|please|must)\s+(advice)\b/gi, 2, "advise", "Use \u201cadvise\u201d", "\u201cAdvise\u201d is the verb; \u201cadvice\u201d is the noun."],
    [/\b(free)\s+(reign)\b/gi, 2, "rein", "Use “free rein”", "The phrase comes from horse riding: “rein”."],
    [/\b(sneak)\s+(peak)\b/gi, 2, "peek", "Use “sneak peek”", "A quick look is a “peek”."],
    [/\b(compliment)\s+(each other|one another)\b/gi, 0, null, null, null]
  ];
  rule("confused", "correctness", function (ctx) {
    CONFUSED.forEach(function (c) {
      if (!c[2]) return;
      each(c[0], ctx.text, function (m) {
        var group = c[1], target = m[group], off = m.index;
        if (group === 2) off = m.index + m[0].lastIndexOf(m[2]);
        else off = m.index + m[0].indexOf(m[1]);
        if (c[2] === "lose" && m[1].toLowerCase() === "to") {
          var pre = ctx.text.slice(Math.max(0, m.index - 20), m.index);
          var post = ctx.text.slice(off + target.length, off + target.length + 20);
          if (/\b(due|according|prior|thanks|next|close|back|compared|related|similar|attached|tied|connected|leading|subject|prone)\s+$/i.test(pre)) return;
          if (/^\s+(ends|bolts|wires|soil|gravel|change|leaf|skin|hair|clothing|fit|stones|sand|dirt|connections)\b/i.test(post)) return;
        }
        if (c[2] === "fewer" && /\b(more or|no|any|much|far|even)\s+$/i.test(ctx.text.slice(Math.max(0, m.index - 12), m.index))) return;
        sug(ctx, "confused", "correctness", off, off + target.length, matchCase(target, c[2]), c[3], c[4]);
      });
    });
  });

  rule("agreement", "correctness", function (ctx) {
    var pairs = [
      [/\b(he|she|it|this|that)\s+(don't)\b/gi, "doesn't"], [/\b(he|she|it)\s+(do not)\b/gi, "does not"],
      [/\b(we|they|you)\s+(was)\b/gi, "were"], [/\b(I)\s+(were)\b(?!\s+to\b)/g, "was"], [/\b(I)\s+(is)\b/g, "am"],
      [/\b(he|she|it)\s+(are)\b/gi, "is"], [/\b(we|they)\s+(is)\b/gi, "are"],
      [/\b(he|she|it)\s+(have)\b/gi, "has"], [/\b(I|you|we|they)\s+(has)\b/g, "have"], [/\b(You|We|They)\s+(has)\b/g, "have"], [/\b(this)\s+(are|were)\b/gi, "is|was"], [/\b(these|those)\s+(is|was)\b/gi, "are|were"], [/\b(there's)\s+(many|several|two|three|lots of|a few|some people)\b/gi, "there are"]
    ];
    pairs.forEach(function (p) {
      each(p[0], ctx.text, function (m) {
        var before = ctx.text.slice(Math.max(0, m.index - 12), m.index);
        if (/\b(does|did|will|can|could|would|should|might|must|to|let|make|help|if|wish)\s+$/i.test(before) && /have|are|were/i.test(m[2])) return;
        if (/\b(in|on|at|of|for|with|from|to|by|about|than|like|into|onto|without)\s+$/i.test(before)) return;
        if (/^that$/i.test(m[1]) && /\b([a-z]+s)\s+$/i.test(before) && pluralNoun(before.match(/([a-z]+s)\s+$/i)[1])) return;   // "words that don't"
        if (/^it$/i.test(m[1]) && /[a-z]ing\s+$/i.test(before)) return;                                               // "exploiting it are both…"
        if (/^were$/i.test(m[2]) && SUBJUNCT.test(ctx.text.slice(Math.max(0, m.index - 40), m.index + m[1].length + 1))) return;
        if (/^there's/i.test(m[1])) { sug(ctx, "agreement", "correctness", m.index, m.index + m[1].length, matchCase(m[1], "there are"), "Make the verb agree", "Use “there are” with a plural."); return; }
        var off = m.index + m[0].lastIndexOf(m[2]), fix = p[1];
        if (fix.indexOf("|") > 0) { var opts = fix.split("|"); fix = /^(were|was)$/i.test(m[2]) ? opts[1] : opts[0]; }
        if (/^(this|that)$/i.test(m[1]) && /\b(all|both|of)\s*$/i.test(ctx.text.slice(Math.max(0, m.index - 6), m.index))) return;
        sug(ctx, "agreement", "correctness", off, off + m[2].length, fix, "Make the verb agree", "The verb doesn't match its subject “" + m[1] + "”.");
      });
    });
  });

  // "there is a lot of people" -> "there are"
  rule("there-plural", "correctness", function (ctx) {
    var rx = /\b(there|their)(\s+)(is|was|'s|’s)(\s+)(a lot of|lots of|loads of|a load of|heaps of|tons of|a ton of|a bunch of|a whole lot of|many|several|plenty of|a number of|a few|so many|too many|a couple of|tons of|dozens of|hundreds of|thousands of|two|three|four|five|some|no)\s+([a-z]+)(?:\s+([a-z]+))?/gi;
    function isPlural(w) { w = (w || "").toLowerCase(); return /^(people|children|men|women|police|staff|feet|teeth|mice|geese|criteria)$/.test(w) || (/[^s'u]s$/.test(w) && !/(ss|us|is|ics|news|this|was|has|does|always|perhaps)$/.test(w)); }
    each(rx, ctx.text, function (m) {
      var noun = isPlural(m[6]) ? m[6].toLowerCase() : isPlural(m[7]) ? m[6].toLowerCase() + " " + m[7].toLowerCase() : null;
      if (!noun) return;
      var at = m.index + m[1].length + m[2].length, v = m[3].toLowerCase();
      var fix = v === "was" ? "were" : "are";
      if (/^.s$/.test(v) && v !== "is") { sug(ctx, "agreement", "correctness", m.index, at + 2, matchCase(m[1], "there") + " are", "Make the verb agree", "The subject (" + m[5].toLowerCase() + " " + noun + ") is plural."); return; }
      sug(ctx, "agreement", "correctness", at, at + m[3].length, fix, "Make the verb agree", "The subject (" + m[5].toLowerCase() + " " + noun + ") is plural, so use “" + fix + "”.");
    });
  });

  // "each of the reports were" -> "was"
  rule("each-of", "correctness", function (ctx) {
    var rx = /\b(each|every one|either|neither|one)\s+of\s+(?:the|these|those|our|your|their|my|his|her|its|them)(?:\s+[a-z]+){0,2}?\s+(were|are|have|do)\b/gi;
    each(rx, ctx.text, function (m) {
      var v = m[2], fix = { were: "was", are: "is", have: "has", "do": "does" }[v.toLowerCase()];
      var off = m.index + m[0].length - v.length;
      sug(ctx, "agreement", "correctness", off, off + v.length, matchCase(v, fix), "Make the verb agree", "“" + m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + " of” takes a singular verb.");
    });
  });

  // ", however the" -> "; however, the"
  rule("comma-splice", "correctness", function (ctx) {
    each(/,\s+(however|therefore|consequently|nevertheless|moreover|furthermore)\s+(?=[a-z])/gi, ctx.text, function (m) {
      if (/^\s*([a-z]+ing|known|called|named)\b/.test(ctx.text.slice(m.index + m[0].length))) return;
      var before = ctx.text.slice(0, m.index), sStart = Math.max(before.lastIndexOf(". "), before.lastIndexOf("\n"), 0);
      if (before.slice(sStart).trim().split(/\s+/).length < 3) return;                   // "The plan, however the..." is too short to be a clause
      var w = m[1].toLowerCase();
      sug(ctx, "comma-splice", "correctness", m.index, m.index + m[0].length, "; " + w + ", ", "Fix the run-on sentence", "“" + w[0].toUpperCase() + w.slice(1) + "” joins two complete sentences. Use a semicolon before it and a comma after it.");
    });
  });

  // singular subject + bare verb: "the summary still contain" -> "contains"
  var VERB3 = { contain: "contains", need: "needs", make: "makes", take: "takes", seem: "seems", look: "looks", include: "includes", require: "requires",
    show: "shows", mean: "means", cause: "causes", work: "works", give: "gives", get: "gets", have: "has", "do": "does", go: "goes", want: "wants",
    know: "knows", think: "thinks", say: "says", come: "comes", use: "uses", feel: "feels", provide: "provides", allow: "allows", reply: "replies",
    try: "tries", agree: "agrees", depend: "depends", belong: "belongs", remain: "remains", appear: "appears", expect: "expects", explain: "explains",
    describe: "describes", matter: "matters", happen: "happens", respond: "responds", arrive: "arrives", decide: "decides", believe: "believes",
    understand: "understands", become: "becomes", keep: "keeps", leave: "leaves", lack: "lacks", miss: "misses", fail: "fails", hope: "hopes" };
  var COLLECTIVE = /^(people|children|men|women|police|staff|team|family|group|government|committee|crowd|audience|data|media|feet|teeth|mice|sheep|fish|series|species|news|you|they|we|i|who|which|that|this|those|these|one|ones|same|only|other|others|first|last|next|best|most|more|few|many|both|all|rest|former|latter)$/i;
  var DET = "the|this|that|a|an|my|our|your|his|her|its|their|every|each";
  var SV = new RegExp("\\b(" + DET + ")\\s+(?:([a-z]+)\\s+)?([a-z]+)\\s+((?:still|also|often|always|never|only|usually|really|just|sometimes|rarely|already)\\s+)?(" + Object.keys(VERB3).join("|") + ")\\b(?!['\\u2019-])", "gi");
  rule("subject-verb", "correctness", function (ctx) {
    var rx = new RegExp(SV.source, "gi"), m;
    while ((m = rx.exec(ctx.text))) {
      rx.lastIndex = m.index + m[1].length + 1;
      var noun = m[3].toLowerCase(), verb = m[5];
      if (/^[A-Z]/.test(m[3]) || /^[A-Z]/.test(verb)) continue;
      if (COLLECTIVE.test(noun) || (m[2] && COLLECTIVE.test(m[2]))) continue;
      if (/s$/.test(noun) && !/(ss|us|is)$/.test(noun)) continue;                 // plural subject
      if (VERB3[noun] && !m[2]) continue;                                           // "the need ..." is ambiguous
      if (/(ly|ing|ed)$/.test(noun) || /^(to|of|in|on|at|by|for|with|and|or|but|not|very|so|too|than|then|as|if|can|could|will|would|should|must|may|might|shall|did|does|do|never|always|also|still|just|now|soon|then|here|there|where|when|why|how)$/.test(noun)) continue;
      if (m[2] && /^(to|of|in|on|at|by|for|with|and|or|but|not|than|as|if|is|was|are|were|be|been)$/i.test(m[2])) continue;
      var before = ctx.text.slice(Math.max(0, m.index - 40), m.index);
      // only treat it as a subject at the start of a clause (sentence start, after punctuation, or after a conjunction)
      if (!(/(^|[.!?;:,(\n"\u201c]\s*)$/.test(before) || /\b(and|but|or|so|yet|that|whether|if|when|while|because|although|though|since|unless|until|once|after|before|where|however|therefore|meanwhile|otherwise|also)\s+$/i.test(before))) continue;
      if (/\b(let|lets|make|makes|made|help|helps|helped|have|has|had|watch|watched|see|saw|seen|hear|heard|did|does|do|will|would|can|could|should|must|might|may|shall|to|bid)\s+$/i.test(before)) continue;
      if (/\b(insist|insisted|demand|demanded|require|required|recommend|recommended|suggest|suggested|request|requested|ask|asked|essential|important|vital|necessary)\b[^.!?]*\bthat\s+$/i.test(before)) continue; // subjunctive
      if (/\band\s+$/i.test(before) && /,[^.!?]{0,80}$/.test(before)) continue;      // compound subject: "scientists, and the method become"
      var after = ctx.text.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (/^\s+(is|was|are|were|will|would|can|could|should|has|had|have|must|may|might|of|for|to|and|or|from|that|which|'s|in|on|at|with|by|during|across|within|among|under|over|since|found|showed|shows|suggests|suggested)\b/i.test(after) || /^['’]/.test(after)) continue; // verb is really a noun
      if (m[2] && (/[^s]s$/.test(m[2].toLowerCase()) && BASE3[m[2].toLowerCase()] || /^(us|them|me|him|her|you)$/i.test(noun))) continue;   // "This lets us know"
      var off = m.index + m[0].length - verb.length;
      sug(ctx, "agreement", "correctness", off, off + verb.length, matchCase(verb, VERB3[verb.toLowerCase()]), "Make the verb agree", "The subject “" + m[1].toLowerCase() + " " + (m[2] ? m[2] + " " : "") + noun + "” is singular.");
    }
  });

  rule("context-word", "correctness", function (ctx) {
    if (!FR.model || !FR.model.ready()) return;
    FR.model.confusions(ctx.text).forEach(function (c) {
      sug(ctx, "context-word", "correctness", c.start, c.end, matchCase(c.word, c.alt), "Check the word choice", "\u201c" + c.alt + "\u201d fits this sentence much better than \u201c" + c.word.toLowerCase() + "\u201d.");
    });
  });

  // plural subject + -s verb: "they brings" -> "they bring"
  var BASE3 = {}; Object.keys(VERB3).forEach(function (b) { BASE3[VERB3[b]] = b; });
  "bring send call ask tell write read sit stand walk talk play pay meet buy sell open close start finish plan move live love like hate wish watch teach reach push fix mix wash catch carry study worry hurry enjoy stay check visit build spend lend win lose eat drink sleep drive ride speak wear learn turn return answer listen join leave arrive stop".split(" ").forEach(function (b) {
    var f = /(s|sh|ch|x|z|o)$/.test(b) ? b + "es" : /[^aeiou]y$/.test(b) ? b.slice(0, -1) + "ies" : b + "s"; BASE3[f] = b; });
  rule("plural-verb", "correctness", function (ctx) {
    each(/\b(I|you|we|they|You|We|They)\s+((?:always|often|never|also|still|usually|sometimes|really|just|only)\s+)?([a-z]+)\b/g, ctx.text, function (m) {
      var base = BASE3[m[3]]; if (!base || m[3] === "has") return;
      var before = ctx.text.slice(Math.max(0, m.index - 20), m.index);
      if (/\b(do|does|did|let|make|help|than|as|if)\s+$/i.test(before)) return;
      if (/^you$/i.test(m[1]) && /\b(for|to|with|from|by|at|on|in|about|around|behind|near|like|without|between|among|against|toward|towards|beside|besides|except|unlike|of|give|gave|gives|giving|send|sent|sends|sending|bring|brought|brings|bringing|show|showed|shows|showing|tell|told|tells|get|got|gets|getting|offer|offered|offers|hand|handed|owe|owed|leave|left|cost|costs|ask|asked|grant|granted|pay|paid)\s+$/i.test(before)) return;
      var off = m.index + m[0].length - m[3].length;
      sug(ctx, "agreement", "correctness", off, off + m[3].length, base, "Make the verb agree", "With “" + m[1] + "”, use “" + base + "”.");
    });
  });

  // double negative: "nobody didn't send" -> "nobody sent"
  var PAST = { send: "sent", go: "went", "do": "did", make: "made", take: "took", give: "gave", get: "got", come: "came", see: "saw", know: "knew", tell: "told",
    write: "wrote", bring: "brought", buy: "bought", think: "thought", say: "said", find: "found", leave: "left", read: "read", pay: "paid", meet: "met",
    keep: "kept", hear: "heard", have: "had", be: "was", run: "ran", eat: "ate", drink: "drank", speak: "spoke", begin: "began", forget: "forgot",
    understand: "understood", put: "put", let: "let", set: "set", win: "won", lose: "lost", feel: "felt", sell: "sold", spend: "spent", build: "built", catch: "caught", teach: "taught" };
  function past(v) { v = v.toLowerCase(); return PAST[v] || (/e$/.test(v) ? v + "d" : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + "ied" : v + "ed"); }
  rule("double-negative", "correctness", function (ctx) {
    each(/\b(nobody|no one|nothing|none of us|none of them|never|nowhere|neither)\s+(didn['’]?t|did not|don['’]?t|doesn['’]?t|can['’]?t|won['’]?t|wasn['’]?t|isn['’]?t|weren['’]?t|hasn['’]?t|haven['’]?t)(?:\s+([a-z]+))?/gi, ctx.text, function (m) {
      var aux = m[2].toLowerCase().replace(/[’']/g, "").replace(" not", "nt"), v = m[3], start = m.index + m[1].length + 1, end, rep;
      if (aux === "didnt" && v) { end = m.index + m[0].length; rep = past(v); }
      else if ((aux === "dont" || aux === "doesnt") && v) { end = m.index + m[0].length; rep = VERB3[v.toLowerCase()] || (BASE3[v.toLowerCase() + "s"] ? v + "s" : v + "s"); }
      else { end = start + m[2].length; rep = { cant: "can", wont: "will", wasnt: "was", isnt: "is", werent: "were", hasnt: "has", havent: "have", didnt: "did", dont: "do", doesnt: "does" }[aux]; }
      sug(ctx, "double-negative", "correctness", start, end, rep, "Remove the double negative", "“" + m[1] + "” is already negative, so the second negative cancels it out.");
    });
  });

  // sentence fragment: "Because the team was late." with no main clause
  rule("fragment", "correctness", function (ctx) {
    ctx.sentences.forEach(function (s, i) {
      var t = ctx.text.slice(s.start, s.end), m = t.match(/^(Because|Although|Though|Even though|Whereas|Since)\s/);
      if (!m || t.indexOf(",") >= 0 || /\?$/.test(t)) return;
      if (i > 0 && /\?["')]?$/.test(ctx.text.slice(ctx.sentences[i - 1].start, ctx.sentences[i - 1].end))) return;
      if (/\b(so|then)\s+(I|we|you|he|she|it|they)\b/i.test(t)) return;
      var prev = ctx.sentences[i - 1], gap = prev ? ctx.text.slice(prev.end - 1, s.start) : "";
      if (prev && /^\.\s+$/.test(gap) && !/\n/.test(gap)) {
        sug(ctx, "fragment", "correctness", prev.end - 1, s.start + m[1].length, " " + m[1].toLowerCase(), "Fix the incomplete sentence", "A sentence that starts with “" + m[1] + "” needs a main clause. Join it to the previous sentence.");
      } else sug(ctx, "fragment", "correctness", s.start, s.start + m[1].length, null, "Incomplete sentence", "This starts with “" + m[1] + "” but has no main clause. Add one, or join it to another sentence.");
    });
  });

  // ", which" after a time expression
  rule("which-comma", "correctness", function (ctx) {
    each(/\b(o['’]clock|morning|afternoon|evening|night|today|yesterday|tomorrow|week|month|year)(\s+)(which)\b/gi, ctx.text, function (m) {
      var at = m.index + m[1].length;
      sug(ctx, "which-comma", "correctness", at, at + m[2].length, ", ", "Add a comma", "Use a comma before “which” when it adds extra information.");
    });
  });

  // singular noun after a plural quantifier, judged with the language model: "all the report" -> "reports"
  rule("plural-noun", "correctness", function (ctx) {
    if (!FR.model || !FR.model.ready()) return;
    each(/\b(all the|all of the|these|those|several|many|both|various|numerous|a few|few|two|three|four|five|six|seven|eight|nine|ten)\s+([a-z]{3,})\b/gi, ctx.text, function (m) {
      var n = m[2], pl = /(s|sh|ch|x|z)$/.test(n) ? n + "es" : /[^aeiou]y$/.test(n) ? n.slice(0, -1) + "ies" : n + "s";
      if (/^[A-Z]/.test(n) || /^['\u2019]/.test(ctx.text.slice(m.index + m[0].length))) return;
      var nxt0 = (ctx.text.slice(m.index + m[0].length).match(/^\s+([a-z]+)/) || [])[1];
      if (nxt0 && /[^s]s$/.test(nxt0) && FR.spell.known(nxt0.replace(/s$/, ""))) return;
      if (/s$/.test(n) || !FR.spell.known(pl) || !FR.spell.isCommon(n) && !FR.spell.known(n)) return;
      if (/^(time|money|information|way|work|world|day|night|week|year|rest|same|while|more|best|evidence|staff|team|data|news|advice|equipment|research|stuff|water|food|help|support|knowledge|furniture|traffic|weather|fun|love|other|kind|sort|type|way|people|stuff|feedback|software|hardware|homework|luggage|baggage|progress|access|content)$/.test(n.toLowerCase())) return;
      if (/^(team|class|family|group|company|crew|country|city|town|school|office|world|kind|sort|type|part|half|lot|number|couple|bit|piece|page|night|day|morning|afternoon|evening|week|month|year|summer|winter|spring|fall|season|game|thing|while|same)$/.test(n.toLowerCase()) && /^all/i.test(m[1])) return;
      var lw = n.toLowerCase(), countable = FR.model.pair("a", lw) + FR.model.pair("an", lw) >= 8 && FR.model.pair("the", pl.toLowerCase()) >= 3;
      if (!countable) return;
      var off = m.index + m[0].length - n.length, next = (ctx.text.slice(off + n.length).match(/^[\s-]+([A-Za-z']+)/) || [])[1];
      if (/^-/.test(ctx.text.slice(off + n.length))) return;                                  // "three-day"
      if (next && (BASE3[next.toLowerCase()] || /^(is|was|has|says|said|of)$/i.test(next))) return;   // "all the report says", "these kind of"
      if (next) { var nx = next.toLowerCase(), nounish = FR.model.pair("the", nx) + FR.model.pair("his", nx) + FR.model.pair("their", nx);
        if (nounish >= 10 && !/^(with|of|to|in|on|at|for|from|by|about|and|or|but|as|than|that|which|who|is|are|was|were|be|been|have|has|had|will|would|can|could|should|may|might|must|do|does|did|not|so|if|when|while|because|into|onto|over|under|after|before|through|without|within|between|among|during|since|until|against|like|this|these|those|it|they|we|you|he|she|i|me|them|us|him|her|my|our|your|their|its|his)$/.test(nx) && !/^(today|tomorrow|yesterday|tonight|now|here|there|again|already|ago|later|soon|too|each|together|instead|left|ready|done)$/.test(nx) && !BASE3[nx] && !VERB3[nx] && !/(ed|ing|ly)$/.test(nx) && FR.model.pair(pl.toLowerCase(), nx) <= FR.model.pair(lw, nx) + 2) return; }   // noun used as a modifier: "maverick games"
      if (/^(two|three|four|five|six|seven|eight|nine|ten)$/i.test(m[1]) && next && !/^(today|tomorrow|yesterday|tonight|now|here|there|again|already|ago|later|soon|too|each|together|with|of|to|in|on|at|for|from|by|and|or|but|is|are|was|were|this|next|last|every|a|an|the)$/i.test(next) && FR.model.pair(lw, next.toLowerCase()) > 3 * (FR.model.pair(pl.toLowerCase(), next.toLowerCase()) + 1)) return; // "three day trip"
      var r = FR.model.compare(ctx.text, off, off + n.length, pl);
      if (r && r.delta < -1) return;
      sug(ctx, "plural-noun", "correctness", off, off + n.length, pl, "Use the plural", "After \u201c" + m[1].toLowerCase() + "\u201d this noun should be plural.");
    });
  });

  // possessive pairs judged by the next word with the model: "it's tail" -> "its tail", "there bags" -> "their bags"
  var POSS = { "it's": "its", "its": "it's", "there": "their", "their": "there", "they're": "their", "who's": "whose", "you're": "your", "your": "you're" };
  rule("possessive-pair", "correctness", function (ctx) {
    if (!FR.model || !FR.model.ready()) return;
    each(/\b(it['’]s|its|there|their|they['’]re|who['’]s|you['’]re|your)\s+([a-z]+)\b/gi, ctx.text, function (m) {
      var w = m[1].toLowerCase().replace("’", "'"), alt = POSS[w], nx = m[2];
      if (w === "your" || w === "its" || w === "their") return;              // forward direction only for the risky pairs
      if (w === "there" && /^(is|are|was|were|will|would|has|have|had|can|could|may|might|must|should|seems|seem|appears|used|being|been|be|and|or|but|to|in|on|at|for|with|from|by|as|of|today|tomorrow|yesterday|now|then|again|too|before|after|until)$/i.test(nx)) return;
      if (w === "there" && /\b(over|in|out|up|down|from|here and|right|back|get|go|went|be|stay|stayed|live|lived)\s+$/i.test(ctx.text.slice(Math.max(0, m.index - 12), m.index))) return;
      var lx = nx.toLowerCase(), a = FR.model.pair(alt, lx), b = FR.model.pair(w, lx);
      if (/(ing|ed|ly|en)$/.test(lx) || BASE3[lx] || VERB3[lx] || /^[0-9]/.test(nx) || /^[A-Z]/.test(nx)) return;
      var be = /^(it's|who's)$/.test(w) ? FR.model.pair("is", lx) + FR.model.pair("has", lx) : /^(they're|you're)$/.test(w) ? FR.model.pair("are", lx) : 0;
      if (be >= FR.model.pair(alt, lx)) return;
      if (/\b(are|were|is|was|aren['\u2019]t|weren['\u2019]t|isn['\u2019]t|wasn['\u2019]t)\s+$/i.test(ctx.text.slice(Math.max(0, m.index - 10), m.index))) return;
      var noun = FR.model.pair("the", lx) + FR.model.pair("his", lx) + FR.model.pair("their", lx) + FR.model.pair("my", lx);
      if (b <= 1 && (a >= 1 || noun >= 50 || (w === "there" && /[^s]s$/.test(lx) && noun >= 8)) && noun >= 8 && noun > 15 * (b + 1)) sug(ctx, "possessive-pair", "correctness", m.index, m.index + m[1].length, matchCase(m[1], alt), "Check the word choice", "Before “" + nx + "”, use “" + alt + "”.");
    });
  });

  // subject agreement: indefinite pronouns, plural possessive subjects, "the list of items are", "he go"
  rule("agreement2", "correctness", function (ctx) {
    var t = ctx.text, guard = /\b(let|lets|make|makes|made|help|helps|have|has|had|will|would|can|could|should|must|may|might|shall|to|does|did|do|see|saw|watch|hear|heard|why|not)\s+$/i;
    each(/\b(everyone|everybody|someone|somebody|anyone|anybody|no one|nobody|each one|every one)\s+(have|are|were|do|don['’]t)\b/gi, t, function (m) {
      if (guard.test(t.slice(Math.max(0, m.index - 12), m.index)) || /^were$/i.test(m[2]) && SUBJUNCT.test(t.slice(Math.max(0, m.index - 40), m.index))) return;
      var v = m[2].toLowerCase().replace("’", "'"), fix = { have: "has", are: "is", were: "was", "do": "does", "don't": "doesn't" }[v], off = m.index + m[0].length - m[2].length;
      sug(ctx, "agreement", "correctness", off, off + m[2].length, fix, "Make the verb agree", "“" + m[1] + "” takes a singular verb.");
    });
    each(/\b(my|our|your|his|her|their|the|these|those)\s+([a-z]+s)\s+(is|was|has)\b/gi, t, function (m) {
      if (/^[A-Z]/.test(m[2]) || /^(days|years|weeks|months|times|nights)$/i.test(m[2])) return;
      if (/\b(to|of|for|with|in|on|at|from|by|about|into|than|like|among|between|through|under|over)\s+$/i.test(t.slice(Math.max(0, m.index - 10), m.index)) || prepBefore(t, m.index)) return;   // object of a preposition, not the subject
      var n = m[2].toLowerCase(), sing = n.replace(/ies$/, "y").replace(/(ch|sh|x|ss)es$/, "$1").replace(/s$/, "");
      if (/(ss|us|is|ics|news|ous|ws)$/.test(n) || /^(series|species|means|whereabouts|headquarters|lens|bus|gas|atlas|canvas|chaos)$/.test(n)) return;
      if (!FR.spell.known(sing) || sing === n || !FR.COMMON.has(sing) && !(FR.model && FR.model.pair("a", sing) + FR.model.pair("an", sing) >= 8)) return;
      if (/\bof\s+$/i.test(t.slice(Math.max(0, m.index - 4), m.index))) return;         // "one of my friends is"
      if (/['’]/.test(t[m.index + m[1].length + 1 + m[2].length] || "")) return;
      var fix = { is: "are", was: "were", has: "have" }[m[3].toLowerCase()], off = m.index + m[0].length - m[3].length;
      sug(ctx, "agreement", "correctness", off, off + m[3].length, fix, "Make the verb agree", "The subject “" + m[1].toLowerCase() + " " + n + "” is plural.");
    });
    each(/\b(the|this|that|a|an|my|our|your|his|her|its|their)\s+(list|set|collection|box|bag|stack|pile|cost|price|value|quality|rate|size|source|cause|result|goal|purpose|history|status|role|lack|amount|level|series of tests|number)\s+of\s+(?:the\s+|these\s+|our\s+|my\s+|your\s+|their\s+|all\s+)?(?:[a-z]+\s+)?[a-z]+s\s+(are|were|have)\b/gi, t, function (m) {
      if (/^number$/i.test(m[2]) && !/^the$/i.test(m[1])) return;                       // "a number of people are" is right
      if (!clauseStartAt(t, m.index) || prepBefore(t, m.index)) return;
      var fix = { are: "is", were: "was", have: "has" }[m[3].toLowerCase()], off = m.index + m[0].length - m[3].length;
      sug(ctx, "agreement", "correctness", off, off + m[3].length, fix, "Make the verb agree", "The subject is “" + m[1].toLowerCase() + " " + m[2] + "”, which is singular.");
    });
    each(/(^|[.!?;,]\s+|\b(?:and|but|so|because|when|if|that|while)\s+)(he|she|it|He|She|It)\s+((?:always|often|never|usually|also|still|really|just|sometimes)\s+)?([a-z]+)\b/g, t, function (m) {
      var v = m[4];
      if (v === "read") return; // past tense of "read" is also spelled "read"
      if (/\b(insist|insisted|demand|demanded|require|required|recommend|recommended|suggest|suggested|request|requested|ask|asked|propose|proposed|urge|urged|essential|important|vital|necessary|imperative|crucial)\b[^.!?]*\bthat\s+$/i.test(t.slice(Math.max(0, m.index - 60), m.index + m[1].length))) return;
      var to3 = VERB3[v] || ({ go: "goes", watch: "watches", fix: "fixes", teach: "teaches", wash: "washes", push: "pushes", reach: "reaches", catch: "catches", study: "studies", carry: "carries", worry: "worries", hurry: "hurries" })[v];
      if (!to3 && /^(bring|send|call|ask|tell|write|sit|stand|walk|talk|play|pay|meet|buy|sell|open|close|start|finish|plan|move|live|love|like|hate|wish|stay|check|visit|build|spend|lend|win|lose|eat|drink|sleep|drive|ride|speak|wear|learn|turn|return|answer|listen|join|leave|arrive|stop)$/.test(v)) to3 = v + "s";
      if (!to3) return;
      var off = m.index + m[0].length - v.length;
      sug(ctx, "agreement", "correctness", off, off + v.length, to3, "Make the verb agree", "With “" + m[2].toLowerCase() + "”, use “" + to3 + "”.");
    });
  });

  // verb forms: "have went" -> "have gone", "Yesterday I go" -> "went", "she going" -> "she is going", "we past" -> "passed"
  var PART = { went: "gone", came: "come", did: "done", saw: "seen", ate: "eaten", took: "taken", gave: "given", wrote: "written", broke: "broken", spoke: "spoken",
    drank: "drunk", began: "begun", ran: "run", knew: "known", drove: "driven", chose: "chosen", forgot: "forgotten", swam: "swum", sang: "sung", rang: "rung", stole: "stolen", flew: "flown", grew: "grown", threw: "thrown", froze: "frozen", hid: "hidden", rode: "ridden", fell: "fallen", wore: "worn", tore: "torn", shook: "shaken", woke: "woken", showed: "shown", sank: "sunk" };
  rule("verb-form", "correctness", function (ctx) {
    var t = ctx.text;
    each(/\b(have|has|had|having|['’]ve|['’]d)\s+((?:not|already|never|just|recently|finally|always|ever)\s+)?(went|came|did|saw|ate|took|gave|wrote|broke|spoke|drank|began|ran|knew|drove|chose|forgot|swam|sang|rang|stole|flew|grew|threw|froze|hid|rode|fell|wore|tore|shook|woke|sank)\b/gi, t, function (m) {
      var v = m[3], off = m.index + m[0].length - v.length;
      sug(ctx, "verb-form", "correctness", off, off + v.length, matchCase(v, PART[v.toLowerCase()]), "Use the past participle", "After “" + m[1].replace(/^['’]/, "").toLowerCase() + "”, use “" + PART[v.toLowerCase()] + "”.");
    });
    ctx.sentences.forEach(function (snt) {
      var st = t.slice(snt.start, snt.end);
      if (!/\b(yesterday|last (?:night|week|month|year|time|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|ago)\b/i.test(st) || /\b(will|tomorrow|next|every|usually|often|always|sometimes|generally|normally|typically|whenever|tend to)\b/i.test(st)) return;
      var rx = /\b(I|we|they|you|he|she)\s+(go|come|see|take|give|get|make|send|buy|tell|write|bring|think|find|leave|meet|pay|keep|hear|eat|drink|speak|begin|forget|feel|sell|spend|build|catch|teach|run|win|lose|call|ask|walk|talk|play|visit|start|finish|stay|watch|try|decide|arrive|work|open|close|miss|need|want|like|help)\b/g, m;
      while ((m = rx.exec(st))) {
        var before = st.slice(Math.max(0, m.index - 12), m.index);
        if (/\b(did|didn't|to|can|could|would|should|will|let|make|do|does)\s+$/i.test(before)) continue;
        var off = snt.start + m.index + m[0].length - m[2].length;
        sug(ctx, "verb-form", "correctness", off, off + m[2].length, past(m[2]), "Use the past tense", "This sentence talks about the past (“" + (st.match(/\b(yesterday|last \w+|ago)\b/i) || [""])[0] + "”).");
        break;
      }
    });
    each(/(^|[.!?;]\s+|\b(?:and|but|because|when|if|so|while)\s+)(I|he|she|it|we|they|you|He|She|It|We|They|You)\s+([a-z]+ing)\b/g, t, function (m) {
      var v = m[3]; if (/^(thing|king|ring|wing|spring|nothing|something|anything|everything|morning|evening|during|bring|sing|sting|swing|string|ceiling|being|having)$/.test(v)) return;
      if (!FR.spell.known(v.replace(/ing$/, "")) && !FR.spell.known(v.replace(/ing$/, "e")) && !FR.spell.known(v.replace(/(.)\1ing$/, "$1"))) return;
      var rest = t.slice(m.index + m[0].length, m.index + m[0].length + 60).split(/[.!?;]/)[0];
      if (/^\s+(?:[a-z]+\s+){0,4}(is|are|was|were|has|have|had|will|would|can|could|makes|made|helps|helped|means|meant|seems|seemed|matters|mattered|keeps|kept|takes|took|brings|brought)\b/i.test(rest)) return;
      var p = m[2].toLowerCase(), aux = p === "i" ? "am" : /^(he|she|it)$/.test(p) ? "is" : "are", off = m.index + m[1].length;
      sug(ctx, "verb-form", "correctness", off, off + m[2].length, m[2] + " " + aux, "Add the missing verb", "Add “" + aux + "” before “" + v + "”.");
    });
    each(/\b(I|we|they|you|he|she|it|have|has|had)\s+(past)\s+(?=the|a|an|my|your|our|their|his|her|it|this|that|all)\b/gi, t, function (m) {
      var off = m.index + m[1].length + 1;
      sug(ctx, "confused", "correctness", off, off + 4, "passed", "Use “passed”", "“Passed” is the verb; “past” is a time or a preposition.");
    });
    each(/\b(turn|turned|turning|turns|switch|switched|switching|logged|signed|shut|shutting|took|take|taking)\s+(of)\s+(?=the|your|my|it|them|all|that|this)\b/gi, t, function (m) {
      var off = m.index + m[1].length + 1;
      if (/^(take|took|taking)$/i.test(m[1]) && !/\b(the|your|my)\s+(shoes|coat|jacket|hat|clothes|glasses|lid|cover|label|tag|cap)\b/i.test(t.slice(off + 3, off + 30))) return;
      sug(ctx, "confused", "correctness", off, off + 2, "off", "Use “off”", "The phrase is “" + m[1].toLowerCase() + " off”.");
    });
    each(/\b(?:the|a|an|my|your|our|their|his|her)\s+[a-z]+\s+(to)(?=[.!?])/gi, t, function (m) {
      var off = m.index + m[0].length - 2;
      sug(ctx, "confused", "correctness", off, off + 2, "too", "Use “too”", "At the end of a sentence, “also” is spelled “too”.");
    });
    each(/\b(will|would|can|could|may|might|must|should|to|not|won['’]t|didn['’]t|doesn['’]t|don['’]t)\s+(effect)\s+(?!change|changes|a change|real|reform|reforms|repairs)\b/gi, t, function (m) {
      var off = m.index + m[0].length - m[2].length - (m[0].length - m[0].trimEnd().length);
      off = m.index + m[0].indexOf(m[2], m[1].length);
      sug(ctx, "confused", "correctness", off, off + 6, "affect", "Use “affect”", "As a verb meaning “to influence”, the word is “affect”.");
    });
    each(/\b(don['’]t|doesn['’]t|didn['’]t|can['’]t|won['’]t|never)\s+([a-z]+)\s+(no|nothing|nobody|no one|nowhere)\b/gi, t, function (m) {
      if (/^(say|said|take|took|answer)$/i.test(m[2]) || /^\s+(longer|doubt|matter)\b/.test(t.slice(m.index + m[0].length))) return;
      var fix = { no: "any", nothing: "anything", nobody: "anybody", "no one": "anyone", nowhere: "anywhere" }[m[3].toLowerCase()], off = m.index + m[0].length - m[3].length;
      sug(ctx, "double-negative", "correctness", off, off + m[3].length, fix, "Remove the double negative", "Two negatives cancel out. Use “" + fix + "”.");
    });
    each(/\b(I|you|we|they|he|she|it|who|that|You|We|They|He|She|It)\s+(cant|wont|dont|doesnt|didnt|isnt|arent|wasnt|werent|shouldnt|wouldnt|couldnt|havent|hasnt)\b/g, t, function (m) {
      var w = m[2], fix = w === "cant" ? "can't" : w === "wont" ? "won't" : w.slice(0, -1) + "'t", off = m.index + m[1].length + 1;
      sug(ctx, "spelling", "correctness", off, off + w.length, fix, "Add the apostrophe", "Contractions need an apostrophe: “" + fix + "”.");
    });
    each(/\b(calender|your's|their's|her's|our's)\b/gi, t, function (m) {
      var fix = { calender: "calendar", "your's": "yours", "their's": "theirs", "her's": "hers", "our's": "ours" }[m[1].toLowerCase()];
      sug(ctx, "spelling", "correctness", m.index, m.index + m[1].length, matchCase(m[1], fix), "Correct your spelling", "Did you mean “" + fix + "”?");
    });
  });

  rule("agreement3", "correctness", function (ctx) {
    var t = ctx.text, COLL = /^(team|staff|family|group|police|people|government|committee|class|crew|audience|majority|couple|data|media|public|company|board|management|jury|band|army|council|faculty|press|youth|clergy|cattle|personnel)$/;
    var clauseStart = function (i) { var b = t.slice(Math.max(0, i - 30), i); return /(^|[.!?;:,(\n]\s*)$/.test(b) || /\b(and|but|or|so|that|whether|if|when|while|because|although|since|unless|until|after|before|where)\s+$/i.test(b); };
    // singular noun + were/are/have
    each(/\b(the|my|our|your|his|her|its|their|this|that)\s+([a-z]+)\s+(were|are|have)\b/gi, t, function (m) {
      var n = m[2].toLowerCase();
      if (/^[A-Z]/.test(m[2]) || /s$/.test(n) || COLL.test(n) || !clauseStart(m.index) || !FR.model || !FR.model.ready()) return;
      if (/^(may|might|must|can|could|will|would|should|shall|also|still|never|always|often|just|only|really)$/.test(n) || FUNCW.test(n) || /ed$/.test(n)) return;
      if (compoundBefore(t, m.index) || /^were$/i.test(m[3]) && SUBJUNCT.test(t.slice(Math.max(0, m.index - 60), m.index))) return;
      if (/^(children|men|women|feet|teeth|mice|geese|criteria|phenomena|alumni|other|same|only|first|last|next|best|most|more|few|many|one|two|ones)$/.test(n) || NOT_SING.test(n)) return;
      if (FR.model.pair("a", n) + FR.model.pair("an", n) < 8 || BASE3[n] || VERB3[n]) return;
      var fix = { were: "was", are: "is", have: "has" }[m[3].toLowerCase()], off = m.index + m[0].length - m[3].length;
      sug(ctx, "agreement", "correctness", off, off + m[3].length, fix, "Make the verb agree", "The subject “" + m[1].toLowerCase() + " " + n + "” is singular.");
    });
    // irregular plurals + is/was/has
    each(/\b(the|my|our|your|his|her|their|these|those|some|many)\s+(children|people|men|women|feet|teeth|mice|geese)\s+(is|was|has)\b/gi, t, function (m) {
      if (/\bof\s+$/i.test(t.slice(Math.max(0, m.index - 4), m.index))) return;
      var fix = { is: "are", was: "were", has: "have" }[m[3].toLowerCase()], off = m.index + m[0].length - m[3].length;
      sug(ctx, "agreement", "correctness", off, off + m[3].length, fix, "Make the verb agree", "“" + m[2] + "” is plural.");
    });
    // plural head + "of ..." + is/was/has: "the prices of the tickets is"
    each(/\b(the|my|our|your|his|her|their|these|those)\s+([a-z]+s)\s+of\s+(?:[a-z]+\s+){1,3}?(is|was|has)\b/gi, t, function (m) {
      var n = m[2].toLowerCase(), sing = n.replace(/ies$/, "y").replace(/(ch|sh|x|ss)es$/, "$1").replace(/s$/, "");
      if (/(ss|us|is|ics|news|ous)$/.test(n) || /^(series|species|means|lens)$/.test(n) || !FR.spell.known(sing) || !clauseStart(m.index)) return;
      if (!(FR.model && FR.model.ready() && FR.model.pair("a", sing) + FR.model.pair("an", sing) >= 8)) return;
      var fix = { is: "are", was: "were", has: "have" }[m[3].toLowerCase()], off = m.index + m[0].length - m[3].length;
      sug(ctx, "agreement", "correctness", off, off + m[3].length, fix, "Make the verb agree", "The subject “" + m[1].toLowerCase() + " " + n + "” is plural.");
    });
    // "I seen it" -> "I saw it"
    each(/\b(I|you|we|they|he|she|You|We|They|He|She)\s+(seen|done|gone|written|taken|eaten|driven|spoken|broken|stolen|chosen|fallen|forgotten)\b/g, t, function (m) {
      var before = t.slice(Math.max(0, m.index - 24), m.index);
      if (/\b(have|has|had|having|am|is|are|was|were|be|been|being|get|gets|got|getting)\s+(?:[a-z]+\s+)?$/i.test(before) || /['’](?:ve|d|re|s|m)\s*$/i.test(before)) return;
      var fix = { seen: "saw", done: "did", gone: "went", written: "wrote", taken: "took", eaten: "ate", driven: "drove", spoken: "spoke", broken: "broke", stolen: "stole", chosen: "chose", fallen: "fell", forgotten: "forgot" }[m[2]]; if (!fix) return;
      var off = m.index + m[1].length + 1;
      sug(ctx, "verb-form", "correctness", off, off + m[2].length, fix, "Use the simple past", "Without “have”, use “" + fix + "”.");
    });
    // "nobody never" -> "nobody ever"
    each(/\b(nobody|no one|nothing|none)\s+(never)\b/gi, t, function (m) {
      var off = m.index + m[1].length + 1;
      sug(ctx, "double-negative", "correctness", off, off + 5, "ever", "Remove the double negative", "Use “ever” after “" + m[1].toLowerCase() + "”.");
    });
    // uncountable nouns never take "a/an": "a advice" -> "advice"
    each(/\b(a|an)\s+(advice|information|furniture|equipment|homework|luggage|baggage|research|knowledge|feedback|news|evidence|traffic|machinery|software|clothing|jewelry|jewellery|scenery|wildlife|mail)\b/gi, t, function (m) {
      var nx = (t.slice(m.index + m[0].length).match(/^[\s-]+([a-z]+)/) || [])[1];
      if (nx && !/^(from|for|about|on|to|that|which|and|or|is|was|of|with|in)$/.test(nx)) return;     // "a traffic jam", "a news story"
      sug(ctx, "a-an", "correctness", m.index, m.index + m[0].length, m[2], "Remove the article", "“" + m[2] + "” is uncountable, so it doesn't take “" + m[1].toLowerCase() + "”.");
    });
  });

  // ", therefore" splice with short clauses
  // word salad: a sentence of real words that does not read as English
  rule("nonsense", "clarity", function (ctx) {
    if (!FR.model || !FR.model.ready() || !FR.gibberish) return;
    ctx.sentences.forEach(function (s) {
      var t = ctx.text.slice(s.start, s.end); if (/^[^a-z]*$/i.test(t) || /["\u201c:]/.test(t)) return;
      var sc = FR.model.sentenceScore(t);
      if (sc && sc.words >= 6 && sc.unknown < 0.25 && sc.avg < FR.gibberish.sentT())
        sug(ctx, "nonsense", "clarity", s.start, s.end, null, "This sentence may not make sense", "The words are real, but together they don\u2019t read like a normal English sentence. Check the word order or rewrite it.", { whole: true });
    });
  });

  // ---------- INDIAN ENGLISH ----------
  // Errors in any variety of standard English (common in Indian English writing).
  var PAST_BASE = { went: "go", came: "come", saw: "see", told: "tell", gave: "give", took: "take", made: "make", wrote: "write", got: "get", knew: "know",
    sent: "send", bought: "buy", brought: "bring", thought: "think", said: "say", found: "find", left: "leave", ate: "eat", ran: "run", spoke: "speak",
    met: "meet", paid: "pay", kept: "keep", heard: "hear", felt: "feel", sold: "sell", spent: "spend", built: "build", caught: "catch", taught: "teach",
    understood: "understand", forgot: "forget", began: "begin", drove: "drive", chose: "choose", broke: "break", wore: "wear", won: "win", lost: "lose", did: "do" };
  var STATIVE = { knowing: "know", understanding: "understand", believing: "believe", owning: "own", wanting: "want", liking: "like", needing: "need",
    belonging: "belong", seeming: "seem", preferring: "prefer", meaning: "mean", remembering: "remember", hating: "hate", possessing: "possess",
    recognizing: "recognize", recognising: "recognise", realizing: "realize", realising: "realise", containing: "contain", consisting: "consist" };
  rule("indian-grammar", "correctness", function (ctx) {
    var t = ctx.text;
    each(/\b(discuss|discussed|discussing|discusses)\s+(about)\s+/gi, t, function (m) {
      var off = m.index + m[1].length; sug(ctx, "indian-grammar", "correctness", off, off + 6, "", "Remove “about”", "“Discuss” already means “talk about”.");
    });
    each(/\b(cope|coped|coping|copes)\s+(up)\s+(?=with\b)/gi, t, function (m) {
      var off = m.index + m[1].length; sug(ctx, "indian-grammar", "correctness", off, off + 3, "", "Remove “up”", "The phrase is “cope with”.");
    });
    each(/\b(since)\s+((?:the\s+)?(?:last|past\s+)?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|many|several|few|a few|a couple of)\s+(?:years?|months?|weeks?|days?|hours?|minutes?|decades?))\b/gi, t, function (m) {
      if (/^(the\s+)?(last|past)\b/i.test(m[2])) return;
      sug(ctx, "indian-grammar", "correctness", m.index, m.index + 5, matchCase(m[1], "for"), "Use “for” with a length of time", "Use “for” with a duration (for two years) and “since” with a starting point (since 2022).");
    });
    each(/\b(explain|explained|explaining|explains)\s+(me|him|her|us|them)\b(?!\s+(?:to|that)\b)/gi, t, function (m) {
      var off = m.index + m[1].length + 1; sug(ctx, "indian-grammar", "correctness", off, off + m[2].length, "to " + m[2], "Add “to”", "We explain something to someone: “explain it to me”.");
    });
    each(/\b(one|each|either|neither|none|any)\s+of\s+(my|his|her|our|their|the|your|its|these|those)\s+((?:[a-z]+\s+)?)([a-z]{3,})\b/gi, t, function (m) {
      var n = m[4].toLowerCase(); if (/s$/.test(n) || /^(own|best|most|first|last|other|same|kind|sort|type|people|children|men|women|staff|team|family|data|time|money|work|information|advice|equipment|life|way)$/.test(n)) return;
      if (/^(best|top|main|key|biggest|greatest|most|finest|closest|oldest|favourite|favorite|new|old|great|good|close|dear)?\s*$/i.test(m[3]) === false) return;
      var pl = /(s|sh|ch|x|z)$/.test(n) ? n + "es" : /[^aeiou]y$/.test(n) ? n.slice(0, -1) + "ies" : n + "s";
      if (!FR.spell.known(pl) || !(FR.model && FR.model.ready() && FR.model.pair("a", n) + FR.model.pair("an", n) >= 8)) return;
      var nx = (t.slice(m.index + m[0].length).match(/^\s+([a-z]+)/) || [])[1];
      if (nx && FR.model.pair("the", nx) >= 50 && !/^(is|was|has|and|or|in|on|at|for|from|with|who|which|that|to)$/.test(nx)) return;   // "one of my friend's", modifiers
      var off = m.index + m[0].length - m[4].length; sug(ctx, "indian-grammar", "correctness", off, off + m[4].length, matchCase(m[4], pl), "Use the plural", "After “" + m[1].toLowerCase() + " of” the noun is plural: one of my friends.");
    });
    each(/\b(I|you|we|they|he|she|it|You|We|They|He|She|It)\s+(am|is|are|was|were)\s+(knowing|understanding|believing|owning|wanting|liking|needing|belonging|seeming|preferring|meaning|remembering|hating|possessing|recognizing|recognising|realizing|realising|containing|consisting)\b/g, t, function (m) {
      var b = STATIVE[m[3]], p = m[1].toLowerCase(), past = /^(was|were)$/.test(m[2]), fixv;
      if (past) fixv = PAST_BASE[b] ? b : (/e$/.test(b) ? b + "d" : b + "ed");
      else fixv = /^(he|she|it)$/.test(p) ? (VERB3[b] || b + "s") : b;
      if (b === "mean" && past) fixv = "meant";
      var off = m.index + m[1].length + 1; sug(ctx, "indian-grammar", "correctness", off, m.index + m[0].length, fixv, "Use the simple tense", "“" + b[0].toUpperCase() + b.slice(1) + "” describes a state, so it isn’t normally used in the -ing form.");
    });
    each(/\b(I|you|we|they|he|she|You|We|They|He|She)\s+(am|is|are)\s+having\s+(?=(?:a|an|any|no|some|two|three|one)\s+(?:doubt|doubts|query|queries|car|cars|house|brother|brothers|sister|sisters|son|sons|daughter|daughters|laptop|phone|bike|dog|cat)\b)/g, t, function (m) {
      var p = m[1].toLowerCase(), fixv = /^(he|she)$/.test(p) ? "has" : "have", off = m.index + m[1].length + 1;
      sug(ctx, "indian-grammar", "correctness", off, m.index + m[0].length - 1, fixv, "Use “" + fixv + "”", "For owning or having something, use the simple form: “I have a brother”.");
    });
    each(/\b(did|didn['’]t|didnt|did not|does|doesn['’]t|does not|do|don['’]t|do not)\s+(went|came|saw|told|gave|took|made|wrote|got|knew|sent|bought|brought|thought|said|found|left|ate|ran|spoke|met|paid|kept|heard|felt|sold|spent|built|caught|taught|understood|forgot|began|drove|chose|broke|wore|won|lost|[a-z]{3,}ed)\b/gi, t, function (m) {
      var v = m[2].toLowerCase(), b = PAST_BASE[v];
      if (!b) { var c1 = v.replace(/ed$/, ""), c2 = v.replace(/d$/, ""), c3 = v.replace(/ied$/, "y"), c4 = v.replace(/([a-z])\1ed$/, "$1");
        b = [c3, c4, c2, c1].filter(function (x) { return x !== v && FR.spell.known(x) && (VERB3[x] || BASE3[x + "s"] || (FR.model && FR.model.ready() && FR.model.pair("to", x) >= 30)); })[0]; }
      if (!b || /^(need|used|interested|tired|bored|supposed|related|based|concerned|involved|scared|worried)$/.test(v)) return;
      var off = m.index + m[0].length - m[2].length; sug(ctx, "indian-grammar", "correctness", off, off + m[2].length, matchCase(m[2], b), "Use the base form", "After “" + m[1].toLowerCase() + "”, use the base form of the verb: “" + b + "”.");
    });
    each(/\b(can|could|will)\s+(able)\s+(to)\b/gi, t, function (m) {
      sug(ctx, "indian-grammar", "correctness", m.index, m.index + m[0].length, m[1].toLowerCase() === "will" ? matchCase(m[1], "will be able to") : matchCase(m[1], m[1].toLowerCase()), "Fix “" + m[1].toLowerCase() + " able to”", "Use “" + m[1].toLowerCase() + "” on its own, or “be able to”.");
    });
    each(/\b(elder)\s+(to)\b/gi, t, function (m) {
      sug(ctx, "indian-grammar", "correctness", m.index, m.index + m[0].length, matchCase(m[1], "older than"), "Use “older than”", "“Elder” isn’t followed by “to”; compare ages with “older than”.");
    });
    each(/\b(superior|inferior|senior|junior|prior)\s+(than)\b/gi, t, function (m) {
      var off = m.index + m[1].length + 1; sug(ctx, "indian-grammar", "correctness", off, off + 4, "to", "Use “to”", "“" + m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + "” takes “to”, not “than”.");
    });
    each(/(^|[.!?]\s+|\n)(Myself)\s+(?=[A-Z][a-z]+)/g, t, function (m) {
      var off = m.index + m[1].length; sug(ctx, "indian-grammar", "correctness", off, off + 6, "I am", "Introduce yourself with “I am”", "“Myself” can’t be the subject. Write “I am Rahul” or “My name is Rahul”.");
    });
    each(/\b(attached|enclosed)\s+(herewith)\b/gi, t, function (m) {
      var off = m.index + m[1].length; sug(ctx, "wordy", "clarity", off, off + 9, "", "Remove “herewith”", "“Attached” already says it all.");
    });
    each(/\b(send|share|forward|attach|review|check|confirm|approve|receive|received|sending|sharing|attaching|reviewing|checking|find|sent|shared|forwarded|reviewed|checked|confirmed|approved|attached|do|implement|process|update)\s+(the same)\b(?!\s+(?:as|way|time|day|thing|one|person|file|document|email|mail|report|issue|problem|to|for))/gi, t, function (m) {
      var off = m.index + m[1].length + 1; sug(ctx, "the-same", "clarity", off, off + 8, "it", "Use “it”", "“The same” as a pronoun sounds stiff. “It” (or the thing’s name) is clearer.");
    });
    each(/\b(do|doing|did)\s+the\s+needful\b/gi, t, function (m) {
      sug(ctx, "indian-usage", "delivery", m.index, m.index + m[0].length, "take the necessary action", "Say exactly what you need", "“Do the needful” is vague. Say what action you want, or write “take the necessary action”.");
    });
  });

  // Indian usage that is fine in India but can confuse international readers (only outside the English (India) setting).
  var IE_INTL = [
    [/\b(prepone|prepones|preponed|preponing)\b/gi, function (w) { return { prepone: "bring forward", prepones: "brings forward", preponed: "brought forward", preponing: "bringing forward" }[w.toLowerCase()]; }, "“Prepone” is Indian English. Elsewhere, write “bring forward”."],
    [/\b(kindly)\b(?=\s+(?:send|share|provide|confirm|note|find|review|check|reply|revert|forward|let|do|make|give|take|keep|help|inform|advise|update|arrange|approve|process|submit|upload|sign|fill|read|look|wait|accept|excuse|bear|forgive)\b)/gi, function () { return "please"; }, "“Kindly” reads as formal or old-fashioned outside India; “please” is the usual choice."],
    [/\b(out of station)\b/gi, function () { return "out of town"; }, "“Out of station” is Indian English; most readers say “out of town”."],
    [/\b(good name)\b/gi, function () { return "name"; }, "“Good name” is Indian English; elsewhere just “name”."],
    [/\b(cousin[- ]brother|cousin[- ]sister)\b/gi, function () { return "cousin"; }, "Outside India, “cousin” covers both."],
    [/\b(co-brother)\b/gi, function () { return "brother-in-law"; }, "“Co-brother” is Indian English; “brother-in-law” is understood everywhere."],
    [/\b(updation)\b/gi, function () { return "update"; }, "“Updation” is Indian English; elsewhere “update”."],
    [/\b(timepass)\b/gi, function () { return "pastime"; }, "“Timepass” is Indian English slang."],
    [/\b(according to me)\b/gi, function () { return "in my opinion"; }, "“According to me” is Indian English; “in my opinion” is standard."],
    [/\b(passed out)\s+(?=(?:of|from)\s+(?:the\s+)?(?:[A-Za-z]+\s+){0,3}(?:college|school|university|institute|academy|IIT|IIM|NIT|BITS)\b)/gi, function () { return "graduated"; }, "Outside India, “passed out” means fainted. Write “graduated”."],
    [/\b((?:please|kindly)\s+revert|revert\s+(?:to\s+(?:me|us)|at\s+the\s+earliest|back))\b/gi, function (w) { return w.toLowerCase().indexOf("revert") === 0 ? w.replace(/revert(\s+back)?/i, "reply") : w.replace(/revert/i, "reply"); }, "In Indian English “revert” means reply; elsewhere it means to go back to an earlier state."],
    [/\b(a|any|my|some|few|small|one|many)\s+(doubts?)\s+(?=(?:about|regarding|on|in|related|with)\b)/gi, function (w) { return w.replace(/doubts?/i, function (d) { return /s$/i.test(d) ? "questions" : "question"; }); }, "In Indian English “doubt” often means “question”; elsewhere it suggests distrust."]
  ];
  function intlNumber(n, unit) {
    var v = parseFloat(n) * (/^crore/i.test(unit) ? 1e7 : 1e5);
    if (v >= 1e9 && v % 1e8 === 0) return (v / 1e9) + " billion";
    if (v >= 1e6 && v % 1e5 === 0) return (v / 1e6) + " million";
    return Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  rule("indian-usage", "delivery", function (ctx) {
    if (ctx.dialect === "en-IN") return;
    var t = ctx.text;
    IE_INTL.forEach(function (r) {
      each(r[0], t, function (m) { var rep = r[1](m[0]); if (!rep) return;
        sug(ctx, "indian-usage", "delivery", m.index, m.index + m[0].length, matchCase(m[0], rep), "Clearer for international readers", r[2]); });
    });
    each(/\b(\d+(?:\.\d+)?)\s+(lakhs?|crores?)\b/gi, t, function (m) {
      sug(ctx, "indian-usage", "delivery", m.index, m.index + m[0].length, intlNumber(m[1], m[2]), "Clearer for international readers", "Lakh (100,000) and crore (10 million) are Indian units; international readers may not know them.");
    });
    each(/\b\d{1,2}(?:,\d{2})+,\d{3}\b/g, t, function (m) {
      var v = m[0].replace(/,/g, "");
      if (v.length < 6) return;
      sug(ctx, "indian-usage", "delivery", m.index, m.index + m[0].length, v.replace(/\B(?=(\d{3})+(?!\d))/g, ","), "Use international number grouping", "Indian grouping (1,00,000) can confuse readers elsewhere; most use 100,000.");
    });
  });

  rule("double-comparative", "correctness", function (ctx) {
    each(/\b(more|most)\s+([a-z]+(?:er|est)|better|best|worse|worst)\b/gi, ctx.text, function (m) {
      var adj = m[2].toLowerCase();
      if (/^(later|super|other|over|under|after|never|ever|eager|proper|clever|tender|bitter|sober|slender|power|number|former|latter|inner|outer|upper|lower|utter)$/.test(adj)) return;
      if (/er$/.test(adj) && !/^(better|worse)$/.test(adj) && !FR.spell.known(adj.replace(/ier$/, "y").replace(/([a-z])\1er$/, "$1").replace(/er$/, "")) && !FR.spell.known(adj.replace(/r$/, ""))) return;
      if (/^(other|over|under|after|never|ever|either|neither|interest|honest|modest|earnest|eager|proper|clever|tender|bitter|sober|slender|bolder|power|answer|number|order|water|paper|player|user|customer|member|manager|computer|sister|brother|mother|father|winter|summer|cancer|forest|harvest|request|suggest|protest|contest|test|rest|west|best|chest|guest|nest|vest|pest|quest|latest|greatest)$/.test(adj) && !/^(best)$/.test(adj)) return;
      if (/est$/.test(adj) && !/^(most)$/i.test(m[1]) && adj !== "best") return;
      var d = deletion(ctx, m.index, m.index + m[1].length);
      sug(ctx, "double-comparative", "correctness", d.start, d.end, d.repl, "Remove the extra comparative", "\u201c" + m[2] + "\u201d already compares; \u201c" + m[1].toLowerCase() + "\u201d isn't needed.");
    });
  });

  rule("intro-comma", "correctness", function (ctx) {
    var rx = /(^|[.!?]\s+|\n)(However|Therefore|Moreover|Furthermore|Additionally|Unfortunately|Fortunately|Meanwhile|Nevertheless|Consequently|Otherwise|Instead|Finally|Overall|Honestly|Personally|In addition|For example|For instance|In fact|Of course|As a result|In other words|On the other hand|In conclusion|In summary|First of all)(\s+)(?=[a-zA-Z])/g;
    each(rx, ctx.text, function (m) {
      var at = m.index + m[1].length + m[2].length;
      if (/^\s*(to|not|of)\b/i.test(ctx.text.slice(at))) return;
      if (m[2] === "However" && /^\s*(much|many|hard|long|often|far|big|small|good|bad|little|few|great|difficult|large|high|low|well|badly|quickly|slowly|carefully|strong|bright|clever|smart|rich)\b/.test(ctx.text.slice(at))) return;   // "However hard we tried"
      if (/^(Overall|Instead|Finally|Personally|Honestly)$/.test(m[2]) && !/^\s+(the|we|it|this|that|I|they|our|my|there|you|he|she|everything|everyone)\b/i.test(ctx.text.slice(at))) return;
      sug(ctx, "intro-comma", "correctness", at, at, ",", "Add a comma", "Put a comma after an introductory word or phrase.", { insertAfter: "" });
    });
  });

  // ---------- deeper grammar (v6): agreement across modifiers and phrases, conditionals, modals, prepositions ----------
  var FUNCW = /^(the|a|an|this|that|these|those|my|our|your|his|her|its|their|of|and|or|but|to|in|on|at|by|for|with|from|about|into|than|as|if|so|not|no|is|are|was|were|be|been|being|has|have|had|do|does|did|will|would|can|could|should|may|might|must|shall|who|which|what|where|when|why|how|i|you|we|they|he|she|it|me|him|us|them|there|here|all|both|each|every|some|any|one|none|many|much|more|most|few|other|such|very|too|also|just|only)$/i;
  var NOT_SING = /^(people|children|men|women|police|staff|personnel|cattle|feet|teeth|mice|geese|criteria|phenomena|data|media|alumni|fish|sheep|deer|aircraft|offspring|species|series|team|family|group|crew|committee|government|audience|public|majority|minority|couple|class|band|board|jury|council|faculty|management|youth|clergy|rich|poor|young|old|elderly|injured|unemployed|wealthy|homeless|dead|living|sick|former|latter|same|rest|others?|ones?|number|lot|lots|variety|range|bunch|handful|percent|percentage|half|part|total|remainder|plenty|kind|type|sort|pair|dozen|host|multitude|proportion|fraction|third|quarter|portion|share|mass|plethora|array|mix|none|all|both|few|many|most|some|any|each)$/i;
  var SUBJUNCT = /\b(if|as if|as though|wish|wished|suppose|supposing|imagine|even if)\s+(?:[\w'’-]+\s+){0,6}$/i;
  function compoundBefore(t, i) { return /\b(and|or|nor|as well as)\s+$/i.test(t.slice(Math.max(0, i - 12), i)); }
  function prepBefore(t, i) { return /\b(of|to|for|with|in|on|at|from|by|about|into|than|like|among|between|through|under|over|during|without|within|across|after|before|against|toward|towards|upon)\s+(?:(?:all|both|some|many|most|each|any|such|these|those|the|our|their|its|his|her|my|your)\s+)?$/i.test(t.slice(Math.max(0, i - 30), i)); }
  function mp(a, b) { return FR.model && FR.model.ready() ? FR.model.pair(a, b) : 0; }
  // singular count noun that takes singular verbs, judged from the language model
  function singNoun(n) {
    n = n.toLowerCase();
    if (/(ing|ed)$/.test(n) && mp("a", n) + mp("an", n) < 20) return false;
    if (NOT_SING.test(n) || FUNCW.test(n) || /ly$/.test(n) || (/s$/.test(n) && !/(ss|us|is|sis)$/.test(n))) return false;
    if (VERB3[n] && mp("the", n) < 50) return false;
    var sg = mp(n, "is") + mp(n, "was") + mp(n, "has"), pl = mp(n, "are") + mp(n, "were") + mp(n, "have");
    var nounish = mp("a", n) + mp("an", n) + mp("the", n);
    return nounish >= 20 && sg >= 2 * (pl + 1) || (sg === 0 && pl === 0 && FR.spell.known(n) && mp("the", n) >= 5 && FR.model && FR.model.ready());
  }
  function pluralNoun(n) {
    n = n.toLowerCase(); if (!/[^s]s$/.test(n) || /(us|is|ics|news|ous|ss)$/.test(n) || NOT_SING.test(n)) return false;
    var sing = n.replace(/ies$/, "y").replace(/(ch|sh|x|ss|zz|o)es$/, "$1").replace(/s$/, "");
    if (!FR.spell.known(sing) || VERB3[sing] && mp("the", n) < 20) return false;
    return mp("a", sing) + mp("an", sing) >= 8 && mp(n, "are") + mp(n, "were") + mp(n, "have") >= mp(n, "is") + mp(n, "was") + mp(n, "has");
  }
  function clauseStartAt(t, i) { var b = t.slice(Math.max(0, i - 30), i); return /(^|[.!?;:,(\n"\u201c]\s*)$/.test(b) || /\b(and|but|or|so|that|whether|if|when|while|because|although|though|since|unless|until|after|before|where|once|whereas)\s+$/i.test(b); }
  var TO_SG = { are: "is", were: "was", have: "has", "don't": "doesn't", "don\u2019t": "doesn\u2019t", "aren't": "isn't", "weren't": "wasn't", "haven't": "hasn't" };
  var TO_PL = { is: "are", was: "were", has: "have", does: "do", "doesn't": "don't", "isn't": "aren't", "wasn't": "weren't", "hasn't": "haven't" };
  var ADV = "(?:also|still|often|always|never|only|usually|really|just|sometimes|already|now|currently|actually|certainly|clearly|definitely|probably|not)";
  rule("agreement-deep", "correctness", function (ctx) {
    var t = ctx.text;
    if (!FR.model || !FR.model.ready()) return;
    // "The protection system are" / "The measured impedance were": determiner + modifiers + singular noun + plural verb
    each(new RegExp("\\b(the|my|our|your|his|her|its|their|this|that|a|an)\\s+((?:[a-z][a-z-]*\\s+){1,3})([a-z]+)\\s+(" + ADV + "\\s+)?(are|were|have|don't|don\u2019t|aren't|weren't|haven't)\\b", "gi"), t, function (m) {
      var mods = m[2].trim().split(/\s+/), n = m[3];
      if (!clauseStartAt(t, m.index) || /^[A-Z]/.test(n) || mods.some(function (w) { return FUNCW.test(w) || /[A-Z]/.test(w) || /^(people|children|men|women|feet|teeth|mice|geese|criteria|phenomena|alumni|police|cattle|once|ago|later|now|then|here|there|already|again)$/i.test(w) || pluralNoun(w) && !/^(sales|sports|goods|arms|savings|news|works|systems|operations|communications|electronics|logistics|statistics)$/i.test(w); })) return;
      if (compoundBefore(t, m.index) || /^were$/i.test(m[5]) && SUBJUNCT.test(t.slice(Math.max(0, m.index - 60), m.index))) return;
      if (!singNoun(n)) return;
      var v = m[5], off = m.index + m[0].length - v.length;
      sug(ctx, "agreement", "correctness", off, off + v.length, matchCase(v, TO_SG[v.toLowerCase()]), "Make the verb agree", "The subject is “" + m[1].toLowerCase() + " " + m[2] + n + "”, which is singular.");
    });
    // "The contribution of the two generators are": the verb agrees with the head noun, not the noun inside the "of" phrase
    each(new RegExp("\\b(the|my|our|your|his|her|its|their|this|that|a|an)\\s+((?:[a-z][a-z-]*\\s+){0,2})([a-z]+)\\s+of\\s+((?:[a-z0-9][a-z0-9'-]*\\s+){1,5}?)(" + ADV + "\\s+)?(are|were|have|don't|don\u2019t|aren't|weren't|haven't)\\b", "gi"), t, function (m) {
      var n = m[3], inner = m[4].trim().split(/\s+/), mods = m[2] ? m[2].trim().split(/\s+/) : [];
      if (!clauseStartAt(t, m.index) || /^[A-Z]/.test(n) || mods.some(function (w) { return FUNCW.test(w); })) return;
      if (compoundBefore(t, m.index) || /^were$/i.test(m[6]) && SUBJUNCT.test(t.slice(Math.max(0, m.index - 60), m.index))) return;
      if (/^number$/i.test(n) && !/^the$/i.test(m[1])) return;
      if (inner.some(function (w) { return /^(and|or|nor|that|which|who|whom|whose|is|are|was|were|be|been|has|have|had|as well|plus|along|together)$/i.test(w); })) return;
      if (!singNoun(n)) return;
      var v = m[6], off = m.index + m[0].length - v.length;
      sug(ctx, "agreement", "correctness", off, off + v.length, matchCase(v, TO_SG[v.toLowerCase()]), "Make the verb agree", "The subject is “" + m[1].toLowerCase() + " " + m[2] + n + "”. The words after “of” describe it, so the verb stays singular.");
    });
    // "issues that needs" -> "need": a relative clause takes the number of the noun it describes
    each(new RegExp("\\b([a-z]+)\\s+(that|which|who)\\s+(" + ADV + "\\s+)?([a-z]+(?:n't|n\u2019t)?)\\b", "gi"), t, function (m) {
      var n = m[1], v = m[4], lv = v.toLowerCase().replace("\u2019", "'");
      if (/^[A-Z]/.test(n) || !pluralNoun(n)) return;
      var before = t.slice(Math.max(0, m.index - 24), m.index);
      if (/\b(one|each|every|either|neither|any|none)\s+of\s+(?:\w+\s+){0,2}$/i.test(before)) return;           // "one of the issues that needs"
      if (TO_PL[lv] && /^(is|was|has|isn't|wasn't|hasn't)$/.test(lv) && prepBefore(t, m.index) && !/\b(too many|so many|several|many|few|some|these|those)\s+$/i.test(before)) return;   // "collaboration among proteases that is"
      var fix = TO_PL[lv];
      if (!fix && /[^s]s$/.test(lv) && !/(ss|us|is)$/.test(lv)) {
        var base = lv.replace(/ies$/, "y").replace(/(ch|sh|x|ss|o)es$/, "$1");
        if (base === lv) base = lv.slice(0, -1);
        if (BASE3[lv]) fix = BASE3[lv];
        else if ((VERB3[base] || mp("to", base) >= 40) && mp("to", base) > 3 * mp("the", lv) && !pluralNoun(lv)) fix = base;
      }
      if (!fix) return;
      var off = m.index + m[0].length - v.length;
      sug(ctx, "agreement", "correctness", off, off + v.length, matchCase(v, fix), "Make the verb agree", "“" + m[2].toLowerCase() + "” refers to “" + n + "”, which is plural.");
    });
  });

  rule("conditional", "correctness", function (ctx) {
    var t = ctx.text;
    // "If I would have known" -> "If I had known"
    each(/\b(if)\s+((?:[a-z']+\s+){1,3}?)(would(?:\s+not)?\s+(?:have|of)|would['’]ve)\s+([a-z]+)\b/gi, t, function (m) {
      if (!clauseStartAt(t, m.index)) return;
      if (/\b(know|knew|wonder|wondered|ask|asked|see|sure|unsure|doubt|check|decide|tell|told|say|said|whether)\s+$/i.test(t.slice(Math.max(0, m.index - 12), m.index))) return;
      if (m[2].split(/\s+/).some(function (w) { return /^(would|will|could|that|which)$/i.test(w); })) return;
      var off = m.index + m[1].length + 1 + m[2].length, neg = /not/i.test(m[3]);
      sug(ctx, "conditional", "correctness", off, off + m[3].length, neg ? "had not" : "had", "Use “had” after “if”", "In the “if” part of a sentence about the past, use “had” + past participle (If I had known…).");
    });
    each(/\b(if)\s+I\s+(was)\s+you\b/gi, t, function (m) {
      var off = m.index + m[1].length + 3;
      sug(ctx, "conditional", "correctness", off, off + 3, "were", "Use “were”", "In “if I were you”, use “were”.");
    });
    // "I would informed" -> "I would have informed"; "would went" -> "would have gone"
    each(/\b([Ww]ould|[Cc]ould|[Ss]hould|[Mm]ight|[Mm]ust|[Ww]ill|[Cc]an)\s+((?:not|never|also|probably|definitely|certainly)\s+)?([a-z]+)\b/g, t, function (m) {
      var w = m[3], modal = m[1].toLowerCase(), part = null, base = null;
      if (/^(can|will|must|might)$/.test(modal) && /\b(the|a|an|my|your|his|her|its|our|their|this|that|some|any|no|each|every|trash|tin|spray|watering|soda|beer|paint|oil|last|free|good|strong|iron|own|with|all)\s+$/i.test(t.slice(Math.max(0, m.index - 18), m.index))) return;
      if (/ed$/.test(w) && !/eed$/.test(w) && w.length >= 5) {
        var cands = [w.slice(0, -2), w.slice(0, -1), w.slice(0, -3), w.replace(/ied$/, "y")];
        for (var i = 0; i < cands.length; i++) if (cands[i].length >= 2 && FR.spell.known(cands[i]) && mp("to", cands[i]) >= 20) { base = cands[i]; break; }
        if (!base) return; part = w;
      } else if (PART[w]) { part = PART[w]; base = ({ went: "go", came: "come", did: "do", saw: "see", ate: "eat", took: "take", gave: "give", wrote: "write", broke: "break", spoke: "speak", drank: "drink", began: "begin", ran: "run", knew: "know", drove: "drive", chose: "choose", forgot: "forget", swam: "swim", sang: "sing", rang: "ring", stole: "steal", flew: "fly", grew: "grow", threw: "throw", froze: "freeze", hid: "hide", rode: "ride", fell: "fall", wore: "wear", tore: "tear", shook: "shake", woke: "wake", showed: "show", sank: "sink" })[w];
      } else if (/^(gone|seen|done|taken|given|written|spoken|eaten|known|been|driven|chosen|forgotten|stolen|flown|grown|thrown|broken)$/.test(w)) { part = w; base = null; }
      else return;
      if (/^(will|can)$/.test(modal) && part !== w && !base) return;
      var off = m.index + m[0].length - w.length, repl;
      if (/^(will|can)$/.test(modal)) { if (!base || w === "been") return; repl = [base]; }
      else repl = ["have " + part].concat(base ? [base] : []);
      if (w === "been" && /^(will|can)$/.test(modal)) return;
      sug(ctx, "verb-form", "correctness", off, off + w.length, repl, "Fix the verb after “" + modal + "”", /^(will|can)$/.test(modal) ? "After “" + modal + "”, use the base form of the verb." : "After “" + modal + "”, use “have” + past participle for the past (" + modal + " have " + part + "), or the base form.");
    });
  });

  var PREP_FIX = { "aware about": "aware of", "afraid from": "afraid of", "responsible of": "responsible for", "interested on": "interested in", "interested about": "interested in",
    "dependent of": "dependent on", "depend of": "depend on", "depends of": "depends on", "depended of": "depended on", "married with": "married to", "proud on": "proud of",
    "similar with": "similar to", "angry on": "angry with", "consist in": null, "capable to": null, "good in": null, "emphasise on": "emphasise", "emphasize on": "emphasize",
    "comprises of": "comprises", "comprise of": "comprise", "despite of": "despite", "inspite of": "in spite of", "listen music": "listen to music", "reply me": "reply to me",
    "according with": "according to", "addicted with": "addicted to", "fond about": "fond of", "full with": "full of", "jealous on": "jealous of", "suffering with": null,
    "conscious about": "conscious of", "confident about": null, "accused for": "accused of", "insist to": "insist on", "succeed to": null, "prevent from": null };
  Object.keys(PREP_FIX).forEach(function (k) { if (!PREP_FIX[k]) delete PREP_FIX[k]; });
  var PREP_RX = phraseRx(PREP_FIX);
  rule("preposition", "correctness", function (ctx) {
    each(PREP_RX, ctx.text, function (m) {
      var k = m[0].toLowerCase(), rep = PREP_FIX[k];
      if (/^similar with$/.test(k) && /\bto\b/.test(ctx.text.slice(m.index - 20, m.index))) return;
      sug(ctx, "preposition", "correctness", m.index, m.index + m[0].length, matchCase(m[0], rep), "Use the right preposition", "The usual phrase is “" + rep + "”.");
    });
    each(/\b(good)\s+(in)\s+(math|mathematics|physics|chemistry|biology|science|history|geography|english|french|spanish|coding|programming|writing|reading|drawing|painting|music|singing|dancing|cooking|swimming|running|chess|sports|tennis|football|cricket|basketball|school|class|art|grammar|statistics|accounting|finance|economics)\b/gi, ctx.text, function (m) {
      var off = m.index + m[1].length + 1;
      sug(ctx, "preposition", "correctness", off, off + 2, "at", "Use “at”", "Use “good at” for a subject or skill.");
    });
    // "looking forward to see you" -> "seeing", "got used to wake up" -> "waking"
    var ING_MAP = { see: "seeing", be: "being", hear: "hearing", meet: "meeting", work: "working", talk: "talking", speak: "speaking", go: "going", come: "coming", get: "getting", make: "making", do: "doing", have: "having", play: "playing", learn: "learning", visit: "visiting", read: "reading", write: "writing", start: "starting", join: "joining", receive: "receiving", discuss: "discussing", review: "reviewing", try: "trying", help: "helping", wake: "waking", sleep: "sleeping", stay: "staying", live: "living", eat: "eating", deal: "dealing", handle: "handling" };
    each(/\b(look|looks|looking|looked)\s+forward\s+to\s+(see|meet|hear|work|talk|speak|go|come|get|make|do|have|be|play|learn|visit|read|write|start|join|receive|discuss|review|try|help)\b/gi, ctx.text, function (m) {
      var v = m[2].toLowerCase(), ing = ING_MAP[v], off = m.index + m[0].length - v.length;
      if (ing) sug(ctx, "verb-form", "correctness", off, off + v.length, matchCase(m[2], ing), "Use the -ing form", "After “look forward to”, use the -ing form (“" + ing + "”).");
    });
    each(/\b(?:get|gets|got|getting|(?:I|you|we|they|he|she)\s+(?:am|is|are|was|were))\s+(?:not\s+)?used\s+to\s+(wake|sleep|stay|live|eat|deal|handle)\b/gi, ctx.text, function (m) {
      var v = m[1].toLowerCase(), ing = ING_MAP[v], off = m.index + m[0].length - v.length;
      if (ing) sug(ctx, "verb-form", "correctness", off, off + v.length, matchCase(m[1], ing), "Use the -ing form", "After “used to” (meaning accustomed to), use “" + ing + "”.");
    });
    // "despite they were" -> "although they were": "despite" takes a noun, not a clause
    each(/\b(despite|in spite of)\s+(I|you|we|they|he|she|it|there)\s+(am|is|are|was|were|have|has|had|do|does|did|will|would|can|could|[a-z]+ed)\b/gi, ctx.text, function (m) {
      sug(ctx, "preposition", "correctness", m.index, m.index + m[1].length, matchCase(m[1], "although"), "Use “although” before a clause", "“" + m[1] + "” is followed by a noun (despite the delay). Before a full clause, use “although” or “despite the fact that”.");
    });
  });

  rule("common-slips", "correctness", function (ctx) {
    var t = ctx.text;
    each(/\b(I|you|we|they|he|she|it)\s+(am|is|are|was|were)\s+(agree)\b/gi, t, function (m) {
      var p = m[1].toLowerCase(), aux = m[2].toLowerCase(), rep = (aux === "was" || aux === "were") ? "agreed" : (/^(he|she|it)$/.test(p) ? "agrees" : "agree");
      var off = m.index + m[1].length + 1;
      sug(ctx, "verb-form", "correctness", off, m.index + m[0].length, rep, "Use “" + rep + "” directly", "“Agree” is a verb, so it doesn’t need “" + aux + "”.");
    });
    each(/(^|[.!?\n]\s*)(Although|Though|Even though)\s+[^.!?\n]{3,120},\s+(but)\s+/gi, t, function (m) {
      var off = m.index + m[0].length - m[3].length - 1;
      sug(ctx, "conjunction", "correctness", off - 1, off + 1, "", "Remove “but”", "“" + m[2] + "” already shows contrast, so “but” isn’t needed.");
    });
    each(/(^|[.!?\n]\s*)(Because|Since)\s+(?!of\b|\d|then\b|yesterday\b|last\b)[^.!?\n]{3,120},\s+(so)\s+(?!(?:many|much|few|little|often|well|long|far|hard|badly|good|bad|fast|soon|early|late|high|low|clear|clearly|quickly|slowly|easily|strongly|deeply|closely|widely|highly|greatly|heavily|tightly|completely|totally|very|really)\b)/gi, t, function (m) {
      var off = m.index + m[0].length - m[3].length - 1;
      sug(ctx, "conjunction", "correctness", off - 1, off + 1, "", "Remove “so”", "“" + m[2] + "” already gives the reason, so “so” isn’t needed.");
    });
    each(/\bbetween\s+(you\s+and\s+I)\b/gi, t, function (m) {
      var off = m.index + m[0].length - 1;
      sug(ctx, "pronoun", "correctness", off, off + 1, "me", "Use “me”", "After a preposition like “between”, use “you and me”.");
    });
    each(/(^|[.!?]\s+|\n)(Me\s+and\s+(him|her|them|[A-Z][a-z]+))\s+(?=(?:went|are|were|have|had|will|can|could|would|should|did|do|don't|didn't|go|came|come|saw|see|got|get|made|make|took|take|left|stay|stayed|lived|live|worked|work|played|play|met)\b)/g, t, function (m) {
      var other = { him: "He", her: "She", them: "They" }[m[3].toLowerCase()] || m[3];
      var off = m.index + m[1].length;
      sug(ctx, "pronoun", "correctness", off, off + m[2].length, other + " and I", "Use subject pronouns", "As the subject of a sentence, write “" + other + " and I”.");
    });
  });

  // "works good" -> "works well"
  rule("adverb-form", "correctness", function (ctx) {
    var V = "works|work|worked|working|performs|perform|performed|performing|runs|run|ran|running|functions|function|functioned|functioning|operates|operate|operated|operating|behaves|behave|behaved|plays|play|played|playing|sings|sing|sang|singing|writes|write|wrote|writing|cooks|cook|cooked|cooking|sleeps|sleep|slept|sleeping|speaks|speak|spoke|speaking|went|goes|go|going|handles|handled|handle|drives|drove|driving|explains|explained|copes|coped|scored|scores|sells|sold|selling|fits|fitted|responded|responds|ages|aged|recovers|recovered|turned out|turns out|went down|goes down|treated|treats|paid|pays|managed|manages";
    each(new RegExp("\\b(" + V + ")\\s+((?:so|really|very|pretty|quite|fairly|extremely)\\s+)?(good|bad)\\b(?=\\s*(?:[.,!?;:)]|$)|\\s+(?:and|but|so|now|too|enough|at|in|on|with|for|today|together|overall|again|under|when|because|if|since|all|until|this|that|last|every|yesterday|recently|lately|throughout|during|against|so far|as well)\\b)", "gi"), ctx.text, function (m) {
      if (/^(goes|go|going|went)$/i.test(m[1]) && /\b(no|a|the|for|of)\s+$/i.test(ctx.text.slice(Math.max(0, m.index - 6), m.index))) return;
      if (/\b(make|makes|made|feel|feels|felt|look|looks|looked)\s+$/i.test(ctx.text.slice(Math.max(0, m.index - 8), m.index))) return;
      var adj = m[3], off = m.index + m[0].length - adj.length, fix = /good/i.test(adj) ? "well" : "badly";
      sug(ctx, "adverb-form", "correctness", off, off + adj.length, matchCase(adj, fix), "Use an adverb", "To describe how something " + m[1].toLowerCase() + ", use “" + fix + "”, not “" + adj.toLowerCase() + "”.");
    });
  });

  // ---------- punctuation (v6): run-ons, introductory clauses, compound sentences ----------
  var SUBJ = "(?:the|this|that|these|those|my|our|your|his|her|their|its|we|they|he|she|it|I|you|there|everyone|everybody|someone|nobody)";
  var FIN = "(?:is|are|was|were|has|have|had|will|would|can|could|should|did|does|do|may|might|must|isn't|aren't|wasn't|weren't|won't|can't|couldn't|didn't|doesn't|don't|wouldn't|shouldn't|hasn't|haven't|hadn't|went|came|saw|took|gave|made|said|told|got|knew|thought|found|left|felt|kept|began|ran|wrote|became|brought|bought|sent|met|paid|stood|lost|won|held|led|spent|built|sat|fell|broke|chose|drove|ate|heard|put|set|let|cut|hit|shut|[a-z]+ed|[a-z]+s)";
  function finiteVerb(w, afterSubject) {
    w = w.toLowerCase().replace("\u2019", "'");
    if (/^(is|are|was|were|has|have|had|will|would|can|could|should|did|does|do|may|might|must|shall)$/.test(w) || /n't$/.test(w)) return true;
    if (/ed$/.test(w)) { var b = [w.slice(0, -2), w.slice(0, -1), w.replace(/ied$/, "y"), w.slice(0, -3)]; return b.some(function (x) { return x.length > 1 && mp("to", x) >= 20; }) && mp("the", w) < mp("to", b[0]) + mp("to", b[1]) + 10; }
    if (/[^s]s$/.test(w)) { var base = w.replace(/ies$/, "y").replace(/(ch|sh|x|o)es$/, "$1"); if (base === w) base = w.slice(0, -1); return (VERB3[base] || mp("to", base) >= 40) && (afterSubject ? mp("the", w) < 4 * mp("to", base) + 20 : !pluralNoun(w)); }
    return /^(went|came|saw|took|gave|made|said|told|got|knew|thought|found|left|felt|kept|began|ran|wrote|became|brought|bought|sent|met|paid|stood|lost|won|held|led|spent|built|started)$/.test(w);
  }
  // index of the main verb after a subject ("the overall system works" -> 2), or -1
  function verbAfter(subj, words) {
    var det = /^(the|this|that|these|those|my|our|your|his|her|their|its)$/i.test(subj);
    for (var i = det ? 1 : 0; i < Math.min(words.length, 5); i++) {
      var w = words[i].replace(/[^A-Za-z'\u2019-]/g, "");
      if (!w) return -1;
      if (finiteVerb(w, i > 0 || !det)) return i;
      if (FUNCW.test(w) && !/^(also|still|just|only|really|not)$/i.test(w) || /[,;:.!?]$/.test(words[i])) return -1;
    }
    return -1;
  }
  rule("run-on", "correctness", function (ctx) {
    var t = ctx.text;
    // "was late however everyone was informed" -> "was late. However, everyone was informed"
    each(new RegExp("([A-Za-z0-9)]{2,})(\\s+)(however|therefore|consequently|nevertheless|moreover|furthermore)(\\s+)(" + SUBJ + ")\\s+([^.!?;\\n]{1,60})", "gi"), t, function (m) {
      if (/^(and|or|but|is|was|are|were|be|been|it|which|that|has|have|had|will|would|can|could|should|not|also|this|them|so|do|does|did)$/i.test(m[1])) return;
      if (verbAfter(m[5], m[6].split(/\s+/)) < 0) return;
      var before = t.slice(0, m.index + m[1].length), sStart = Math.max(before.lastIndexOf(". "), before.lastIndexOf("? "), before.lastIndexOf("! "), before.lastIndexOf("\n"), -1) + 1;
      if (before.slice(sStart).trim().split(/\s+/).length < 3) return;
      var w = m[3], at = m.index + m[1].length, end = at + m[2].length + w.length + m[4].length;
      sug(ctx, "run-on", "correctness", at, end, [". " + w[0].toUpperCase() + w.slice(1).toLowerCase() + ", ", "; " + w.toLowerCase() + ", "], "Fix the run-on sentence", "“" + w[0].toUpperCase() + w.slice(1).toLowerCase() + "” starts a new sentence here. End the first sentence before it and put a comma after it.");
    });
  });
  var CLAUSE_VERBS = /^(said|say|says|told|tell|think|thinks|thought|know|knows|knew|believe|believed|hope|hoped|feel|felt|realise|realised|realize|realized|see|saw|seen|hear|heard|found|find|noticed|notice|mean|meant|guess|suppose|assume|assumed|ensure|insist|insisted|wish|show|shows|showed|claim|claimed|decided|decide|agree|agreed|explained|announced|promised|learned|learnt|understand|understood|asked|ask|wonder|wondered|that|and|or|but|if|when|because|whether|so|than|as|like|until|unless|while|where|which|who|what|how|why|before|after|since|although|though|once|whereas)$/i;
  rule("clause-comma", "correctness", function (ctx) {
    var t = ctx.text;
    ctx.sentences.forEach(function (s) {
      var st = s.start, txt = t.slice(st, s.end);
      // "Although the meeting was scheduled for 10 AM we couldn't start" -> "10 AM, we"
      var lead = txt.match(/^(Although|Though|Even though|Because|Since|If|When|Whenever|While|Whereas|After|Before|Unless|Until|Once|As soon as)\s+/);
      if (lead) {
        var rx = new RegExp("(\\S+)\\s+(I|we|you|they|he|she|it|there)\\s+(" + ADV + "\\s+)?(" + FIN + ")\\b", "g"), m;
        rx.lastIndex = lead[0].length;
        while ((m = rx.exec(txt))) {
          var words = txt.slice(lead[0].length, m.index + m[1].length).trim().split(/\s+/);
          if (/[,;:]/.test(txt.slice(0, m.index + m[1].length))) break;
          if (words.length < 3 || CLAUSE_VERBS.test(m[1]) || FUNCW.test(m[1]) || /ing$/.test(m[1]) || /[,;:]$/.test(m[1])) continue;
          if (!finiteVerb(m[4]) || /^(it|you)$/i.test(m[2]) && mp(m[1].toLowerCase(), m[2].toLowerCase()) > 5 * (mp(".", m[2].toLowerCase()) + 1) && mp(m[1].toLowerCase(), m[2].toLowerCase()) > 20) continue;   // "If you see it you" vs "When I fixed it you"
          if (!words.slice(1).some(function (w) { return finiteVerb(w.replace(/[^\w'’]/g, "")); }) && words.length < 4) continue;
          var at = st + m.index + m[1].length;
          sug(ctx, "intro-comma", "correctness", at, at, ",", "Add a comma", "Put a comma after an introductory “" + lead[1].toLowerCase() + "” clause, before the main part of the sentence.", { insertAfter: "" });
          break;
        }
      }
      // "the delay and the meeting eventually started" -> "the delay, and the meeting": two complete sentences joined by "and"/"but"
      var rx2 = new RegExp("([A-Za-z0-9)]{2,})\\s+(and|but)\\s+(" + SUBJ + ")\\s+([^\\n]{1,80})", "g"), q;
      while ((q = rx2.exec(txt))) {
        rx2.lastIndex = q.index + q[1].length + 1;
        var left = txt.slice(0, q.index + q[1].length), seg = left.split(/[,;:]/).pop().trim(), lw = seg.split(/\s+/);
        var rw = q[4].split(/[,;:.!?]/)[0].trim().split(/\s+/).filter(Boolean), vi = verbAfter(q[3], q[4].split(/\s+/));
        if (vi < 0 || lw.length < 3 || rw.length + 1 < 3) continue;
        if (/^(Although|Though|Even|Because|Since|If|When|Whenever|While|Whereas|After|Before|Unless|Until|Once|As|Between|Both|Whether)$/i.test(lw[0]) && left.indexOf(",") < 0) continue;
        if (/\b(between|both|either|neither|because|although|though|if|when|whenever|while|unless|until|whereas|since|once)\b/i.test(seg)) continue;   // the "and" may belong to a subordinate clause: stay quiet
        if (!lw.slice(1).some(function (w) { return finiteVerb(w.replace(/[^\w'’]/g, "")); })) continue;
        var tail = seg.split(/\b(?:that|which|who|whom|whether|if|when|because|although|while|since|where|such as|like|including|than)\b/i).pop().trim().split(/\s+/).filter(Boolean);
        if (!tail.slice(0).some(function (w) { return finiteVerb(w.replace(/[^\w'’]/g, "")); })) continue;        // "that the crash of '29 and the Depression were": a compound subject
        var rwords = q[4].split(/\s+/), vb = rwords[vi].replace(/[^\w'’]/g, ""), nxt = (rwords[vi + 1] || "").replace(/[^\w'’-]/g, "");
        if (/^(that|those|who)$/i.test(q[3]) || /^who$/i.test(rwords[0])) continue;
        if (/^(are|were|have|do|don't|aren't|weren't|haven't)$/i.test(vb) && vi > 0 && !/s$/.test(rwords[vi - 1])) continue;        // "the band and the phragmoplast are"
        if (/ed$/.test(vb) && nxt && (/^[A-Z]/.test(nxt) || !FUNCW.test(nxt) && mp("the", nxt.toLowerCase()) > 3 * mp("to", nxt.toLowerCase()) + 20 && !/ly$/.test(nxt))) continue;   // "the newly formed CL-I"
        if (/s$/.test(vb) && /^of$/i.test(nxt)) continue;                                                       // "the leaf surfaces of"
        if (/^(it|you|her|them|him|us|me|this|that|there)$/i.test(q[3]) && vi === 0 && !/^(is|are|was|were|has|have|had|will|would|can|could|did|does)$/i.test(q[4].split(/\s+/)[0]) && !/n't$/.test(q[4].split(/\s+/)[0])) continue;
        var at2 = st + q.index + q[1].length;
        sug(ctx, "compound-comma", "correctness", at2, at2, ",", "Add a comma before “" + q[2] + "”", "“" + q[2][0].toUpperCase() + q[2].slice(1) + "” joins two complete sentences here, so put a comma before it.", { insertAfter: "" });
      }
      // "at 10:45 AM which was quite frustrating" -> ", which": "which" refers to the whole event
      each(/(\b(?:AM|PM|am|pm|a\.m\.|p\.m\.|o['’]clock|\d+|[a-z]{3,}))(\s+)which\s+(?:(?:was|is)\s+(?:(?:quite|very|really|extremely|so|rather|a\s+bit|not|also)\s+)?([a-z]+)|(meant|means|made|makes|caused|causes|led|leads|resulted|results|gave|gives|left|leaves))\b/g, txt, function (m2) {
        var adj = m2[3];
        var timeAnte = /(AM|PM|am|pm|a\.m\.|p\.m\.|o['’]clock|\d)$/.test(m2[1]);
        if (!timeAnte && !adj) return;
        if (adj && !/(ing)$/.test(adj) && !/^(great|good|bad|odd|sad|nice|fine|unusual|unfortunate|fortunate|helpful|useful|annoying|strange|surprising|unexpected|impressive|inconvenient|expensive|ironic|typical|understandable|disappointing|frustrating|amazing|awful|lucky|unlucky|predictable|remarkable|significant|worrying|welcome|important|essential|crucial|reassuring)$/.test(adj)) return;
        if (adj && mp("a", adj) > 3 * (mp("very", adj) + mp("quite", adj) + mp("so", adj) + 1)) return;     // "which is a…" noun, not a comment
        if (/[a-z]/.test(m2[1][0]) && !/^\d/.test(m2[1]) && (FUNCW.test(m2[1]) || CLAUSE_VERBS.test(m2[1]) || !/(AM|PM|am|pm|\d)$/.test(m2[1]) && txt.slice(0, m2.index).split(/\s+/).length < 8)) return;
        var at3 = st + m2.index + m2[1].length;
        sug(ctx, "which-comma", "correctness", at3, at3 + m2[2].length, ", ", "Add a comma", "Use a comma before “which” when it comments on the whole idea before it.");
      });
    });
  });

  // ---------- British / Commonwealth spelling that depends on context (tyre, programme, metre) ----------
  rule("uk-context", "correctness", function (ctx) {
    if (!/^en-(GB|AU|IN|NZ)$/.test(ctx.dialect)) return;
    var t = ctx.text;
    each(/\b(tire|tires|Tire|Tires)\b/g, t, function (m) {
      var b = t.slice(Math.max(0, m.index - 16), m.index), a = t.slice(m.index + m[0].length, m.index + m[0].length + 14);
      var noun = /\b(a|the|flat|spare|front|rear|new|old|car|bike|bicycle|winter|summer|snow|my|your|his|her|their|our|its|two|four|worn|punctured|burst|rubber|truck|lorry|tractor|alloy|racing)\s+$/i.test(b) || /^\s+(pressure|pressures|change|changes|tread|iron|shop|fitter|wall|rotation|marks|tracks|track|size|sizes|wear|blowout|puncture)\b/i.test(a);
      if (!noun || /\b(to|never|not|will|would|soon|quickly|easily)\s+$/i.test(b)) return;
      sug(ctx, "dialect", "correctness", m.index, m.index + m[0].length, matchCase(m[0], m[0].toLowerCase() === "tire" ? "tyre" : "tyres"), "Spelling for your dialect", "In " + ctx.dialectName + ", the wheel is spelled “tyre”.");
    });
    each(/\b(program|programs|Program|Programs)\b/g, t, function (m) {
      var sb = ctx.sentences.filter(function (s) { return s.start <= m.index && s.end >= m.index; })[0] || { start: 0, end: t.length };
      var win = t.slice(Math.max(sb.start, m.index - 80), Math.min(sb.end, m.index + m[0].length + 80));
      if (/\b(computer|software|code|coding|install|installed|installs|compile|compiled|compiler|app|apps|application|script|download|downloaded|executable|python|java|javascript|binary|bug|bugs|debug|debugging|programming|programmer|programmers|laptop|laptops|PC|PCs|Windows|Linux|macOS|algorithm|function|variable|source|runs|running|crashed|crashes|launch|exe|developer|developers|interface|database|server|antivirus|spreadsheet)\b/i.test(win)) return;
      if (/\b(to|will|can|could|would|should|must|we|they|I|you)\s+$/i.test(t.slice(Math.max(0, m.index - 8), m.index))) return;   // verb: "to program the timer"
      var rep = /s$/.test(m[0]) ? "programmes" : "programme";
      sug(ctx, "dialect", "correctness", m.index, m.index + m[0].length, matchCase(m[0], rep), "Spelling for your dialect", "In " + ctx.dialectName + ", a plan, course or broadcast is a “programme”. (Keep “program” for computer software.)");
    });
    each(/(\d)(\s*)(meter|meters|kilometer|kilometers|centimeter|centimeters|millimeter|millimeters)\b/gi, t, function (m) {
      var w = m[3], off = m.index + 1 + m[2].length;
      sug(ctx, "dialect", "correctness", off, off + w.length, matchCase(w, w.replace(/meter/i, "metre")), "Spelling for your dialect", "In " + ctx.dialectName + ", the unit is spelled “metre”.");
    });
  });

  // ---------- CLARITY ----------
  var WORDY = {
    "in order to": "to", "due to the fact that": "because", "owing to the fact that": "because", "in light of the fact that": "because",
    "at this point in time": "now", "at the present time": "now", "at this moment in time": "now", "in the event that": "if",
    "for the purpose of": "for", "a large number of": "many", "a great number of": "many", "the majority of": "most", "a majority of": "most",
    "is able to": "can", "are able to": "can", "has the ability to": "can", "have the ability to": "can", "in spite of the fact that": "although",
    "despite the fact that": "although", "with regard to": "about", "in regard to": "about", "with respect to": "about", "in reference to": "about",
    "prior to": "before", "subsequent to": "after", "in close proximity to": "near", "each and every": "every", "first and foremost": "first",
    "basic fundamentals": "fundamentals", "end result": "result", "past history": "history", "future plans": "plans", "advance planning": "planning",
    "free gift": "gift", "completely eliminate": "eliminate", "absolutely essential": "essential", "unexpected surprise": "surprise",
    "added bonus": "bonus", "in actual fact": "in fact", "make a decision": "decide", "made a decision": "decided", "come to a conclusion": "conclude",
    "give consideration to": "consider", "take into consideration": "consider", "make an attempt": "try", "on a daily basis": "daily",
    "on a regular basis": "regularly", "on a weekly basis": "weekly", "on a monthly basis": "monthly", "in the near future": "soon",
    "at all times": "always", "until such time as": "until", "a number of": "several", "in a timely manner": "promptly",
    "very unique": "unique", "join together": "join", "repeat again": "repeat", "revert back": "revert", "return back": "return",
    "collaborate together": "collaborate", "final outcome": "outcome", "general consensus": "consensus", "close proximity": "proximity",
    "sum total": "total", "reason why": "reason", "whether or not": "whether", "in the process of": "", "it is important to note that": "",
    "it should be noted that": "", "it is worth noting that": "", "needless to say": "", "as a matter of fact": "in fact",
    "for all intents and purposes": "essentially", "in the amount of": "for", "a period of time": "a period", "during the course of": "during",
    "in many cases": "often", "on the grounds that": "because", "in the absence of": "without", "is indicative of": "indicates",
    "make use of": "use", "made use of": "used", "the fact that": "that", "in terms of": "in", "have a tendency to": "tend to",
    "has a tendency to": "tends to", "provide assistance to": "help", "is in need of": "needs", "are in need of": "need"
  };
  var WORDY_RX = phraseRx(WORDY);
  rule("wordy", "clarity", function (ctx) {
    each(WORDY_RX, ctx.text, function (m) {
      var rep = WORDY[m[0].toLowerCase()];
      if (rep === "") { var d = deletion(ctx, m.index, m.index + m[0].length);
        sug(ctx, "wordy", "clarity", d.start, d.end, d.repl, "Remove wordiness", "This phrase adds length without adding meaning."); return; }
      sug(ctx, "wordy", "clarity", m.index, m.index + m[0].length, matchCase(m[0], rep), "Make it concise", "“" + rep + "” says the same thing in fewer words.");
    });
  });

  var COMPLEX = {
    utilize: "use", utilizes: "uses", utilized: "used", utilizing: "using", utilization: "use", facilitate: "help", facilitates: "helps",
    commence: "start", commenced: "started", terminate: "end", terminated: "ended", endeavor: "try", ascertain: "find out", approximately: "about",
    demonstrate: "show", demonstrates: "shows", sufficient: "enough", numerous: "many", purchase: "buy", purchased: "bought", assist: "help",
    assistance: "help", obtain: "get", obtained: "got", individuals: "people", methodology: "method", leverage: "use", regarding: "about",
    additional: "more", "in lieu of": "instead of", subsequently: "later", initiate: "start", initiated: "started", endeavour: "try",
    remuneration: "pay", modification: "change", modifications: "changes", optimal: "best", aforementioned: "this", henceforth: "from now on",
    notwithstanding: "despite", "with the exception of": "except", accordingly: "so", inquire: "ask", disseminate: "share", expedite: "speed up"
  };
  var COMPLEX_RX = phraseRx(COMPLEX);
  rule("simpler-word", "clarity", function (ctx) {
    if (ctx.goals.audience === "expert") return;
    each(COMPLEX_RX, ctx.text, function (m) {
      var lw = m[0].toLowerCase();
      if (ctx.goals.audience === "knowledgeable" && !/^utiliz/.test(lw)) return;
      sug(ctx, "simpler-word", "clarity", m.index, m.index + m[0].length, matchCase(m[0], COMPLEX[lw]), "Choose a simpler word", "A plainer word is easier for your audience to read.");
    });
  });

  var IRREG = "been|done|made|taken|given|written|seen|known|shown|told|found|held|kept|left|lost|paid|sent|built|bought|brought|caught|taught|thought|sold|spent|won|chosen|driven|eaten|forgotten|hidden|stolen|broken|spoken|woken|frozen|drawn|grown|thrown|worn|torn|sworn|begun|run|sung|rung|drunk|swum|hit|cut|put|set|shut|hurt|read|led|fed|met|felt|dealt|meant|understood|forgiven|beaten|bitten|ridden|risen|shaken|undertaken|overlooked|done";
  var PASSIVE = new RegExp("\\b(am|is|are|was|were|be|been|being)\\s+(?:(?:not|also|often|never|always|already|usually|then|still|now|being)\\s+)?((?:[a-z]+ed)|(?:" + IRREG + "))\\b(\\s+by\\b)?", "gi");
  var NOT_PARTICIPLE = /^(need|used|interested|tired|excited|bored|married|worried|surprised|pleased|concerned|based|located|supposed|related|scared|prepared|qualified|limited|required|involved|advanced|detailed|experienced|dedicated|talented|complicated|sophisticated|educated|determined|committed|satisfied|embarrassed|frustrated|disappointed|confused|amazed|exhausted|engaged|aged|red|bed|shed|seed|feed|speed|weed|hundred|naked|wicked|sacred|rugged|ragged|wretched|beloved|crooked|learned|blessed|alleged|ashamed|closed|fixed|mixed|done|read|set|put|cut|hit|led|met|used|unemployed|employed|allowed|expected|connected|focused|located|designed|intended|included)$/i;
  rule("passive", "clarity", function (ctx) {
    if (ctx.goals.intent === "story" || ctx.goals.domain === "creative") return;
    var agentOnly = ctx.goals.domain === "academic" || ctx.goals.domain === "technical";
    each(PASSIVE, ctx.text, function (m) {
      if (agentOnly && !m[3]) return;
      if (!m[3] && NOT_PARTICIPLE.test(m[2])) return;
      if (!m[3] && /^(been)$/i.test(m[2])) return;
      var endIdx = m.index + m[0].length, sent = null;
      if (m[3]) {
        for (var i = 0; i < ctx.sentences.length; i++) {
          var s = ctx.sentences[i];
          if (m.index >= s.start && endIdx <= s.end) { sent = s; break; }
        }
      }
      var extra = m[3] && sent ? { aiAction: "active", sentence: sent } : null;
      sug(ctx, "passive", "clarity", m.index, endIdx, null, "Consider active voice", "Passive voice can hide who is doing what. Try making the doer the subject.", extra);
    });
  });

  rule("long-sentence", "clarity", function (ctx) {
    var limit = { general: 25, knowledgeable: 30, expert: 40 }[ctx.goals.audience] || 30;
    if (ctx.goals.intent === "convince") limit = Math.max(20, limit - 4);
    ctx.sentences.forEach(function (s) {
      var n = (ctx.text.slice(s.start, s.end).match(/\b[\w'-]+\b/g) || []).length;
      if (n > limit) sug(ctx, "long-sentence", "clarity", s.start, s.end, null, "Shorten this long sentence", "This sentence has " + n + " words. Splitting it makes it easier to follow.", { aiAction: "shorten", whole: true });
    });
  });

  rule("filler", "clarity", function (ctx) {
    each(/\b(basically|literally|actually|really|totally|essentially|definitely|honestly|just)(?=,?\s+[a-zA-Z])/gi, ctx.text, function (m) {
      var w = m[1].toLowerCase();
      if (w === "just" && !/^(just)\s+(wanted|want|checking|following|letting|a quick|to let|to check|to follow)/i.test(ctx.text.slice(m.index))) return;
      if (w === "really" && /^really\s+(good|bad|big|small|important|happy|nice|great|hard|fast|slow|old|cold|hot|interesting|tired|busy)/i.test(ctx.text.slice(m.index))) return; // handled by intensifier
      var d = deletion(ctx, m.index, m.index + m[1].length);
      sug(ctx, "filler", "clarity", d.start, d.end, d.repl, "Remove the filler word", "“" + m[1] + "” rarely adds meaning here.");
    });
  });

  // ---------- ENGAGEMENT ----------
  var INTENSE = {
    good: "excellent", bad: "terrible", big: "huge", small: "tiny", important: "crucial", happy: "delighted", tired: "exhausted", hard: "difficult",
    difficult: "challenging", easy: "effortless", fast: "rapid", quickly: "rapidly", old: "ancient", clear: "obvious", scared: "terrified",
    hungry: "starving", angry: "furious", beautiful: "gorgeous", interesting: "fascinating", cold: "freezing", hot: "scorching", large: "enormous",
    smart: "brilliant", nice: "lovely", busy: "swamped", funny: "hilarious", quiet: "silent", loud: "deafening", sad: "heartbroken", great: "superb",
    pretty: "stunning", ugly: "hideous", rich: "wealthy", poor: "destitute", sure: "certain", careful: "meticulous", surprised: "astonished",
    many: "countless", often: "frequently", bright: "dazzling", dirty: "filthy", clean: "spotless", short: "brief", long: "lengthy", serious: "grave", simple: "straightforward"
  };
  rule("intensifier", "engagement", function (ctx) {
    var rx = /\b(very|really|extremely|so)\s+([a-z]+)\b/gi, mm;
    while ((mm = rx.exec(ctx.text))) { rx.lastIndex = mm.index + mm[1].length + 1; (function (m) {
      var adj = m[2].toLowerCase(), rep = INTENSE[adj];
      if (!rep) return;
      if (m[1].toLowerCase() === "so" && /^(that|much|many|far)$/.test(adj)) return;
      sug(ctx, "intensifier", "engagement", m.index, m.index + m[0].length, matchCase(m[0], rep), "Choose a stronger word", "One vivid word is more engaging than “" + m[1].toLowerCase() + " " + adj + "”.");
    })(mm); }
  });

  var BLAND = {
    good: ["solid", "strong", "excellent", "valuable"], great: ["excellent", "remarkable", "outstanding"], nice: ["pleasant", "lovely", "thoughtful"],
    bad: ["poor", "weak", "harmful"], interesting: ["intriguing", "compelling", "notable"], amazing: ["remarkable", "impressive", "astonishing"],
    awesome: ["excellent", "impressive", "fantastic"], important: ["essential", "significant", "key"], big: ["large", "major", "substantial"],
    things: ["items", "details", "points"], stuff: ["material", "items", "things"], hard: ["difficult", "demanding", "tough"],
    happy: ["glad", "pleased", "delighted"], show: ["reveal", "demonstrate", "highlight"], help: ["support", "assist", "aid"],
    get: ["receive", "obtain", "gain"], use: ["apply", "employ", "rely on"], make: ["create", "build", "produce"], said: ["noted", "explained", "stated"]
  };
  rule("overused", "engagement", function (ctx) {
    var counts = {}, flagged = {};
    each(/\b([a-z]+)\b/g, ctx.text, function (m) {
      var w = m[1];
      if (!BLAND[w]) return;
      counts[w] = (counts[w] || 0) + 1;
      var always = w === "stuff" || w === "awesome";
      if ((counts[w] >= 3 || (always && counts[w] >= 1)) && (flagged[w] || 0) < 3) {
        flagged[w] = (flagged[w] || 0) + 1;
        sug(ctx, "overused", "engagement", m.index, m.index + w.length, BLAND[w], "Vary your word choice", always ? "“" + w + "” is vague. A precise word lands better." : "You've used “" + w + "” " + counts[w] + " times. Try a synonym.");
      }
    });
  });

  rule("sentence-starts", "engagement", function (ctx) {
    var prev = null, run = 0;
    ctx.sentences.forEach(function (s) {
      var w = (ctx.text.slice(s.start, s.end).match(/^[^A-Za-z]*([A-Za-z']+)/) || [])[1];
      w = w ? w.toLowerCase() : null;
      if (w && w === prev) run++; else run = 1;
      prev = w;
      if (run === 3) sug(ctx, "sentence-starts", "engagement", s.start, s.start + w.length, null, "Vary your sentence openings", "Three sentences in a row start with “" + w + "”.", { aiAction: "vary", whole: true, sentence: s });
    });
  });

  // ---------- DELIVERY ----------
  var HEDGES = {
    "I just wanted to": "I wanted to", "just wanted to": "wanted to", "I was wondering if you could": "Could you", "I was just wondering if": "",
    "I was wondering if": "", "I think that": "", "I think": "", "I believe that": "", "I feel like": "", "I guess": "", "sort of": "", "kind of": "",
    "if that makes sense": "", "in my opinion": "", "it seems like": "", "I'm not sure, but": "", "I may be wrong, but": "", "hopefully": "",
    "Sorry to bother you, but": "", "sorry for the late reply": "thank you for your patience", "sorry for the delay": "thank you for your patience",
    "does that make sense?": "let me know if you have questions."
  };
  var HEDGE_RX = phraseRx(HEDGES);
  rule("hedging", "delivery", function (ctx) {
    if ((ctx.goals.formality === "informal" || ctx.goals.domain === "casual") && ctx.goals.intent !== "convince") return;
    each(HEDGE_RX, ctx.text, function (m) {
      var key = Object.keys(HEDGES).filter(function (k) { return k.toLowerCase() === m[0].toLowerCase(); })[0];
      var rep = HEDGES[key];
      if (/^(sort|kind) of$/i.test(m[0]) && /\b(a|an|the|this|that|what|some|any|every|one|same|which|these|those|my|your|our|their|his|her|its|of)\s+$/i.test(ctx.text.slice(Math.max(0, m.index - 8), m.index))) return;
      if (rep === "") { var d = deletion(ctx, m.index, m.index + m[0].length);
        sug(ctx, "hedging", "delivery", d.start, d.end, d.repl, "Sound more confident", "Hedging makes your point sound less certain than it is."); return; }
      sug(ctx, "hedging", "delivery", m.index, m.index + m[0].length, matchCase(m[0], rep), "Sound more confident", "A direct phrasing reads as more assured.");
    });
  });

  var CONTRACTIONS = {
    "don't": "do not", "doesn't": "does not", "didn't": "did not", "can't": "cannot", "won't": "will not", "isn't": "is not", "aren't": "are not",
    "wasn't": "was not", "weren't": "were not", "haven't": "have not", "hasn't": "has not", "hadn't": "had not", "couldn't": "could not",
    "wouldn't": "would not", "shouldn't": "should not", "I'm": "I am", "I've": "I have", "I'll": "I will", "I'd": "I would", "we're": "we are",
    "we've": "we have", "we'll": "we will", "they're": "they are", "they've": "they have", "they'll": "they will", "you're": "you are",
    "you've": "you have", "you'll": "you will", "it's": "it is", "that's": "that is", "there's": "there is", "let's": "let us", "what's": "what is"
  };
  var INFORMAL = {
    gonna: "going to", wanna: "want to", gotta: "have to", kinda: "somewhat", sorta: "somewhat", yeah: "yes", yep: "yes", nope: "no",
    "a lot of": "many", lots: "many", kids: "children", guy: "person", stuff: "material", okay: "acceptable", ok: "acceptable", thanks: "thank you",
    hey: "hello", awesome: "excellent", cool: "good", tons: "a great deal", "pretty much": "largely", "figure out": "determine", asap: "as soon as possible",
    fyi: "for your information", btw: "by the way", "check out": "review", "get back to": "respond to", "a bunch of": "several", super: "very", totally: "completely",
    "loads of": "many", "heaps of": "many", "a load of": "a large number of", "get them sorted": "please have them resolved", "get it sorted": "please have it resolved", "get this sorted": "please have this resolved",
    "sort out": "resolve", "sorted out": "resolved", "need fixing": "need to be fixed", "needs fixing": "needs to be fixed", "run into problems": "encounter problems", "run into issues": "encounter issues",
    "let me know": "please let me know", "touch base": "speak", "reach out to": "contact", "a heads-up": "advance notice", "ASAP": "as soon as possible", "go over": "review", "went over": "reviewed",
    "sent over": "sent", "get back to you": "respond to you", "find out": "determine", "make sure": "ensure", "big": "significant"
  };
  var INFORMAL_RX = phraseRx(INFORMAL);
  var CONTR_RX = new RegExp("\\b(" + Object.keys(CONTRACTIONS).map(esc).join("|").replace(/'/g, "['’]") + ")(?![\\w])", "gi");
  rule("formality", "delivery", function (ctx) {
    var f = ctx.goals.formality, academic = ctx.goals.domain === "academic";
    if (f === "formal" || academic) {
      each(CONTR_RX, ctx.text, function (m) {
        var key = m[0].replace(/’/g, "'"), rep = null;
        for (var k in CONTRACTIONS) if (k.toLowerCase() === key.toLowerCase()) rep = CONTRACTIONS[k];
        if (rep) sug(ctx, "formality", "delivery", m.index, m.index + m[0].length, matchCase(m[0], rep), "Avoid contractions", "Your goals are set to formal writing.");
      });
      each(INFORMAL_RX, ctx.text, function (m) {
        var rep = INFORMAL[m[0].toLowerCase()];
        sug(ctx, "formality", "delivery", m.index, m.index + m[0].length, matchCase(m[0], rep), "Use a more formal word", "“" + m[0] + "” reads as casual for a formal document.");
      });
      each(/(\w)!(?=\s|$)/g, ctx.text, function (m) {
        sug(ctx, "formality", "delivery", m.index + 1, m.index + 2, ".", "Tone down the exclamation", "Exclamation marks feel informal in formal writing.");
      });
    } else if (f !== "informal" && ctx.goals.domain !== "casual") {
      each(/\b(gonna|wanna|gotta|kinda|sorta)\b/gi, ctx.text, function (m) {
        sug(ctx, "formality", "delivery", m.index, m.index + m[0].length, matchCase(m[0], INFORMAL[m[0].toLowerCase()]), "Avoid slang", "This spelling is very informal.");
      });
      each(/\s(for real|no cap|lowkey|highkey|tbh|ngl|lol)(?=[.!?,]|\s|$)/gi, ctx.text, function (m) {
        var d = deletion(ctx, m.index + 1, m.index + m[0].length);
        sug(ctx, "formality", "delivery", d.start, d.end, d.repl, "Avoid slang", "\u201c" + m[1] + "\u201d is very casual for most writing.");
      });
    }
  });

  var INCLUSIVE = {
    chairman: "chairperson", chairmen: "chairpersons", mankind: "humankind", manpower: "workforce", "man-hours": "person-hours", policeman: "police officer",
    policemen: "police officers", fireman: "firefighter", firemen: "firefighters", businessman: "businessperson", businessmen: "businesspeople",
    salesman: "salesperson", salesmen: "salespeople", spokesman: "spokesperson", stewardess: "flight attendant", mailman: "mail carrier",
    "hi guys": "hi everyone", "hey guys": "hi everyone", "you guys": "you all", blacklist: "blocklist", whitelist: "allowlist",
    blacklisted: "blocklisted", whitelisted: "allowlisted", "sanity check": "quick check", "man-made": "artificial", "crazy": "wild",
    "lame": "weak", "grandfathered": "legacy", "cripple": "hinder", "crippled": "hindered"
  };
  var INCL_RX = phraseRx(INCLUSIVE);
  rule("inclusive", "delivery", function (ctx) {
    each(INCL_RX, ctx.text, function (m) {
      sug(ctx, "inclusive", "delivery", m.index, m.index + m[0].length, matchCase(m[0], INCLUSIVE[m[0].toLowerCase()]), "Use inclusive language", "This alternative includes every reader.");
    });
  });

  FR.rules = { list: R, CONTRACTIONS: CONTRACTIONS, INFORMAL: INFORMAL, WORDY: WORDY, COMPLEX: COMPLEX, HEDGES: HEDGES, INTENSE: INTENSE, matchCase: matchCase, phraseRx: phraseRx };
})(window.FR = window.FR || {});
