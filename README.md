# Count Binface: The Unfair Race to Westminster

A satirical arcade platformer about a man in a dustbin running for Parliament,
and losing. 384×224, sixteen colours a sprite, no build step.

### ▶ [Play it in your browser](https://waywardtech.github.io/count-binface-game/)

![A stage in progress: Binface on the Embankment, the rival winding up a pie, the war chest across the top](screenshots/stage.png)

## The joke

You cannot win. The declaration is a weighted draw and every outcome returns
the seat to The Establishment — your parrying, your punchlines and the chests
you empty only decide *how* you lose — `AN AGONISING LANDSLIDE` at worst, and
at best `A NAIL-BITING CLOSE CALL`, which gets you `RECOUNT DEMANDED. RECOUNT
REFUSED.` The manifesto pledges are real
Count Binface policies: Ceefax restored by Christmas, Freddos capped at ten
pence, the Shipping Forecast extended to Croydon.

Three rivals, each a stage and a chest to empty. Between them, a Media Blitz:
a podcast, a TV panel and Question Hour, played as a rhythm game where the
lanes are `QUIP`, `RETORT` and `ZINGER`. Then Parliament, the ballot, and the
returning officer.

| | |
| --- | --- |
| ![The title screen](screenshots/title.png) | ![The Media Blitz rhythm minigame](screenshots/blitz.png) |

## Controls

| Key | |
| --- | --- |
| `←` `→` | Run. Hold `↓` to duck. |
| `Z` / `↑` | Jump |
| `X` | Tap to parry an incoming pie; hold to raise the bin lid as a shield |
| `C` | Lay a plank across the Thames |
| `Enter` | Policy Pledge, once the meter is full |
| `P` / `M` | Pause / mute |

A parry sends the shot back and takes it out of the thrower's war chest. The
lid blocks but costs you the counter-attack. Falling in the Thames costs a
life point, and there are only so many planks.

## Running it locally

No bundler, no dependencies, and no third party — classic scripts on a
`window.CB` namespace, with both typefaces embedded in the page. Nothing the
cabinet needs comes from anyone else's server.

```bash
python -m http.server 8765
```

Then open <http://localhost:8765/>.

| File | What it is |
| --- | --- |
| `index.html` | the cabinet: page, controls, legend, boot |
| `core.js` | engine — scaler, input, audio, sprites, draw primitives, clock |
| `content.js` | sprites, palettes, levels, bosses, copy, music |
| `game.js` | the game itself — player, bosses, stages, blitz, count |
| `audit.js` + `audit.html` | the test rig (below) |
| `fonts/` | the two OFL typefaces, and the script that embeds them |
| `spectrum/` | a real ZX Spectrum 48K port, with its own README |

## The audit

`audit.html` is the browser counterpart to `spectrum/verify.py`. It stops the
clock, steps the game a frame at a time through every scene, records every
primitive the renderer puts on the canvas, and checks the invariants after each
frame — eighty checks, ending in a verdict. Serve the folder and open
<http://localhost:8765/audit.html>.

It covers:

- **What the page promises.** Every key named in the legend is dispatched as a
  real `keydown` and has to reach the game; every `[data-act]` button has to
  send an action the game actually reads; and every action, when held, has to
  change something. That last one is the check that caught an UP button which
  was bound, labelled, and completely inert.
- **The page's own head**, read from `index.html`'s bytes rather than the DOM —
  a framed or wrapped document inherits an encoding it never declared, which is
  how a missing charset hid behind a host's skeleton while every pound sign
  came out as `Â£` anywhere else.
- **A whole campaign**: title → three stages and blitzes → Parliament → the
  ballot → the declaration → back to the title, with a bot playing.
- **The rules**, on a board the rig sets itself: the pledge costs three
  reflects, a staggered rival pays double, the Thames costs a life point, a
  collapsed blitz costs a deposit, every pound taken in a stage is a multiple of
  the reflect value.
- **Where things land**: nothing drawn over the HUD, no screen-space text
  crossing the edge, each string measured in the font it is actually drawn in.
- **Invariants, every frame**: no NaN, no negative war chest, no chest that
  refills itself, health within its maximum, the meter in range.
- **That nothing leaks between runs**: the shared level and boss data are
  compared byte for byte after a full campaign, and a second run has to start
  with full chests, three deposits and a clean sheet.

A test rig is only worth what it catches, so the checks have been run against
the bugs they are meant to find — put the charset, the viewport or the dead UP
button back and the audit fails on exactly those, with the reason.

## The ZX Spectrum port

[`spectrum/`](spectrum/) holds a genuine 48K port: hand-written Z80, a Python
assembler, and **[`CountBinface.tap`](spectrum/CountBinface.tap)** — a real
cassette image that loads in any Spectrum emulator with `LOAD ""`.

It is a reduced game, as 48K demands: one screen, one rival, 75 seconds on the
division bell, character-cell graphics on the 32×24 grid. It has been run
through SkoolKit's simulator against the real Sinclair ROM — 93 checks, and
[screenshots and a recording](spectrum/screenshots/) of a full race. Attribute
clash is not a bug. It is a 48K Spectrum.

## Documentation

| | |
| --- | --- |
| [CHANGELOG.md](CHANGELOG.md) | what changed in each release |
| [CONTRIBUTING.md](CONTRIBUTING.md) | how to help, and the one rule about keeping it satire |
| [SECURITY.md](SECURITY.md) | what the game does on your machine: no server, no storage, no telemetry |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | symptoms and fixes, browser and Spectrum |

## A note on what this is

This is **unofficial fan-made satire** and is not affiliated with, endorsed by
or connected to Count Binface, Jonathan Harvey, or any political party,
campaign or candidate. The rivals are caricatures of public figures in the
tradition of political cartooning, and nothing here claims to represent the
real views, words or conduct of any living person. The manifesto pledges are
quoted because they are funnier than anything I could invent.

The Binface sprite is original pixel art, drawn from publicly available
photographs for reference rather than copied from any artwork.

No real campaign was harmed.

## Licence

[MIT](LICENSE).
