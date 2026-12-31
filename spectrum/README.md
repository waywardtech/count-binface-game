# Count Binface — Sinclair ZX Spectrum 48K

A real Spectrum tape. `CountBinface.tap` (3,421 bytes) holds a BASIC loader and
3,309 bytes of Z80 machine code that assembles at 32768.

![The title screen, from the emulated machine](screenshots/01-title.png)

## Loading it

**In an emulator** (Fuse, Spectaculator, ZEsarUX, JSSpeccy, Retro Virtual Machine):
open `CountBinface.tap`, select a 48K machine, then type `LOAD ""` and press
ENTER. It auto-starts at line 10.

**On real hardware**: convert the tape to audio (`tap2wav`, `PlayTZX`, or any of
the phone apps that do this) and play it into the EAR socket, then `LOAD ""`.

The loader is:

```
1 REM Count Binface - 48K
10 CLEAR 32767: LOAD ""CODE: RANDOMIZE USR 32768
```

## Controls

| Key | Action |
| --- | --- |
| **O** | Step left |
| **P** | Step right |
| **Z** | Tap to parry the incoming pie |
| **C** | Build a footbridge plank to your right |
| **SPACE** | Start, and continue past the count |

## The game

One screen, one rival, 75 seconds on the division bell.

Boris hovers along the top and drops pork pies at your column. A pie that
reaches you costs a life point. A pie you **parry** turns around, flies back up
and takes £150,000 off his war chest — the only thing that does. Four million
pounds is about twenty-seven clean parries.

The Thames cuts the embankment at columns 12–17. He drifts over the water and
you cannot follow until you have bridged it, one plank at a time, from a stock
of eight that trickles back. Positioning is the whole problem: a pie is aimed at
wherever you stood when it was thrown, and it can only drift one column per row,
so you have to be near him to be thrown anything worth parrying at all.

Then the count. Your parries weight the draw — the more you landed, and the more
of his chest you cancelled, the better your odds of a close call. Bankrupting
him adds fifteen points. The odds top out well short of certainty, and there is
no outcome in which you take the seat. The system is rigged; the dice are not.

## Building it

```bash
pip install skoolkit
python build.py     # binface.asm -> CountBinface.tap + CountBinface.bin
python verify.py    # 93 checks: tape structure, loader, and the Z80 itself
python emulate.py   # load the tape on a whole machine, write screenshots/
```

- `asm.py` — a two-pass Z80 assembler. SkoolKit encodes the instructions; this
  adds labels, `EQU`, `ORG`, `DEFB/DEFW/DEFM/DEFS` and expressions.
- `binface.asm` — the game. Character-cell graphics on the 32×24 grid, which is
  what a 48K machine wants. Binface and the rival are 2×3 cells (16×24 pixels).
- `verify.py` — drives individual routines in SkoolKit's Z80 simulator with the
  genuine 48K ROM mapped at 0, and checks screen addressing, decimal printing,
  sprite plotting, the plank/water logic, the parry (the chest really does drop
  by exactly £150,000), damage, the HUD, the controls through the keyboard
  matrix, the count's arithmetic, and a whole game loop under interrupts.
- `emulate.py` — runs the entire machine: the tape goes in through the ROM's own
  loader, interrupts fire at 50Hz, keys arrive on port 0xFE, and the display file
  is rendered to PNG the way the ULA would scan it. A bot plays the race.

## What was verified, and what was not

Everything above is checked by executing the actual Z80, and the tape's block
checksums, header fields and BASIC loader are decoded and asserted. Beyond that,
the tape has been **loaded and played end to end on an emulated 48K machine**:
the ROM loader reads both blocks off the tape, `RANDOMIZE USR 32768` hands over,
and the title screen, the race, the count and the declaration all come up. The
code in RAM afterwards is compared byte for byte with the assembler's output.
The screenshots in `screenshots/` are that run, and `race.gif` is eight seconds
of it. In the run recorded there, the bot landed 27 parries from 43 attempts and
bankrupted the war chest in 52 seconds; the count still held the seat.

It has **not** been run on real hardware, or in a desktop emulator with a
loading screen and a speaker. The border and the beeper are observed only as
writes to port 254 (1,512 of them in that run), not heard.

Running the whole machine found three bugs that routine-level checks had passed:

1. **The keyboard read the wrong half-row.** `IN A,(C)` with BC = 0xFDFE instead
   of 0xFEFE, so the parry and the footbridge answered to S and F while the
   title screen promised Z and C. Driving one routine with a port value it asked
   for cannot catch this; `verify_keyboard` now asserts the port constants and
   `verify_input` presses keys through the real matrix.
2. **`PRCHAR` did not preserve A.** The HUD prints runs of one character with
   repeated calls, and each call left the last font byte in A, so everything
   after the first character came out as garbage glyphs — `CHEST 40000▮▮`. The
   old stand-in font, where glyph `c` was eight bytes of `c`, made A look
   preserved and hid it. The verifier now runs on the real ROM font.
3. **Parried pies flew up through the HUD.** They climbed to row 0, printing
   over the second status line and then erasing it on the way past. They now
   stop below row 2.

Attribute clash is not a bug. It is a 48K Spectrum.
