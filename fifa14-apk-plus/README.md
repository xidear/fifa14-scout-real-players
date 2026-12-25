# FIFA14 内置改号版 APK（FIFA14 Plus）

把原来「悬浮改号 App」的核心改号功能并入**原版 FIFA14 的同一个 APK**：不悬浮、不开第二个包，只是 FIFA14 的安装包里多了一个非悬浮的 `JerseyActivity`，桌面上多一个同名应用的「FIFA14 改号」入口。**只并入改号，不并入改能力编辑器。**

## 成品

| 文件 | 值 |
|---|---|
| APK | [`apk/fifa14-plus-v0.1.apk`](apk/fifa14-plus-v0.1.apk) |
| 大小 / SHA-256 | 16,362,425 B / `810363c5190c1b7defb30776eb81a6000ac9f85815b4e694724374f5b09830f9` |
| 原始基座 | [`base/fifa14_base.apk`](base/fifa14_base.apk)，16,289,280 B，SHA-256 `9eb3ee787613c2803cd9ea61f34f5c90a7a294b5a42ead97e36015b26ff33636` |
| 包名 / 版本 | `com.ea.game.fifa14_row` / 1.3.6（versionCode 136，未改；OBB 仍是 `main.136…obb`） |
| 改动 | manifest 加 1 个权限 + 1 个 activity；APK 内多 `classes2.dex`（约 83 KB） |
| 签名证书 | 沿用改号 App 的 `CN=FIFA14 Jersey`，SHA-256 `04:62:67:E8:34:C6:96:01:02:02:9D:A1:9B:F3:02:C3:77:C2:54:16:10:F2:B6:66:6F:04:06:BD:C0:62:8B:79` |

## 功能（与旧改号 App 的改号部分相同）

- 从 `SAVECAREER.*` 读取当前执教的球队（存档头 team id）；显示 23 人名单并按号码排序。
- 「球队」可筛选中英文球队名（如 `Manchester`），选择其他球队的名单。
- 搜索框模糊搜全存档球员（如 `raya`），显示当前号码和所属球队。
- 每人「改」→ 输入 1–99 → 确定；号码被占用时**自动与对方交换**。
- 号码保护规则（保留空号 / 锁定号码），沿用旧 App 的 `队号|保留空号|号码=球员ID` 文本格式。
- 「恢复备份」恢复 `<存档>.bak_jersey`；「刷新」重读存档；「打开 FIFA14」返回已经运行的 `Fifa14Activity`。
- 写存档前自动生成 `.bak_jersey`（不存在时）、重算末尾 CRC-32、临时文件替换、逐字节回读校验。只改出生涯存档，不改两份 `fifa.db`。
- 不需要 root 就能读写（Android 10 / 目标设备已验证）。有 root 时写入后显示「完成并强退游戏」；没有 root 会直接完成，回 FIFA14「读取选项」重进生涯即可。
- 改完不要留在生涯里：回 FIFA14 的「读取选项」→「继续职业生涯」重新读档；否则退出游戏时内存里的旧名单可能覆盖文件。

## 入口

装好后桌面会有同一个应用包的两个入口：**FIFA 14**（原游戏）和 **FIFA14 改号**（内置改号页）。也可以用 adb 启动：

```bash
adb shell am start -n com.ea.game.fifa14_row/com.zcode.jersey.JerseyActivity
```

界面是普通 Activity（`Theme.Material.NoActionBar`，横屏），没有 `WindowManager` 悬浮窗、没有系统悬浮权限、没有前台 Service。

## 安装前必读：签名变了

原版 EA 的签名无法保留，所以本 APK 用改号 App 的本地证书重签。**从原版升级会因签名不一致失败；必须先卸载原版，再安装本 APK。** 卸载会清 `/sdcard/Android/data/com.ea.game.fifa14_row`（两份 `fifa.db`、全部生涯存档和 `.bak_jersey`）和 `/sdcard/Android/obb/com.ea.game.fifa14_row`，务必先完整备份，安装后再恢复，并修正文件 owner/SELinux 以及 `data/data/com.ea.game.fifa14_row/lib` 指向新安装路径的符号链接。

这台 Mi Pad 4 的实际迁移（UID 10245→10249）与全部 md5 见 [docs/fifa14_apk_plus_20261225.md](../docs/fifa14_apk_plus_20261225.md)。备份 tar 留在设备 `/data/local/tmp/fifa14_pre_plus_20261225.tar`，本地副本在 `work/fifa14_apk_patch/fifa14_pre_plus_20261225.tar`。

## 重新构建

`src/java` 里的 8 个 Java 文件是旧 `jersey-app` 的 7 个依赖类（不改）加新的非悬浮 `JerseyActivity.java`。`build_apk.py` 从 `base/fifa14_base.apk` 完整重建：apktool 解码 → 修改 manifest → javac+d8 → apktool 打包 → 加入 `classes2.dex` → zipalign → apksigner。

```bash
cd fifa14-apk-plus
APKTOOL_JAR=/path/to/apktool_2.11.1.jar \
ANDROID_HOME=/path/to/android-sdk \
FIFA14_PLUS_KEYSTORE=/path/to/release.keystore \
FIFA14_PLUS_KS_PASS=file:/path/to/password.txt \
FIFA14_PLUS_KEY_ALIAS=jersey \
python3 build_apk.py --out apk/fifa14-plus-v0.1.apk
```

脚本已在 macOS + JDK 21 + build-tools 35.0.0 + platform android-35 上跑通；生成的 APK 内容和已上机测试的成品逐文件相同（仅 zip 时间戳/签名块导致 SHA 不同：重建那次是 `b7c287ac…`）。

完整实测记录见 [docs/fifa14_apk_plus_20261225.md](../docs/fifa14_apk_plus_20261225.md)。

## 验证摘要

- `apksigner verify`：v1/v2/v3 全过；1 个 signer，`CN=FIFA14 Jersey`。
- 平板 Android 10（`89e96829`）：重签安装后游戏仍能到主菜单并读取原生涯；先出现已知的 EA 在线 `false/false` 弹窗（旧笔记已记录），BACK 关闭即可。
- 平板内嵌 UI：23 人米兰名单读取正常；#1 Marco Amelia → #2 实际写入，自动交换成 #1 De Sciglio / #2 Marco Amelia；存档 md5 `07dd4e84…` → `b8470c4b…`；日志 `write: direct verified OK in 423ms`、`apply done ... ok=true`。
- 回 FIFA14 读取选项 → 继续职业生涯 → 阵型设置 → 球队管理：**De Sciglio 球衣显示为 1**（截图 `screenshots/ingame_desciglio_1.png`）。
- 点「恢复备份」：存档 md5 回到 `07dd4e84…`；主库 `597f52d0…` / New DB `7a145b18…` 与改前一致；游戏 force-stop 后复查仍一致。
- 最终 APK 重新走过一次同样的交换/恢复，功能正常，并修掉了首次切入时搜索框自动占焦点导致键盘弹出的体验问题。

## 本次没有并入 / 未做

- 改能力、潜力、25 项细分属性编辑器不在这个 APK（仍在旧 `jersey-app`）。
- 没有在 EA 的界面里加按钮（EA 菜单是 Apt 私有脚本）；入口是同一个 APK 里新增的 Activity/桌面入口。
- 没有修改 `libFIFA14.so` 的自动选号逻辑，所以游戏后续转会仍可能先按旧算法抢号，需要再进「FIFA14 改号」点一次或应用号码规则。
- 只在这台 Android 10 Mi Pad 4 与同包名原版 1.3.6 上完整验证；Android 14 上安装 targetSdk 18 会触发旧版应用提示（本次只用 target 23/test 副本做过无 native 的 Activity 烟雾测试）。

## 测试时对平板做的设备侧改动

- 原来独立的 `com.zcode.jersey` 已 `disable-user`；Magisk 自启模块加了 `disable` 文件，避免再拉起旧悬浮按钮。想回去：移除 disable 文件并 `pm enable com.zcode.jersey`。
- 存档 uid 从 10245 变成 10249；旧 `.bak_jersey` 保留为 `SAVECAREER.24.12.2026.21.13.51.bak_jersey.pre_plus_20261225`（md5 `988bd994…`），当前 `.bak_jersey` 是当前存档的备份（md5 `07dd4e84…`）。
- Magisk 给新 UID 10249 设为 `policy=2`（允许 root）；旧独立 App 的 uid 10246 的授权记录还在。
- 未提交：任何 .so；未改 OBB；两份 fifa.db 原样。
