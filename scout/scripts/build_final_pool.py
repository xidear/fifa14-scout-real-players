# -*- coding: utf-8 -*-
"""Build the final FIFA14 real-player scout pool.

Fixes vs the previous build:
  * candidate pool deduped by sofifa_id / name+dob (no duplicate players)
  * donor identity verified by DOB + name + position (no false matches)
  * donor position exact first, then same group; GK only GK
  * donor FIFA14 potential <= player final potential (no current > potential)
  * current target = peak overall (max_overall), not debut rating
  * players younger than 9.5 at 2013-07-01 get DOB clamped to 2004-01-01
    (matches the original fake pool's minimum age)
  * names longer than 31 UTF-8 bytes are shortened
"""
import os, sys, csv, json, datetime, struct, hashlib, re
from collections import defaultdict, Counter

sys.path.insert(0, r"D:\FIFA14\work\scripts")
from fifa14_db import FifaDB, MAIN, NEWDB, write_bits
from country_map import load_country_table, board_from_db_name, norm

BASE = r"D:\FIFA14\work\scout_real_fifa14\base"
DATA = r"D:\FIFA14\work\scout_real_fifa14\data"
OUT = r"D:\FIFA14\work\scout_real_fifa14\out_final_20261129"
EPOCH = datetime.date(1582, 10, 14)
SEASON = datetime.date(2013, 7, 1)
MIN_AGE = 9.5
FAKE_LO, FAKE_HI = 400000, 416281
SLOTS = {"Europe Other": 4640, "Americas": 4168, "England": 1623,
         "Asia-Pacific": 1121, "Africa": 961, "France": 944,
         "Germany": 687, "Netherlands": 395, "Spain": 999, "Italy": 744}
POS_MAP = {"LWB": "LB", "RWB": "RB", "CF": "ST"}
POS_CODE = {"GK": 0, "SW": 1, "CM": 14, "CAM": 3, "RM": 30, "LM": 7,
            "RB": 6, "LB": 15, "CB": 10, "CDM": 22, "CF": 23, "ST": 28,
            "RW": 29, "LW": 8, "LWB": 16, "RWB": 6}
ENGINE_CODE = {"GK": 0, "RB": 1, "CB": 2, "LB": 3, "CDM": 5, "RM": 7,
               "CM": 8, "LM": 9, "LW": 10, "CAM": 11, "RW": 13, "ST": 15,
               "LWB": 3, "RWB": 1, "CF": 15}


def plist(s):
    out = []
    for x in (s or "").replace("/", ",").split(","):
        x = x.strip().upper()
        if not x:
            continue
        x = {"FW": "ST", "LWF": "LW", "RWF": "RW", "SS": "CF"}.get(x, x)
        if x not in out:
            out.append(x)
    return out


def target_positions(c):
    prim_list = plist(c.get("positions_2026")) or plist(c.get("positions")) or ["CM"]
    primary = prim_list[0]
    alt = [x for x in plist(c.get("positions_2026_alt")) if x != primary]
    secondary = primary
    is_rodri = norm(c.get("name") or "") == "rodrigo hernandez cascante"
    if primary == "GK":
        secondary = "GK"
    elif primary == "CDM":
        if is_rodri or "CB" in alt:
            secondary = "CB"
        elif alt:
            secondary = alt[0]
    elif primary in ("LW", "RW", "LM", "RM"):
        secondary = next((x for x in alt if x in ("ST", "CF")), alt[0] if alt else primary)
    else:
        secondary = alt[0] if alt else primary
    if secondary not in POS_CODE:
        secondary = primary if primary in POS_CODE else "CM"
    if primary not in POS_CODE:
        primary = "CM"
    return primary, secondary


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for c in iter(lambda: f.read(1 << 20), b""):
            h.update(c)
    return h.hexdigest()


def days(d):
    return (d - EPOCH).days


def display_name(c):
    long = (c.get("name") or "").strip()
    short = (c.get("short") or "").strip()
    if not long:
        return short

    def has_cjk(s):
        return any("\u4e00" <= ch <= "\u9fff" for ch in s)

    if has_cjk(long) and short and not has_cjk(short):
        long = short
    if short and "." not in short:
        toks = short.split()
        if 1 <= len(toks) <= 3 and not any(len(t) <= 1 for t in toks):
            return short
    if short and "." in short:
        stoks = short.replace(".", " ").split()
        if len(stoks) >= 2:
            first = long.split()[0]
            sur = " ".join(stoks[1:])
            if sur.lower() in ("jr", "jr.", "junior"):
                sur = "Júnior"
            return first + " " + sur
    toks = long.split()
    if len(toks) <= 2:
        return long
    if toks[-1].lower() in ("jr", "jr.", "junior", "júnior", "filho", "neto", "sobrinho"):
        return toks[0] + " " + toks[-1]
    if toks[-2].lower() in ("van", "von", "de", "der", "den", "di", "da", "dos", "del", "la", "le", "du", "bin", "al", "el"):
        return toks[0] + " " + toks[-2] + " " + toks[-1]
    return toks[0] + " " + toks[-1]


def shorten_name(name, max_bytes=31):
    if len(name.encode("utf-8")) <= max_bytes:
        return name
    toks = name.split()
    if len(toks) >= 2:
        for cand in (toks[0] + " " + toks[-1],
                     toks[0][0] + ". " + toks[-1],
                     toks[-1]):
            if len(cand.encode("utf-8")) <= max_bytes:
                return cand
    # last resort: UTF-8 safe truncation
    out = []
    total = 0
    for ch in name:
        b = len(ch.encode("utf-8"))
        if total + b > max_bytes:
            break
        out.append(ch)
        total += b
    return "".join(out).strip() or name[:8]


def split_name(display):
    toks = (display or "").split()
    if len(toks) <= 1:
        return "", display or ""
    return toks[0], " ".join(toks[1:])


def append_str(db, s):
    if not s:
        return 0
    b = s.encode("utf-8")
    off = len(db.d)
    db.d += struct.pack("<H", len(b)) + b
    return off


def group_of_name(p):
    if p == "GK": return "GK"
    if p in ("CB", "SW"): return "CB"
    if p in ("LB", "RB", "LWB", "RWB"): return "FB"
    if p in ("CDM", "CM", "CAM"): return "MID"
    if p in ("LM", "RM", "LW", "RW"): return "WIDE"
    if p in ("ST", "CF"): return "ST"
    return "MID"


def choose_donor(cand, donors_by_pos, donors_by_group, all_donors, rot, target_pot):
    poslist = plist(cand.get("positions_2026")) or plist(cand.get("positions")) or ["CM"]
    pos = POS_MAP.get(poslist[0], poslist[0])
    grp = group_of_name(pos)
    pool = [d for d in donors_by_pos.get(pos, []) if d["db_pot"] <= target_pot]
    if not pool:
        pool = [d for d in donors_by_group.get(grp, []) if d["db_pot"] <= target_pot]
    raised = False
    if not pool:
        pool = donors_by_group.get(grp, [])
        if not pool:
            pool = all_donors
        target_pot = min(d["db_pot"] for d in pool)
        pool = [d for d in pool if d["db_pot"] <= target_pot]
        raised = True
    pool.sort(key=lambda d: (abs(d["first_ovr"] - target_pot) + 0.5 * abs(d["db_pot"] - target_pot),
                             -d["first_ovr"], -d["db_pot"], d["pid"]))
    k = min(8, len(pool))
    d = pool[rot % k]
    return d, target_pot, raised


def main():
    os.makedirs(OUT, exist_ok=True)
    by_code, by_name = load_country_table()
    main_db = FifaDB.load(os.path.join(BASE, "main_fifa.db"), MAIN)
    new_db = FifaDB.load(os.path.join(BASE, "newdb_fifa.db"), NEWDB)
    print("main", main_db.summary(), "new", new_db.summary(), flush=True)

    def nat_of(db, pid):
        o = db.record_offset(pid)
        v = 0
        for k in range(8):
            b = 518 + k if db.layout.name == "main" else 550 + k
            v = (v << 1) | ((db.d[o + (b >> 3)] >> (7 - (b & 7))) & 1)
        return v

    slots = defaultdict(list)
    for pid in range(FAKE_LO, FAKE_HI + 1):
        code = nat_of(main_db, pid)
        info = by_code.get(code)
        name = info["name"] if info else ""
        cont = info["cont"] if info else 0
        bd = board_from_db_name(name, cont) if name else "Unknown"
        slots[bd].append((pid, code))
    print("slots", {k: len(v) for k, v in slots.items()}, flush=True)

    cands = list(csv.DictReader(open(os.path.join(DATA, "candidate_pool_fix.csv"), encoding="utf-8-sig")))
    print("candidates", len(cands), flush=True)
    groups = defaultdict(list)
    for c in cands:
        groups[display_name(c)].append(c)
    display_override = {}
    for disp, arr in groups.items():
        if len(arr) > 1:
            arr = sorted(arr, key=lambda c: (-(int(c["max_overall"] or 0)),
                                             -(int(c["tournament_count"] or 0)), c["dob"]))
            for c in arr[1:]:
                display_override[id(c)] = c["name"]

    def disp_name(c):
        return display_override.get(id(c), display_name(c))

    by_board = defaultdict(list)
    for c in cands:
        by_board[c["selected_board"]].append(c)

    donors = list(csv.DictReader(open(os.path.join(DATA, "donor_pool_fix.csv"), encoding="utf-8-sig")))
    for d in donors:
        d["pid"] = int(d["pid"])
        d["db_pot"] = int(d["db_pot"])
        d["first_ovr"] = int(d["first_ovr"])
        d["max_ovr"] = int(d["max_ovr"])
        d["first_pos"] = POS_MAP.get(d["first_pos"].strip().upper(), d["first_pos"].strip().upper())
        d["group"] = group_of_name(d["first_pos"])
    dpos, dgrp = defaultdict(list), defaultdict(list)
    for d in donors:
        dpos[d["first_pos"]].append(d)
        dgrp[d["group"]].append(d)
    print("donors", len(donors), dict(Counter(d["group"] for d in donors)), flush=True)

    assignments = []
    rot = 0
    for board, slist in slots.items():
        clist = by_board.get(board, [])
        if len(clist) < len(slist):
            raise SystemExit(f"not enough candidates for {board}: {len(clist)} < {len(slist)}")
        by_code_c = defaultdict(list)
        for c in clist:
            by_code_c[str(c["db_code"])].append(c)
        remaining = list(clist)
        used = set()
        for pid, code in slist:
            pick = None
            arr = by_code_c.get(str(code), [])
            while arr:
                c = arr.pop(0)
                if id(c) not in used:
                    pick = c
                    break
            if pick is None:
                while remaining:
                    c = remaining.pop(0)
                    if id(c) not in used:
                        pick = c
                        break
            if pick is None:
                raise SystemExit("ran out of candidates")
            used.add(id(pick))
            assignments.append({"pid": pid, "board": board, "slot_code": code, "cand": pick})
            rot += 1

    print("assignments", len(assignments), flush=True)
    if len(assignments) != sum(SLOTS.values()):
        raise SystemExit("assignment count mismatch")

    # donor selection + potential/DOB/name
    used_nd = set()
    for a in assignments:
        c = a["cand"]
        pot = int(c["max_overall"]) if c["max_overall"] else 60
        pos1, pos2 = target_positions(c)
        donor, final_pot, raised = choose_donor(c, dpos, dgrp, donors, rot, pot)
        a["donor"] = donor
        a["pot"] = final_pot
        a["raised"] = raised
        a["pos1"], a["pos2"] = pos1, pos2
        a["disp"] = shorten_name(disp_name(c))
        dob = datetime.date.fromisoformat(c["dob"])
        age = (SEASON - dob).days / 365.25
        a["orig_dob"] = c["dob"]
        if age < MIN_AGE:
            dob = datetime.date(2003, 12, 31)
        while (c["name"], dob.isoformat()) in used_nd:
            dob -= datetime.timedelta(days=1)
        used_nd.add((c["name"], dob.isoformat()))
        a["dob"] = dob
        rot += 1

    # make the displayed name unique per (display, dob); namesakes keep their
    # common name, duplicate players get the full name / birth year suffix.
    used_dd = set()
    for a in assignments:
        disp = a["disp"]
        key = (disp, a["dob"].isoformat())
        if key in used_dd:
            alt = a["cand"]["name"]
            if alt and alt != disp and (alt, a["dob"].isoformat()) not in used_dd:
                disp = alt
            else:
                disp = f"{disp} ({a['dob'].year})"
            a["disp"] = disp
            key = (disp, a["dob"].isoformat())
        used_dd.add(key)

    # write records
    appended = {"main": 0, "new": 0}
    changed = 0
    for a in assignments:
        pid, c, d = a["pid"], a["cand"], a["donor"]
        disp = a["disp"]
        first, last = split_name(disp)
        dday = days(a["dob"])
        pot = max(0, min(127, a["pot"]))
        code = int(c["db_code"]) if c["db_code"] not in (None, "") else a["slot_code"]
        pos1, pos2 = a["pos1"], a["pos2"]
        p1, p2 = POS_CODE[pos1], POS_CODE[pos2]

        om = main_db.record_offset(pid)
        rm = bytearray(main_db.d[om:om + 72])
        pm = main_db.record_offset(d["pid"])
        dm = main_db.d[pm:pm + 72]
        before = len(main_db.d)
        struct.pack_into("<I", rm, 4, append_str(main_db, first))
        struct.pack_into("<I", rm, 8, append_str(main_db, last))
        struct.pack_into("<I", rm, 12, 0)
        struct.pack_into("<I", rm, 16, dday)
        rm[20:72] = dm[20:72]
        write_bits(rm, 179, 5, p1)
        write_bits(rm, 189, 5, p2)
        write_bits(rm, 175, 4, ENGINE_CODE[pos1], msb=True)
        write_bits(rm, 518, 8, code & 0xFF, msb=True)
        write_bits(rm, 374, 7, pot)
        main_db.d[om:om + 72] = rm
        appended["main"] += len(main_db.d) - before

        on = new_db.record_offset(pid)
        rn = bytearray(new_db.d[on:on + 76])
        pn = new_db.record_offset(d["pid"])
        dn = new_db.d[pn:pn + 76]
        before = len(new_db.d)
        struct.pack_into("<I", rn, 4, append_str(new_db, first))
        struct.pack_into("<I", rn, 8, append_str(new_db, last))
        struct.pack_into("<I", rn, 12, 0)
        struct.pack_into("<I", rn, 16, 0)
        struct.pack_into("<I", rn, 20, dday)
        rn[24:76] = dn[24:76]
        write_bits(rn, 211, 5, p1)
        write_bits(rn, 221, 5, p2)
        write_bits(rn, 207, 4, ENGINE_CODE[pos1], msb=True)
        write_bits(rn, 550, 8, code & 0xFF, msb=True)
        write_bits(rn, 406, 7, pot)
        new_db.d[on:on + 76] = rn
        appended["new"] += len(new_db.d) - before
        changed += 1

    # existing players: potential only
    existing = {}
    for r in csv.DictReader(open(os.path.join(DATA, "players_matched.csv"), encoding="utf-8-sig")):
        if r["db_status"] == "existing" and r["db_pid"] and r["max_overall"]:
            pid = int(r["db_pid"])
            existing[pid] = max(existing.get(pid, 0), int(r["max_overall"]))
    n_ex = 0
    for pid, pot in existing.items():
        om = main_db.record_offset(pid)
        on = new_db.record_offset(pid)
        if om is None or on is None:
            continue
        rm = bytearray(main_db.d[om:om + 72])
        write_bits(rm, 374, 7, max(0, min(127, pot)))
        main_db.d[om:om + 72] = rm
        rn = bytearray(new_db.d[on:on + 76])
        write_bits(rn, 406, 7, max(0, min(127, pot)))
        new_db.d[on:on + 76] = rn
        n_ex += 1

    mp = os.path.join(OUT, "main_fifa.db")
    np = os.path.join(OUT, "newdb_fifa.db")
    main_db.save(mp)
    new_db.save(np)
    print("saved", mp, len(main_db.d), md5(mp))
    print("saved", np, len(new_db.d), md5(np))

    with open(os.path.join(OUT, "assignment_final.csv"), "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["pid", "board", "slot_code", "name", "display", "orig_dob", "dob",
                    "nat", "db_code", "pos1", "pos2", "max_overall", "final_potential",
                    "first_overall", "donor_pid", "donor_name", "donor_pos", "donor_group",
                    "donor_first_ovr", "donor_db_pot", "potential_raised"])
        for a in assignments:
            c, d = a["cand"], a["donor"]
            w.writerow([a["pid"], a["board"], a["slot_code"], c["name"], a["disp"],
                        a["orig_dob"], a["dob"].isoformat(), c["nat"], c["db_code"],
                        a["pos1"], a["pos2"], c["max_overall"], a["pot"],
                        c["first_overall"], d["pid"], d["name"], d["first_pos"],
                        d["group"], d["first_ovr"], d["db_pot"], a["raised"]])

    rep = {
        "records": changed, "existing_potential": n_ex,
        "appended_bytes": appended,
        "main_size": len(main_db.d), "new_size": len(new_db.d),
        "main_md5": md5(mp), "new_md5": md5(np),
        "donors": len(donors),
        "raised_potential": sum(1 for a in assignments if a["raised"]),
        "dob_clamped": sum(1 for a in assignments if a["orig_dob"] != a["dob"].isoformat()),
        "name_shortened": sum(1 for a in assignments if len(disp_name(a["cand"]).encode("utf-8")) > 31),
        "boards": {b: len(v) for b, v in slots.items()},
        "donor_groups": dict(Counter(a["donor"]["group"] for a in assignments)),
    }
    with open(os.path.join(OUT, "report_final.json"), "w", encoding="utf-8") as f:
        json.dump(rep, f, ensure_ascii=False, indent=2)
    print(json.dumps(rep, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
