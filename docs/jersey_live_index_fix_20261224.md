# 改号 App 2.1：姓名错乱与生涯生成球员名修复（2026-12-24）

## 结论

用户反馈的 3 个现象都处理了：

1. `Castagne` 在改号面板显示成 `Aleksandr Golovin`：根因是 App 内置的旧 `assets/fifa.db` 与平板后来重排过的数据库不一致。已删除内置索引，改为启动/刷新时实时读取设备上的主库 + New DB。
2. `#27 pid 213666` 显示成数字：这个 pid 不在两个数据库里，是生涯存档里的生成球员。已新增 `SaveNames.java`，从存档的 72 字节球员表和姓名池解析出 `Ruben Loftus-Cheek`。
3. 改能力编辑器：仓库 `jersey-app` 2.0 已并入该功能，但平板装的还是更早的 `jersey-app-before-attr.apk`（旧签名、无改能力入口）。已把 2.1 打包并安装到平板，主界面已有「打开改能力编辑器（免 root）」。

## 平板状态与根因证据

设备 `89e96829`，Mi Pad 4，Android 10。

| 文件 | MD5 | 大小 |
|---|---|---:|
| 平板主库 `cmn/fifa.db` | `103e07812947f666c5143a1c4718b5fb` | 4,141,385 |
| 平板 `cmn/New DB/fifa.db` | `731fe23f925c600c42378c726d2a6d65` | 4,742,345 |
| 仓库旧 `scout/main_fifa.db` | `dfa2df76162b8fa0221b0bc727e758e8` | 4,141,385 |

对比旧 assets 索引与平板主库：32,564 个 pid 里有 **12,139 个显示名不一致**，集中在 400000–416281 的球探球员槽位（2026-12-19 的修复库重新分配了 donor）。

- 旧 asset：pid 406760 → `Aleksandr Golovin`。
- 平板主库：pid 406760 → `Timothy Castagne`（潜力 79，RB）。

存档 `SAVECAREER.24.12.2026.21.13.51` 的球队 47（Milan）第 27 号是 pid 213666，主库与 New DB 都没有这个 pid。存档里有一张 72 字节/条的球员表（本存档 13,757 条）：

- 记录头：`u32 pid, u32 p1, u32 p2, u32 p3`。
- 生成的姓名指针最高字节为 `0xcf`，低 24 位是相对姓名池基址的偏移；该存档姓名池基址实测 `0x170ca4`。
- pid 213666 在文件 `0x13e600`：`p1=0xcf006f80, p2=0xcf006f88` → 姓名池 `0x177c24` / `0x177c2c` → `Ruben` / `Loftus-Cheek`。
- 旧索引不读存档，所以只能显示 `pid 213666`。

## 代码修改

- `jersey-app/src/java/com/zcode/jersey/PlayerIndex.java`：彻底移除 `assets/fifa.db` 读取。用 root 或直接读 `/storage/emulated/0/Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db` 与 `New DB/fifa.db`，从表 79/112 取姓名、表 81 取队名、表 80 取球队-球员链接，按原显示规则生成姓名；主库 32,564 人 + New DB 多出的 1 人 = 32,565 人，631 队。
- `jersey-app/src/java/com/zcode/jersey/SaveNames.java`（新增）：自动扫描 72 字节球员表（不写死表偏移），用抽样指针验证动态找姓名池基址，解析生成球员姓名；每次 `loadSave()` 后调用 `setSaveNames()`，DB 里没有的 pid 才用存档姓名。
- `jersey-app/src/java/com/zcode/jersey/PanelService.java`：读取存档后把姓名映射交给 `PlayerIndex`；加载失败文案改成提示设备球员库不可读。
- `jersey-app/src/java/com/zcode/jersey/AttrBackend.java`：姓名显示改为「名 + 姓」，不再把短名也拼进去。
- `jersey-app/build_apk.py`：不再打包 assets；若 `src/assets` 重新出现内容会直接失败。
- `jersey-app/src/assets/fifa.db` 已删除；`tools/build_player_index.py` 已删除（不再维护内置索引）。
- `jersey-app/src/AndroidManifest.xml`：versionCode 3 / versionName 2.1。
- `tools/verify_live_index.py`（新增，可执行守卫）：静态检查没有内置索引、版本 ≥ 2.1，并可用 `--main --newdb --save --apk` 验证 Castagne / 213666 两个案例。

## 已做并验证

### 安装与运行

- 新 APK 已构建：`jersey-app/apk/jersey-app.apk`（66,079 B，SHA-256 `ecbfc6d9223c28a927467be4f2c818804f688ece4b4a0275b5ac9cd376cf98d3`）。
- 已安装到平板 `89e96829`：`versionName=2.1 versionCode=3`，新 userId=10246。
- 旧 App 的 `jersey.xml` 已备份并恢复到新安装（球队 47、悬浮按钮位置 969/46）。旧 UID 10228，新 UID 10246；Magisk 已重新授权（屏幕 toast：已授予超级用户权限）。
- 旧签名证书（SHA-256 `4F3B...B09F`）的 keystore 未找到，无法覆盖安装；因此卸载重装，新证书 SHA-256 `04:62:67:E8:...:79`。新 keystore 放在 `~/.config/fifa14-jersey/release.keystore`（口令同目录 `password.txt`，均未入库）。
- 安装后 `dumpsys package com.zcode.jersey` 确认 versionCode=3 / versionName=2.1。

### 姓名修复

App 日志（`/sdcard/Android/data/com.zcode.jersey/files/jersey.log`）：

```
index live: 32564 names from table 79 (32564 rows)
index live: 1 names from table 112 (32565 rows)
index live loaded: players=32565 teams=631 from .../fifa.db + .../New DB/fifa.db
save names: records=13757 poolBase=0x170ca4 names=11541
save names: 11541 (pid 213666=Ruben Loftus-Cheek)
save loaded size=3423800 ... headerTeam=47 useTeam=47 blocks=587 rows=23 checksum=true
```

界面实测（1920×1200 截图）：

- 改号面板队 47 列表：`#19 Timothy Castagne`（旧版是 Aleksandr Golovin），已恢复正确。
- 在改号面板搜索 `Loftus`：`搜索 “Loftus”：1 人（全存档）` → `#27 Ruben Loftus-Cheek · Milan`。
- 改能力编辑器状态栏：`主库 32564 人 / New DB 32565 人`。搜索 `Castagne` 返回 `TIMOTHY CASTAGNE · RB · 潜力 79` 与 `MICHELE CASTAGNETTI · CDM · 潜力 72`；打开 Timothy Castagne 详情正常读到 26 项字段。
- 改能力编辑器打开 Mike Maignan（pid 215698）显示 `潜力 87`，与 2026-12-19 修复文档目标一致。

### 可执行守卫

```bash
cd ~/projects/fifa14-scout-real-players
python3 tools/verify_live_index.py \
  --main work/device_20261224/main/fifa.db \
  --newdb work/device_20261224/newdb/fifa.db \
  --save work/device_20261224/saves/SAVECAREER.24.12.2026.21.13.51 \
  --apk jersey-app/apk/jersey-app.apk
```

结果：`OK: live index guards passed`（输出含 `main players=32564 teams=631; newdb players=32565`、`save names=11542 pid213666='Ruben Loftus-Cheek'`；Python 解析 11,542 条与 Java 11,541 条差 1 条，均能正确解析 213666，不影响结论）。

## 未验证 / 注意

- 本轮**没有执行改能力保存**，也没有修改任何数据库或存档；只验证了改能力编辑器的打开、搜索、字段读取。要写属性请先备份两个 `fifa.db`；保存后需要冷启动 FIFA14。
- 新的改能力编辑器保存流程是 2.0 已有代码，此前只在 Android 14 模拟器做过写库验证；真机写入本次未复测。
- `work/` 目录是本轮设备取证（含存档/数据库/旧 APK）已加入 `.gitignore`，不提交。

## 复现构建

```bash
cd ~/projects/fifa14-scout-real-players
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
export JAVA_HOME=/opt/homebrew/opt/openjdk@21
export KEYSTORE=$HOME/.config/fifa14-jersey/release.keystore
export KEY_ALIAS=jersey
export KEY_PASS=$(cat ~/.config/fifa14-jersey/password.txt)
python3 jersey-app/build_apk.py
cp jersey-app/out/jersey-app.apk jersey-app/apk/jersey-app.apk
```

签名证书已更换，以后继续升级请固定使用同一把 `~/.config/fifa14-jersey/release.keystore`；不要再用旧签名包覆盖。
