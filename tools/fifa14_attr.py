#!/usr/bin/env python3
"""Edit FIFA14 Android player attributes in the two EA databases.

Verified field map (main DB row 72 bytes, New DB row 76 bytes):

    name pointers   main +4/+8/+12      new +4/+8/+12/+16
    birthdate       main +16            new +20
    attribute block main 20:72 (52 B)   new 24:76 (52 B)
    engine position main bit175 4b MSB  new bit207 4b MSB
    potential       main bit374 7b      new bit406 7b
    nationality     main bit518 8b MSB  new bit550 8b MSB

Attribute block internal layout, GK branch, 7-bit fields.
All offsets are block-relative (block byte 0 == row byte 20 in the main DB,
row byte 24 in the New DB):

    bit 279  goalkeeping_diving       row bytes 54..55
    bit 288  goalkeeping_handling     row bytes 56..56
    bit 297  goalkeeping_kicking      row bytes 57..57
    bit 304  goalkeeping_reflexes     row bytes 58..58
    bit 214  goalkeeping_positioning  row bytes 46..47

Reserved block ranges that the attribute editor must never touch:

    bit 214..220  potential (7 bit)
    bit 358..365  nationality (8 bit)

positioning therefore shares bytes with potential and is read-only.
Use the `potential` and `position` subcommands for those two fields.
"""
import argparse
import hashlib
import json
import os
import shutil
import struct
import sys

DB_MAIN_ROW = 72
DB_NEW_ROW = 76
BLOCK_MAIN = (20, 72)
BLOCK_NEW = (24, 76)

POS_CODES = {
    "GK": 0, "RB": 1, "CB": 2, "LB": 3, "LWB": 3, "CDM": 5, "RM": 7,
    "CM": 8, "LM": 9, "LW": 10, "CAM": 11, "RWB": 1, "RW": 13,
    "ST": 15, "CF": 15,
}
POS_NAMES = {v: k for k, v in POS_CODES.items()}

GK_FIELDS = {
    "diving": 279,
    "handling": 288,
    "kicking": 297,
    "reflexes": 304,
    "positioning": 214,
}

WRITABLE_FIELDS = {name: bit for name, bit in GK_FIELDS.items() if name != "positioning"}

RESERVED_BLOCK_RANGES = (
    (214, 220, "potential"),
    (358, 365, "nationality"),
)

LAYOUT = {
    "main": dict(ntables=90, players=79, links=80, row=DB_MAIN_ROW,
                 block=BLOCK_MAIN, pos_bit=175, pot_bit=374, nat_bit=518),
    "newdb": dict(ntables=123, players=112, links=113, row=DB_NEW_ROW,
                  block=BLOCK_NEW, pos_bit=207, pot_bit=406, nat_bit=550),
}


def read_bits(buf, bit, width, msb=False):
    value = 0
    if msb:
        for k in range(width):
            b = bit + k
            value = (value << 1) | ((buf[b >> 3] >> (7 - (b & 7))) & 1)
    else:
        for k in range(width):
            b = bit + k
            value |= ((buf[b >> 3] >> (b & 7)) & 1) << k
    return value


def write_bits(buf, bit, width, value, msb=False):
    if msb:
        for k in range(width):
            b = bit + k
            mask = 1 << (7 - (b & 7))
            if (value >> (width - 1 - k)) & 1:
                buf[b >> 3] |= mask
            else:
                buf[b >> 3] &= ~mask
    else:
        for k in range(width):
            b = bit + k
            mask = 1 << (b & 7)
            if (value >> k) & 1:
                buf[b >> 3] |= mask
            else:
                buf[b >> 3] &= ~mask


class Database:
    def __init__(self, path, kind):
        self.path = path
        self.kind = kind
        self.spec = LAYOUT[kind]
        with open(path, "rb") as handle:
            self.data = bytearray(handle.read())
        self.offsets = list(struct.unpack_from("<%dI" % self.spec["ntables"], self.data, 12))
        players_offset = self.offsets[self.spec["players"]]
        self.records_base = players_offset + 8
        self.records_end = self.offsets[self.spec["links"]]
        self.record_count = (self.records_end - self.records_base) // self.spec["row"]
        self.index = None

    def build_index(self):
        if self.index is not None:
            return
        self.index = {}
        row = self.spec["row"]
        for i in range(self.record_count):
            offset = self.records_base + i * row
            pid = struct.unpack_from("<I", self.data, offset)[0]
            self.index[pid] = offset

    def record_offset(self, player_id):
        self.build_index()
        return self.index.get(player_id)

    def name_of(self, player_id):
        offset = self.record_offset(player_id)
        if offset is None:
            return None
        parts = []
        for shift in (4, 8, 12):
            pointer = struct.unpack_from("<I", self.data, offset + shift)[0]
            if pointer == 0 or pointer + 2 > len(self.data):
                continue
            length = struct.unpack_from("<H", self.data, pointer)[0]
            if length == 0 or pointer + 2 + length > len(self.data):
                continue
            raw = bytes(self.data[pointer + 2:pointer + 2 + length])
            try:
                parts.append(raw.decode("utf-8"))
            except UnicodeDecodeError:
                parts.append(raw.decode("latin-1", "replace"))
        parts = [p for p in parts if p]
        return " ".join(parts) if parts else None

    def block_slice(self, player_id):
        offset = self.record_offset(player_id)
        if offset is None:
            return None
        start, end = self.spec["block"]
        return offset + start, offset + end

    def position(self, player_id):
        offset = self.record_offset(player_id)
        if offset is None:
            return None
        record = memoryview(self.data)[offset:offset + self.spec["row"]]
        return read_bits(record, self.spec["pos_bit"], 4, True)

    def potential(self, player_id):
        offset = self.record_offset(player_id)
        if offset is None:
            return None
        record = memoryview(self.data)[offset:offset + self.spec["row"]]
        return read_bits(record, self.spec["pot_bit"], 7)

    def set_potential(self, player_id, value):
        offset = self.record_offset(player_id)
        if offset is None:
            raise KeyError("player %s not found" % player_id)
        record = memoryview(self.data)[offset:offset + self.spec["row"]]
        write_bits(record, self.spec["pot_bit"], 7, max(0, min(99, int(value))))

    def nationality(self, player_id):
        offset = self.record_offset(player_id)
        if offset is None:
            return None
        record = memoryview(self.data)[offset:offset + self.spec["row"]]
        return read_bits(record, self.spec["nat_bit"], 8, msb=True)

    def set_position(self, player_id, code):
        offset = self.record_offset(player_id)
        if offset is None:
            raise KeyError("player %s not found" % player_id)
        record = memoryview(self.data)[offset:offset + self.spec["row"]]
        write_bits(record, self.spec["pos_bit"], 4, code, msb=True)

    def get_field(self, player_id, bit, width=7):
        start, _ = self.block_slice(player_id)
        block = bytes(self.data[start:start + 52])
        return read_bits(block, bit, width)

    def set_field(self, player_id, bit, value, width=7):
        for reserved_start, reserved_end, reserved_name in RESERVED_BLOCK_RANGES:
            overlaps = bit <= reserved_end and reserved_start <= bit + width - 1
            if overlaps:
                raise ValueError(
                    "field at block bit %d overlaps reserved %s bits %d..%d"
                    % (bit, reserved_name, reserved_start, reserved_end))
        start, end = self.block_slice(player_id)
        block = bytearray(self.data[start:end])
        write_bits(block, bit, width, max(0, min((1 << width) - 1, int(value))))
        self.data[start:end] = block

    def save(self, path):
        with open(path, "wb") as handle:
            handle.write(self.data)


def md5_of(path):
    digest = hashlib.md5()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_dbs(main_path, new_path):
    databases = []
    if main_path:
        databases.append(Database(main_path, "main"))
    if new_path:
        databases.append(Database(new_path, "newdb"))
    return databases


def describe(database, player_id):
    offset = database.record_offset(player_id)
    if offset is None:
        return None
    position = database.position(player_id)
    block_start, block_end = database.block_slice(player_id)
    block = bytes(database.data[block_start:block_end])
    fields = {}
    if position == 0:
        for label, bit in GK_FIELDS.items():
            fields[label] = read_bits(block, bit, 7)
    return {
        "db": database.kind,
        "player_id": player_id,
        "name": database.name_of(player_id),
        "position_code": position,
        "position": POS_NAMES.get(position, str(position)),
        "potential": database.potential(player_id),
        "nationality": database.nationality(player_id),
        "block_hex": block.hex(),
        "gk_fields": fields,
        "writable_fields": sorted(WRITABLE_FIELDS),
    }


def cmd_dump(args):
    databases = load_dbs(args.main, args.new)
    out = []
    for database in databases:
        if args.player:
            for player_id in args.player:
                info = describe(database, player_id)
                out.append(info if info else {"db": database.kind, "player_id": player_id, "missing": True})
        else:
            hits = []
            needle = (args.name or "").lower()
            for player_id in list(database.index or []) or []:
                pass
            database.build_index()
            for player_id in database.index:
                name = database.name_of(player_id) or ""
                if needle and needle in name.lower():
                    hits.append(describe(database, player_id))
                    if len(hits) >= args.limit:
                        break
            out.extend(hits)
    print(json.dumps(out, ensure_ascii=False, indent=1))


def cmd_set(args):
    databases = load_dbs(args.main, args.new)
    targets = []
    for database in databases:
        database.build_index()
        for player_id in args.player:
            if database.record_offset(player_id) is not None:
                targets.append((database, player_id))
    if not targets:
        sys.exit("no matching player record in the given databases")

    for database, player_id in targets:
        before = describe(database, player_id)
        if args.potential is not None:
            database.set_potential(player_id, args.potential)
        if args.position:
            code = POS_CODES.get(args.position.upper())
            if code is None:
                sys.exit("unknown position: " + args.position)
            database.set_position(player_id, code)
        for assignment in (args.attr or []):
            if "=" not in assignment:
                sys.exit("attribute must be NAME=VALUE, got " + assignment)
            field, raw = assignment.split("=", 1)
            field = field.strip().lower()
            if field == "positioning":
                sys.exit("positioning shares bytes with potential and is read-only")
            if field not in WRITABLE_FIELDS:
                sys.exit("unknown attribute field: " + field
                         + " (writable: " + ", ".join(sorted(WRITABLE_FIELDS)) + ")")
            database.set_field(player_id, WRITABLE_FIELDS[field], int(raw))
        after = describe(database, player_id)
        if before and after:
            expected = dict(before["gk_fields"])
            for assignment in (args.attr or []):
                field, raw = assignment.split("=", 1)
                expected[field.strip().lower()] = int(raw)
            mismatched = [name for name, value in expected.items()
                          if after["gk_fields"].get(name) != value]
            if mismatched:
                sys.exit("read-back mismatch for %s: %s" % (player_id, mismatched))
            if args.potential is not None and after["potential"] != args.potential:
                sys.exit("potential read-back mismatch for %s" % player_id)
        print(json.dumps({"before": before, "after": after}, ensure_ascii=False))

    if args.backup:
        for database in databases:
            backup = database.path + ".attr_bak"
            if not os.path.exists(backup):
                shutil.copy2(database.path, backup)
                print("backup:", backup)

    for database in databases:
        if database.kind == "main":
            database.save(args.out_main or database.path)
        else:
            database.save(args.out_new or database.path)
    for database in databases:
        print("saved", database.path, "md5", md5_of(database.path))


def cmd_bulk(args):
    databases = load_dbs(args.main, args.new)
    wanted_position = None
    if args.position:
        wanted_position = POS_CODES.get(args.position.upper())
        if wanted_position is None:
            sys.exit("unknown position: " + args.position)

    assignments = []
    for assignment in (args.attr or []):
        if "=" not in assignment:
            sys.exit("attribute must be NAME=VALUE, got " + assignment)
        field, raw = assignment.split("=", 1)
        field = field.strip().lower()
        if field == "positioning":
            sys.exit("positioning shares bytes with potential and is read-only")
        if field not in WRITABLE_FIELDS:
            sys.exit("unknown attribute field: " + field
                     + " (writable: " + ", ".join(sorted(WRITABLE_FIELDS)) + ")")
        assignments.append((field, int(raw)))
    if not assignments and args.potential is None:
        sys.exit("nothing to change: give --attr or --potential")

    touched = 0
    for database in databases:
        database.build_index()
        for player_id in list(database.index):
            if wanted_position is not None and database.position(player_id) != wanted_position:
                continue
            if wanted_position is None and not args.all_players:
                sys.exit("bulk edit needs --position or --all-players")
            if args.potential is not None:
                database.set_potential(player_id, args.potential)
            for field, value in assignments:
                database.set_field(player_id, WRITABLE_FIELDS[field], value)
            touched += 1
        print(database.kind, "updated", touched, "records")

    for database in databases:
        if args.backup:
            backup = database.path + ".attr_bak"
            if not os.path.exists(backup):
                shutil.copy2(database.path, backup)
                print("backup:", backup)
        if database.kind == "main":
            database.save(args.out_main or database.path)
        else:
            database.save(args.out_new or database.path)
        print("saved", database.path, "md5", md5_of(database.path))


def main():
    parser = argparse.ArgumentParser(description="Edit FIFA14 player attributes")
    parser.add_argument("--main", default=None, help="path to main fifa.db")
    parser.add_argument("--new", default=None, help="path to New DB fifa.db")
    parser.add_argument("--out-main", default=None)
    parser.add_argument("--out-new", default=None)
    parser.add_argument("--backup", action="store_true")
    sub = parser.add_subparsers(dest="command", required=True)

    dump = sub.add_parser("dump")
    dump.add_argument("--player", type=int, nargs="*")
    dump.add_argument("--name", default=None)
    dump.add_argument("--limit", type=int, default=10)
    dump.set_defaults(func=cmd_dump)

    setter = sub.add_parser("set")
    setter.add_argument("--player", type=int, nargs="+", required=True)
    setter.add_argument("--potential", type=int, default=None)
    setter.add_argument("--position", default=None)
    setter.add_argument("--attr", nargs="*", default=None)
    setter.set_defaults(func=cmd_set)

    bulk = sub.add_parser("bulk")
    bulk.add_argument("--position", default=None)
    bulk.add_argument("--all-players", action="store_true")
    bulk.add_argument("--potential", type=int, default=None)
    bulk.add_argument("--attr", nargs="*", default=None)
    bulk.set_defaults(func=cmd_bulk)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
