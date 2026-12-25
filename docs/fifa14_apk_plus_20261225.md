# FIFA14 内置改号 APK（FIFA14 Plus）实测记录 — 2026-12-25

目标：不再用独立悬浮改号软件，只在 FIFA14 APK 本体里增加改号功能（不悬浮）。

CLI 概述见 [fifa14-apk-plus/README.md](../fifa14-apk-plus/README.md)；成品是 [`fifa14-apk-plus/apk/fifa14-plus-v0.1.apk`](../fifa14-apk-plus/apk/fifa14-plus-v0.1.apk)。

## 1. 做了什么

- 以原版 1.3.6 `fifa14_base.apk` 为基座，用 apktool 2.11.1 解包。
- `AndroidManifest.xml` **只加**：`READ_EXTERNAL_STORAGE` 权限、一个 `com.zcode.jersey.JerseyActivity`（MAIN/LAUNCHER，sensorLandscape，`Theme.Material.NoActionBar`，独立 taskAffinity）。原有 `Fifa14Activity`、其余组件、权限、targetSdk 18、versionCode 136、versionName 1.3.6 都没动。
- APK 加 `classes2.dex`（约 83 KB，未压缩约 117 KB）：7 个旧 `jersey-app` 的存档/索引/规则类原样复用，加一个按 Activity 重写的 `JerseyActivity.java`（普通 View + Dialog，不调用 WindowManager overlay、不注册 Service、不申请悬浮窗权限）。
- 新入口与游戏同一个包、同一个签名、同一个 UID；桌面会多一个「FIFA14 改号」图标。Activity 内有按钮可显式打开 `com.ea.game.fifa14.Fifa14Activity`；在游戏里则不用切换包，直接同一 APK。
- 只并入改号：**没有**并入旧 App 的改能力/潜力编辑器；没有改 `libFIFA14.so`，没有改 `fifa.db` 或 OBB。

## 2. 功能

1. 打开 `JerseyActivity` 自动读最新 `SAVECAREER.*`，读存档头取当前执教球队（本机为队 47，米兰）。名单按号码排序。
2. 球队筛选/切换（Teams 全量来自两个 db）；球员模糊搜索跨全存档，结果显示号码、队名；清空回到本队。
3. 输入新号 1–99；若号已被占用，自动与占有人互换。单次写盘：保存 `.bak_jersey`（若还不存在）→ 重算整档 CRC-32 → 临时文件替换 → 逐字节回读校验。
4. 「号码规则」保留旧 App 的 `队号|保留空号|号码=球员ID` 格式，调用未改的 `NumberRules.apply` 一次写盘。
5. 「恢复备份」恢复 `.bak_jersey`；「刷新」重新读取；「打开 FIFA14」回原任务。
6. 无需 root 即读写；有 root 时「完成并强退游戏」按钮会调用原来的 force-stop 逻辑。没有 root 则显示「完成」，用户回游戏「读取选项」读档即可。
7. 最终界面另修了两个体验问题：首次打开不再把焦点塞进搜索框导致键盘遮住名单；从游戏切回时自动清焦点并收键盘。

## 3. 签名与数据迁移（重要）

原版签名无法保留，本 APK 用改号 App 的本地证书重签（`CN=FIFA14 Jersey`, SHA-256 `04:62:67:E8:34:C6:96:01:02:02:9D:A1:9B:F3:02:C3:77:C2:54:16:10:F2:B6:66:6F:04:06:BD:C0:62:8B:79`）。因此**原版 → 本 APK 不能覆盖安装，必须卸载重装**；直接卸载会删存档、两个 db 与 1.4GB OBB。

实测平板 `89e96829`（Android 10 / Mi Pad 4）：

- 先 `am force-stop com.ea.game.fifa14_row` 和旧 `com.zcode.jersey`；备份并停用旧悬浮路径（旧 App `disable-user`，Magisk 模块 `fifa14_jersey_auto/disable` 已建）。
- 完整 root tar 备份：`/data/local/tmp/fifa14_pre_plus_20261225.tar`，3,378,066,432 B，md5 `665ac066a89ffdf76c3d8725b0902433`，包含 app data、device-protected data、`Android/data`（存档+两个 db+全部备份）、`Android/obb`、旧 base.apk。Mac 副本在 `work/fifa14_apk_patch/fifa14_pre_plus_20261225.tar`（不在 git 中）。
- 卸载原版（UID 10245）→ `adb install fifa14-plus-v0.1.apk`（新 UID **10249**）→ 恢复 tar 的 data/user_de/Android data/obb 四个路径 → `chown` 到 10249、`restorecon -R`、把 `data/data/…/lib` 符号链接从旧 `/data/app/…-7IJA…==/lib/arm` 改到新 `/data/app/…-ygjIYN…==/lib/arm`。 后来最终版 `adb install -r` 后 Android 又把安装目录换成 `/data/app/com.ea.game.fifa14_row-bair-Dt2qT6KsIbapbU7qA==`，并自动把 data/lib 符号链接指到该目录的 `lib/arm`（`readlink` 已核对）。
- 恢复后校验：main db `597f52d0883372c636c5328d25eed7cc`，New DB `7a145b18737be40a086405032283253d`，`SAVECAREER.24.12.2026.21.13.51` `07dd4e84751830807b3435291bfbb18c`；与卸载前完全一致。
- 旧 `.bak_jersey`（`988bd9949676536848fb70ee3f09da7c`）保留为 `…bak_jersey.pre_plus_20261225`；之后测试写的 `.bak_jersey` 是当前存档 `07dd…` 的备份。旧文件没删。
- Magisk 给新 UID 10249 policy=2（允许 root）；旧 App 的 10246 记录也还在。
- 恢复后 `am start …Fifa14Activity` 可正常过 logo 到主界面；首次会有旧的 EA 在线 `false/false` 弹窗（既有问题，BACK 可关），再「点击继续」进主菜单。

## 4. 真机验证

1. **初始装载**：重签后 `JerseyActivity` 正常打开，队 47 · 23 人 · 存档校验✓；说明新 Owner / 权限 / DB 读取都通。截图 `screenshots/tablet_roster.png`。
2. **实际改号**：点 Marco Amelia #1 的「改」→ 输入 2 → 确定。日志：
   `write: direct verified OK in 423ms`，`apply Marco Amelia #1 -> #2 (swap with Mattia De Sciglio) ok=true`。
   存档 md5：`07dd4e84…` → `b8470c4b`（完整 `b8470c4ba4dce826e5af61e8ada95055`）；自动生成 `.bak_jersey` 正好是改前 `07dd…`。
3. **回到游戏**：在 Activity 点「打开 FIFA14」回到原 `读取选项` 画面 →「继续职业生涯」→ 阵型设置 → 球队管理，看到 De Sciglio 的蓝衣号为 **1**（原为 #2），见 `screenshots/ingame_desciglio_1.png`。
4. **恢复**：在 Activity 点「恢复备份」，存档 md5 回 `07dd…`；名单回 #1 Amelia、#2 De Sciglio；pending 按钮消失。随后 `am force-stop` 再核对，md5 仍为 `07dd…`，没有游戏写回覆盖。
5. **最终版回归**：修完焦点后 `adb install -r`（同签名，数据保留）→ Activity 正常打开且不再弹键盘 → 再做一次 #1→#2 交换，出现「完成并强退游戏（已改 1 处）」，md5 又变 `b8470…` →「恢复备份」回 `07dd…`。最终截图：`screenshots/tablet_swap_done.png`。随后重新启动原 `Fifa14Activity`，经过开头已知的 `false/false` 弹窗与标题页后进入主菜单（`screenshots/tablet_final_game_mainmenu.png`），确认最终安装目录下原生库仍可加载；主菜单时存档 md5 仍为 `07dd…`。
6. **字节级核对（同逻辑的 Android 14 模拟器样本，非平板存档）**：`save_after_rules.bin` → 交换 #1/#2 后恰改 2 个 roster flags：`0x8b0c 01→02`、`0x8bdc 03→00`；尾部 4B CRC 从 `4ad87779` 变为 `30cd33fc`（非反射 CRC-32，poly 04C11DB7，按小端存），其余 3,423,794 B 全同；回读=内存期望。模拟器样本备份与原件逐字节相同。
7. `/sdcard/Android/data/.../files/jersey.log` 里保留了本次实际日志：[`fifa14-apk-plus/evidence/jersey_tablet.log`](../fifa14-apk-plus/evidence/jersey_tablet.log)。

## 5. APK 与构建

- 最终测试成品：16,362,425 B，SHA-256 `810363c5190c1b7defb30776eb81a6000ac9f85815b4e694724374f5b09830f9`。
- 基座：16,289,280 B，SHA-256 `9eb3ee787613c2803cd9ea61f34f5c90a7a294b5a42ead97e36015b26ff33636`。
- `apksigner verify`：v1/v2/v3 true，1 signer。`aapt2 dump badging`：同包名，targetSdk 18，2 个 launchable activity：`Fifa14Activity` 与 `JerseyActivity`。
- 脚本重建 `build_apk.py` 的产物是 16,362,401 B，SHA-256 `b7c287ac9efd24ce410338615860c376f715e2c8a9e5fa6626aed4752412aa09`；与已测成品**130 个 zip 条目逐项内容哈希完全相同**，仅 zip 时间戳/签名块造成整体 SHA 不同。

## 6. 边界

- 入口是新增 launcher Activity，不是在 EA 的 Apt 菜单里加按钮；但都在同一个 APK/同一个包里，且完全非悬浮。
- 只改存档；不改变游戏转会时 EA 的自动选号逻辑，所以转会/新签约后还可能要先手动改/应用“号码规则”。
- 改能力编辑器没有并进来；原悬浮 App 仍在旧项目里，可随时重建。
- 只验证了这台 Android 10 平板和 1.3.6 原版；其他设备 / OBB / targetSdk 行为未验证。
