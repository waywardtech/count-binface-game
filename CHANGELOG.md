# Changelog

All notable changes to Count Binface: The Unfair Race to Westminster. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [1.0.1](https://github.com/waywardtech/count-binface-game/releases/tag/v1.0.1) - 2026-12-31

Nothing about the game changed. This release only removes the last outside dependency.

### Changed
- Press Start 2P and VT323 are now embedded in `index.html` as `data:` URIs instead of being fetched from Google Fonts. The cabinet makes no third-party request at all, and it looks right opened straight off disk, where a linked font file is subject to the browser's cross-origin rules. `index.html` grows from about 10 KB to 51 KB.
- `fonts/embed.py` regenerates that block from the two `.woff2` files, so the base64 in the page is reproducible rather than something you have to take on trust.

### Added
- `fonts/`, holding both typefaces and their SIL Open Font Licence texts. The release zip carries the licences under `licences/`.

## [1.0.0](https://github.com/waywardtech/count-binface-game/releases/tag/v1.0.0) - 2026-12-31

First public release.

### Added
- The browser game: three rivals, a rhythm-game media blitz between stages, Parliament, the ballot, and a declaration weighted by how the race went. There is no outcome in which you take the seat.
- Parrying a shot sends it back and takes it out of the thrower's war chest. The bin lid blocks but costs you the counter-attack. The Thames costs a life point, and the planks run out.
- `audit.html` and `audit.js`: a test harness that stops the clock, plays a whole campaign a frame at a time and asserts **80 checks** — mechanics, layout, per-frame invariants, and that nothing leaks between runs. It reads the charset from the raw file rather than the DOM, because a framed page inherits its parent's encoding.
- A ZX Spectrum 48K port in [`spectrum/`](spectrum/): hand-written Z80, a hand-rolled assembler (`asm.py`), and `build.py`, which writes the tape, headers and checksums by hand. One screen, one rival, 75 seconds on the division bell.
- `spectrum/verify.py` runs **93 checks** against the genuine Sinclair ROM in SkoolKit's Z80 simulator, including sprites read back off the simulated display and keys pressed through a real keyboard matrix.
- Release assets: `CountBinface.tap` for an emulator, and `count-binface-web.zip` to play offline.
- MIT licence, `.gitattributes` to keep the tape and the fonts byte-exact through git, and screenshots.

### Known limitations
- The Spectrum port has never run on real hardware. It loads through the real ROM in a simulator and halts at its entry point; a genuine cassette into a genuine 48K is still untested.
- Attribute clash on the Spectrum is not a bug. It is a 48K Spectrum.

[1.0.1]: https://github.com/waywardtech/count-binface-game/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/waywardtech/count-binface-game/commit/37aa2cd
