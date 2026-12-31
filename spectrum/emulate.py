"""Load CountBinface.tap on an emulated 48K Spectrum and photograph the screen.

Where verify.py drives single routines, this runs the whole machine: the
genuine Sinclair 48K ROM that SkoolKit ships, the tape loaded through the
ROM's own loader, interrupts at 50Hz, a keyboard matrix on port 0xFE, and the
display file rendered to PNG exactly as the ULA would scan it. A small bot
plays the race so the screenshots have something in them.

Run:  python emulate.py [outdir]        (default: ./screenshots)
"""

import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from asm import assemble

import skoolkit
from skoolkit.snapshot import Snapshot
from skoolkit.simutils import A, B, C, D, E, F, H, L, SP, PC, IFF, IM, REGISTERS
from skoolkit.tap2sna import main as tap2sna

ROM = os.path.join(os.path.dirname(skoolkit.__file__), "resources", "48.rom")
ASM = os.path.join(HERE, "binface.asm")
TAP = os.path.join(HERE, "CountBinface.tap")

# ----------------------------------------------------------------- keyboard --
# half-row index -> the five keys on it, bit 0 first
MATRIX = [
    ("CS", "Z", "X", "C", "V"),
    ("A", "S", "D", "F", "G"),
    ("Q", "W", "E", "R", "T"),
    ("1", "2", "3", "4", "5"),
    ("0", "9", "8", "7", "6"),
    ("P", "O", "I", "U", "Y"),
    ("EN", "L", "K", "J", "H"),
    ("SP", "SS", "M", "N", "B"),
]
KEYS = {}
for _row, _keys in enumerate(MATRIX):
    for _bit, _k in enumerate(_keys):
        KEYS[_k] = (_row, _bit)


class Ula:
    """Keyboard, border and beeper, as seen through port 0xFE."""

    def __init__(self):
        self.pressed = set()
        self.border = 7
        self.beeps = 0
        self._ear = 0

    def read_port(self, registers, port):
        if port % 2:                       # not the keyboard
            return 0xFF
        res = 0xFF
        hi = port >> 8
        for key in self.pressed:
            row, bit = KEYS[key]
            if not (hi >> row) & 1:        # this half-row is selected
                res &= ~(1 << bit) & 0xFF
        return res | 0xA0                  # bits 5 and 7 float high

    def write_port(self, registers, port, value, offset=0):
        if port % 2 == 0:
            self.border = value & 7
            ear = (value >> 4) & 1
            if ear != self._ear:
                self._ear = ear
                self.beeps += 1


# -------------------------------------------------------------------- video --
NORMAL = [(0, 0, 0), (0, 0, 192), (192, 0, 0), (192, 0, 192),
          (0, 192, 0), (0, 192, 192), (192, 192, 0), (192, 192, 192)]
BRIGHT = [(0, 0, 0), (0, 0, 255), (255, 0, 0), (255, 0, 255),
          (0, 255, 0), (0, 255, 255), (255, 255, 0), (255, 255, 255)]
BORDER = 32


def screenshot(mem, border, scale=3):
    """The display file and attributes, as the ULA would put them on a CRT."""
    img = Image.new("RGB", (256 + BORDER * 2, 192 + BORDER * 2),
                    NORMAL[border])
    px = img.load()
    for row in range(24):
        for col in range(32):
            attr = mem[0x5800 + row * 32 + col]
            pal = BRIGHT if attr & 0x40 else NORMAL
            ink, paper = pal[attr & 7], pal[(attr >> 3) & 7]
            for line in range(8):
                y = row * 8 + line
                addr = 0x4000 | ((y & 0xC0) << 5) | ((y & 7) << 8) \
                    | ((y & 0x38) << 2) | col
                bits = mem[addr]
                for b in range(8):
                    px[BORDER + col * 8 + b, BORDER + y] = \
                        ink if bits & (0x80 >> b) else paper
    return img.resize((img.width * scale, img.height * scale), Image.NEAREST)


# ------------------------------------------------------------------ machine --
def build(snapshot):
    snap = Snapshot.get(snapshot)
    mem = list(open(ROM, "rb").read())            # 16K of 1982 Sinclair ROM
    assert len(mem) == 0x4000
    mem += snap.ram(-1)                           # 48K of RAM, as the tape left it
    assert len(mem) == 0x10000

    try:
        from skoolkit.csimulator import CSimulator as Sim
        kind = "CSimulator"
    except ImportError:
        from skoolkit.simulator import Simulator as Sim
        kind = "Simulator"

    sim = Sim(mem)
    r = sim.registers
    r[PC], r[SP] = snap.pc, snap.sp                # where RANDOMIZE USR left us
    r[A], r[F] = snap.a, snap.f
    r[B], r[C] = snap.bc >> 8, snap.bc & 0xFF
    r[D], r[E] = snap.de >> 8, snap.de & 0xFF
    r[H], r[L] = snap.hl >> 8, snap.hl & 0xFF
    r[REGISTERS["IXh"]], r[REGISTERS["IXl"]] = snap.ix >> 8, snap.ix & 0xFF
    r[REGISTERS["IYh"]], r[REGISTERS["IYl"]] = snap.iy >> 8, snap.iy & 0xFF
    r[IFF] = snap.iff1
    r[IM] = snap.im
    print("snapshot: PC=%d SP=%d IY=0x%04X IM%d IFF%d border=%d"
          % (snap.pc, snap.sp, snap.iy, snap.im, snap.iff1, snap.border))
    return sim, kind, snap.border


# ---------------------------------------------------------------------- bot --
def pie_next_col(threat):
    """The column where this pie's next hit test happens."""
    eta, land, row, drift, path = threat
    return land if row < 15 else land + drift


class Bot:
    """Plays well enough to be worth photographing."""

    def __init__(self, mem, lab):
        self.mem = mem
        self.lab = lab

    def var(self, name, size=1):
        a = self.lab[name]
        if size == 2:
            return self.mem[a] | (self.mem[a + 1] << 8)
        return self.mem[a]

    def pies(self):
        base = self.lab["PIES"]
        out = []
        for i in range(4):
            s = base + i * 6
            if self.mem[s]:
                out.append((self.mem[s], self.mem[s + 1], self.mem[s + 2],
                            self.mem[s + 3] - 256 if self.mem[s + 3] > 127
                            else self.mem[s + 3]))
        return out

    def bridged(self, col):
        return self.var("PLANKS") & (1 << (col - 12))

    def standable(self, col):
        return not (12 <= col <= 17) or self.bridged(col)

    def hit_by(self, col, land):
        """He is two cells wide, so a pie landing on `land` catches both."""
        return land in (col, col + 1)

    def keys(self):
        col = self.var("PCOL")
        cooldown = self.var("PARRYCD")

        # A pie drops one row and drifts one column every fourth frame, so where
        # it reaches his head, and how long it takes, is simple arithmetic. One
        # that misses keeps falling and drifting through rows 15, 16 and 17, so
        # it threatens three columns on the way past, not one. A pie aimed at a
        # column he has already left drifts only one column per row and cannot
        # curve back, so most of what is in the air is no business of his.
        threats = []
        for kind, pcol, prow, drift in self.pies():
            if kind != 1:
                continue
            rows = max(0, 15 - prow)
            land = max(0, min(31, pcol + drift * rows))
            path = {land, land + drift, land + 2 * drift}
            threats.append((rows * 4, land, prow, drift, path))
        threats.sort(key=lambda t: t[0])
        mine = [t for t in threats
                if any(self.hit_by(col, c) for c in t[4])]

        if mine:
            eta, land, row, drift, path = mine[0]
            if not cooldown:
                # The lid is ready, so stand his ground: being under the pie is
                # the whole point. The lid stays up for six frames and the pie
                # is tested for a hit only when it moves, so the tap has to come
                # with the pie one row short - at two rows short the next test
                # is eight frames away and the lid is down again by then.
                if row >= 14 and self.hit_by(col, pie_next_col(mine[0])):
                    return {"Z"}
            elif eta <= 12:
                # the lid is still coming back down: step clear of the whole
                # path, and against the drift, or it just follows him down
                danger = set()
                for t in mine:
                    danger |= t[4]
                away = -1 if drift >= 0 else 1
                for step in (away, away * 2, -away, -away * 2):
                    to = col + step
                    if not 0 <= to <= 30 or not self.footing(to):
                        continue
                    if not any(self.hit_by(to, d) for d in danger):
                        return {"O" if step < 0 else "P"}

        if mine:
            target = mine[0][1]                    # line up under his own pie
        elif threats:
            # Something is falling, but not at him. A pie is aimed at wherever
            # he stood when it was thrown, so he can only earn a parry by
            # intercepting: five frames a step, four frames a row.
            eta, land, row, drift, path = threats[0]
            if abs(land - col) <= eta // 5 and self.footing(land):
                target = land
            else:
                target = col                       # not worth chasing: stand
        else:
            # Nothing in the air at all. He has to be near the rival's column
            # to be thrown anything, and that means crossing the river.
            target = max(0, self.var("BCOL") - 1)

        if target > col:
            nxt = col + 2                          # the cell he'd stand on next
            if not self.standable(nxt):
                if self.var("METER") and not mine:
                    return {"C"}                   # lay a plank first
                return set()
            return {"P"}
        if target < col:
            return {"O"}
        return set()

    def footing(self, col):
        return self.standable(col) and self.standable(col + 1)


# --------------------------------------------------------------------- main --
def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    outdir = args[0] if args else os.path.join(HERE, "screenshots")
    os.makedirs(outdir, exist_ok=True)

    # the tape goes in through the ROM loader, as it would off a cassette
    snapshot = os.path.join(outdir, "loaded.z80")
    if os.path.exists(snapshot):
        os.remove(snapshot)
    # tap2sna reads its input through urlopen, which takes a Windows drive
    # letter for a URL scheme, so hand it a relative path
    tap2sna([os.path.relpath(TAP), os.path.relpath(snapshot)])

    origin, code, lab = assemble(open(ASM, encoding="utf-8").read())
    sim, kind, border = build(snapshot)
    mem, r = sim.memory, sim.registers
    ula = Ula()
    ula.border = border
    sim.set_tracer(ula)
    print("%s, %d bytes of code at %d, ROM at 0" % (kind, len(code), origin))

    # the code in RAM must be the code we assembled: the tape really did load
    loaded = bytes(mem[origin:origin + len(code)])
    print("tape-loaded code matches binface.asm:", loaded == bytes(code))

    shots = []
    reel = []                                      # every other frame, for a GIF

    def shot(name, note):
        img = screenshot(mem, ula.border)
        path = os.path.join(outdir, name)
        img.save(path)
        shots.append((name, note))
        print("  shot %-22s %s" % (name, note))
        return path

    # One frame, whatever the game happens to be doing. The ROM's maskable
    # interrupt fires once per 50Hz frame in every state - title, race, count -
    # so its vector is the one program counter all three have in common.
    def frame(keys=()):
        ula.pressed = set(keys)
        sim.run(stop=0x0038, interrupts=True)

    # ---- title screen: run until it is waiting for SPACE
    sim.run(stop=lab["TWAIT2"], interrupts=True)
    print("title drawn, waiting at TWAIT2 (t=%d)" % r[25])
    shot("01-title.png", "title screen, as drawn by the tape")

    # ---- press SPACE and fall into the race
    for _ in range(3):
        frame({"SP"})
    frame()
    print("race started, bell=%d" % mem[lab["BELL"]])

    bot = Bot(mem, lab)

    def state():
        return ("bell=%2d hp=%d chest=%-5d parried=%2d/%-2d planks=%6s "
                "meter=%d col=%2d" %
                (mem[lab["BELL"]], mem[lab["HP"]], bot.var("CHEST", 2),
                 mem[lab["PARRYOK"]], mem[lab["PARRYTRY"]],
                 bin(mem[lab["PLANKS"]])[2:], mem[lab["METER"]],
                 mem[lab["PCOL"]]))

    want = {40: ("02-embankment.png", "the race, first seconds"),
            500: ("03-bridging.png", "out over the Thames on his own planks"),
            1800: ("04-midrace.png", "mid-race, the war chest coming down")}

    debug = "--debug" in sys.argv
    frames = 0
    while frames < 5000 and not mem[lab["ENDF"]]:
        keys = bot.keys()
        if 120 <= frames < 520 and frames % 2 == 0:
            reel.append(screenshot(mem, ula.border, scale=2))
        if debug and 35 < frames < 130:
            print("f%-4d col=%-2d parry=%d cd=%d hp=%d pies=%-34s keys=%s"
                  % (frames, mem[lab["PCOL"]], mem[lab["PARRY"]],
                     mem[lab["PARRYCD"]], mem[lab["HP"]],
                     bot.pies(), sorted(keys)))
        frame(keys)
        frames += 1
        if frames in want:
            shot(*want[frames])
            print("    " + state())

    print("race over after %d frames (%.1f s of Spectrum time): %s"
          % (frames, frames / 50.0, state()))
    print("ENDF=%d  (1 = bankrupt, 2 = four pies, 3 = division bell)"
          % mem[lab["ENDF"]])
    shot("05-raceover.png", "the race ends")

    # ---- the count, which runs on its own halt-synced loop
    counted = 0
    for n, name in ((30, "06-count-early.png"), (150, "07-count-mid.png")):
        while counted < n:
            frame()
            counted += 1
        shot(name, "the count, %d frames in" % counted)

    quiet = 0
    while quiet < 4 and counted < 4000:            # wait for the last bundle
        frame()
        counted += 1
        quiet = quiet + 1 if not mem[lab["CDONE"]] else 0
    for _ in range(4):
        frame()
    shot("08-verdict.png", "the declaration")
    print("count done: close=%d chance=%d" % (mem[lab["CLOSE"]],
                                              mem[lab["CHANCE"]]))

    # ---- SPACE at the declaration should put us back on the title screen
    for _ in range(6):
        frame({"SP"})
    for _ in range(4):
        frame()
    sim.run(stop=lab["TWAIT2"], interrupts=True)
    shot("09-backtotitle.png", "SPACE at the declaration: round again")

    if reel:
        gif = os.path.join(outdir, "race.gif")
        reel[0].save(gif, save_all=True, append_images=reel[1:],
                     duration=40, loop=0, optimize=True)
        print("  reel %-22s %d frames of the race at 25fps"
              % ("race.gif", len(reel)))

    print("\nborder=%d  beeper toggles=%d  t=%d (%.1f seconds of Spectrum)"
          % (ula.border, ula.beeps, r[25], r[25] / 3500000.0))
    for s in shots:
        print("%-24s %s" % s)


main()
