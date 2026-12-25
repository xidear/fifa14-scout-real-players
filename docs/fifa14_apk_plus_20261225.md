# FIFA14 内置改号（v0.2：改在 FIFA14 自己窗口里）实测记录 — 2026-12-25

目标：把改号做进 **FIFA14 本体**，不是在 FIFA14 旁边再装一个「改号软件」。v0.2 起桌面上只有原来的 `FIFA 14` 一个图标；`Fifa14Activity` 自己的窗口里多了一个「改号」控件；点它才打开号码名单，返回后还是原来的游戏画面。

CLI 概述见 [fifa14-apk-plus/README.md](../fifa14-apk-plus/README.md)；成品是 [`fifa14-apk-plus/apk/fifa14-plus-v0.2.apk`](../fifa14-apk-plus/apk/fifa14-plus-v0.2.apk)。v0.1（多了一个桌面入口的过渡版）已被 v0.2 替代。

## 1. v0.2 改了什么

- `Fifa14Activity.smali`：在 `onResume()` 的 `invoke-super …MainActivity->onResume()` 之后插入一行 `invoke-static {p0}, Lcom/zcode/jersey/GameEntry;->install(Landroid/app/Activity;)V`。
- 新 `GameEntry.install(Activity)`：`activity.addContentView(button, params)` 把 `TextView` 直接加入 **Fifa14Activity 自己的 Activity 窗口**。位置 `Gravity.END|CENTER_VERTICAL`、右侧 4dp、圆角绿色「改号」；`setTag("zcode_jersey_entry")`，onResume 重入时复用同一 view，不重复添加。
- 这是 Activity 的普通子 View，不是 `WindowManager.addView` 的悬浮窗；不需要 `SYSTEM_ALERT_WINDOW` 权限，不启 Service。点它用显式 Intent 开 `JerseyActivity`，同 task、同进程；「返回游戏」`finish()` 回原 `Fifa14Activity` 原画面。
- `AndroidManifest.xml` 只加 `READ_EXTERNAL_STORAGE` 与 `com.zcode.jersey.JerseyActivity`：**无 intent-filter、`exported=false`、无 taskAffinity**，不是 LAUNCHER。`aapt2 dump badging` 的 launchable-activity 只剩 `com.ea.game.fifa14.Fifa14Activity`（1 个）。
- APK 加 `classes2.dex`（70,640 B）：7 个旧 `jersey-app` 存档/索引/规则类 + 重写的 `JerseyActivity` + `GameEntry`。没有改 `libFIFA14.so`、`fifa.db`、OBB、资源值。
- v0.2 相对 v0.1 还改了编辑器：去掉「打开 FIFA14/关闭」，换成「返回游戏」（`finish()`）；完成对话框加「返回游戏」；提示改成从 FIFA14 内按钮打开；不重设 focus 的旧问题已保留修复。
- v0.1 的实际测试：同签名 install -r → Activity 干净打开不弹键盘 → #1→#2 → md5 `b847…` → 恢复 `07dd…` → 重开 Fifa14Activity 到主菜单（v0.1 的数据和改号功能已验）。v0.2 是同一套代码加新入口，见下面 v0.2 专门回归。

## 2. 功能（改号部分）

1. 读最新 `SAVECAREER.*`，从存档头取当前队（本机队 47，米兰）；名单 23 人按号码排序。
2. 球队筛选/切换；球员模糊搜索跨全存档；清空回到本队。
3. 输入新号 1–99；被占用自动与对方互换。保存 `.bak_jersey`（若不存在）→ 重算整档 CRC-32 → 临时文件替换 → 逐字节回读校验。
4. 号码保护规则（旧 App 的 `队号|保留空号|号码=球员ID` 格式）；恢复备份；刷新。
5. 无需 root 读写；有 root 时「完成」可弹「强退游戏/返回游戏」；无 root 直接完成，回游戏读取生涯。
6. 只在存档上改号，不改两个 `fifa.db`、不改 .so。

## 3. 签名与数据迁移（v0.1 首次安装时已做，v0.2 沿用）

原版签名无法保留，本 APK 用改号 App 的本地证书重签（`CN=FIFA14 Jersey`, SHA-256 `04:62:67:E8:34:C6:96:01:02:02:9D:A1:9B:F3:02:C3:77:C2:54:16:10:F2:B6:66:6F:04:06:BD:C0:62:8B:79`）。**原版 → 本 APK 不能覆盖安装，必须卸载重装**；直接卸载会删存档、两个 db 与 1.4GB OBB，先完整备份。

实测平板 `89e96829`（Android 10 / Mi Pad 4）：

- 先 `am force-stop com.ea.game.fifa14_row` 和旧 `com.zcode.jersey`；旧 App `disable-user`，Magisk 模块 `fifa14_jersey_auto/disable` 已建。
- 完整 root tar 备份：`/data/local/tmp/fifa14_pre_plus_20261225.tar`，3,378,066,432 B，md5 `665ac066a89ffdf76c3d8725b0902433`，含 app data、device-protected data、`Android/data`、`Android/obb`、旧 base.apk。Mac 副本在 `work/fifa14_apk_patch/fifa14_pre_plus_20261225.tar`（不在 git 中）。
- 原版 UID 10245 → 卸载 → 安装改版（UID **10249**）→ 恢复 tar 的 data/user_de/Android data/obb → `chown 10249`、`restorecon -R`、修 `data/data/…/lib` 符号链接。
- 恢复后校验：main db `597f52d0883372c636c5328d25eed7cc`，New DB `7a145b18737be40a086405032283253d`，`SAVECAREER.24.12.2026.21.13.51` `07dd4e84751830807b3435291bfbb18c`；与卸载前一致。
- 旧 `.bak_jersey`（`988bd9949676536848fb70ee3f09da7c`）保留为 `…bak_jersey.pre_plus_20261225`；当前 `.bak_jersey` 是当前 `07dd…`。
- Magisk 给新 UID 10249 policy=2；旧 UID 10246 记录还在。
- v0.1 → v0.2：同证书 `adb install -r` 成功，UID 仍 10249。 Android 每次更新仍会换 `/data/app/…==` 路径并自动更新 data/lib 符号链接：之前核对过 `/data/app/…-bair-Dt2qT6KsIbapbU7qA==/lib/arm`，v0.2 现为 `/data/app/com.ea.game.fifa14_row-YnCvV7IDzAFGiu9WkLOS5A==/lib/arm`，`readlink data/data/…/lib` 已确认指对。

## 4. v0.2 真机回归（与 v0.1 的差别就是入口）

1. `adb install -r fifa14-plus-v0.2.apk` 成功；当前安装 APK sha256 = `58d7ec2f…`，存档 md5 仍 `07dd…`。`aapt2 dump badging`：launchable-activity **只剩** Fifa14Activity。
2. 启动原 `Fifa14Activity`（过已知 `false/false` 弹窗 & 标题继续）→ 主菜单**右侧中部出现「改号」**（控件 bounds `[1815,568][1913,631]`，分辨率 1920×1200）。截图 `screenshots/v02_mainmenu_button.png`。
3. 点该「改号」→ 进入 `JerseyActivity`（`mResumedActivity` 同一 task `t1207`、同一进程 pid 1722）；列表队 47 · 23 人 · 校验✓；界面顶部只留 球队/刷新/号码规则/恢复备份/返回游戏。截图 `screenshots/tablet_roster.png`。
4. 点 Marco Amelia #1 的「改」→ 输入 2 → 确定：`write: direct verified OK in 224ms`，`apply … #1 -> #2 (swap with Mattia De Sciglio) ok=true`。md5 `07dd4e84…` → `b8470c4b…`；名单变 #1 De Sciglio / #2 Amelia。截图 `screenshots/tablet_swap_done.png`。
5. 点编辑器「返回游戏」→ `mResumedActivity` 回 `Fifa14Activity`（同一 task、原主菜单画面），「改号」仍只有一个（uiautomator 计数=1）——没有重复视图。
6. 从主菜单：进行游戏 → 经理模式 → 读取选项 → 继续职业生涯 → 阵型设置 → 球队管理。**De Sciglio 球衣号码显示 1**（`screenshots/ingame_desciglio_1.png`，同时能看到右侧「改号」控件）。
7. 在阵型设置里再点「改号」→「恢复备份」→ md5 回到 `07dd…`；「返回游戏」回到原阵型画面；`am force-stop com.ea.game.fifa14_row` 后 md5 仍 `07dd…`（避免旧内存状态写回）。两个 db 仍 `597f…` / `7a14…`。截图 `screenshots/v02_restored_after_swap.png`。
8. 最终在平板：v0.2 哈希与安装 base.apk 哈希一致；存档 md5 07dd、被 force-stop，无进程处于会重写的中间态。
9. 同逻辑的字节级样本（Android 14 模拟器，非平板档）：`save_after_rules.bin` → 交换 #1/#2 后恰改 2 个 roster flags：`0x8b0c 01→02`、`0x8bdc 03→00`；尾部 4B CRC 从 `4ad87779` 变 `30cd33fc`（非反射 CRC-32，poly 04C11DB7，小端存），其余 3,423,794 B 全同。
10. 当前设备日志在 [`fifa14-apk-plus/evidence/jersey_tablet.log`](../fifa14-apk-plus/evidence/jersey_tablet.log)（看到 23:45:59 的 direct verified OK / apply ok=true 与 23:48:37 restore ok=true）。

## 5. APK 与构建

- 最终测试成品：**16,362,401 B，SHA-256 `58d7ec2fe4d5f721575e68cbdb193fbc318e8d7bb8cab0b5c7d01bf63fceb202`**。
- 基座：16,289,280 B，SHA-256 `9eb3ee787613c2803cd9ea61f34f5c90a7a294b5a42ead97e36015b26ff33636`。
- `apksigner verify`：v1/v2/v3 true，1 signer。`aapt2 dump badging`：同包名，targetSdk 18，**1 个 launchable activity** `com.ea.game.fifa14.Fifa14Activity`。
- `build_apk.py` 现在会：apktool 解码 → 改 manifest（非 launcher JerseyActivity）→ 用 `patch_smali()` 给 `Fifa14Activity.onResume` 插 `GameEntry.install` → javac+d8 → apktool 打包 → 加入 `classes2.dex` → zipalign → apksigner。本次产出的 v0.2 即上机测试的文件。构建日志 `evidence/build_v02.log`。

## 6. 边界

- 改号入口是 `Fifa14Activity` 自己窗口里追加的普通 TextView，**不是** EA `.apt` 脚本里的 Native 菜单项；但已无第二桌面入口/第二 app，不申请悬浮窗，不走 WindowManager overlay。
- 只改存档；不改变游戏转会时 EA 的自动选号逻辑；转会/新签约后还可能需手动改或应用「号码规则」。
- 改能力编辑器未并入；原独立改号 App 仍在旧项目里。
- 只在 Mi Pad 4 / Android 10 / 原版 1.3.6 验证；其他设备/OBB/targetSdk 未验证。
