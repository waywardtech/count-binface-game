# Contributing

Thanks for wanting to help. This is a small satirical toy, so the bar is "does it make the joke land better, or the game fairer to play" — bearing in mind that the game is deliberately unfair, and that is the joke.

## The most useful thing: play it on a real Spectrum

The 48K port has been verified against the genuine Sinclair ROM in a simulator, and it halts where it should. Nobody has yet loaded it from a real cassette into a real machine. If you can, please [open an issue](https://github.com/waywardtech/count-binface-game/issues) and say:

- your machine (issue 2 rubber key, 48K+, a clone, a Harlequin) and how you loaded it (real tape, a tape emulator like a TZXDuino, DivMMC)
- whether both blocks loaded, and whether the loading screen and the title looked right
- what the border and beeper did during the race
- whether the division bell ran the full 75 seconds and the declaration printed

A photo of the screen helps. A recording of the loading tone helps more.

## The one rule: keep it satire, and keep it ours

Count Binface is a real satirical candidate, and this is unofficial fan work with no connection to him. Please don't contribute his actual scripted material, photographs, logos or recordings, and don't add anything that claims to be from him or from any real campaign. Original pixel art in the spirit of the character is the whole point; a traced photograph or a lifted logo is someone else's work and would also undercut the joke.

The rivals are caricatures of a type, not of named private individuals. Keep it that way. Nothing here should be a genuine allegation about a real person.

## Changing the browser game

The game is classic scripts on a `window.CB` namespace. No bundler, no dependencies, no build step. Serve the folder and play:

```bash
python -m http.server 8765
```

Before sending a change, run the audit and make sure it is still green:

```
http://localhost:8765/audit.html     # must print ALL 80 CHECKS PASSED
```

It stops the clock, plays a whole campaign a frame at a time and checks mechanics, layout, per-frame invariants and that nothing leaks between runs. If you add a mechanic, add a check for it.

Two things the harness has taught us the hard way, worth knowing before you write one:

- **Set input through `CB.Input.set(action, bool)`.** Writing to `In.down` directly does not work, and a key left pressed will be consumed by the *next* test.
- **Don't set `G.scene` by hand.** Drive the real scene flow, or you will land in a stage that `startStage()` never set up.

If a check goes red, suspect the check before you suspect the game. Of the fourteen failures seen while the harness was being written, none of them was the game.

## Changing the Spectrum port

Everything is in [`spectrum/`](spectrum/). The assembler, the build and the verifier are all plain Python:

```bash
cd spectrum
python build.py       # assembles and writes CountBinface.tap
python verify.py      # must print 93 checks, all passing
```

`verify.py` runs the real Z80 against the genuine Sinclair ROM, so it catches things a byte-inspection test cannot — a mis-addressed keyboard half-row, a routine that fails to preserve `A`, a sprite that climbs through the HUD. All three of those were real bugs that only a real ROM exposed.

Keep it 48K. No 128K paging, no AY, nothing that needs a Next.

## Pull requests

Small and focused is best. Say what you changed, how you tested it (which browser, or which emulator — or real hardware, which is better than both), and include a screenshot for anything visual. By contributing you agree your work is released under the project's [MIT licence](LICENSE).
