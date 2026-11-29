# -*- coding: utf-8 -*-
"""Validate the final rebuilt scout DBs."""
import csv, sys, os, struct, datetime, json, re, unicodedata
from collections import Counter, defaultdict
sys.path.insert(0, r"D:\FIFA14\work\scripts")
from fifa14_db import FifaDB, MAIN, NEWDB, read_bits
from country_map import load_country_table
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = r"D:\FIFA14\work\scout_real_fifa14\base"
FIN = r"D:\FIFA14\work\scout_real_fifa14\out_final_20261129"
EPOCH = datetime.date(1582, 10, 14)
SEASON = datetime.date(2013, 7, 1)
POS_CODE = {"GK": 0, "SW": 1, "CM": 14, "CAM": 3, "RM": 30, "LM": 7,
            "RB": 6, "LB": 15, "CB": 10, "CDM": 22, "CF": 23, "ST": 28,
            "RW": 29, "LW": 8, "LWB": 16, "RWB": 6}
ENGINE_CODE = {"GK": 0, "RB": 1, "CB": 2, "LB": 3, "CDM": 5, "RM": 7,
               "CM": 8, "LM": 9, "LW": 10, "CAM": 11, "RW": 13, "ST": 15,
               "LWB": 3, "RWB": 1, "CF": 15}


def group_of(pos):
    p = (pos or "").strip().upper().split(",")[0].strip()
    if p == "GK": return "GK"
    if p in ("CB", "SW"): return "CB"
    if p in ("LB", "RB", "LWB", "RWB"): return "FB"
    if p in ("CDM", "CM", "CAM"): return "MID"
    if p in ("LM", "RM", "LW", "RW"): return "WIDE"
    if p in ("ST", "CF"): return "ST"
    return None


def vals(rec, start, count=36):
    out = []
    for i in range(count):
        v = 0
        for k in range(7):
            b = start * 8 + i * 7 + k
            if rec[b >> 3] & (1 << (b & 7)):
                v |= 1 << k
        out.append(v)
    return out


m0 = FifaDB.load(os.path.join(BASE, "main_fifa.db"), MAIN)
n0 = FifaDB.load(os.path.join(BASE, "newdb_fifa.db"), NEWDB)
m1 = FifaDB.load(os.path.join(FIN, "main_fifa.db"), MAIN)
n1 = FifaDB.load(os.path.join(FIN, "newdb_fifa.db"), NEWDB)
by_code, _ = load_country_table()
rows = list(csv.DictReader(open(os.path.join(FIN, "assignment_final.csv"), encoding="utf-8-sig")))
err = Counter()
ex = {}


def add(k, v=None):
    err[k] += 1
    if v is not None and len(ex.get(k, [])) < 10:
        ex.setdefault(k, []).append(v)


print("main", m1.summary())
print("new ", n1.summary())
print("rows", len(rows))

# assignment-level
pids = [int(r["pid"]) for r in rows]
if len(set(pids)) != len(pids): add("dup_pid")
by_nd = defaultdict(list)
by_dd = defaultdict(list)
by_disp = Counter()
for r in rows:
    pid = int(r["pid"])
    if not (400000 <= pid <= 416281): add("pid_range", pid)
    if r["pos1"] not in POS_CODE: add("bad_pos1", (pid, r["pos1"]))
    if r["pos2"] not in POS_CODE: add("bad_pos2", (pid, r["pos2"]))
    try:
        code = int(r["db_code"])
        if code not in by_code or by_code[code] is None: add("bad_country", (pid, r["display"], code))
    except Exception:
        add("bad_country", (pid, r["display"], r["db_code"]))
    try:
        pot = int(r["final_potential"]); first = int(r["first_overall"])
        if not (1 <= pot <= 99): add("bad_pot", (pid, r["display"], pot))
        if not (1 <= first <= 99): add("bad_first", (pid, r["display"], first))
        if pot < first: add("pot_lt_first", (pid, r["display"], pot, first))
    except Exception:
        add("bad_rating", pid)
    disp = r["display"]
    if not disp.strip(): add("empty_name", pid)
    if len(disp.encode("utf-8")) > 31: add("name_gt31", (pid, disp, len(disp.encode("utf-8"))))
    if any(ord(c) < 32 for c in disp): add("control_name", (pid, disp))
    try:
        dob = datetime.date.fromisoformat(r["dob"])
        age = (SEASON - dob).days / 365.25
        if age < 9.49: add("age_lt95", (pid, disp, r["dob"], round(age, 2)))
        if age > 40: add("age_gt40", (pid, disp, r["dob"], round(age, 2)))
    except Exception:
        add("bad_dob", (pid, disp, r["dob"]))
    by_nd[(r["name"], r["dob"])].append(pid)
    by_dd[(disp, r["dob"])].append(pid)
    by_disp[disp] += 1
for k, v in by_nd.items():
    if len(v) > 1: add("dup_name_dob", (k, v))
for k, v in by_dd.items():
    if len(v) > 1: add("dup_display_dob", (k, v))
for k, v in by_disp.items():
    if v > 1: err["dup_display"] += v - 1

# DB readback + donor
for r in rows:
    pid = int(r["pid"]); pot = int(r["final_potential"])
    pos1, pos2 = r["pos1"], r["pos2"]
    code = int(r["db_code"])
    dob = (datetime.date.fromisoformat(r["dob"]) - EPOCH).days
    om, on = m1.record_offset(pid), n1.record_offset(pid)
    if om is None or on is None: add("db_missing", pid); continue
    rm = bytes(m1.d[om:om + 72]); rn = bytes(n1.d[on:on + 76])
    names = m1.names(pid) or []
    full = " ".join(x for x in names if x)
    if full != r["display"]: add("db_name", (pid, r["display"], full))
    if struct.unpack_from("<I", rm, 16)[0] != dob: add("db_dob", pid)
    if struct.unpack_from("<I", rn, 20)[0] != dob: add("db_ndob", pid)
    if m1.potential(pid) != pot or n1.potential(pid) != pot: add("db_pot", pid)
    if m1.nationality(pid) != code or n1.nationality(pid) != code: add("db_nat", pid)
    if read_bits(rm, 175, 4, True) != ENGINE_CODE[pos1]: add("db_eng", (pid, r["display"]))
    if read_bits(rn, 207, 4, True) != ENGINE_CODE[pos1]: add("db_neng", pid)
    if read_bits(rm, 189, 5) != POS_CODE[pos2] or read_bits(rn, 221, 5) != POS_CODE[pos2]:
        add("db_pref2", (pid, r["display"], pos2))
    # donor
    dp = int(r["donor_pid"])
    pm, pn = m0.record_offset(dp), n0.record_offset(dp)
    if pm is None or pn is None: add("donor_missing", dp); continue
    if 400000 <= dp <= 416281: add("donor_fake", (pid, dp))
    if group_of(pos1) != r["donor_group"]: add("donor_group", (pid, r["display"], pos1, r["donor_group"]))
    if int(r["donor_db_pot"]) > pot: add("donor_pot", (pid, r["display"], r["donor_db_pot"], pot))
    dm = bytes(m0.d[pm:pm + 72]); dn = bytes(n0.d[pn:pn + 76])
    if vals(dm, 36) != vals(dn, 40): add("donor_main_new", (dp, r["donor_name"]))
    # attribute block copy (allowed overwritten bits)
    allowed_m = {b // 8 for b in list(range(175, 194)) + list(range(374, 381)) + list(range(518, 526))}
    diffs = [i for i in range(20, 72) if rm[i] != dm[i]]
    if any(i not in allowed_m for i in diffs): add("main_attr", (pid, diffs[:10]))
    allowed_n = {b // 8 for b in list(range(207, 226)) + list(range(406, 413)) + list(range(550, 558))}
    diffs = [i for i in range(24, 76) if rn[i] != dn[i]]
    if any(i not in allowed_n for i in diffs): add("new_attr", (pid, diffs[:10]))

print("ERRORS", dict(err))
for k, v in ex.items():
    print(" ", k, v[:5])

# diff vs base: changes within base length must be 400k records or existing potential bytes
def diff_check(a, b, fake_start, fake_end, pot_bytes, label):
    n = min(len(a), len(b))
    diffs = [i for i in range(n) if a[i] != b[i]]
    outside = [i for i in diffs if not (fake_start <= i < fake_end) and i not in pot_bytes]
    print(label, "changed", len(diffs), "outside", len(outside), outside[:10])
    return outside

m_pot = set()
n_pot = set()
for r in csv.DictReader(open(os.path.join(r"D:\FIFA14\work\scout_real_fifa14\data", "players_matched.csv"), encoding="utf-8-sig")):
    if r["db_status"] == "existing" and r["db_pid"] and r["max_overall"]:
        pid = int(r["db_pid"])
        o = m1.record_offset(pid)
        if o is not None:
            m_pot.add(o + (374 >> 3)); m_pot.add(o + ((374 + 6) >> 3))
        o = n1.record_offset(pid)
        if o is not None:
            n_pot.add(o + (406 >> 3)); n_pot.add(o + ((406 + 6) >> 3))
m_fake_start = m1.p_base + (m1.n - 16282) * 72
m_fake_end = m1.p_base + m1.n * 72
n_fake_start = n1.p_base + (n1.n - 16282) * 76
n_fake_end = n1.p_base + n1.n * 76
o1 = diff_check(m0.d, m1.d, m_fake_start, m_fake_end, m_pot, "main")
o2 = diff_check(n0.d, n1.d, n_fake_start, n_fake_end, n_pot, "new")
print("outside diffs", len(o1), len(o2))

with open(os.path.join(FIN, "validation_final.json"), "w", encoding="utf-8") as f:
    json.dump({"errors": dict(err), "examples": ex, "outside_diffs": {"main": o1[:20], "new": o2[:20]}},
              f, ensure_ascii=False, indent=2)
print("wrote", os.path.join(FIN, "validation_final.json"))
