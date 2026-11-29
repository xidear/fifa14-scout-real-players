# -*- coding: utf-8 -*-
"""Build a strict donor pool: identity verified by DOB + name, main/New DB
attribute values must match, position from FC24 data."""
import csv, sys, os, datetime, re, unicodedata
from collections import Counter, defaultdict
sys.path.insert(0, r"D:\FIFA14\work\scripts")
from fifa14_db import FifaDB, MAIN, NEWDB, read_bits
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = r"D:\FIFA14\work\scout_real_fifa14\base"
DATA = r"D:\FIFA14\work\scout_real_fifa14\data"
OUT = os.path.join(DATA, "donor_pool_fix.csv")


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z ]", " ", s).split()


def has_cjk(s):
    return any("一" <= ch <= "鿿" or "가" <= ch <= "힯" for ch in (s or ""))


def date_ok(a, b):
    try:
        return abs((datetime.date.fromisoformat(a) - datetime.date.fromisoformat(b)).days) <= 366
    except Exception:
        return False


ENGINE_GROUP = {0: "GK", 1: "FB", 3: "FB", 2: "CB", 5: "MID", 8: "MID",
                11: "MID", 7: "WIDE", 9: "WIDE", 10: "WIDE", 13: "WIDE",
                15: "ST"}
PREF_GROUP = {0: "GK", 1: "CB", 3: "MID", 6: "FB", 7: "WIDE", 8: "WIDE",
              10: "CB", 14: "MID", 15: "FB", 16: "FB", 22: "MID",
              23: "ST", 28: "ST", 29: "WIDE", 30: "WIDE"}
ADJ = {"GK": {"GK"}, "CB": {"CB", "FB"}, "FB": {"FB", "CB", "WIDE"},
       "MID": {"MID", "WIDE"}, "WIDE": {"WIDE", "MID", "ST"},
       "ST": {"ST", "WIDE"}}


def db_group(rec):
    eng = read_bits(rec, 175, 4, msb=True)
    g = ENGINE_GROUP.get(eng)
    if g:
        return g
    p1 = read_bits(rec, 179, 5)
    return PREF_GROUP.get(p1)


def name_ok(dbname, fcname, dbg=None, fcg=None, dob_exact=False):
    a, b = norm(dbname), norm(fcname)
    if not a or not b:
        return False
    if a == b:
        return True
    if len(a) == 1:
        return True
    pos_ok = (dbg is None or fcg is None or fcg in ADJ.get(dbg, set()))
    first_ok = a[0][:1] == b[0][:1]
    aset, bset = set(a), set(b)
    token_overlap = any(len(t) >= 3 and t in bset for t in aset) or                     any(len(t) >= 3 and t in aset for t in bset)
    first_exact = (a[0] in bset) or (b[0] in aset)
    if first_ok and (token_overlap or pos_ok):
        return True
    if token_overlap and pos_ok:
        return True
    if first_exact:
        return True
    # nickname pattern: short token or repeated token + exact DOB + compatible position
    if dob_exact and pos_ok and (any(len(t) <= 2 for t in a) or len(aset) < len(a)):
        return True
    return False


def group(pos):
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
rows = list(csv.DictReader(open(os.path.join(DATA, "players_matched.csv"), encoding="utf-8-sig")))
out = []
rej = Counter()
examples = defaultdict(list)
for r in rows:
    if r["db_status"] != "existing" or not r["db_pid"]:
        continue
    pid = int(r["db_pid"])
    om, on = m0.record_offset(pid), n0.record_offset(pid)
    if om is None or on is None:
        rej["missing_db"] += 1
        continue
    pos = (r.get("fc24_pos") or "").split(",")[0].strip().upper()
    g = group(pos)
    if g is None:
        rej["bad_pos"] += 1
        continue
    dbname = r.get("db_name") or ""
    fcname = r.get("fc24_name") or r.get("name") or ""
    if has_cjk(fcname) or not norm(fcname):
        fcname = r.get("name") or fcname
    dbdob = r.get("db_dob") or ""
    fcdob = r.get("fc24_dob") or r.get("dob") or ""
    if not date_ok(dbdob, fcdob):
        rej["dob_mismatch"] += 1
        if len(examples["dob_mismatch"]) < 20:
            examples["dob_mismatch"].append((pid, dbname, fcname, dbdob, fcdob))
        continue
    dm = bytes(m0.d[om:om + 72])
    dn = bytes(n0.d[on:on + 76])
    dbg = db_group(dm)
    fcg = g
    dob_exact = (dbdob == fcdob)
    if not name_ok(dbname, fcname, dbg, fcg, dob_exact):
        rej["name_mismatch"] += 1
        if len(examples["name_mismatch"]) < 40:
            examples["name_mismatch"].append((pid, dbname, fcname, dbdob, fcdob, pos, dbg))
        continue
    if vals(dm, 36) != vals(dn, 40):
        rej["main_new_mismatch"] += 1
        examples["main_new_mismatch"].append((pid, fcname))
        continue
    try:
        first = int(r["first_ovr"])
    except Exception:
        rej["no_first_ovr"] += 1
        continue
    try:
        mx = int(r["max_overall"]) if r.get("max_overall") else first
    except Exception:
        mx = first
    out.append({
        "pid": pid, "name": fcname, "db_name": dbname,
        "dob": fcdob, "db_dob": dbdob, "nat": r.get("db_nat") or r.get("fc24_nat") or "",
        "first_pos": pos, "group": g, "db_pot": m0.potential(pid),
        "first_ovr": first, "max_ovr": mx,
    })
print("donors", len(out), "rejected", dict(rej))
print("by group", Counter(d["group"] for d in out))
for k in ("dob_mismatch", "name_mismatch", "main_new_mismatch"):
    print("\n", k)
    for x in examples[k]:
        print("  ", x)
with open(OUT, "w", encoding="utf-8-sig", newline="") as f:
    w = csv.DictWriter(f, fieldnames=["pid", "name", "db_name", "dob", "db_dob", "nat",
                                      "first_pos", "group", "db_pot", "first_ovr", "max_ovr"])
    w.writeheader()
    w.writerows(out)
print("wrote", OUT)
