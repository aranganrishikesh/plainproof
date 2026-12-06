# Changelog

All notable changes to Plainproof. The format follows [Keep a Changelog](https://keepachangelog.com/), and versions
follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.0] - 2026-12-06
### Changed
- Renamed from Frammarly to **Plainproof**, with a new "P" logo. Documents, settings and the personal dictionary move
  to the new profile automatically on first start, and old Frammarly backups still import.
### Added
- **Wrong?** button on every suggestion card. After you confirm, it opens a GitHub issue with the sentence and the
  suggestion filled in, so false alarms are quick to report. Nothing is sent unless you choose to.
- *Send feedback on GitHub* link in Settings → About.
- First public release: MIT license (data files keep their own licenses, see THIRD_PARTY.md), contributing guide,
  issue templates (including one for wrong or missed suggestions), CI and a release workflow that publishes a
  ready-to-run Windows zip.

## [0.2.0] - 2026-12-02
### Added
- Grammar rules for agreement, conditionals, prepositions, run-ons and comma placement; context-aware British
  spellings; repeated "Fix all"; offline "Make it professional" rewrite; Indian English; gibberish detection; a 123
  million-word language model.
