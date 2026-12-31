"""A small two-pass Z80 assembler.

Instruction encoding comes from SkoolKit (pip install skoolkit); everything
here is the part SkoolKit does not do: labels, EQU, ORG, data directives and
expression evaluation.

Usage:
    from asm import assemble
    origin, code, labels = assemble(open("binface.asm").read())
"""

import re

from skoolkit.z80 import Assembler as Z80


class AsmError(Exception):
    pass


# Operand tokens that are registers, flags or condition codes, never labels.
RESERVED = {
    "A", "B", "C", "D", "E", "H", "L", "I", "R",
    "AF", "BC", "DE", "HL", "SP", "IX", "IY", "AF'",
    "IXH", "IXL", "IYH", "IYL",
    "NZ", "Z", "NC", "PO", "PE", "P", "M",
}
# (C) is a port read, not a memory address; the rest are register-indirect.
INDIRECT = {"(HL)", "(BC)", "(DE)", "(SP)", "(C)", "(IX)", "(IY)"}

LABEL_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*):?\s*(.*)$")
IDENT_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
INDEX_RE = re.compile(r"^\(\s*(IX|IY)\s*([+-])\s*(.+?)\s*\)$", re.I)

DATA_DIRECTIVES = {"DEFB", "DB", "DEFW", "DW", "DEFM", "DM", "DEFS", "DS"}


def strip_comment(line):
    out, quote = [], None
    for ch in line:
        if quote:
            out.append(ch)
            if ch == quote:
                quote = None
        elif ch in "\"'":
            quote = ch
            out.append(ch)
        elif ch == ";":
            break
        else:
            out.append(ch)
    return "".join(out).rstrip()


def split_commas(text):
    """Split on commas that are not inside parentheses or quotes."""
    parts, depth, quote, cur = [], 0, None, []
    for ch in text:
        if quote:
            cur.append(ch)
            if ch == quote:
                quote = None
            continue
        if ch in "\"'":
            quote = ch
            cur.append(ch)
        elif ch == "(":
            depth += 1
            cur.append(ch)
        elif ch == ")":
            depth -= 1
            cur.append(ch)
        elif ch == "," and depth == 0:
            parts.append("".join(cur).strip())
            cur = []
        else:
            cur.append(ch)
    if cur:
        parts.append("".join(cur).strip())
    return [p for p in parts if p != ""]


def numify(token):
    """Assembler number syntax -> Python number syntax."""
    t = token.strip()
    if re.fullmatch(r"\$[0-9A-Fa-f]+", t):
        return str(int(t[1:], 16))
    if re.fullmatch(r"[0-9A-Fa-f]+[Hh]", t):
        return str(int(t[:-1], 16))
    if re.fullmatch(r"%[01]+", t):
        return str(int(t[1:], 2))
    if re.fullmatch(r"'.'", t):
        return str(ord(t[1]))
    return t


class Context:
    def __init__(self):
        self.labels = {}
        self.pc = 0
        self.strict = False      # pass 2 rejects unknown labels
        # Stand-in for a label not yet seen. For JR/DJNZ it has to be the
        # current address, or pass 1 rejects the displacement as out of range
        # and we never get far enough to learn the real one.
        self.unknown = 0

    def evaluate(self, expr):
        expr = expr.strip()
        if not expr:
            raise AsmError("empty expression")
        # tokenise so numbers and identifiers can be rewritten separately
        out, i = [], 0
        while i < len(expr):
            ch = expr[i]
            if ch == "$" and (i + 1 < len(expr) and expr[i + 1] in "0123456789ABCDEFabcdef"):
                j = i + 1
                while j < len(expr) and expr[j] in "0123456789ABCDEFabcdef":
                    j += 1
                out.append(numify(expr[i:j]))
                i = j
            elif ch == "$":                      # bare $ = current address
                out.append(str(self.pc))
                i += 1
            elif ch == "%" and i + 1 < len(expr) and expr[i + 1] in "01":
                j = i + 1
                while j < len(expr) and expr[j] in "01":
                    j += 1
                out.append(numify(expr[i:j]))
                i = j
            elif ch == "'":
                out.append(str(ord(expr[i + 1])))
                i += 3
            elif ch.isdigit():
                j = i
                while j < len(expr) and (expr[j].isalnum()):
                    j += 1
                out.append(numify(expr[i:j]))
                i = j
            elif ch.isalpha() or ch == "_":
                j = i
                while j < len(expr) and (expr[j].isalnum() or expr[j] == "_"):
                    j += 1
                name = expr[i:j]
                if name in self.labels:
                    out.append(str(self.labels[name]))
                elif self.strict:
                    raise AsmError("unknown label: " + name)
                else:
                    out.append(str(self.unknown))
                i = j
            else:
                out.append(ch)
                i += 1
        try:
            return int(eval("".join(out), {"__builtins__": {}}, {}))
        except AsmError:
            raise
        except Exception as e:
            raise AsmError("bad expression %r (%s)" % (expr, e))

    def fix_operand(self, text, mnemonic):
        t = text.strip()
        up = t.upper()
        if up in RESERVED or up in INDIRECT:
            return up
        m = INDEX_RE.match(t)
        if m:
            reg, sign, inner = m.group(1).upper(), m.group(2), m.group(3)
            return "(%s%s%d)" % (reg, sign, self.evaluate(inner))
        if t.startswith("(") and t.endswith(")"):
            return "(%d)" % self.evaluate(t[1:-1])
        # bare number, label, or expression
        return str(self.evaluate(t))


def parse_data(ctx, directive, operand):
    d = directive.upper()
    out = bytearray()
    if d in ("DEFS", "DS"):
        parts = split_commas(operand)
        count = ctx.evaluate(parts[0])
        fill = ctx.evaluate(parts[1]) if len(parts) > 1 else 0
        return bytearray([fill & 0xFF] * count)
    for item in split_commas(operand):
        if (item.startswith('"') and item.endswith('"')) or \
           (len(item) > 2 and item.startswith("'") and item.endswith("'")):
            body = item[1:-1]
            if d in ("DEFW", "DW"):
                raise AsmError("DEFW does not take a string")
            out.extend(body.encode("ascii"))
        elif d in ("DEFW", "DW"):
            v = ctx.evaluate(item) & 0xFFFF
            out.append(v & 0xFF)
            out.append(v >> 8)
        else:
            out.append(ctx.evaluate(item) & 0xFF)
    return out


def assemble(source):
    z80 = Z80()
    ctx = Context()
    lines = source.splitlines()

    for pass_no in (1, 2):
        ctx.strict = (pass_no == 2)
        origin = None
        pc = 0
        code = bytearray()

        for lineno, raw in enumerate(lines, 1):
            line = strip_comment(raw)
            if not line.strip():
                continue

            label = None
            if not raw[0].isspace():
                m = LABEL_RE.match(line)
                if not m:
                    raise AsmError("line %d: cannot parse %r" % (lineno, raw))
                label, line = m.group(1), m.group(2)
            line = line.strip()

            # NAME EQU value
            parts = line.split(None, 1)
            if parts and parts[0].upper() == "EQU":
                if label is None:
                    raise AsmError("line %d: EQU without a label" % lineno)
                ctx.pc = pc
                ctx.labels[label] = ctx.evaluate(parts[1])
                continue

            if label is not None:
                if pass_no == 1 and label in ctx.labels and origin is not None:
                    raise AsmError("line %d: duplicate label %s" % (lineno, label))
                ctx.labels[label] = pc

            if not line:
                continue

            op = parts[0].upper()
            rest = parts[1] if len(parts) > 1 else ""
            ctx.pc = pc
            ctx.unknown = pc if op in ("JR", "DJNZ") else 0

            if op == "ORG":
                pc = ctx.evaluate(rest)
                if origin is None:
                    origin = pc
                elif pc < origin + len(code):
                    raise AsmError("line %d: ORG moves backwards" % lineno)
                else:
                    code.extend(bytes(pc - (origin + len(code))))
                if label is not None:
                    ctx.labels[label] = pc
                continue
            if op == "END":
                break
            if origin is None:
                origin = pc

            try:
                if op in DATA_DIRECTIVES:
                    data = parse_data(ctx, op, rest)
                else:
                    operands = [ctx.fix_operand(o, op) for o in split_commas(rest)]
                    text = op + (" " + ",".join(operands) if operands else "")
                    data = z80.assemble(text, pc)
                    if not data:
                        raise AsmError("cannot assemble %r" % text)
            except AsmError as e:
                raise AsmError("line %d: %s\n    %s" % (lineno, e, raw.strip()))

            code.extend(bytes(data))
            pc += len(data)

        if pass_no == 2:
            return (origin or 0), bytes(code), dict(ctx.labels)

    raise AsmError("unreachable")
