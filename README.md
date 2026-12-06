<p align="center"><img src="app/icon-256.png" width="88" alt="Plainproof logo"></p>

<h1 align="center">Plainproof</h1>

<p align="center"><b>An offline grammar and style checker for Windows. Your writing never leaves your PC.</b></p>

<p align="center">
<a href="https://github.com/aranganrishikesh/plainproof/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/aranganrishikesh/plainproof"></a>
<a href="https://github.com/aranganrishikesh/plainproof/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/aranganrishikesh/plainproof/actions/workflows/ci.yml/badge.svg"></a>
<a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

Write or paste text and get colour-coded suggestions as you type (correctness, clarity, engagement, delivery), accept
or dismiss them in one click, and tighten selections with offline rewrites. Plainproof runs entirely on your computer
with its own rules and its own small language model: no account, no subscription, no cloud, no AI service. It is tuned
to stay quiet rather than flag correct text, and it handles US, UK, Canadian, Australian and Indian English.

<!-- Add a screenshot here: docs/screenshot.png showing the editor with a few underlines and the review panel. -->

## Download and run

1. Download **plainproof-windows.zip** from the [latest release](https://github.com/aranganrishikesh/plainproof/releases/latest)
   and unzip it anywhere (Windows 10/11 with Microsoft Edge or Google Chrome).
2. Double-click **Plainproof.cmd**. It opens in its own window (Edge app mode; Chrome if Edge is missing). Nothing to install.
3. Optional: right-click **Install-Shortcuts.ps1** → *Run with PowerShell* to add Plainproof to the Start menu and desktop.

Your documents, settings and dictionary stay on this PC, in Plainproof's own browser profile under
`%LOCALAPPDATA%\Plainproof`. Use *Settings → About → Back up all documents* to export a JSON backup.
Upgrading from Frammarly 0.2.0? Your documents move over automatically the first time you start Plainproof.

> On macOS or Linux you can open `app/index.html` in Chrome, Edge or another Chromium browser. The launcher scripts
> are Windows-only for now.

## What it does

| Area | Features |
| --- | --- |
| Documents | create, search, rename, trash and restore; upload .docx / .txt / .md; export .docx / .txt / .md; autosave |
| Editor | live underlines in four colours, click an underline for its card, native undo (Ctrl+Z) for every fix |
| Review panel | category tabs with counts, expandable cards with alternatives and explanations, dismiss, "fix all correctness" |
| Checks (offline) | spelling with ranked corrections (166k words), commonly confused words, a/an, agreement, capitalisation, spacing and punctuation, intro commas, wordiness, simpler words, passive voice, long sentences, filler words, weak intensifiers, overused words, repeated openings, hedging, formality, inclusive language, US/UK/CA/AU/IN dialects |
| Goals | audience, formality, domain and intent per document; they change which checks run; optional default for new docs |
| Score & performance | 1-100 score, word/char/sentence counts, reading and speaking time, Flesch readability, vocabulary; download an HTML report |
| Tone | detects the top three tones (150+ characters) |
| Rewrite (offline) | Fix everything / Make it shorter / Make it simpler on a selection or the whole text; Replace / Retry / Copy |
| Quick check | paste text from any app, fix it, copy it back |
| Other | personal dictionary, suggestion types on/off, dark mode, keyboard shortcuts (Ctrl+N, Ctrl+K, Ctrl+G, Ctrl+Shift+Q) |

### Built-in language model (no external AI)

Plainproof runs fully offline. Besides its grammar rules it has its own small language model (word pairs and triples counted from real English), which it uses to catch easily confused words from context (their/there, then/than, of/off, form/from, …), rank spelling fixes, and veto rule suggestions that don't fit the sentence.

To train it (Python 3 with numpy, Node.js):
1. Put plain-text English in `corpus` (sub-folders fine; `.txt`/`.md`). Used here: the Open American National Corpus, WikiText-103 and Tatoeba English (123 million words in total; credits in THIRD_PARTY.md). Archives (`.zip`, `.tsv.bz2`) can stay packed in `corpus`: `train_v2.py extra` reads them directly. Add Project Gutenberg books or your own clean writing to make it stronger.
2. Run, in order: `python tools/train_v2.py cache` (repeat until "cache complete"), `extra`, then `encode` (twice), `ngrams`, `confusion`, `compact`, `charmodel`. `compact` writes `app/js/data/model.js` (about 25 MB: 2.5M word pairs, the 3.5M most frequent word triples and a 729k-clue word-choice classifier, stored as packed varints); `charmodel` writes the letter model used to spot keyboard mashing. (`build` still writes the older, larger 62 MB format.)
3. Calibrate the score against published writing: `node tools/calibrate.js` (writes `app/js/data/calib.js`).
4. Check quality: `node tests/eval_model.js` (confused words), `node tests/eval_homophones.js` (sound-alikes + published-text flags), `node tests/eval_spell.js` (typo correction), `node tests/eval_gibberish.js`, `node tests/eval_indian.js`, `node tests/eval_report.js` (the 7 cases from the external review), `node tests/eval_grammar2.js` (fresh errors + correct look-alikes), `node tests/fp_published.js <folder>` (false alarms on published text), `node tests/benchmark.js`, `node tests/blind.js`, `node tests/run.js`.

### Grammar and punctuation coverage

Beyond spelling and confused words, the rules catch: verb agreement across modifiers and "of" phrases ("The fault current contribution of the generators are" → is), relative clauses ("issues that needs" → need), past conditionals ("If I would have known" → had known), modal + past ("would informed" → would have informed), wrong prepositions ("aware about" → aware of), "despite" before a clause, adjective-for-adverb ("works good" → works well), run-ons ("late however everyone" → "late. However, everyone"), missing commas after introductory clauses, before "and/but" joining two sentences and before a "which" that comments on the whole idea, and British spellings that depend on context (tyre, programme, metre). **Fix all** re-checks the text after applying fixes and repeats up to three times, so fixes that reveal new ones are handled in one click. The Rewrite tab has an offline **Make it professional** option.

### Gibberish detection

A letter-level model (`app/js/data/charmodel.js`, 32 KB) scores how English-like each unknown word is. Words like "sdfghjk" are flagged as "Check this word"; unknown words that are a short edit away from a real word are treated as typos and get spelling fixes instead. Whole sentences of real words in an order English never uses are flagged under Clarity.

### Indian English

Choose **Indian English** in Settings to accept Indian vocabulary (lakh, crore, prepone, batchmate, dhaba, aadhaar…) and Indian digit grouping (1,50,000). In every dialect Plainproof fixes common slips such as "discuss about", "cope up with", "I am knowing", "explain me", "one of my friend", "senior than", "can able to" and "did not went". When the dialect is US, UK, Canadian or Australian English it also adds gentle notes for international readers: "prepone" → "bring forward", "revert" → "reply", "5 lakh" → "500,000".

### How the score works

Every open suggestion has a weight (spelling and grammar 1.0; style suggestions 0.2–0.45). Plainproof divides the total by the number of words and compares it with ~960 passages of published writing from the corpus: 100 means no open suggestions, typical published writing scores about 92, twice its issue rate about 84. The performance panel shows the same score for each category and, when your text is ahead of most published writing, the share of passages it beats.

## Project layout

```
Plainproof.cmd, launch.ps1     launcher (Edge/Chrome app window)
Install-Shortcuts.ps1          Start menu + desktop shortcuts
app/                           the app (open app/index.html in any Chromium browser)
  js/engine/                   spell.js, rules.js, checker.js, stats.js, tone.js, rewrite.js
  js/data/                     words.js (generated dictionary), lexicon.js (hand-made lists)
  js/                          app.js (screens), editor.js, ai.js, files.js, store.js, icons.js
  css/                         tokens.css (generated from replica/design/tokens.json), app.css
corpus/                        training text for the language model (optional once trained)
tests/run.js                   engine tests: node tests/run.js
tools/                         build_dictionary.py, make_icon.py
replica/                       recon map, feature matrix, architecture, design tokens, build log
```

## Known limits

- Plain-text documents (no bold/italic or images); .docx import keeps paragraphs only.
- Grammar checking is rules plus an n-gram model, not a full parser: it is tuned to avoid false alarms, so some errors in long, complex sentences can slip through.
- It checks text inside Plainproof, not in other apps; use Quick check to round-trip text.

## Feedback

The most useful feedback for a grammar checker is a **wrong suggestion** (a false alarm) or a **missed mistake**.

- **In the app:** click **Wrong?** on any suggestion card. Plainproof asks first, then opens a GitHub issue with the
  sentence and the suggestion filled in, so you can check it and press submit.
- [Report a wrong or missed suggestion](https://github.com/aranganrishikesh/plainproof/issues/new?template=wrong_suggestion.yml):
  paste the sentence, say what Plainproof did and what it should do. Each report becomes a test case.
- [Report a bug or request a feature](https://github.com/aranganrishikesh/plainproof/issues/new/choose).
- [Questions and ideas](https://github.com/aranganrishikesh/plainproof/discussions).

## Contributing

New rules, fixes for false alarms and dialect word lists are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Code: [MIT](LICENSE). The language model and the held-out test sentences are CC BY-SA 3.0, and the spelling list is
under the SCOWL license. See [THIRD_PARTY.md](THIRD_PARTY.md).

Plainproof is an independent project and is not affiliated with any other writing tool.
