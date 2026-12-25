# FIFA14 内置改号版 APK（FIFA14 Plus，v0.2）

改号功能加在 **FIFA14 游戏自己的窗口里**：进入 FIFA14 后，画面右侧会出现一个「改号」控件（画在 Fifa14Activity 的窗口里，不是独立桌面 App，也不是原生悬浮窗）。点它才打开号码名单；点「返回游戏」回到刚才的游戏画面。**桌面只有原来的 FIFA 14 一个图标，不再有第二个「FIFA14 改号」图标。** 只并入改号，不并入改能力编辑器。

> v0.1 曾错误地多放了一个 LAUNCHER 入口；v0.2 已去掉。请用 v0.2（下面的哈希）。

## 成品

| 文件 | 值 |
|---|---|
| APK | [`apk/fifa14-plus-v0.2.apk`](apk/fifa14-plus-v0.2.apk) |
| 大小 / SHA-256 | 16,362,401 B / `58d7ec2fe4d5f721575e68cbdb193fbc318e8d7bb8cab0b5c7d01bf63fceb202` |
| 原始基座 | [`base/fifa14_base.apk`](base/fifa14_base.apk)，16,289,280 B，SHA-256 `9eb3ee787613c2803cd9ea61f34f5c90a7a294b5a42ead97e36015b26ff33636` |
| 包名 / 版本 | `com.ea.game.fifa14_row` / 1.3.6（versionCode 136，未改；OBB 仍是 `main.136…obb`） |
| 桌面入口 | 只有 `com.ea.game.fifa14.Fifa14Activity` 一个 LAUNCHER；`JerseyActivity` 设 `exported=false`、无 intent-filter |
| 改动 | manifest 加 READ + `JerseyActivity`；`Fifa14Activity.onResume` 加两行 smali 调 `GameEntry.install(Activity)`；APK 多 `classes2.dex`（70,640 B） |
| 签名证书 | 沿用改号 App 的 `CN=FIFA14 Jersey`，SHA-256 `04:62:67:E8:34:C6:96:01:02:02:9D:A1:9B:F3:02:C3:77:C2:54:16:10:F2:B6:66:6F:04:06:BD:C0:62:8B:79` |

## 它是怎么进 FIFA14 的

`Fifa14Activity` 还是原来的 `com.ea.game.fifa14.Fifa14Activity`；apktool 解码后的 `smali/.../Fifa14Activity.smali` 在 `onResume()` 的 `invoke-super …MainActivity->onResume()` 之后多一行：

```smali
invoke-static {p0}, Lcom/zcode/jersey/GameEntry;->install(Landroid/app/Activity;)V
```

`GameEntry.install` 用 `activity.addContentView(button, params)` 把一个小圆角「改号」TextView 加到**当前 Activity 的窗口**（不是 `WindowManager.addView` 的 overlay window，不申请 `SYSTEM_ALERT_WINDOW`，没有 Service）。同一进程；点它用显式 Intent 打开 `JerseyActivity`，同一个 task；`finish()` 后回到原 `Fifa14Activity`（`阵型设置` 就在原来的屏幕）。再用 `onResume` 时按 tag 找到旧 view，不会重复添加。

## 功能（与旧改号 App 的改号部分相同）

- 从 `SAVECAREER.*` 读取当前执教的球队（存档头 team id）；显示 23 人名单并按号码排序。
- 「球队」可筛选中英文球队名（如 `Manchester`），选择其他球队的名单。
- 搜索框模糊搜全存档球员（如 `raya`），显示当前号码和所属球队。
- 每人「改」→ 输入 1–99 → 确定；号码被占用时**自动与对方交换**。
- 号码保护规则（保留空号 / 锁定号码），沿用旧 App 的 `队号|保留空号|号码=球员ID` 文本格式。
- 「恢复备份」恢复 `<存档>.bak_jersey`；「刷新」重读存档；「返回游戏」`finish()` 回到原游戏画面。
- 写存档前自动生成 `.bak_jersey`（不存在时）、重算末尾 CRC-32、临时文件替换、逐字节回读校验。只改出生涯存档，不改两份 `fifa.db`。
- 不需要 root 就能读写（Android 10 / 目标设备已验证）。有 root 时写入后还弹「完成并强退游戏」，可强退后重新读档；没有 root 则回 FIFA14「读取选项」重进生涯即可。
- 改完不要留在生涯里：回 FIFA14 的「读取选项」→「继续职业生涯」重新读档；否则退出游戏时内存里的旧名单可能覆盖文件。

## 入口 / 使用

装好并进入 FIFA14 后，**游戏主界面、读取选项、阵型设置等画面的右侧中部**会出现一个小「改号」控件（在 Fifa14Activity 的窗口内，bounds 约 `[1815,568]-[1913,631]`，1920×1200）。点它进改号名单；改完点「返回游戏」回到原画面。

不需要在桌面找第二个图标——旧 v0.1 的 `FIFA14 改号` 图标已去掉；adb `aapt2 dump badging` 的 `launchable-activity` 只剩 `com.ea.game.fifa14.Fifa14Activity`。`JerseyActivity` 没有 launcher intent，只能从游戏里的「改号」进入。

## 安装前必读：签名变了

原版 EA 的签名无法保留，所以本 APK 用改号 App 的本地证书重签。**从原版升级会因签名不一致失败；必须先卸载原版，再安装本 APK。** 卸载会清 `/sdcard/Android/data/com.ea.game.fifa14_row`（两份 `fifa.db`、全部生涯存档和 `.bak_jersey`）和 `/sdcard/Android/obb/com.ea.game.fifa14_row`，务必先完整备份，安装后再恢复，并修正文件 owner/SELinux 以及 `data/data/com.ea.game.fifa14_row/lib` 指向新安装路径的符号链接。

这台 Mi Pad 4 的实际迁移（UID 10245→10249）与全部 md5 见 [docs/fifa14_apk_plus_20261225.md](../docs/fifa14_apk_plus_20261225.md)。备份 tar 留在设备 `/data/local/tmp/fifa14_pre_plus_20261225.tar`，本地副本在 `work/fifa14_apk_patch/fifa14_pre_plus_20261225.tar`。v0.2 是用相同签名的 `adb install -r` 覆盖到 v0.1 上的（数据保留，UID 仍 10249）。

## 重新构建

`src/java` 里 9 个 Java 文件：旧 `jersey-app` 的 7 个依赖类（不改）+ `JerseyActivity.java`（编辑器）+ `GameEntry.java`（在 Fifa14Activity 窗口里添加「改号」控件的入口）。`build_apk.py` 从 `base/fifa14_base.apk` 完整重建：apktool 解码 → 修改 manifest → 给 `Fifa14Activity.onResume` 插入 smali hook → javac+d8 → apktool 打包 → 加入 `classes2.dex` → zipalign → apksigner。

```bash
cd fifa14-apk-plus
APKTOOL_JAR=/path/to/apktool_2.11.1.jar \
ANDROID_HOME=/path/to/android-sdk \
FIFA14_PLUS_KEYSTORE=/path/to/release.keystore \
FIFA14_PLUS_KS_PASS=file:/path/to/password.txt \
FIFA14_PLUS_KEY_ALIAS=jersey \
python3 build_apk.py --out apk/fifa14-plus-v0.2.apk
```

脚本已在 macOS + JDK 21 + build-tools 35.0.0 + platform android-35 上跑通；v0.2 是这次脚本直接产出的，并已用 `apksigner` / `aapt2` 检查。

完整实测记录见 [docs/fifa14_apk_plus_20261225.md](../docs/fifa14_apk_plus_20261225.md)。

## 验证摘要（v0.2）

- `apksigner verify`：v1/v2/v3 全过；1 个 signer，`CN=FIFA14 Jersey`。
- 平板 Android 10（`89e96829`）：v0.2 same-signature `install -r` 成功，存档 md5 仍 `07dd4e84…`；平板安装的 APK sha256 = `58d7ec2f…`。
- 打开原 `Fifa14Activity` 到主菜单：画面右侧可见「改号」，`uiautomator` 的 bounds `[1815,568][1913,631]`；点它打开 `JerseyActivity`（同一 task id / 同一进程），没有第二桌面图标。
- 在该改号页做 #1 Marco Amelia → #2：`write: direct verified OK in 224ms`、`apply ... ok=true`；名单变成 #1 De Sciglio / #2 Amelia；存档 md5 `07dd4e84…` → `b8470c4b…`。
- 点「返回游戏」回 Fifa14Activity 主菜单；再去 进行游戏→经理模式→读取选项→继续职业生涯→阵型设置→球队管理：**De Sciglio 的球衣显示 1**，且「改号」控件仍在，见 `screenshots/ingame_desciglio_1.png`。
- 在阵型设置里再点「改号」→ 恢复备份：md5 回 `07dd4e84…`；点「返回游戏」回到原阵型页面；`force-stop` 后复查 md5 仍 `07dd4e84…`，两库仍 `597f52d0…` / `7a145b18…`。
- 截图：`screenshots/v02_mainmenu_button.png`（主菜单上的内嵌改号）、`tablet_roster.png`（从按钮进入）、`tablet_swap_done.png`、`ingame_desciglio_1.png`。

## 本次没有并入 / 未做

- 改能力、潜力、25 项细分属性编辑器不在这个 APK（仍在旧 `jersey-app`）。
- 入口是在 `Fifa14Activity` 窗口里追加的普通 TextView（`addContentView`），**不是** EA Apt 脚本里的原生菜单项（没有改 .apt 字节码）；但它在 FIFA14 自己的窗口/进程/task 里，不是另一个 App，也不是独立悬浮窗。
- 没有修改 `libFIFA14.so` 的自动选号逻辑，所以游戏后续转会仍可能先按旧算法抢号，需要再进游戏内「改号」点一次或应用号码规则。
- 只在这台 Android 10 Mi Pad 4 与同包名原版 1.3.6 上完整验证；Android 14 上安装 targetSdk 18 会触发旧版应用提示（本次只用 target 23/test 副本做过无 native 的 Activity 烟雾测试）。

## 测试时对平板做的设备侧改动

- 原来独立的 `com.zcode.jersey` 已 `disable-user`；Magisk 自启模块加了 `disable` 文件，避免再拉起旧悬浮按钮。想回去：移除 disable 文件并 `pm enable com.zcode.jersey`。
- 存档 uid 从 10245 变成 10249；旧 `.bak_jersey` 保留为 `SAVECAREER.24.12.2026.21.13.51.bak_jersey.pre_plus_20261225`（md5 `988bd994…`），当前 `.bak_jersey` 是当前存档的备份（md5 `07dd4e84…`）。
- Magisk 给新 UID 10249 设为 `policy=2`（允许 root）；旧独立 App 的 uid 10246 的授权记录还在。
- 未改任何 .so；未改 OBB；两份 fifa.db 原样。
