# Contributing to Plainproof

Thanks for helping. Plainproof is plain JavaScript with no build step and no npm dependencies, so you only need
Node.js 18+ to run the tests.

## Ground rules

- **Precision first.** A false alarm on correct writing is worse than a missed error. Every new rule needs tests for
  the mistake *and* for correct sentences that look similar.
- **Offline only.** No network calls, analytics or external AI services in the app.
- **Original work only.** Don't copy rules, word lists, text or assets from other products. Data you add must have a
  license that allows redistribution; credit it in THIRD_PARTY.md.

## Run it and test it

```sh
git clone https://github.com/aranganrishikesh/plainproof.git
cd plainproof
node tests/run.js            # engine tests, must all pass
```

Open `app/index.html` in Chrome or Edge to try changes, or double-click `Plainproof.cmd` on Windows.

The evaluation scripts in `tests/` (`eval_*.js`, `benchmark.js`, `blind.js`) measure accuracy. Run the ones related
to your change and mention the before and after numbers in your pull request.

## Turning a feedback report into a fix

1. Copy the sentence from the issue into `tests/run.js` as a failing test (or into `tests/eval_grammar2.js` if it is
   an accuracy case).
2. Fix the rule in `app/js/engine/rules.js` (grammar), `spell.js` (spelling) or `lexicon.js` (word lists).
3. Run `node tests/run.js` and `node tests/eval_grammar2.js` and check nothing else got worse.
4. Reference the issue in your pull request ("Fixes #12").

## Where things live

- `app/js/engine/`: checker, rules, speller, stats, tone, offline rewriter, language model reader
- `app/js/data/`: generated dictionary and model (don't edit by hand), `lexicon.js` (hand-made lists)
- `app/js/app.js`, `editor.js`: the user interface
- `tools/`: dictionary, model training, calibration and icon scripts

## Pull requests

1. Fork, branch from `main`, one topic per pull request.
2. `node tests/run.js` passes.
3. Add a line to `CHANGELOG.md` under *Unreleased*.

By contributing you agree your code is released under the [MIT License](LICENSE).

## Releasing (maintainers)

1. Bump `version` in `package.json` and the version in the About dialog (`app/js/app.js`).
2. Move *Unreleased* in `CHANGELOG.md` under the new version.
3. `git tag vX.Y.Z && git push origin vX.Y.Z`. The release workflow runs the tests and publishes `plainproof-windows.zip`.
