/* Plainproof tone detector: weighted cue lexicon, our own tone set and emoji. */
(function (FR) {
  "use strict";
  var TONES = {
    confident:   { emoji: "💪", label: "Confident",   cues: ["will", "certainly", "clearly", "definitely", "we can", "i'm confident", "i am confident", "guarantee", "ensure", "committed", "decided", "plan to", "proven", "strong"] },
    friendly:    { emoji: "😊", label: "Friendly",    cues: ["hi", "hey", "hello", "hope you", "glad", "happy to", "great to", "love", "cheers", "warmly", "welcome", "nice to", "feel free", ":)", "😊"] },
    formal:      { emoji: "🎩", label: "Formal",      cues: ["dear", "sincerely", "regards", "furthermore", "therefore", "accordingly", "hereby", "pursuant", "kindly", "respectfully", "we acknowledge", "please find", "in accordance"] },
    informal:    { emoji: "👋", label: "Casual",      cues: ["gonna", "wanna", "yeah", "lol", "btw", "kinda", "stuff", "cool", "awesome", "guys", "yep", "nope", "haha", "!"] },
    appreciative:{ emoji: "🙏", label: "Appreciative", cues: ["thank", "thanks", "grateful", "appreciate", "appreciated", "gratitude", "kind of you", "means a lot"] },
    optimistic:  { emoji: "🌟", label: "Optimistic",  cues: ["excited", "looking forward", "opportunity", "hopeful", "bright", "promising", "progress", "improve", "great news", "can't wait", "thrilled"] },
    concerned:   { emoji: "😟", label: "Concerned",   cues: ["concern", "concerned", "worried", "worry", "unfortunately", "issue", "problem", "risk", "afraid", "delay", "unable", "failed", "disappointing"] },
    apologetic:  { emoji: "😔", label: "Apologetic",  cues: ["sorry", "apologize", "apologise", "apologies", "my mistake", "my fault", "regret", "forgive", "excuse"] },
    tentative:   { emoji: "🤔", label: "Tentative",   cues: ["maybe", "perhaps", "i think", "i guess", "might", "possibly", "not sure", "i wonder", "kind of", "sort of", "hopefully", "just wanted"] },
    direct:      { emoji: "🎯", label: "Direct",      cues: ["need", "must", "required", "immediately", "asap", "by friday", "by tomorrow", "deadline", "now", "do not", "don't", "please send", "make sure"] },
    curious:     { emoji: "🔍", label: "Curious",     cues: ["?", "wonder", "curious", "how", "why", "what if", "could you explain", "interested"] },
    disapproving:{ emoji: "😒", label: "Disapproving", cues: ["unacceptable", "disappointed", "frustrated", "should have", "again", "not okay", "annoyed", "ridiculous", "poor", "careless"] }
  };
  Object.keys(TONES).forEach(function (k) {
    TONES[k].rx = TONES[k].cues.map(function (c) {
      var esc = c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return /^\W+$/.test(c) ? new RegExp(esc, "g") : new RegExp("\\b" + esc + "\\b", "g");
    });
  });
  function detect(text) {
    var t = " " + text.toLowerCase().replace(/[‘’]/g, "'") + " ";
    if (text.trim().length < 150) return { ready: false, tones: [] };
    var scores = {}, words = Math.max(20, (t.match(/\w+/g) || []).length);
    Object.keys(TONES).forEach(function (k) {
      var n = 0, rxs = TONES[k].rx;
      for (var i = 0; i < rxs.length; i++) { var m = t.match(rxs[i]); if (m) n += m.length; }
      scores[k] = n / words * 100;
    });
    var contractions = (t.match(/\b\w+'(t|re|ll|ve|m|d)\b/g) || []).length;
    scores.informal += contractions / words * 40;
    if (words >= 20 && scores.informal < 0.5 && scores.apologetic < 0.5) scores.formal += Math.max(0, 0.8 - contractions / words * 40);
    var excl = (text.match(/!/g) || []).length; scores.friendly += excl / words * 60;
    var list = Object.keys(scores).map(function (k) { return { id: k, label: TONES[k].label, emoji: TONES[k].emoji, score: scores[k] }; })
      .filter(function (x) { return x.score > 0.4; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
    if (!list.length) list = [{ id: "neutral", label: "Neutral", emoji: "😐", score: 1 }];
    var top = list[0].score;
    list.forEach(function (x) { x.intensity = Math.max(0.2, Math.min(1, x.score / Math.max(top, 3))); });
    return { ready: true, tones: list };
  }
  FR.tone = { detect: detect, TONES: TONES };
})(window.FR = window.FR || {});
