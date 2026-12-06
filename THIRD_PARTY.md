# Third-party material

## SCOWL / Hunspell en_US word list (app/js/data/words.js)

The spelling dictionary is expanded from the Hunspell en_US dictionary, which is built from SCOWL.

Copyright 2000-2011 by Kevin Atkinson

Permission to use, copy, modify, distribute and sell these word lists, the associated scripts, the output created from the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright notice appears in all copies and that both that copyright notice and this permission notice appear in supporting documentation. Kevin Atkinson makes no representations about the suitability of this array for any purpose. It is provided "as is" without express or implied warranty.

SCOWL also incorporates lists by Alan Beale and others; see http://wordlist.aspell.net/ for the full notice.

## Language model and held-out sentences (app/js/data/model.js, tests/heldout.txt)

**License: CC BY-SA 3.0** (https://creativecommons.org/licenses/by-sa/3.0/). Because part of the training text is
CC BY-SA, these two files are shared under the same license, not MIT. If you redistribute them, keep this notice and
the attribution below. `app/js/data/model.js` stores word-sequence counts and context statistics, not running text;
`tests/heldout.txt` is a sample of 6,000 sentences from the training text, used only by the evaluation scripts.

They were built from:

- **Open American National Corpus (OANC)** — American National Corpus project, anc.org; free for any use.
- **WikiText-103** — Merity, Xiong, Bradbury & Socher (2016), "Pointer Sentinel Mixture Models", derived from Wikipedia articles. Licensed CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). Text by Wikipedia contributors.
- **Tatoeba** English sentences — tatoeba.org and its contributors. Licensed CC BY 2.0 FR (https://creativecommons.org/licenses/by/2.0/fr/); some sentences CC0.

Everything else in this project (code, rules, word lists in lexicon.js, icons, logo, copy) was written for Plainproof and
is under the MIT License in [LICENSE](LICENSE).
