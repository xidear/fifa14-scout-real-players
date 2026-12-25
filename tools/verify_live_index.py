#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Guard for the 2.2 live-index / team-list fix (2026-12-24).

Static checks always run: no bundled assets/fifa.db, no getAssets().open("fifa.db"),
version >= 2.1.  With --main/--newdb/--save it also checks the actual tablet data:
Castagne is no longer Golovin and save-generated pid 213666 is Ruben Loftus-Cheek.
"""
import argparse
import os
import re
import struct
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import fifa14_db as F


def u32(d, o):
    return struct.unpack_from("<I", d, o)[0]


def cstr_kind(d, off):
    if off < 0 or off + 2 > len(d):
        return 0
    n = struct.unpack_from("<H", d, off)[0]
    if n == 0:
        return 1
    if n > 80 or off + 2 + n > len(d):
        return 0
    try:
        s = d[off + 2:off + 2 + n].decode("utf-8")
    except UnicodeDecodeError:
        return 0
    if "\ufffd" in s or any(ord(c) < 0x20 and c not in "\t\n\r" for c in s):
        return 0
    return 2


def cstr(d, off):
    if off < 0 or off + 2 > len(d):
        return None
    n = struct.unpack_from("<H", d, off)[0]
    if n == 0 or n > 80 or off + 2 + n > len(d):
        return None
    try:
        return d[off + 2:off + 2 + n].decode("utf-8")
    except UnicodeDecodeError:
        return None


def ptr_ok(p, n):
    return p == 0 or (p >> 24) == 0xCF or (0 < p < n)


def find_table(d):
    for off in range(0, len(d) - 72 * 16 + 1, 4):
        prev, cf, ok = -1, 0, True
        for k in range(16):
            o = off + 72 * k
            pid = u32(d, o)
            ptrs = [u32(d, o + 4), u32(d, o + 8), u32(d, o + 12)]
            if pid <= prev or pid > 999999 or any(not ptr_ok(p, len(d)) for p in ptrs):
                ok = False
                break
            cf += sum(1 for p in ptrs if (p >> 24) == 0xCF)
            prev = pid
        if ok and cf >= 8:
            while off >= 72:
                p, q = u32(d, off - 72), u32(d, off)
                if p >= q or p < 1 or p > 999999:
                    break
                if any(not ptr_ok(u32(d, off - 72 + 4 + i * 4), len(d)) for i in range(3)):
                    break
                off -= 72
            return off
    return -1


def parse_save_names(d):
    start = find_table(d)
    if start < 0:
        return {}
    end, prev = start, -1
    while end + 72 <= len(d):
        pid = u32(d, end)
        if pid <= prev or pid > 999999 or any(not ptr_ok(u32(d, end + 4 + i * 4), len(d)) for i in range(3)):
            break
        prev = pid
        end += 72
    samples, max_low = [], 0
    for o in range(start, end, 72):
        ptrs = [u32(d, o + 4), u32(d, o + 8), u32(d, o + 12)]
        for i, p in enumerate(ptrs):
            if (p >> 24) == 0xCF:
                low = p & 0xFFFFFF
                max_low = max(max_low, low)
                if i < 2 and len(samples) < 80:
                    samples.append(low)
    if not samples:
        return {}
    pool = -1
    for base in range(0, len(d) - max_low - 2, 2):
        nonempty = 0
        bad = False
        for low in samples:
            kind = cstr_kind(d, base + low)
            if kind == 0:
                bad = True
                break
            if kind == 2:
                nonempty += 1
        if not bad and nonempty >= len(samples) * 3 // 4:
            pool = base
            break
    if pool < 0:
        return {}
    out = {}
    for o in range(start, end, 72):
        pid = u32(d, o)
        names = []
        for i in range(3):
            p = u32(d, o + 4 + i * 4)
            if (p >> 24) == 0xCF:
                names.append(cstr(d, pool + (p & 0xFFFFFF)) or "")
            elif 0 < p < len(d):
                names.append(cstr(d, p) or "")
            else:
                names.append("")
        a, b, c = [x.strip() for x in names]
        if a and b:
            nm = a + " " + b
        else:
            nm = b or a or c
        if nm:
            out[pid] = nm
    return out


def display_name(db, pid):
    names = db.names(pid) or []
    a = (names[0] or "").strip() if len(names) > 0 else ""
    b = (names[1] or "").strip() if len(names) > 1 else ""
    c = (names[2] or "").strip() if len(names) > 2 else ""
    if a and b:
        return a + " " + b
    return b or a or c or None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--main")
    ap.add_argument("--newdb")
    ap.add_argument("--save")
    ap.add_argument("--apk")
    args = ap.parse_args()
    errors = []

    asset = os.path.join(ROOT, "jersey-app", "src", "assets", "fifa.db")
    if os.path.exists(asset):
        errors.append("bundled index still exists: " + asset)
    pi = open(os.path.join(ROOT, "jersey-app", "src", "java", "com", "zcode", "jersey", "PlayerIndex.java"), encoding="utf-8").read()
    if "getAssets().open" in pi:
        errors.append("PlayerIndex.java still reads the bundled asset index")
    manifest = open(os.path.join(ROOT, "jersey-app", "src", "AndroidManifest.xml"), encoding="utf-8").read()
    vc = re.search(r'android:versionCode="(\d+)"', manifest)
    vn = re.search(r'android:versionName="([^"]+)"', manifest)
    if not vc or int(vc.group(1)) < 8:
        errors.append("versionCode must be >= 8 (2.6 protected-number build)")
    if not vn or vn.group(1) != "2.6":
        errors.append("versionName must be 2.6")
    attr = open(os.path.join(ROOT, "jersey-app", "src", "java", "com", "zcode", "jersey", "AttrEditorActivity.java"), encoding="utf-8").read()
    if "renderTeam" not in attr or "loadCareer" not in attr:
        errors.append("AttrEditorActivity no longer loads the current-team roster")
    for needle, what in (("hideKeyboard", "in-app keyboard hide"), ("收起键盘", "hide-keyboard button"),
                         ("AttrGuide.summary", "roster stat summary"), ("setOnEditorActionListener", "IME done action"),
                         ("leaveEditor", "unsaved-changes confirm"), ("放弃未保存的修改", "discard dialog title"),
                         ("已改动 ", "dirty counter"), ("已保存并校验", "persisted save status"),
                         ("还原", "restore button"), ("清空", "search clear button"),
                         ("setMinimumHeight(dp(44))", "44dp touch target"), ("setContentDescription", "a11y descriptions")):
        if needle not in attr:
            errors.append("AttrEditorActivity missing %s (%s)" % (what, needle))
    main_java = open(os.path.join(ROOT, "jersey-app", "src", "java", "com", "zcode", "jersey", "MainActivity.java"), encoding="utf-8").read()
    save_java = open(os.path.join(ROOT, "jersey-app", "src", "java", "com", "zcode", "jersey", "SaveBackend.java"), encoding="utf-8").read()
    panel_java = open(os.path.join(ROOT, "jersey-app", "src", "java", "com", "zcode", "jersey", "PanelService.java"), encoding="utf-8").read()
    for needle, what in (("PUBLIC_DIR", "direct storage path"), ("writeDirect", "no-root direct save write"),
                         ("readDirectFile", "no-root direct save read"), ("newestIn", "direct newest-save lookup")):
        if needle not in save_java:
            errors.append("SaveBackend missing %s (%s)" % (what, needle))
    for needle, what in (("hasStoragePermission", "runtime storage permission"),
                         ("ensureOverlayThenStart", "overlay gate")):
        if needle not in main_java:
            errors.append("MainActivity missing %s (%s)" % (what, needle))
    if "!RootUtil.hasRoot()" in main_java:
        errors.append("MainActivity still blocks starting the panel on missing root")
    if "非 root 模式" not in main_java or "非 root 模式" not in panel_java:
        errors.append("non-root status/help text missing")
    for needle, what in (("showRulesDialog", "rules dialog"), ("NumberRules.apply", "rules applier"),
                         ("number_rules", "rules button id")):
        if needle not in main_java:
            errors.append("MainActivity missing %s (%s)" % (what, needle))
    rules_path = os.path.join(ROOT, "jersey-app", "src", "java", "com", "zcode", "jersey", "NumberRules.java")
    if not os.path.exists(rules_path):
        errors.append("NumberRules.java missing")
    else:
        rules = open(rules_path, encoding="utf-8").read()
        for needle, what in (("parse(", "rule parser"), ("freeNumber", "free-number finder"),
                             ("SaveBackend.setJersey", "checkedsave writer"), ("locked", "locked-number config")):
            if needle not in rules:
                errors.append("NumberRules missing %s (%s)" % (what, needle))
    rival_script = os.path.join(ROOT, "tools", "unblock_rival_transfers.py")
    if not os.path.exists(rival_script):
        errors.append("unblock_rival_transfers.py missing")
    guide_path = os.path.join(ROOT, "jersey-app", "src", "java", "com", "zcode", "jersey", "AttrGuide.java")
    if not os.path.exists(guide_path):
        errors.append("AttrGuide.java missing (position suggestions + stat groups)")
    else:
        guide = open(guide_path, encoding="utf-8").read()
        backend = open(os.path.join(ROOT, "jersey-app", "src", "java", "com", "zcode", "jersey", "AttrBackend.java"), encoding="utf-8").read()
        keys = set(re.findall(r'new Field\("([^"]+)"', backend))
        codes_match = re.search(r"POSITION_CODES\s*=\s*\{([^}]*)\}", backend)
        codes = [x.strip() for x in codes_match.group(1).split(",") if x.strip()] if codes_match else []
        table = dict(re.findall(r'SUGGESTIONS\.put\((\d+),\s*new String\[\]\{([^}]*)\}\)', guide))
        if len(codes) != 12 or len(table) != 12:
            errors.append("AttrGuide must define suggestions for all 12 positions")
        for code in codes:
            entries = re.findall(r'"([^"]+)"', table.get(code, ""))
            if not entries:
                errors.append("AttrGuide has no suggested attributes for position code %s" % code)
            unknown = [k for k in entries if k not in keys]
            if unknown:
                errors.append("AttrGuide position %s uses unknown field keys %s" % (code, unknown))
        for code, required in (("0", ["gkdiving", "gkpositioning"]), ("1", ["sprintspeed", "crossing"]), ("3", ["sprintspeed", "crossing"])):
            entries = re.findall(r'"([^"]+)"', table.get(code, ""))
            missing = [k for k in required if k not in entries]
            if missing:
                errors.append("AttrGuide position %s misses recommended keys %s" % (code, missing))
        if '"sprintspeed"' not in guide or "listKeys" not in guide:
            errors.append("AttrGuide must show pace in roster stat summaries")
    if args.apk and zipfile.is_zipfile(args.apk):
        names = zipfile.ZipFile(args.apk).namelist()
        if "assets/fifa.db" in names:
            errors.append("APK still bundles assets/fifa.db")

    if args.main and args.newdb:
        m = F.FifaDB.load(args.main, F.MAIN)
        n = F.FifaDB.load(args.newdb, F.NEWDB)
        checks = {406760: "Timothy Castagne", 413602: "Ruben Loftus-Cheek"}
        for pid, want in checks.items():
            got = display_name(m, pid)
            if got != want:
                errors.append("main pid %d: got %r want %r" % (pid, got, want))
        if len(m.names(406760) or []) == 0 or n.names(413602) is None:
            errors.append("main/newdb sanity failed")
        print("main players=%d teams=%d; newdb players=%d" % (m.n, m.tn, n.n))
    if args.save:
        d = open(args.save, "rb").read()
        nm = parse_save_names(d)
        got = nm.get(213666)
        print("save names=%d pid213666=%r" % (len(nm), got))
        if got != "Ruben Loftus-Cheek":
            errors.append("save pid 213666: got %r" % got)

    if errors:
        print("FAIL")
        for e in errors:
            print("  -", e)
        return 1
    print("OK: live index guards passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())