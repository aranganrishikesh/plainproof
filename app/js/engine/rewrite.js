/* Plainproof offline rewriter: deterministic rewrites used when no AI key is set. */
(function (FR) {
  "use strict";
  function base(text, goals, opts, disabled) {
    opts = opts || {};
    return FR.checker.check(text, { goals: goals || opts.goals || {}, settings: opts.settings || {}, dictionary: opts.dictionary || [], disabledRules: disabled || opts.disabledRules }).suggestions;
  }
  function tidy(t, keepLeadLower) {
    t = t.replace(/[^\S\n]{2,}/g, " ").replace(/\s+([,.;!?])/g, "$1");
    t = t.replace(/([.!?]\s+)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    if (!keepLeadLower) t = t.replace(/^([a-z])/, function (m, a) { return a.toUpperCase(); });
    return t.trim();
  }
  function replaceMap(t, map) {
    var rx = FR.rules.phraseRx(map);
    return t.replace(rx, function (m) { return FR.rules.matchCase(m, map[m.toLowerCase()]); });
  }
  function splitLong(t) {
    return t.replace(/([^.!?]{50,}?)(,\s+(?:and|but|so|which|while|whereas)\s+|;\s+|\s+\u2014\s+)([^.!?]{18,}[.!?]?)/g, function (m, a, sep, b) {
      var conj = (sep.match(/and|but|so|which|while|whereas/) || [""])[0];
      var lead = conj === "but" ? "However, " : conj === "so" ? "As a result, " : conj === "which" ? "This " : conj === "while" || conj === "whereas" ? "Meanwhile, " : "";
      var rest = lead && /^[A-Z]/.test(b) && !/^(I|I['’]|Dr\.|Mr\.|Ms\.|Mrs\.)\b/.test(b) ? b[0].toLowerCase() + b.slice(1) : b;
      return a + ". " + lead + (lead ? rest : b[0].toUpperCase() + b.slice(1));
    });
  }
  var TO_SUBJ = { me: "I", him: "he", her: "she", us: "we", them: "they" };
  var TO_OBJ = { i: "me", he: "him", she: "her", we: "us", they: "them" };
  var IRREG_ACTIVE = { eaten: ["ate", "eats"], written: ["wrote", "writes"], taken: ["took", "takes"], given: ["gave", "gives"], seen: ["saw", "sees"], made: ["made", "makes"], done: ["did", "does"], built: ["built", "builds"], bought: ["bought", "buys"], sent: ["sent", "sends"], found: ["found", "finds"], held: ["held", "holds"], kept: ["kept", "keeps"], told: ["told", "tells"], shown: ["showed", "shows"], known: ["knew", "knows"], broken: ["broke", "breaks"], chosen: ["chose", "chooses"], driven: ["drove", "drives"], spoken: ["spoke", "speaks"], stolen: ["stole", "steals"], drawn: ["drew", "draws"], thrown: ["threw", "throws"], worn: ["wore", "wears"], won: ["won", "wins"], lost: ["lost", "loses"], paid: ["paid", "pays"], led: ["led", "leads"], met: ["met", "meets"], read: ["read", "reads"], sold: ["sold", "sells"], spent: ["spent", "spends"], caught: ["caught", "catches"], taught: ["taught", "teaches"], brought: ["brought", "brings"], thought: ["thought", "thinks"], left: ["left", "leaves"], run: ["ran", "runs"], understood: ["understood", "understands"], undertaken: ["undertook", "undertakes"], overlooked: ["overlooked", "overlooks"] };
  function passiveToActive(t) {
    return t.replace(/(^|[.!?\n]\s*|(?:^|[^.!?\n]{3,}?),\s+)([^.!?\n,]{1,60}?)\s+\b(am|is|are|was|were|has been|have been|had been|will be|can be|could be|should be|would be)\s+(?:(not|also|often|always|already|never)\s+)?([a-z]+)\s+by\s+([^.!?\n,;]{1,60}?)(\s+(?:because|since|when|while|after|before|although|though|if|unless|so that|in order to|for|with|on|at|in|to|due to)\b[^.!?\n]*)?([.!?,;]?)$/gi, function (m, lead, subj, aux, adv, part, agent, tail, punct) {
      var lp = part.toLowerCase(), la = aux.toLowerCase();
      var subjClean = TO_OBJ[subj.trim().toLowerCase()] || (subj.trim() === subj.trim().toUpperCase() ? subj.trim() : subj.trim().replace(/^[A-Z][a-z]+/, function (w) { return /^(I|Dr|Mr|Ms|Mrs|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)$/.test(w) ? w : w.toLowerCase(); }));
      var agTrim = agent.trim();
      var agSubj = TO_SUBJ[agTrim.toLowerCase()] || agTrim;
      var agOut = lead && !/[.!?]\s*$/.test(lead) && !/^(I|Dr|Mr|Ms|Mrs)\b/.test(agSubj) ? agSubj[0].toLowerCase() + agSubj.slice(1) : agSubj[0].toUpperCase() + agSubj.slice(1);
      var pluralSubj = /^(we|they|you|i)$/i.test(agSubj) || (/[^s]s$/i.test(agSubj) && !/(ss|us|is)$/i.test(agSubj));
      var base = IRREG_ACTIVE[lp] ? IRREG_ACTIVE[lp][1].replace(/s$/, "") : (lp.replace(/ied$/, "y").replace(/([bcdfghjklmnpqrstvwxyz])\1ed$/, "$1").replace(/ed$/, ""));
      if (!IRREG_ACTIVE[lp] && !/ed$/.test(lp)) return m;
      if (!IRREG_ACTIVE[lp]) {
        if (base === "us" || base === "bas" || base === "clos" || base === "caus" || base === "plac" || base === "prov" || base === "mov" || base === "sav" || base === "serv" || base === "chang" || base === "forc" || base === "not" || base === "rat" || base === "dat") base += "e";
        else if (!FR.spell.known(base) && FR.spell.known(base + "e")) base += "e";
        else if (FR.spell.known(base + "e") && FR.model && FR.model.ready() && FR.model.pair("to", base + "e") > 3 * (FR.model.pair("to", base) + 1)) base += "e";
      }
      var verb;
      if (/^(am|is|are)$/.test(la)) {
        verb = IRREG_ACTIVE[lp] ? (pluralSubj ? base : IRREG_ACTIVE[lp][1]) : (pluralSubj ? base : (/(s|sh|ch|x|z|o)$/.test(base) ? base + "es" : /[^aeiou]y$/.test(base) ? base.slice(0, -1) + "ies" : base + "s"));
      } else if (/^(was|were)$/.test(la)) {
        verb = IRREG_ACTIVE[lp] ? IRREG_ACTIVE[lp][0] : lp;
      } else if (/^(has been|have been)$/.test(la)) {
        verb = (pluralSubj ? "have " : "has ") + lp;
      } else if (la === "had been") {
        verb = "had " + lp;
      } else {
        verb = la.replace(/\s+be$/, "") + " " + base;
      }
      var advTxt = adv ? adv.toLowerCase() + " " : "";
      if (advTxt === "not " && /^(am|is|are|was|were)$/.test(la)) {
        verb = (/^(was|were)$/.test(la) ? "did not " : pluralSubj ? "do not " : "does not ") + base;
        advTxt = "";
      }
      return lead + agOut + " " + advTxt + verb + " " + subjClean + (tail || "") + punct;
    });
  }
  var EXPAND = {}; Object.keys(FR.rules.CONTRACTIONS).forEach(function (k) { EXPAND[k] = FR.rules.CONTRACTIONS[k]; });
  var CONTRACT = {}; Object.keys(EXPAND).forEach(function (k) { if (!/let us/.test(EXPAND[k])) CONTRACT[EXPAND[k]] = k; });
  var OPT_THAT = /\b(said|say|says|think|thinks|thought|know|knows|knew|believe|believes|believed|hope|hopes|hoped|feel|feels|felt|find|finds|found|see|sees|saw|hear|hears|heard|mean|means|meant|ensure|ensures|notice|notices|noticed|realize|realizes|realized|realise|realises|realised|assume|assumes|assumed|suppose|supposes|supposed|guess|guesses|guessed|agree|agrees|agreed|show|shows|showed|prove|proves|proved|suggest|suggests|suggested|remember|remembers|remembered|forget|forgets|forgot|understand|understands|understood|expect|expects|expected)\s+(that)\s+(?=(?:we|you|they|he|she|it|I)\b)/gi;

  var ops = {
    improve: function (t, opts) {
      for (var pass = 0; pass < 3; pass++) {                      // fixes can reveal new ones ("Their is" -> "There is" -> "There are")
        var next = FR.checker.applyAll(t, base(t, null, opts), function (s) { return s.cat !== "engagement" || s.rule === "intensifier"; });
        if (next === t) break; t = next;
      }
      return t;
    },
    shorten: function (t, opts) {
      t = FR.checker.applyAll(t, base(t, { formality: "neutral" }, opts, ["sentence-capital"]), function (s) { return /wordy|filler|hedging|repeated|spelling|confused|a-an|agreement|spacing/.test(s.rule); });
      t = replaceMap(t, FR.rules.COMPLEX);
      t = t.replace(/\b(will|would) be able to\b/gi, "$1")
        .replace(/\b(?:very|really|somewhat|extremely)\s+|\bquite\s+(?!a\s+few\b)|\brather\s+(?!than\b)/gi, "")
        .replace(OPT_THAT, "$1 ");
      return splitLong(t);
    },
    formal: function (t, opts) {
      t = ops.improve(t, opts);
      t = t.replace(/\b(it|that|there|what)['’]s\s+(been|got)\b/gi, function (m, p, v) { return p + " has " + v; });
      t = replaceMap(t, EXPAND);
      t = replaceMap(t, FR.rules.INFORMAL).replace(/\bplease\s+please\b/gi, function (m) { return m.split(/\s+/)[0]; });
      return ops.improve(t.replace(/!+/g, "."), opts);
    },
    friendly: function (t, opts) {
      t = ops.improve(t, opts);
      var rx = FR.rules.phraseRx(CONTRACT);
      t = t.replace(rx, function (m, _1, off, str) {
        if (/^(?:[.!?,;:\n]|$)/.test(str.slice(off + m.length, off + m.length + 1))) return m;
        return FR.rules.matchCase(m, CONTRACT[m.toLowerCase()]);
      });
      t = t.replace(/^(Dear [^,\n]+,)/, function (m) { return m.replace("Dear", "Hi"); });
      return t.replace(/\bRegards,/g, "Thanks so much,").replace(/\bSincerely,/g, "Best,");
    },
    confident: function (t, opts) {
      t = ops.improve(t, opts);
      return FR.checker.applyAll(t, base(t, { formality: "neutral", intent: "convince" }, opts), function (s) { return s.rule === "hedging" || s.rule === "filler"; }).replace(/\bwill be able to\b/gi, "will").replace(/\b(might|may)\s+be able to\b/gi, "can").replace(/\bI hope to\b/g, "I will");
    },
    simplify: function (t, opts) { t = ops.improve(t, opts); t = replaceMap(t, FR.rules.COMPLEX); return splitLong(t); },
    active: function (t, opts) { return ops.improve(passiveToActive(ops.improve(t, opts)), opts); },
    vary: function (t, opts) {
      t = ops.improve(t, opts).trim();
      if (/^(In addition|Additionally|Moreover|Furthermore|Beyond that),?\s+/i.test(t)) return t;
      var body = /^[A-Z][a-z]/.test(t) && !/^(I|Dr\.|Mr\.|Ms\.|Mrs\.)\b/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
      return "In addition, " + body;
    }
  };
  function rewrite(kind, text, opts) {
    if (!ops[kind]) return null;
    var lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
    var keepLeadLower = /^[a-z]/.test(text.trim()) && (kind === "shorten" || (opts && opts.isSelection));
    var out = ops[kind](text, keepLeadLower ? Object.assign({ disabledRules: ["sentence-capital"] }, opts || {}) : opts);
    return lead + tidy(out, keepLeadLower) + trail;
  }
  FR.rewrite = { run: rewrite, supports: function (k) { return !!ops[k]; } };
})(window.FR = window.FR || {});
