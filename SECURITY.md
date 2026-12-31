# Security

Count Binface: The Unfair Race to Westminster is a static browser game and a ZX Spectrum tape. There is no server, no account system, no database and no cloud service of its own. No warranty or security certification is implied.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's [private vulnerability reporting](https://github.com/waywardtech/count-binface-game/security/advisories/new) for this repository, not in a public issue. Include the version, what you did, and what happened.

## What the game does on your machine

| | |
|---|---|
| Network requests | Three, all to wherever the page itself is served from: `core.js`, `content.js`, `game.js`. Nothing third-party. |
| Cookies | None. |
| Stored data | None. No `localStorage`, no `sessionStorage`, no IndexedDB, no cookies. Scores and progress live in memory and are gone when you close the tab. |
| Telemetry | None. There is no analytics, no error reporting and no beacon. |
| Permissions | None requested. No camera, microphone, location, clipboard or notifications. |
| Fonts | Both typefaces are embedded in `index.html` as `data:` URIs. Nothing is fetched from a font CDN. |

That list is asserted rather than asked for: the shipped files contain no `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, storage or cookie call anywhere. `audit.html`, the development test harness, uses one `XMLHttpRequest` to read `index.html`'s own bytes; it is not part of the game and is not in the release zip.

## What this means in practice

- The page works fully offline, including from `file://`. Nothing degrades when you are not connected.
- Because nothing is stored, nothing needs clearing, and there is nothing of yours for this project to leak.
- Hosting your own copy adds no dependency on this repository or on anyone else.

## The Spectrum tape

`spectrum/CountBinface.tap` is a cassette image containing a BASIC loader and one machine-code block. It is data for an emulator or a real Spectrum, not an executable for your computer, and it cannot run on a modern OS by being opened.

It is built from source in this repository by `spectrum/build.py` and verified by `spectrum/verify.py`. If you would rather not trust the committed binary, rebuild it: the tape is reproducible from `binface.asm`.

As with any binary from the internet, load it in an emulator you trust. The game calls no ROM routine; it reads the ROM only for the character set, at the standard address.

## Things to keep in mind

- This is unofficial satire with no connection to Count Binface, any real candidate or any real campaign. Please do not present forks of it as official.
- If you fork and host it somewhere that *does* add analytics, a CDN or a font service, the table above stops being true of your copy. Say so on your own page.
