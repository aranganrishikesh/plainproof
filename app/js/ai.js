/* Plainproof rewrites: offline presets powered by the rule engine (no external AI). */
(function (FR) {
  "use strict";
  var PRESETS = [
    { id: "improve", label: "Fix everything", icon: "sparkle", prompt: "" },
    { id: "shorten", label: "Make it shorter", icon: "shorter", prompt: "" },
    { id: "simplify", label: "Make it simpler", icon: "simple", prompt: "" },
    { id: "formal", label: "Make it professional", icon: "pen", prompt: "" }
  ];
  var GEN_PRESETS = [
    { id: "g-reply", label: "Draft a reply", prompt: "Draft a reply to this message." },
    { id: "g-outline", label: "Outline", prompt: "Write an outline for a document about: " },
    { id: "g-ideas", label: "Brainstorm ideas", prompt: "Give me 8 ideas for: " },
    { id: "g-summary", label: "Summarize doc", prompt: "Summarize this document in 3 bullet points." },
    { id: "g-next", label: "Continue writing", prompt: "Continue writing from where the document ends, matching its voice. Write one paragraph." }
  ];
  var SYSTEM = "You are Plainproof, a writing assistant inside a desktop editor. Return only the text the user asked for: no preamble, no quotes around it, no explanations, no markdown code fences. Preserve paragraph breaks.";

  function configured() { return false; }   // Plainproof is standalone: no external AI

  // Rewrite a passage (selection or document). Falls back to the offline rewriter.
  async function rewrite(presetId, customPrompt, text, ctx) {
    var preset = PRESETS.filter(function (p) { return p.id === presetId; })[0];
    if (!configured()) {
      var kind = presetId === "paraphrase" || presetId === "expand" ? null : presetId;
      if (!customPrompt && kind && FR.rewrite.supports(kind)) {
        var opts = { goals: ctx && ctx.goals, settings: FR.store ? FR.store.settings() : {}, dictionary: FR.store ? FR.store.dict() : [], isSelection: !!(ctx && ctx.isSelection) };
        return { text: FR.rewrite.run(kind, text, opts), offline: true };
      }
      throw Object.assign(new Error(customPrompt ? "Custom prompts need an AI provider. Add your key in Settings → AI." : "“" + (preset ? preset.label : "This") + "” needs an AI provider. Add your key in Settings → AI."), { needsKey: true });
    }
    throw new Error("This rewrite is not available offline.");
  }

  FR.ai = { PRESETS: PRESETS, GEN_PRESETS: GEN_PRESETS, configured: configured, rewrite: rewrite };
})(window.FR = window.FR || {});
