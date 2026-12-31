"""Check the Spectrum build: tape structure, then the Z80 itself.

The routines are driven in SkoolKit's Z80 simulator on a real machine: the
genuine Sinclair 48K ROM that SkoolKit ships is mapped at 0, so HALT returns
through the ROM's own interrupt handler and printed text comes out of the ROM
character set. Text is read back off the simulated display by matching each
character cell against that font, so a check on what the screen says is a check
on the pixels the ULA would scan.

Run:  python verify.py
"""

import os
import struct
import sys

import skoolkit

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from asm import assemble
from skoolkit.simulator import Simulator
from skoolkit.simutils import A, B, C, D, E, F, H, L, SP, PC, IFF, IM, REGISTERS

IXh, IXl = REGISTERS["IXh"], REGISTERS["IXl"]
HERE = os.path.dirname(os.path.abspath(__file__))

ROM = os.path.join(os.path.dirname(skoolkit.__file__), "resources", "48.rom")
FONT = 0x3C00                             # CHARS: glyph for code c at FONT+8c
SYSVARS = 0x5C3A                          # what IY points at on a real machine

SENTINEL = 0xFFFD
SCREEN = 16384
ATTRS = 22528

failures = []


def check(name, got, want):
    ok = got == want
    print("  %-46s %s" % (name, "ok" if ok else "FAIL  got %r want %r" % (got, want)))
    if not ok:
        failures.append(name)
    return ok


def check_true(name, cond, detail=""):
    print("  %-46s %s" % (name, "ok" if cond else "FAIL  " + detail))
    if not cond:
        failures.append(name)
    return cond


# ---------------------------------------------------------------- tape ----
def verify_tap(path, code, origin):
    print("\nTAPE STRUCTURE")
    data = open(path, "rb").read()
    blocks, i = [], 0
    while i < len(data):
        n = struct.unpack("<H", data[i:i + 2])[0]
        blocks.append(data[i + 2:i + 2 + n])
        i += 2 + n
    check("block count", len(blocks), 4)
    check("no trailing bytes", i, len(data))

    for n, blk in enumerate(blocks):
        chk = 0
        for b in blk[:-1]:
            chk ^= b
        check("block %d checksum" % n, blk[-1], chk)

    # header layout after the flag byte:
    #   [1] type  [2:12] name  [12:14] length  [14:16] param1  [16:18] param2
    h0, d0, h1, d1 = blocks
    check("loader header flag", h0[0], 0x00)
    check("loader is a BASIC program", h0[1], 0)
    check("loader length matches header",
          struct.unpack("<H", h0[12:14])[0], len(d0) - 2)
    check("loader autostart line", struct.unpack("<H", h0[14:16])[0], 10)
    check("loader data flag", d0[0], 0xFF)

    check("code header flag", h1[0], 0x00)
    check("code block type is CODE", h1[1], 3)
    check("code length in header", struct.unpack("<H", h1[12:14])[0], len(code))
    check("code load address", struct.unpack("<H", h1[14:16])[0], origin)
    check("code data flag", d1[0], 0xFF)
    check("code bytes match the binary", bytes(d1[1:-1]), bytes(code))

    name = h1[2:12].decode("ascii").rstrip()
    check("tape file name", name, "Binface")

    # Decode the BASIC loader back to text. If this does not read as valid
    # Sinclair BASIC, the tape will load and then do nothing.
    tokens = {0xAF: "CODE", 0xC0: "USR", 0xEA: "REM",
              0xEF: "LOAD", 0xF9: "RANDOMIZE", 0xFD: "CLEAR"}
    prog, i, lines = d0[1:-1], 0, []
    while i < len(prog) - 4:
        num_ = (prog[i] << 8) | prog[i + 1]
        ln = prog[i + 2] | (prog[i + 3] << 8)
        body, j, out = prog[i + 4:i + 4 + ln], 0, []
        while j < len(body):
            b = body[j]
            if b == 0x0D:
                break
            if b == 0x0E:          # the 5-byte binary form of the number typed
                j += 6
                continue
            out.append(tokens[b] if b in tokens else chr(b))
            j += 1
        lines.append((num_, "".join(out)))
        i += 4 + ln
    check("loader has two lines", len(lines), 2)
    check("line numbers", [n for n, _ in lines], [1, 10])
    # Keywords are single bytes; the ROM puts the spaces in when it LISTs,
    # so the stored form runs the token straight into its argument.
    check("line 10 is the loader", lines[1][1],
          'CLEAR32767:LOAD""CODE:RANDOMIZEUSR32768')


# ------------------------------------------------------------- keyboard ----
# The 48K keyboard matrix: half-row index -> its five keys, bit 0 first. A key
# counts as pressed only if the game reads the half-row it actually sits on,
# which is the point of driving the controls through here rather than handing
# the routine whatever port it asks for.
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
KEYS = {k: (row, bit) for row, keys in enumerate(MATRIX)
        for bit, k in enumerate(keys)}


class Keyboard:
    def __init__(self):
        self.pressed = set()

    def read_port(self, registers, port):
        if port % 2:                       # not the keyboard
            return 0xFF
        res, hi = 0xFF, port >> 8
        for key in self.pressed:
            row, bit = KEYS[key]
            if not (hi >> row) & 1:        # this half-row is selected
                res &= ~(1 << bit) & 0xFF
        return res | 0xA0                  # bits 5 and 7 float high

    def write_port(self, registers, port, value, offset=0):
        pass


def verify_keyboard(code, origin, labels):
    """The keys the title screen promises are the keys the code reads."""
    print("")
    print("KEYBOARD PORTS")
    for label, want, keys in [("INMOVE", 0xDFFE, "O and P"),
                              ("INKEYS", 0xFEFE, "Z and C"),
                              ("TWAIT2", 0x7FFE, "SPACE"),
                              ("WAITSPC", 0x7FFE, "SPACE")]:
        at = labels[label] - origin
        while code[at] != 0x01:            # the LD BC,nn that selects the row
            at += 1
        got = code[at + 1] | (code[at + 2] << 8)
        check("%s reads the half-row holding %s" % (label, keys),
              "0x%04X" % got, "0x%04X" % want)


def verify_input(code, origin, labels):
    print("")
    print("THE CONTROLS, THROUGH THE KEYBOARD MATRIX")
    m = Machine(code, origin, labels)
    kb = Keyboard()
    m.sim.set_tracer(kb)
    m.call("NEWGAME")

    def press(keys, **state):
        for k, v in state.items():
            m.poke(k, v)
        kb.pressed = set(keys)
        m.call("INPUT")

    press({"P"}, MOVEDLY=0, PCOL=4)
    check("P steps right", m.peek("PCOL"), 5)
    press({"O"}, MOVEDLY=0)
    check("O steps left", m.peek("PCOL"), 4)
    press({"Z"}, MOVEDLY=0, PARRY=0, PARRYCD=0)
    check_true("Z raises the lid", m.peek("PARRY") > 0, "PARRY stayed 0")
    press({"C"}, MOVEDLY=0, PCOL=10, PLANKS=0, METER=8, PARRYCD=1)
    check("C lays a plank over column 12", m.peek("PLANKS"), 1)
    check("the plank comes out of stock", m.peek("METER"), 7)

    # S and F sit one half-row along from Z and C: reading the wrong row is
    # exactly the mistake this guards against, so every other key must be inert
    for key in ("S", "F", "A", "Q", "1", "M", "EN"):
        press({key}, MOVEDLY=0, PCOL=10, PLANKS=0, METER=8,
              PARRY=0, PARRYCD=0)
        check_true("%s does nothing" % key,
                   m.peek("PARRY") == 0 and m.peek("PLANKS") == 0
                   and m.peek("METER") == 8 and m.peek("PCOL") == 10,
                   "%s moved the game on" % key)


# ------------------------------------------------------------ simulator ----
class Machine:
    def __init__(self, code, origin, labels):
        self.mem = list(open(ROM, "rb").read()) + [0] * 49152
        assert len(self.mem) == 65536
        self.labels = labels
        for n, b in enumerate(code):
            self.mem[origin + n] = b
        self.glyphs = {bytes(self.mem[FONT + c * 8:FONT + c * 8 + 8]): chr(c)
                       for c in range(32, 127)}
        self.sim = Simulator(self.mem)
        self.sim.registers[IFF] = 1
        self.sim.registers[IM] = 1
        self.sim.registers[REGISTERS["IYh"]] = SYSVARS >> 8
        self.sim.registers[REGISTERS["IYl"]] = SYSVARS & 0xFF

    def addr(self, label):
        return self.labels[label]

    def poke(self, label, value, size=1):
        a = self.labels[label] if isinstance(label, str) else label
        self.mem[a] = value & 0xFF
        if size == 2:
            self.mem[a + 1] = (value >> 8) & 0xFF

    def peek(self, label, size=1):
        a = self.labels[label] if isinstance(label, str) else label
        if size == 2:
            return self.mem[a] | (self.mem[a + 1] << 8)
        return self.mem[a]

    def call(self, label, regs=None, interrupts=False, sp=0x7F00):
        r = self.sim.registers
        r[SP] = sp - 2
        self.mem[r[SP]] = SENTINEL & 0xFF
        self.mem[r[SP] + 1] = SENTINEL >> 8
        for k, v in (regs or {}).items():
            if k == "HL":
                r[H], r[L] = v >> 8, v & 0xFF
            elif k == "DE":
                r[D], r[E] = v >> 8, v & 0xFF
            elif k == "BC":
                r[B], r[C] = v >> 8, v & 0xFF
            elif k == "IX":
                r[IXh], r[IXl] = v >> 8, v & 0xFF
            else:
                r[{"A": A, "B": B, "C": C, "D": D, "E": E, "H": H, "L": L}[k]] = v
        a = self.labels[label] if isinstance(label, str) else label
        self.sim.run(a, SENTINEL, interrupts)
        return r

    def hl(self):
        return (self.sim.registers[H] << 8) | self.sim.registers[L]

    def carry(self):
        return self.sim.registers[F] & 1

    def cell(self, row, col):
        """First pixel byte of a character cell."""
        hi = 0x40 | (row & 24)
        lo = ((row & 7) << 5) | col
        return self.mem[(hi << 8) | lo]

    def glyph(self, row, col):
        """The eight pixel bytes of a character cell, top line first."""
        hi = 0x40 | (row & 24)
        lo = ((row & 7) << 5) | col
        a = (hi << 8) | lo
        return bytes(self.mem[a + 0x100 * k] for k in range(8))

    def text(self, row, col, n):
        """Read the screen back as text, through the ROM character set."""
        return "".join(self.glyphs.get(self.glyph(row, col + i), "?")
                       for i in range(n))


def verify_hud(code, origin, labels):
    """What the HUD says, and that nothing flies through it."""
    print("")
    print("THE HUD")
    m = Machine(code, origin, labels)
    m.call("NEWGAME")
    m.poke("CHEST", 4000, 2)
    m.poke("BELL", 75)
    m.poke("HP", 4)
    m.poke("METER", 8)
    m.poke("PARRYOK", 12)
    m.call("HUD")
    check("the war chest reads in whole pounds", m.text(0, 0, 16),
          "CHEST 4000000   ")
    check("the bell is on the same line", m.text(0, 16, 12), "BELL     75 ")
    check("lid, planks and hits all fit", m.text(1, 0, 30),
          "LID 4    PLANKS 8 HITS     12 ")

    # a six-figure chest is one digit shorter: the old digit must be cleared
    m.poke("CHEST", 850, 2)
    m.call("HUD")
    check("a shrinking chest leaves no stale digit", m.text(0, 0, 16),
          "CHEST 850000    ")

    # a parried pie climbs back up the screen towards the rival. It must stop
    # below the HUD: at row 1 it would print over the labels and then erase
    # them, which is exactly what it used to do.
    m.poke("CHEST", 4000, 2)
    m.call("HUD")
    pies = labels["PIES"]
    for off, val in enumerate([2, 1, 4, 0, 1, 4]):   # a parried pie at row 4
        m.poke(pies + off, val)
    m.poke("BCOL", 20)                               # the rival is elsewhere
    lowest = 99
    for _ in range(12):
        m.poke("PIEDLY", 0)
        m.call("MOVEPIES")
        if m.peek(pies):
            lowest = min(lowest, m.peek(pies + 2))
    check_true("the parried pie is spent", m.peek(pies) == 0,
               "it is still in flight")
    check("it never enters a HUD row", lowest, 2)
    check("the HUD survived it", m.text(1, 0, 30),
          "LID 4    PLANKS 8 HITS     12 ")


def main():
    source = open(os.path.join(HERE, "binface.asm"), encoding="utf-8").read()
    origin, code, labels = assemble(source)
    print("assembled %d bytes at %d" % (len(code), origin))

    verify_tap(os.path.join(HERE, "CountBinface.tap"), code, origin)

    m = Machine(code, origin, labels)

    print("\nSCREEN ADDRESSING")
    for row, col, want in [(0, 0, 0x4000), (1, 0, 0x4020), (7, 31, 0x40FF),
                           (8, 0, 0x4800), (16, 0, 0x5000), (23, 31, 0x50FF),
                           (15, 4, 0x48E4)]:
        m.call("SCRADDR", {"B": row, "C": col})
        check("SCRADDR row %d col %d" % (row, col), hex(m.hl()), hex(want))

    print("\nATTRIBUTE ADDRESSING")
    for row, col, want in [(0, 0, 22528), (1, 0, 22560), (23, 31, 23295)]:
        m.call("ATTRADDR", {"B": row, "C": col})
        check("ATTRADDR row %d col %d" % (row, col), m.hl(), want)

    print("\nDECIMAL PRINTING")
    for value, want in [(4000, "4000"), (0, "0"), (150, "150"),
                        (65535, "65535"), (17, "17")]:
        m.call("PRNUM", {"HL": value, "B": 10, "C": 0})
        check("PRNUM %d" % value, m.text(10, 0, len(want)), want)

    print("\nSPRITE PLOTTING")
    m.poke("SPW", 2)
    m.poke("SPH", 3)
    m.call("DRAWSPR", {"DE": labels["SPRBIN"], "B": 15, "C": 4})
    want = code[labels["SPRBIN"] - origin: labels["SPRBIN"] - origin + 48]
    got = []
    for cr in range(3):
        for cc in range(2):
            hi = 0x40 | ((15 + cr) & 24)
            lo = (((15 + cr) & 7) << 5) | (4 + cc)
            base = (hi << 8) | lo
            for line in range(8):
                got.append(m.mem[base + line * 256])
    check("Binface 2x3 sprite lands on the screen", bytes(got), bytes(want))

    print("\nTHE THAMES: WHERE HE CAN STAND")
    m.poke("PLANKS", 0)
    for col, want in [(0, 1), (11, 1), (12, 0), (15, 0), (17, 0), (18, 1), (31, 1)]:
        m.call("COLSOLID", {"A": col})
        check("COLSOLID col %d (no planks)" % col, m.carry(), want)
    m.poke("PLANKS", 0b000101)            # bridge columns 12 and 14
    for col, want in [(12, 1), (13, 0), (14, 1), (15, 0)]:
        m.call("COLSOLID", {"A": col})
        check("COLSOLID col %d (planks at 12,14)" % col, m.carry(), want)
    m.poke("PLANKS", 0b000011)            # 12 and 13 bridged: he fits
    m.call("CANSTAND", {"A": 12})
    check("CANSTAND col 12 with 12+13 bridged", m.carry(), 1)
    m.call("CANSTAND", {"A": 13})
    check("CANSTAND col 13 (14 still open water)", m.carry(), 0)

    print("\nTHE PARRY")
    m.poke("CHEST", 4000, 2)
    m.poke("PARRYOK", 0)
    m.poke("HP", 4)
    m.poke("INVUL", 0)
    m.poke("PCOL", 10)
    pies = labels["PIES"]
    for off, val in enumerate([1, 10, 15, 0, 10, 15]):
        m.poke(pies + off, val)
    m.poke("PARRY", 6)
    m.call("PIEHITS", {"IX": pies})
    check("pie is turned around", m.peek(pies), 2)
    check("war chest drops by the reflect value", m.peek("CHEST", 2), 3850)
    check("parry is counted", m.peek("PARRYOK"), 1)
    check("he takes no damage", m.peek("HP"), 4)

    print("\nNO PARRY, NO MERCY")
    m.poke("CHEST", 4000, 2)
    m.poke("HP", 4)
    m.poke("INVUL", 0)
    m.poke("PARRY", 0)
    for off, val in enumerate([1, 10, 15, 0, 10, 15]):
        m.poke(pies + off, val)
    m.call("PIEHITS", {"IX": pies})
    check("pie is spent", m.peek(pies), 0)
    check("he loses a life point", m.peek("HP"), 3)
    check("war chest is untouched", m.peek("CHEST", 2), 4000)

    print("\nTHE COUNT")
    m.poke(labels["VVALS"], 400, 2)
    m.poke(labels["SVALS"], 0, 2)
    m.poke("CIDX", 0)
    m.poke("CDONE", 0)
    m.call("CNSTEP")
    check("one bundle counted", m.peek(labels["SVALS"], 2), 137)
    check("the count is not finished", m.peek("CDONE"), 1)
    m.call("CNSTEP")
    m.call("CNSTEP")
    check("clamps to the real total", m.peek(labels["SVALS"], 2), 400)
    m.poke("CDONE", 0)
    m.call("CNSTEP")
    check("stops when fully counted", m.peek("CDONE"), 0)
    check("total printed on the row", m.text(9, 20, 3), "400")

    verify_hud(code, origin, labels)
    verify_keyboard(code, origin, labels)
    verify_input(code, origin, labels)

    print("\nA WHOLE GAME LOOP")
    m2 = Machine(code, origin, labels)
    m2.call("NEWGAME")
    check("new race starts at four million", m2.peek("CHEST", 2), 4000)
    check("eight planks in hand", m2.peek("METER"), 8)
    m2.poke("BELL", 1)                    # ring the division bell almost at once
    m2.poke("TICK", 8)
    m2.call("PLAY", interrupts=True)
    check("the race ends on the bell", m2.peek("ENDF"), 3)
    check_true("the embankment is drawn",
               any(m2.cell(18, c) for c in range(32)), "row 18 is blank")
    check_true("Binface is drawn",
               any(m2.cell(15, c) for c in (4, 5)), "nothing at his cells")
    check_true("the rival is drawn",
               any(m2.cell(3, c) for c in range(32)), "row 3 is blank")
    check("HUD shows the chest", m2.text(0, 6, 7), "4000000")
    check_true("attributes are set",
               m2.mem[ATTRS + 18 * 32] != 0, "embankment attribute is zero")

    print("\n" + ("ALL CHECKS PASSED" if not failures
                  else "%d FAILED: %s" % (len(failures), ", ".join(failures))))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
