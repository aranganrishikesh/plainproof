# Architecture: Plainproof

## Stack (constrained: no package registry access on this machine, single user, local-first)

| layer | choice | why |
| --- | --- | --- |
| desktop shell | Microsoft Edge in app mode (`--app`, own profile dir) via `Plainproof.cmd` | ships with every Windows 10/11 PC; real standalone window, no browser chrome, zero install |
| UI | vanilla JS (classic scripts, no build step) + CSS custom properties | runs from `file://` with no bundler or server |
| storage | `localStorage` (documents, settings, dictionary, AI history) behind `store.js` | single user, small data; one module to swap for IndexedDB/SQLite later |
| checker | original rule engine in `app/js/engine/` + SCOWL word list | offline, instant, no key |
| AI | user's own key: Anthropic Messages API, or any OpenAI-compatible endpoint (OpenAI, LM Studio, Ollama) | official public APIs only; hybrid with the offline engine |
| tests | `node tests/run.js` loads the engine in a VM sandbox | no test framework needed |

## Data (localStorage keys; schema version 1)

```
fr.v1.docs      [{ id, title, body, goals{audience,formality,domain,intent}, dismissed[], created_at, updated_at, deleted_at|null }]
fr.v1.settings  { dialect, categories{correctness,clarity,engagement,delivery}, tone, theme, ai{provider,model,apiKey,baseUrl} }
fr.v1.dict      ["word", ...]
fr.v1.ai        [{ id, docId, prompt, input, output, at }]   (last 50)
```

Suggestions are never stored; they are recomputed from body + goals + settings + dictionary. Dismissals are stored as a key (rule id + matched text + 20 chars of context) so they survive edits elsewhere in the document.

## Module map ("routes")

| module | does | flows |
| --- | --- | --- |
| engine/spell.js | word lookup, ranked corrections (edit distance 1-2, keyboard adjacency, common-word boost, misspelling map) | F01, F07 |
| engine/rules.js | grammar, clarity, engagement, delivery rules; goals-aware | F01-F03 |
| engine/tone.js | lexicon tone scores, top 3 + emoji | S07 |
| engine/stats.js | counts, times, Flesch, vocabulary, score | F04 |
| engine/rewrite.js | offline rewrites for presets | F05 fallback |
| engine/checker.js | runs everything, de-overlaps, applies dismissals and dictionary | all |
| ai.js | provider calls, preset prompts, AI deep check (JSON suggestions) | F05, F06 |
| editor.js | textarea + mirrored highlight layer, popover cards, apply with native undo | F01, F02 |
| docs.js / ui.js | home, trash, upload/export (own zip reader/writer for .docx), goals, performance, settings, quick check | F03, F04, F07-F09 |

## The parts that bite

- Offsets: every accept changes the text; suggestions are recomputed after each change (fast enough: < 30 ms for 5k words) instead of being patched.
- Underline alignment: the highlight layer must mirror the textarea's font, padding, wrapping and scroll exactly.
- Undo: replacements go through `execCommand('insertText')` so Ctrl+Z works natively.
- False positives: rules prefer missing an error to flagging correct text; proper nouns, acronyms, URLs, code and numbers are skipped by the speller.
- AI from `file://`: Anthropic needs the `anthropic-dangerous-direct-browser-access` header; local servers (Ollama) need CORS allowed. Keys stay in local storage on this PC only.
- Storage limit: localStorage is ~5-10 MB; fine for text, warn when near.

## Build order

1. Vertical slice: S02 editor + speller + one sidebar card, accept/dismiss (F01).
2. Must-haves: all rule categories, S03 tabs, score, S01 documents, S08 AI with presets, dictionary.
3. Should-haves: goals S05, performance S06, tone S07, settings S09/S10, quick check S11, upload/export, dialects.
4. Could: report download, accept-all, shortcuts, dark mode, installer shortcut.
