# Troubleshooting

Something not right? Find the symptom below. If it isn't here, please [open an issue](https://github.com/waywardtech/count-binface-game/issues) and say where you were playing (which browser, which emulator, or real hardware) and what you saw.

## The browser game

### The page is blank, or nothing happens
`index.html` needs a modern browser with JavaScript on. Open the file you downloaded, or the [live version](https://waywardtech.github.io/count-binface-game/) — viewing the file on GitHub only shows its source.

### The lettering is wrong: everything is in a typewriter font
Both typefaces are embedded in the page, so this should no longer happen. If it does, you are on an old copy from before v1.0.1, which fetched them from Google Fonts and fell back to Courier when offline. Take a newer one.

### I see `Â£4.000M` instead of `£4.000M`
Also fixed in v1.0.1. The page now declares its own character set rather than borrowing one from whatever is hosting it. If you see it, your copy predates that.

### The keys do nothing
Click on the game first so the page has focus. If you have just clicked a button, clicking the screen puts focus back.

### It is tiny, or it has huge black bars
The game is 384×224 and scales in whole steps only, so it stays sharp. A window that is not a whole multiple leaves a border. Resize the window or go full screen; the bars are the cost of not blurring the pixels.

### It runs slowly
Close other tabs. The game draws every frame from scratch, and a laptop throttling on battery will show it. Browsers also slow or pause a tab that is not in front.

### There is no sound
Browsers will not play sound until you have clicked. Click the game, then press `M` to check you have not muted it.

### On a phone, I can't jump
Use the **▲** button. This was genuinely broken until the audit caught it: `ArrowUp` and `W` were mapped to an action nothing read, and the touch pad's UP button sent the same dead action. Fixed — if your copy still does nothing, take a newer one.

### I keep falling in the Thames
That costs a life point and it is meant to. Lay a plank with `C` before you walk out over the water. You get eight, and they trickle back, so do not bridge what you can jump.

### I parried and nothing came off his war chest
A parry is `X` *tapped*, which sends the shot back. Holding `X` raises the lid, which blocks the shot but gives up the counter-attack — safe, but it costs you nothing of his.

### I played perfectly and still lost
Yes. There is no outcome in which you take the seat. That is the joke.

## The audit harness

### It says a check failed after I changed something
Suspect the check before you suspect the game. Of the fourteen failures seen while the harness was being written, none was the game: a stray `KeyP` left pressed paused the next test, a rule asserted a flat multiplier the game legitimately doubles, and a bot sometimes won before the checks after it ran. See [CONTRIBUTING.md](../CONTRIBUTING.md#changing-the-browser-game).

### It passes but I am sure it is auditing the old file
It loads the game with a cache buster for exactly that reason. If you are still suspicious, hard-reload.

### Opening audit.html straight off disk behaves oddly
Serve it over HTTP (`python -m http.server 8765`). It reads `index.html`'s raw bytes to check the character set, and `file://` restricts that.

## The Spectrum version

### `LOAD ""` does nothing, or gives `R Tape loading error`
Make sure the emulator is set to a **48K** Spectrum and that you loaded `CountBinface.tap` as a *tape*, not as a snapshot. Some emulators need you to start the tape playing after typing `LOAD ""` and pressing ENTER.

### It loads but the screen is a mess of colour
That is attribute clash, and it is not a bug. The 48K Spectrum allows two colours per 8×8 cell, so anything overlapping shares. It looked like that in 1983 too.

### The border flashes and the beeper buzzes during the race
Intended. Those are the only sound and feedback the machine has.

### It has never been tested on my real Spectrum
Possibly true, and we would like to hear about it. The port is verified against the genuine Sinclair ROM in a simulator — 93 checks, including sprites read back off the simulated display — but it has not been loaded from a real cassette into a real machine. Please [tell us how it goes](https://github.com/waywardtech/count-binface-game/issues).

### I want to rebuild the tape myself
```bash
cd spectrum
python build.py      # writes CountBinface.tap
python verify.py     # 93 checks
```
`verify.py` needs SkoolKit, which ships the real ROMs.
