"""Assemble binface.asm and write CountBinface.tap for a 48K Spectrum.

The tape holds two files, exactly as a 1983 cassette would:
  1. a BASIC loader  - CLEAR 32767: LOAD ""CODE: RANDOMIZE USR 32768
  2. the machine code itself, loaded at 32768

Run:  python build.py
"""

import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from asm import assemble, AsmError

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "binface.asm")
OUT = os.path.join(HERE, "CountBinface.tap")
BIN = os.path.join(HERE, "CountBinface.bin")

ORIGIN = 32768
RAMTOP = 32767

# Sinclair BASIC keyword tokens
CLEAR, LOAD, CODE, RANDOMIZE, USR, REM = 0xFD, 0xEF, 0xAF, 0xF9, 0xC0, 0xEA


def number(n):
    """Digits as typed, followed by the 5-byte binary form the ROM reads."""
    return str(n).encode("ascii") + bytes([0x0E, 0x00, 0x00, n & 0xFF, n >> 8, 0x00])


def basic_line(num_, content):
    body = content + b"\x0d"
    return struct.pack(">H", num_) + struct.pack("<H", len(body)) + body


def tap_block(flag, data):
    payload = bytes([flag]) + data
    checksum = 0
    for b in payload:
        checksum ^= b
    payload += bytes([checksum])
    return struct.pack("<H", len(payload)) + payload


def tap_header(ftype, name, length, p1, p2):
    nm = name.encode("ascii")[:10].ljust(10, b" ")
    return tap_block(0x00, bytes([ftype]) + nm + struct.pack("<HHH", length, p1, p2))


def main():
    source = open(SRC, encoding="utf-8").read()
    try:
        origin, code, labels = assemble(source)
    except AsmError as e:
        print("ASSEMBLY FAILED\n" + str(e))
        return 1

    if origin != ORIGIN:
        print("expected ORG %d, got %d" % (ORIGIN, origin))
        return 1
    end = origin + len(code)
    if end > 65368:
        print("code runs past the top of memory: %d" % end)
        return 1

    open(BIN, "wb").write(code)

    loader = b"".join([
        basic_line(1, bytes([REM]) + b" Count Binface - 48K"),
        basic_line(10,
                   bytes([CLEAR]) + number(RAMTOP) + b":" +
                   bytes([LOAD]) + b'""' + bytes([CODE]) + b":" +
                   bytes([RANDOMIZE, USR]) + number(ORIGIN)),
    ])

    tap = b"".join([
        tap_header(0, "Binface", len(loader), 10, len(loader)),
        tap_block(0xFF, loader),
        tap_header(3, "Binface", len(code), origin, 32768),
        tap_block(0xFF, code),
    ])
    open(OUT, "wb").write(tap)

    print("assembled %d bytes, %d..%d" % (len(code), origin, end - 1))
    print("labels: %d" % len(labels))
    for name in ("MAIN", "PLAY", "COUNT", "PIES", "SVALS"):
        if name in labels:
            print("  %-8s %5d  $%04X" % (name, labels[name], labels[name]))
    print("wrote %s (%d bytes)" % (os.path.basename(OUT), len(tap)))
    print("wrote %s" % os.path.basename(BIN))
    return 0


if __name__ == "__main__":
    sys.exit(main())
