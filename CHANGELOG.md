## Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Added
- Added CONTRIBUTING.md …
- Added CODE_OF_CONDUCT.md …
- Added DEVELOPER_GUIDE.md …
- Added issue & PR templates …

### Changed
- Improved repository documentation layout and structure.

## [1.0.1] - 2025-12-01

### Added
- Introduced GitHub issue templates for bug reports and feature requests.
- Added pull request template to standardize contribution flow.
- Added `config.yml` to enforce structured issue creation and apply automatic labels.
- Improved repository structure and contribution onboarding.

### Changed
- Updated repository metadata to support clearer project maintenance processes.

### Fixed
- No code changes; this release contains documentation and workflow improvements only.

## [1.0.0] - 2025-12-01

### Added
- First stable release of `node-red-contrib-nut`.
- `nut-server` configuration node with host/port, username/password and optional TLS support.
- `nut-ups` node with polling and events (monitor) modes to read UPS data via NUT.
- Options for auto-refresh (seconds), fetch on deploy and "send only on change" to reduce message noise.
- Normalised status flags (`onBattery`, `lowBattery`, `online`) and a full NUT variable map in the payload.
- Example flow `examples/nut-basic.json` for a quick start.
- Full i18n support (English/German), including editor labels, runtime status messages and help text.
- English and German READMEs (`README.md`, `README_de.md`).

## [0.1.0] – 2025-12-01

### Added
- Initial implementation of `nut-server` config node for connecting to a NUT server.
- Initial implementation of `nut-ups` node for polling or monitoring UPS status via NUT.
- Basic i18n support (de/en-US) for both nodes.

