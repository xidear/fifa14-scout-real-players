#!/usr/bin/env python3
"""Unblock transfers between historic rivals without changing the .so.

The pair table `historicrivalries` is only used by FUN_0051e430 (transfer offer),
FUN_005effc0 (history/commentary) and FUN_00620c10 (post-match stats update).
After the patch no real club id pair can be found, so the early `rival => -100`
refusal is skipped. The row's name pointers and the 67 rows are kept.
"""
from __future__ import annotations

import argparse
import struct
import sys
from pathlib import Path

ROWS = 67
ROW = 24
GHOST = 900000
KNOWN = {(47, 44), (44, 47), (241, 243), (243, 241), (1, 18), (18, 1)}


def u32(d: bytes, off: int) -> int:
    return struct.unpack_from('<I', d, off)[0]


def table(data: bytes) -> tuple[int, int]:
    """Return (index, first row offset) of the unique 67x24 table."""
    n = u32(data, 8)
    offs = struct.unpack_from('<%dI' % n, data, 12)
    hits = []
    for i, off in enumerate(offs):
        cnt = u32(data, off)
        end = offs[i + 1] if i + 1 < n else len(data)
        if cnt == ROWS and end - off - 8 == ROWS * ROW:
            hits.append((i, off + 8))
    if len(hits) != 1:
        raise ValueError('expected one 67x24 table, got %r' % (hits,))
    return hits[0]


def pairs(data: bytes, start: int) -> list[tuple[int, int]]:
    return [(u32(data, start + i * ROW), u32(data, start + i * ROW + 4))
            for i in range(ROWS)]


def check(data: bytes, patched: bool) -> None:
    idx, start = table(data)
    ps = pairs(data, start)
    print('table index=%d offset=0x%x rows=%d pairs=%d unique=%d' %
          (idx, start - 8, len(ps), len(set(ps)), len(set(ps))))
    print('first pair:', ps[0], 'last pair:', ps[-1])
    if patched:
        if any(a < GHOST or b < GHOST for a, b in ps):
            raise SystemExit('not fully patched')
        print('fully patched: every real rival pair matches zero rows')
    else:
        if not (KNOWN & set(ps)):
            raise SystemExit('no known rival pair; wrong table or already patched')
        print('known pairs present:', sorted(KNOWN & set(ps)))


def apply(path: Path) -> None:
    data = bytearray(path.read_bytes())
    idx, start = table(data)
    ps = pairs(data, start)
    print('%s: table=%d pair=%s..%s' % (path, idx, ps[0], ps[-1]))
    b = Path(str(path) + '.bak_rival')
    if not b.exists():
        b.write_bytes(data)
        print('  backup:', b)
    for i in range(ROWS):
        o = start + i * ROW
        struct.pack_into('<II', data, o, GHOST + i, GHOST + i)
    path.write_bytes(data)
    print('  patched %d rows (real club pairs -> ghost ids %d..%d)' % (ROWS, GHOST, GHOST + ROWS - 1))


def restore(path: Path) -> None:
    b = Path(str(path) + '.bak_rival')
    if not b.exists():
        raise SystemExit('no backup: ' + str(b))
    path.write_bytes(b.read_bytes())
    print('restored', path, 'from', b)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('db', nargs='+', type=Path, help='main fifa.db and/or New DB/fifa.db')
    ap.add_argument('--check', action='store_true', help='inspect only')
    ap.add_argument('--patched', action='store_true', help='with --check: expect no real pair')
    ap.add_argument('--restore', action='store_true', help='restore .bak_rival copies')
    a = ap.parse_args()
    for p in a.db:
        if a.restore:
            restore(p)
        elif a.check:
            check(p.read_bytes(), a.patched)
        else:
            apply(p)
    return 0


if __name__ == '__main__':
    sys.exit(main())
