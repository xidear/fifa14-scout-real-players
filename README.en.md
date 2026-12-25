# FIFA 14 Original Scout Real-Player Pool + Career Editor

**Languages:** [中文](README.md) · **English** · [Español](README.es.md) · [日本語](README.ja.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [العربية](README.ar.md)

**New 2026-12-26:** [FIFA14 Plus: number editing added inside FIFA14’s own window (v0.11, no second launcher icon; in-game number rules and manual shirt picks)](fifa14-apk-plus/README.md). APK: `fifa14-apk-plus/apk/fifa14-plus-v0.11.apk`. The signature changes; read the README before installing.

This repository contains two independent parts:

1. **Scout real-player pool** — replaces all 16,282 fake players (`400000–416281`) in the original FIFA 14 database with real professional footballers (2014–2026 tournament squads + FIFA15–FC26 ratings), and writes historical maximum potential for the 1,826 players already present in the original database. Two drop-in `fifa.db` files and push scripts are included.
2. **Career editor app (2.6, built-in attribute editor)** — an Android overlay tool. In career mode a hideable, removable **改** (Edit) button appears on screen. Select a player, type a shirt number, and the career save is edited directly; if the number is taken, the two players swap numbers. Since 2.1 player names are read live from the tablet's `fifa.db` (no embedded index). Since 2.2 the attribute/potential editor opens on the **current career team roster** and can search the whole save. Version 2.3 adds per-position stat summaries in roster rows, an attribute editor grouped like FIFA14 in a multi-column grid with position recommendations, and an in-app **收起键盘** button to dismiss the numeric keyboard. Version 2.4 polishes usability after a real adb + Android CLI click-through: number fields are 44dp tall with accessible labels, Back asks before discarding unsaved edits, a persistent line shows the changed count or saved status, 还原 restores DB values, 清空 clears the search, and the roster scroll position is kept; changed numbers turn blue. Version 2.5 removes the hard root requirement: with storage permission, both jersey and attribute editing work without root; root is only needed for force-stop and as a fallback. Verified on device through Android CLI (Magisk policy denial) and in FIFA 14. Version 2.6 adds a **number-protection rules** dialog (each line teamId|vacantNumbers|jersey=playerId; e.g. 47|3,6|2=206058) and a rival-transfer unblock patch for historicrivalries; see the Chinese 2.6 deep-dive.

> Tested on a rooted (Magisk) Xiaomi Mi Pad 4, Android 10, original FIFA 14 (package `com.ea.game.fifa14_row`). For other devices or packages, adjust the paths in the scripts.

> Chinese deep-dive notes: [2.1 live index fix](docs/jersey_live_index_fix_20261224.md) · [2.2 attribute editor team list](docs/attr_team_list_20261224.md) · [Work experience / engineering lessons](docs/work_experience.md) · [Detailed app manual (Chinese)](jersey-app/README.md) · [2.3 grouped attribute editor](docs/attr_editor_2_3_20261225.md) · [2.4 usability + Android CLI test](docs/attr_editor_2_4_20261225.md) · [2.5 non-root jersey research](docs/nonroot_jersey_20261225.md) · [2.6 number protection / rival transfers](docs/jersey_rules_20261225.md)

---

## Part 1 — Scout real-player pool

### Files

| File | Where it goes on the tablet |
|---|---|
| `scout/main_fifa.db` | `Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db` |
| `scout/newdb_fifa.db` | `Android/data/com.ea.game.fifa14_row/data/cmn/New DB/fifa.db` |

Full paths (`/sdcard` is `/data/media/0`):

```text
/sdcard/Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db
/sdcard/Android/data/com.ea.game.fifa14_row/data/cmn/New DB/fifa.db
```

MD5:

```text
dfa2df76162b8fa0221b0bc727e758e8  main_fifa.db   (4,141,385 B)
11e2438f72f1c5966f26dc4033a29a6f  newdb_fifa.db  (4,742,345 B)
```

> Full rebuild of 2026-11-29: the candidate pool is deduplicated by Sofifa / birthday / name; donors are filtered strictly by real position + identity (birthday + name); donor potential ≤ player potential; the current-ability target is historical maximum Overall; players aged 4–9 have their birthday clamped to 9.5 years; overlong names are shortened. Audit and repair details: [docs/scout_donor_fix_20261129.md](docs/scout_donor_fix_20261129.md). After this rebuild the pid → player mapping differs from older databases, so **a new career is mandatory**.

### One-click push (recommended)

Requires `adb` on the computer, a rooted tablet and an installed original FIFA 14.

```bash
python tools/push_db.py --adb "C:\path\to\adb.exe"
```

The script stops FIFA 14 → pushes both databases to `/data/local/tmp` → backs up the two existing `fifa.db` files on the tablet (timestamped) → overwrites them → restores the original uid/gid and `664` permissions → prints MD5 for verification.

On macOS/Linux use `tools/push_db.sh`. To copy manually, keep the original owner and permissions.

### Notes

- **Old career saves are incompatible with this database set; a new career is required** (pid mapping changed after the 2026-11-29 rebuild). Old saves are only useful for troubleshooting.
- The databases contain only player data (name, birthday, nationality, position, attributes, potential …). They contain no OBB or texture assets.
- `scout/assignment.csv` — the complete 16,282-player list (pid, section, name, birthday, nationality, 2026 position, potential, donor).
- `scout/scout_guide.md|csv` — scout search lists by season × section (accounting for the 16-year-old appearance rule).
- `scout/FIFA14_球探球员_按年份板块.xlsx` — legacy workbook by year/section. Authoritative data is `scout_guide.csv` and `scout/assignment.csv`.
- `scout/ballon_verification.csv` — player-by-player verification of 140 Ballon d'Or-level players.
- Build scripts are in `scout/scripts/` (they need local datasets; adjust paths). Details: [scout/SCOUT_BUILD.md](scout/SCOUT_BUILD.md), [docs/scout_full_notes.md](docs/scout_full_notes.md), [docs/scout_donor_fix_20261129.md](docs/scout_donor_fix_20261129.md).

### Known issues (2026-11-29)

- **End-of-season crash not fixed**: the repaired database still SIGSEGVs at season transition (`libFIFA14.so` allocator heap corruption), unrelated to donor data. The tablet is testing a v4 OBB (`MAX_PER_TEAM_BUYS/SALES` 12→3) with a new career.
- **The final pid → player mapping differs from older databases**; old careers cannot continue — start a new career.
- Full evidence, save overall table, v4 OBB and rollback commands: [docs/FIFA14_球探池与闪退修复_20261129.md](docs/FIFA14_球探池与闪退修复_20261129.md).

---

## Part 2 — Career editor app (jersey numbers, attributes, potential)

APK: `jersey-app/apk/jersey-app.apk` (version 2.5, versionCode 7). Detailed Chinese manual: [jersey-app/README.md](jersey-app/README.md).

### What the app does

- A single 46 dp round **改** button floats over the screen, can be dragged anywhere and remembers its position. Tap it to open the panel.
- The panel auto-locates the **current career team** from the save header and lists the roster sorted by shirt number. Teams and players can be fuzzy-searched; player search covers the whole save and shows each player's team; team search ignores word order (`AC Milan` / `Milan AC` / `milan` all match).
- Tap **改** next to a player → enter a number 1–99 → confirm. If the number is occupied, the two players swap (`已与 XXX 交换 a↔b`).
- **收起** hides the panel, leaving the small button. Long-press the button for **移除按钮** (restore from notification), **恢复改号前的备份**, or **退出面板**.
- Before the first write the save is backed up as `<save>.bak_jersey`. Every write is read back and compared byte by byte; any mismatch is reported as an error.
- After editing, return to the game's **Load Options** (读取选项) screen and reload the career, or the game will not reread the save. Do not edit while a career is loaded — the game overwrites the save on exit.

### Requirements, install and first run

- Android 6+ with storage permission (root optional: without it jersey/attribute edits still work; only force-stop needs root); overlay permission (requested on first launch); original FIFA 14 `com.ea.game.fifa14_row` with saves in `/sdcard/Android/data/com.ea.game.fifa14_row/SAVECAREER.*`. Tested on Mi Pad 4 (Android 10 / crDroid) with Magisk.
- Install: `python tools/install_app.py --adb adb`, or `adb install -r jersey-app/apk/jersey-app.apk`.
- Open **FIFA14 改号**; make sure the three status lines read authorized / running / enabled (已授权 / 运行中 / 已开启); tap **开启改号面板**; return to FIFA 14 career mode.

### Attribute / potential editor (2.0 onwards; 2.2 team list; 2.3 grouped stats, recommendations, grid, keyboard; 2.4 usability) + 2.5 no-root
- 2.3 roster rows show five related attributes for the player's position: GK → diving, reflexes, goalkeeping positioning, handling, reactions; other positions → sprint speed, acceleration plus three more suggestions for that position.
- 2.3 editor: 26 attributes grouped like FIFA14 (pace, shooting, passing, dribbling, defending, physical, mental, goalkeeper) in a grid of up to 4 columns depending on screen width (the Mi Pad 4 landscape uses 4); potential sits in the top control row. A `位置建议（RB 右后卫）· 优先修改：…` line and orange ★ marks show the position's recommended fields and update when the position spinner changes.
- 2.3 keyboard and saving: a persistent **收起键盘** button, the IME done key (✓) and tapping blank content dismiss the numeric keyboard; `adjustResize` keeps the bottom bar above the keyboard.
- 2.4 usability: 44dp number fields and tappable labels; Back confirms before discarding unsaved edits; the bottom line shows `已改动 N 项 · 尚未保存` or `已保存并校验…`; 还原 restores DB values, 清空 clears the search and roster scroll is kept. Tested with adb + Android CLI.
- 2.5 no-root: `SaveBackend` reads/writes `SAVECAREER` directly with storage permission (temp+rename, backup, byte-for-byte read-back), falling back to root; the start button is no longer blocked by missing root; without root the app asks you to reload from the game's Load Options instead of force-stopping. Tested: De Sciglio #2→#99 shown in FIFA 14's squad screen with app root denied.

- Open it from the main screen: **打开改能力 / 潜力编辑器** (`AttrEditorActivity`). It ships inside the same APK since 2.1; no separate `attr-app` install is needed.
- 2.2 default view: **current career team roster** — number, name, position, potential — sorted by shirt number; tap a player to edit. The header shows e.g. `当前球队：Milan (id 47) · 23 人` and database counts `主库 32564 人 / New DB 32565 人`.
- Typing in the search box performs a fuzzy search across the whole save (shows each player's team); clearing the box returns to the current team; **刷新** re-reads the databases and the current save; Back from the edit page keeps the search text.
- Players generated by the career and absent from `fifa.db` (e.g. pid 213666) are marked **生涯生成球员**; tapping them shows `该球员是生涯生成球员，不在 fifa.db 中，无法改能力/潜力` and does not open the editor.
- Editing: 26 attributes (acceleration, aggression, ball control, crossing, dribbling, shooting, free kicks, heading, long passing, long shots, marking, composure, positioning, potential, reactions, short passing, shot power, sprint speed, stamina, strength, tackling, tactical awareness, GK diving, GK positioning, GK handling, GK reflexes), 12 positions (GK, RB, CB, LB, CDM, RM, CM, LM, LW, CAM, RW, ST). Enter a target value and tap **全部补到目标值** (raise attributes below the target); default 80. The overall rating is recomputed by the game itself.
- **Fully close FIFA 14 before saving.** The app edits in-memory copies of both databases and then writes the main DB and New DB. First save backs each up as `.bak_attr`; writes use a temporary file and byte-for-byte read-back.
- Without root the app writes directly via storage permission to `/storage/emulated/0/Android/data/com.ea.game.fifa14_row/data/cmn/`; with root it can force-stop FIFA 14 before saving.
- Reading the current team reads `SAVECAREER` directly with storage permission (2.5: no root; root is only a fallback if direct access fails).
- Verification status: the 2.3 grouped editor was verified on the Mi Pad 4 (Android 10): roster stat summaries, 4-column grid, position recommendations and keyboard dismissal. Attribute saving was verified on the device with De Sciglio (pid 206058): target 80 → save to both DBs gave diving 10→80, tackling 79→80, crossing 78→80, potential 78→80, sprint speed 85 unchanged; both DBs matched. The original DBs were then restored from the `.bak_attr` backups and md5-verified. 2.0's save path was earlier verified on an Android 14 emulator (Maignan). **The overall rating inside FIFA 14 was not checked after editing.**

### Optional: button appears automatically on game launch (Magisk module)

Install `magisk-module/`; every time FIFA 14 starts, the **改** button appears without opening the app first. See [magisk-module/README.md](magisk-module/README.md); it also explains why the game APK itself was not modified.

### Signing note

Version 2.1 switched to a new signing certificate (the old keystore was lost), so it cannot be installed over older versions. Back up `jersey.xml` (team id, floating-button position), uninstall the old app, install 2.2 and grant root again in Magisk. The new keystore lives outside the repository and is never committed.

### Known limitations

- Only `com.ea.game.fifa14_row` and original saves were tested; other versions require changing `SaveBackend.DIR`.
- Names come live from the two device databases; career-generated players come from the save. Only if the save format changes and parsing fails does the app fall back to `pid N`.
- Shirt number range 1–99. Save writes happen on a background thread; the UI reminds you to reload the career.
- Attribute editing on career-generated players is intentionally unsupported (they have no database row to edit).

## Key engineering lessons

- Verify in the game, not only on disk: file-level read-back, CRC and ownership checks are necessary but not sufficient.
- Read live device data: an embedded index went stale and misnamed 12,139 of 32,564 players; the fix reads the tablet's databases at runtime.
- Validate donor identity by real position + birthday + name; a rebuild changes the pid mapping, so a new career is mandatory.
- Recompute the save CRC, keep ownership/permissions, back up first and read back every write.
- Every fix leaves an executable guard; verified, unverified and unfinished work are reported separately.

Full lessons: [docs/work_experience.md](docs/work_experience.md) (Chinese, with an English abstract).

---

## Repository layout

```text
scout/         scout-pool databases, full player list, scout guides, verification table, build scripts
jersey-app/    editor app source, build script, signed APK
magisk-module/ Magisk module: auto-show the button when FIFA 14 launches
tools/         push_db (push databases), verify_md5, patch_career_cpu (optional), verify_live_index (guard)
docs/          save format, jersey-number research, scout-pool build notes, engineering lessons
```

Key documents: [docs/README.md](docs/README.md) (index) · [docs/work_experience.md](docs/work_experience.md) (work experience / lessons, Chinese with English abstract) · [docs/save_format.md](docs/save_format.md).

## Disclaimer

For personal offline single-player use only. Own a legitimate copy of the game; modifying game files and saves carries risk — back up first. The database files are modified versions of original game data; copyright belongs to the original rights holders. This repository is for technical exchange and personal use only.
