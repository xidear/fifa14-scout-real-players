# FIFA14 原版球探全真实球员池 + 生涯改号工具

**语言：** 中文 · [English](README.en.md) · [Español](README.es.md) · [日本語](README.ja.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [العربية](README.ar.md)

**2026-12-26 新增：** [FIFA14 Plus v0.20：自研 WebView 已删；原生号码编辑器按 FIFA14 真正「显示」表单结构，保留空号由 1–99 号码格点选；训练增强仍是原生银白/深蓝面板；只在原版设置、球队管理与训练页原位增强](fifa14-apk-plus/README.md)。成品：`fifa14-apk-plus/apk/fifa14-plus-v0.20.apk`。签名变了，安装前先读 README。

两个互相独立的部分：

1. **球探真实球员池**：把原版 FIFA14 数据库里 `400000–416281` 的 16,282 个假球员全部替换成真实职业球员（2014–2026 大赛名单 + FIFA15–FC26 评分），并给 1,826 名原版已有球员写入历史最高潜力。配套两个 `fifa.db`，覆盖即用；也附推送脚本。
2. **改号 App（2.6，已内置改能力编辑器）**：Android 外置悬浮工具。进入生涯模式后在屏幕上出现一个可隐藏、可整体移除的「改」按钮，选中球员、输入号码，直接修改生涯存档；号码被占用时自动交换。用于解决「新援抢走 2 号」这类引擎选号问题。2.1 起球员姓名实时读取平板的 `fifa.db`，不再使用内置索引；2.2 改能力/潜力编辑器默认显示当前生涯球队名单，并可搜索全存档；2.3 名单行显示分项能力，编辑页按 FIFA14 分组分列并给出位置建议，数字键盘可用「收起键盘」按钮收掉；2.4 修易用性：加大触控目标、未保存确认、还原、常驻保存状态、搜索清空；2.5 起不强制 root：有存储权限就能改号、改能力，root 只用于「强退游戏」和回退（无 root 改号已真机实测）。 2.6 新增「号码保护规则」：主界面可按「队号|保留空号|号码=球员ID」配置（例 47|3,6|2=206058：3、6 留空，2 号锁定 De Sciglio）；同版本还附死敌转会解禁补丁，详见 2.6 专题文档。

> 已在已 root（Magisk）的小米平板 4、Android 10、原版 FIFA14（包名 `com.ea.game.fifa14_row`）上实测。其他设备/包名请自行改脚本里的路径。

> 2.1 姓名修复：[docs/jersey_live_index_fix_20261224.md](docs/jersey_live_index_fix_20261224.md)；2.2 改能力球队列表：[docs/attr_team_list_20261224.md](docs/attr_team_list_20261224.md)；2.3 分项能力 / 网格 / 位置建议 / 键盘收起：[docs/attr_editor_2_3_20261225.md](docs/attr_editor_2_3_20261225.md)；2.4 易用性（Android CLI 实测）：[docs/attr_editor_2_4_20261225.md](docs/attr_editor_2_4_20261225.md)；2.5 非 root 改号研究：[docs/nonroot_jersey_20261225.md](docs/nonroot_jersey_20261225.md) · [2.6 号码保护 / 死敌转会研究](docs/jersey_rules_20261225.md)。
>
> 跨模块工作经验（含未验证事项与验收命令）：[docs/work_experience.md](docs/work_experience.md)。

---

## 一、球探真实球员池

### 文件

| 文件 | 放到平板的哪里 |
|---|---|
| `scout/main_fifa.db` | `Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db` |
| `scout/newdb_fifa.db` | `Android/data/com.ea.game.fifa14_row/data/cmn/New DB/fifa.db` |

实际完整路径（`/sdcard` 即 `/data/media/0`）：

```
/sdcard/Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db
/sdcard/Android/data/com.ea.game.fifa14_row/data/cmn/New DB/fifa.db
```

md5：

```
dfa2df76162b8fa0221b0bc727e758e8  main_fifa.db   (4,141,385 B)
11e2438f72f1c5966f26dc4033a29a6f  newdb_fifa.db  (4,742,345 B)
```

> 2026-11-29 全量修复：候选池按 sofifa/生日/姓名去重；donor 按真实位置 + 身份（生日+姓名）
> 严格筛选；donor 潜力 ≤ 球员潜力；当前能力目标改为历史最高 Overall；4-9 岁球员生日夹到
> 9.5 岁；超长姓名缩短。审计与修复细节见 [`docs/scout_donor_fix_20261129.md`](docs/scout_donor_fix_20261129.md)。
> 本次重建后 pid → 球员映射与旧库不同，**必须新建生涯**。

### 一键推送（推荐）

需要电脑有 `adb`、平板已 root、并已安装原版 FIFA14。

```bash
python tools/push_db.py --adb "C:\path\to\adb.exe"
```

脚本会：停掉 FIFA14 → 把两个库推到 `/data/local/tmp` → 备份平板上原有的两个 `fifa.db`（带时间戳）→ 覆盖 → 按原文件的 uid/gid 与 664 权限修正 → 输出 md5 供核对。

macOS/Linux 也可以直接用 `tools/push_db.sh`。不想用脚本就手动覆盖（注意保持原文件的属主/权限）。

### 注意

- **旧生涯存档与这套库不兼容，必须新建生涯**（pid 与旧档不一致）。2026-11-29 重建后 pid → 球员映射变化，旧档只能用于查问题。
- 数据库只包含姓名/生日/国籍/位置/能力/潜力等球员数据，不含任何 OBB/贴图资源。
- `scout/assignment.csv` 是完整 16,282 条名单（pid、板块、姓名、生日、国籍、2026 位置、潜力、donor）。
- `scout/scout_guide.md|csv` 是「按赛季 × 板块」的球探可搜清单（考虑 16 岁出场限制）。
- `scout/FIFA14_球探球员_按年份板块.xlsx` 是旧版分年份/分板块总表；最终数据以 `scout_guide.csv` 和 `scout/assignment.csv` 为准。
- `scout/ballon_verification.csv` 是 140 名金球奖级球员的逐人核对结果。
- 构建脚本在 `scout/scripts/`（需要本地数据集，路径需自行修改），构建细节见 `scout/SCOUT_BUILD.md`、`docs/scout_full_notes.md` 与 `docs/scout_donor_fix_20261129.md`。

### 已知问题（2026-11-29）

- **赛季末闪退未修**：修复库仍然在赛季切换时 SIGSEGV（`libFIFA14.so` allocator 堆损坏），
  与 donor 数据无关；当前平板用 v4 OBB（`MAX_PER_TEAM_BUYS/SALES` 12→3）新建生涯测试。
- **最终库 pid → 球员映射与旧库不同**，旧生涯不能继续，必须新建生涯。
- 完整证据、存档 overall 表、v4 与回滚命令见
  [`docs/FIFA14_球探池与闪退修复_20261129.md`](docs/FIFA14_球探池与闪退修复_20261129.md)。

---

## 二、改号 App

见 [`jersey-app/README.md`](jersey-app/README.md)。APK 在 `jersey-app/apk/jersey-app.apk`。

简要流程：

1. 安装 APK，授予存储权限、允许「显示在其他应用上层」。有 root 也可以在 Magisk 里给 root（可选；2.5 起没有 root 也能改号 / 改能力，只差不能强退游戏）。
2. 打开 App → 「开启改号面板」→ 回到 FIFA14 生涯模式。
3. 屏幕左下角出现「改」按钮；点开 → 显示当前球队名单（按号码排序，含原号码）。
4. 点某球员后面的「改」→ 输入新号码 → 确定。号码被占用会自动与对方交换。
5. 点「收起」面板消失，只剩小按钮；长按小按钮可「移除按钮」或「退出面板」。
6. 改完回到游戏的「读取选项」界面，重新进入生涯即可看到新号码。没有 root 时 App 不能自动强退游戏，会提示你回「读取选项」重新载入生涯；实测见 [docs/nonroot_jersey_20261225.md](docs/nonroot_jersey_20261225.md)。

存档写入前会自动留一份 `<存档>.bak_jersey`，长按按钮里有「恢复改号前的备份」。

![改号面板](docs/screenshot-panel.png)

![悬浮按钮](docs/screenshot-button.png)

### 改能力 / 潜力编辑器（2.4）

主界面点「打开改能力 / 潜力编辑器」→ 默认显示当前生涯球队名单。每行显示位置、潜力和该位置的 5 个分项能力（GK：扑救、门将反应、门将站位、手型、反应；其他位置：冲刺速度、加速度 + 位置建议的其余 3 项）。点球员进入编辑：

- 26 项按 FIFA14 式 8 组（速度 / 射门 / 传球 / 盘带 / 防守 / 身体 / 精神 / 门将）排成多列网格；Mi Pad 4 横屏是 4 列，基本一屏看全，潜力单独放顶部控件行。
- 顶部按位置给出建议：「位置建议（RB 右后卫）· 优先修改：冲刺速度、加速度、传中、体能、抢断、盯人」，建议项标 ★ 和橙色；改「位置」下拉后建议立即更新。
- 底部常驻「收起键盘」与「保存到两个数据库」；数字键盘可用 App 的「收起键盘」或输入法 ✓ 收起。
- 保存前关闭 FIFA14；先备份 `.bak_attr`，写入后回读校验，主库与 New DB 同时改。
- 2.4：输入框加高到 44dp，点字段名也能聚焦并弹键盘；有改动时按返回先弹确认；底部常驻 `已改动 N 项 · 尚未保存` / `已保存并校验…`；目标值旁有「还原」、搜索旁有「清空」；改动后的数字变蓝，建议项仍是橙色 ★。

截图：[名单 2.3](docs/attr_editor_2_3_roster.png) · [GK](docs/attr_editor_2_3_gk.png) · [RB](docs/attr_editor_2_3_rb.png) · [键盘](docs/attr_editor_2_3_keyboard.png)；2.4：[名单](docs/attr_editor_2_4_roster.png) · [编辑页](docs/attr_editor_2_4_editor.png) · [未保存确认](docs/attr_editor_2_4_dirty_dialog.png) · [已保存](docs/attr_editor_2_4_saved.png)。细节见 [docs/attr_editor_2_3_20261225.md](docs/attr_editor_2_3_20261225.md)、[docs/attr_editor_2_4_20261225.md](docs/attr_editor_2_4_20261225.md)。

### 可选：进游戏自动出现按钮（Magisk 模块）

安装 `magisk-module/` 后，每次启动 FIFA14 会自动显示「改」按钮，不必先打开本 App。详见 [`magisk-module/README.md`](magisk-module/README.md)，也说明了为什么没有直接改 APK 本体。

---

## 三、目录

```
scout/        球员池数据库、完整名单、球探清单、核对表、构建脚本
jersey-app/   改号 App 源码、构建脚本、已签名 APK
magisk-module/ Magisk 模块：启动 FIFA14 时自动显示改号按钮
tools/        push_db（推送数据库）、verify_md5、patch_career_cpu（可选）、verify_live_index（守卫）
docs/         存档格式说明、球衣号码逆向研究、球探池构建经验、**工作经验总结（work_experience.md）**
```

## 四、免责声明

仅供个人离线单机使用。请自行拥有正版游戏；修改游戏文件与存档有风险，请先备份。数据库文件是原版游戏数据的修改版，版权归原权利人所有，本仓库仅用于技术交流与个人使用。
