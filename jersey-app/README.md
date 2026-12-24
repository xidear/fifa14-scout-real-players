# FIFA14 改号 App（生涯模式悬浮改号）

**语言：** 中文 · [English](../README.en.md) · [Español](../README.es.md) · [日本語](../README.ja.md) · [Português](../README.pt.md) · [Русский](../README.ru.md) · [العربية](../README.ar.md) — 各语言 README 的第二部分覆盖本 App 的完整说明；本文是详细中文版。跨模块经验见 [docs/work_experience.md](../docs/work_experience.md)。

在原版 FIFA14 生涯模式里给球员改球衣号。不修改游戏 APK、不改数据库，直接改生涯存档；号码被占用时与对方交换。

## 2.2 变更（2026-12-24）

- 改能力 / 潜力编辑器默认显示**当前生涯球队名单**：从最新 `SAVECAREER` 的球队块取当前队，按号码排序，每行带位置和潜力。
- 搜索框改为**跨全存档模糊搜索**，清空即回到当前球队；存档里搜不到时再回退到数据库搜索。
- 生涯生成球员（不在 `fifa.db` 里，如 pid 213666）会标记为「生涯生成球员」，点击会提示无法改能力/潜力。
- 返回键从编辑页回到列表并保留搜索词；右上角「刷新」重读数据库与当前存档。
- 版本号 2.2（versionCode 4）。

## 2.1 变更（2026-12-24）

- **删除随包 `assets/fifa.db`**：`PlayerIndex` 每次加载直接读平板当前的 `cmn/fifa.db` 与 `cmn/New DB/fifa.db`，不再用 App 内置的旧 pid→姓名索引。
- 新增 `SaveNames.java`：从存档里的 72 字节球员表和姓名池解析**生涯生成球员**（数据库里没有的 pid，例如 `213666 → Ruben Loftus-Cheek`）。
- `AttrBackend` 的姓名显示也统一为「名 + 姓」，不再拼上短名。
- 版本号 2.1（versionCode 3），改号与改能力在同一个 APK。

## 功能

- 屏幕上只有一个 46dp 的圆形「改」按钮，**可拖动到屏幕任意位置**，位置会记住；点开才是面板。
- 打开面板自动定位**当前生涯执教的球队**（读存档头里的球队 id），不用手动选。
- 面板显示当前球队名单：**按号码排序**，每行显示原号码与球员名（名字里连续重复的姓会自动去重，例如 `Lucas Piazon Piazon` → `Lucas Piazon`）。
- 点球员后面的「改」→ 输入 1–99 → 确定；被占用时自动交换两人号码。
- 改完列表自动刷新；「收起」只留小按钮，比赛中不挡画面。
- 长按小按钮：「移除按钮」（通知栏可恢复）/「恢复改号前的备份」/「退出面板」。
- 首次写入前自动把原存档备份为 `<存档>.bak_jersey`。
- 球队和球员都支持**模糊搜索**：球员搜索覆盖全存档并显示所属球队；球队搜索忽略词序（`AC Milan` / `Milan AC` / `milan` 都能命中）。
- 每次写入都会**回读文件逐字节比对**，不一致就报错，不会假成功。

## 环境

- 已 root（Magisk 授权本应用）。
- 允许「显示在其他应用上层」（App 首次进入会自己申请）。
- 游戏为原版 FIFA14，包名 `com.ea.game.fifa14_row`，存档在
  `/sdcard/Android/data/com.ea.game.fifa14_row/SAVECAREER.*`。
- 实测：小米平板 4（Android 10 / crDroid）、Magisk。

## 安装

```bash
python tools/install_app.py --adb adb
# 或手动：adb install -r jersey-app/apk/jersey-app.apk
```

安装后打开「FIFA14 改号」：
- 确认三行状态都是 `已授权 / 运行中 / 已开启`；
- 点「开启改号面板」。

## 使用

1. 先进入 FIFA14 的生涯「读取选项」界面（还没进生涯）。
2. 屏幕左下角出现「改」按钮，点开。
3. 默认球队是曼城（id 10）。点「球队」可按名称筛选切换，例如搜 `Manchester`。
4. 在列表里找到球员，点右侧「改」，输入新号码，确定。
   - 号码被别人占用：两人号码互换，提示「已与 XXX 交换 a↔b」。
5. 点「收起」，面板消失，只剩小按钮；长按小按钮可把按钮也移除。
6. 回到游戏，进入生涯，号码已更新。

> 如果改号时生涯已经载入，需要退出到「读取选项」再重新进入，游戏才会重新读存档。

## 原理（简要）

存档里的 roster 表是 16 字节一条：`team id / player id / flags / alt`，球衣号在 flags 低字节：

```
jersey = ((flags & 0xFF) >> 1) + 1
```

改一个号码只改 1 个字节。写回时 App 会继承原文件的属主（`media_rw:u0_aXXXXX` / `660`），并**重算整档尾部 CRC**——最后 4 字节是 `[0, len-4)` 的 CRC-32（poly `0x04C11DB7`、非反射、init/xorout `0xFFFFFFFF`）。不重算会让游戏提示「无游戏存档可用」。细节见 [`../docs/save_format.md`](../docs/save_format.md)。

## 源码结构

```
src/AndroidManifest.xml
src/java/com/zcode/jersey/
  MainActivity.java    启动页、状态、开启/移除
  PanelService.java    前台服务：悬浮按钮、面板、球队选择、号码弹窗
  SaveBackend.java     存档读写：发现球队块、改/换号码、属主保持、自动备份
  PlayerIndex.java     实时读取设备上的 cmn/fifa.db + New DB（pid→姓名、球队→名单）
  SaveNames.java       从 SAVECAREER 的 72 字节球员表解析生涯生成球员姓名
  AttrBackend.java     两个 fifa.db 的属性读写；改能力编辑器
  AttrEditorActivity.java 改能力界面：当前球队名单 + 全存档搜索
  RootUtil.java        su 封装
  RootBridge.java      PC 桥接回退（可选）
apk/jersey-app.apk     已签名可安装包（2.2）
```

## 重新编译

不需要 Gradle。安装 Android SDK（build-tools + platform android-35）与 JDK 17 后：

```bash
set ANDROID_HOME=C:\Users\you\AppData\Local\Android\Sdk
set KEYSTORE=C:\path\my.keystore
set KEY_ALIAS=mykey
set KEY_PASS=mypass
python jersey-app/build_apk.py
```

Windows 下也可以直接用 Git Bash。产物在 `jersey-app/out/jersey-app.apk`。

## 已知限制

- 只实测过 `com.ea.game.fifa14_row` 与原版存档；其他版本需改 `SaveBackend.DIR`。
- 球员名实时读设备上的两个 `fifa.db`；数据库里没有的生涯生成球员名从存档解析。若未来存档结构变化导致解析不到，才退回显示 `pid N`。
- 2.1 换了新的签名证书（旧 keystore 未找到）：旧版无法直接覆盖安装；先备份 `jersey.xml`（球队 id / 悬浮按钮位置），卸载旧版再安装 2.1。新 keystore 不入库。
- 号码范围 1–99。
- 存档写入在后台线程完成，界面会提示「重新读档后生效」。

## 免责

仅供个人离线使用。改存档前请自行备份；因使用本工具造成的存档损坏/丢失由使用者自行承担。

## 改能力编辑器（2.0 起并入，2.2 当前球队列表）

原改号功能保持不变。主界面「打开改能力 / 潜力编辑器」进入 `AttrEditorActivity`。2.1 起本编辑器已包含在 `jersey-app/apk/jersey-app.apk`，不再需要单独安装 `attr-app`。

2.2 默认显示当前生涯球队名单（号码、姓名、位置、潜力），可直接点人进入属性编辑；搜索框可模糊搜全存档，清空回到当前球队。读取当前球队名单需要 root 读取 `SAVECAREER`；没有 root 时仍可搜索数据库。

1. 搜索任意球员。
2. 编辑 26 项属性：加速度、侵略性、控球、传中、盘带、射门、任意球、头球、长传、远射、盯人、沉着、跑位、潜力、反应、短传、射门力量、冲刺速度、体能、力量、抢断、战术意识、扑救、门将站位、手型、门将反应。
3. 编辑位置：GK、RB、CB、LB、CDM、RM、CM、LM、LW、CAM、RW、ST。
4. 输入目标值，点「全部补到目标值」，把低值属性补到目标值。默认 80。综合由游戏按新属性计算。

保存前必须完全关闭 FIFA14。APK 先改内存中的两个数据库副本，再同时写回主库与 New DB。
首次保存前各备份为 `.bak_attr`。写入用临时文件加回读字节比对。

无 root 时用存储权限直写 `/storage/emulated/0/Android/data/com.ea.game.fifa14_row/data/cmn/`。
有 root 时可在保存前自动强退 FIFA14，帮助不大，但可选。Android 10 可用免 root 直写。

设备库 Maignan（pid 215698）原值：潜力 86、位置 GK、加速度 44、冲刺速度 43、力量 72、扑救 64。
在 Android 14 模拟器上选中 Maignan，点「全部补到目标值」默认 80 并保存。
拉回两个数据库核对：除潜力 86 外 25 项全为 80，主库与 New DB 一致，位置仍为 GK，两份备份与写入前 MD5 一致。

注意：综合栏由游戏运行时按属性计算。模拟器上没有 FIFA14，未看游戏内综合显示。
