# 工作经验总结：FIFA14 球探球员池与生涯改号工具

> 更新时间：2026-12-25。范围：球探真实球员池、生涯存档改号 / 改能力 App（2.0 → 2.5）、Magisk 自动悬浮模块。
> 本文是跨模块的经验提炼。具体字节、日志和截图证据在各专题文档里；事实冲突时以代码和设备实测为准。
> 多语言入口见 [README 语言切换](#语言切换)；各语言的完整说明见仓库根目录的 `README.<语言>.md`。

## Abstract (English)

Engineering lessons distilled from building the FIFA 14 real-player scout pool and the on-device career editor (jersey numbers, attributes and potential). The recurring themes are: verify in the game, not only on disk; read live device data instead of shipping stale snapshots; validate donor identity by birthday, name and real position; recompute the save CRC and preserve ownership on every write; guard every regression with an executable check; and report verified, unverified and unfinished work separately. The Chinese body below is the authoritative, detailed record; the multilingual READMEs summarize the deliverables and usage for users.

## 1. 我们做了什么：现状一页纸

| 模块 | 当前产物 | 已验证 | 未验证 / 限制 |
|---|---|---|---|
| 球探真实球员池（2026-11-29 最终库，仓库内） | `scout/main_fifa.db` MD5 `dfa2df76162b8fa0221b0bc727e758e8`；`scout/newdb_fifa.db` MD5 `11e2438f72f1c5966f26dc4033a29a6f` | 16,282 个假球员槽位全部替换；2026-11-29 全量审计后 donor 位置 / 评分 / 潜力规则修复完成 | 赛季末闪退未修（`libFIFA14.so` allocator 堆损坏，与 donor 数据无关）；旧生涯存档不兼容 |
| 改号 / 改能力 App 2.5：无 root 改号（2026-12-25） | `jersey-app/apk/jersey-app.apk`（versionCode 7），SHA-256 `8ead2ea4cd20fc724cd1248477b56c0d5a78a7206e0bdcd105550fbed1dc48c4` | Mi Pad 4 / Android 10：Magisk policy=1 撤掉本 App 的 root 后，只按存储权限直读/直写 SAVECAREER；De Sciglio #2→#99，进 FIFA14 阵型设置→球队管理看到 99；免 root 改能力也验；恢复 root 后强退流程 `KILLED` | 只在 Android 10 / targetSdk 28 验；真正无 Magisk 的机器未测（用 policy=1 模拟）；无 root 不能强退，要回游戏读取选项重新载入 |
| 改号 / 改能力 App 2.4（2026-12-25） | `jersey-app/apk/jersey-app.apk`（versionCode 6），SHA-256 `8e62327cbce60a8347c28c15d42c9a163e17fc1fd86945bc829ea30dea2f8e13` | Mi Pad 4 / Android 10：2.4 用 Android CLI 实际点击走完 改值 → 还原 → 未保存确认 → 搜索/清空 → 位置建议 → 键盘 → 保存/恢复；2.3 的 4 列分组/分项/键盘已测 | 未进 FIFA14 游戏内看综合显示；窄屏列数未实测 |
| 改号核心链路（2.0 之前） | `SaveBackend`、`PanelService`、`AttrBackend` 等 | 改号在游戏内生效并经重启复测；号码交换、CRC 重算、备份、回读比对 | 只实测原版 `com.ea.game.fifa14_row` 和原版存档 |
| Magisk 自动悬浮模块（可选） | `magisk-module/` | 启动 FIFA14 时自动拉起改号悬浮按钮；不直接改 APK 本体 | 依赖已装 App + Magisk root；本轮未重新实测；其他包名要改 `service.sh` 的 `PKG` |
| 2026-12-19 后续三问题修复（球探模板、转会分配、真实潜力 / 成长） | 交付文件在当时的 `work/career_fix_final_20261219/`（被 `.gitignore` 忽略，不在本仓库） | 数据库层 0 错误；主库 `b3115295662bae0b7616ac103bfafe11`、New DB `abd4d8c1401f8f7b093c66d3ca2e279a`；模拟器推送后 MD5 一致 | 新开生涯后的游戏内表现未实测（当时平板离线，x86 模拟器 ARM 转译 GL 线程崩溃） |

> 注意：仓库 `scout/` 里的两个库仍是 2026-11-29 的最终库；12-19 的后续产物与文档结论属于另一条工作线，部署前先确认设备上到底是哪一版。

## 2. 可复用的经验

### 2.1 证据链：文件层 → 程序层 → 游戏内

- **文件层回读通过 ≠ 游戏内修好。** 历史事故：第一次改号字节 diff 与 CRC 都正确，但没进游戏看，实际被拒档；位置字段 bit179/189 写入后回读无误，直到用户实测「Raya 是中场」才发现游戏根本不读这个字段。
- **用户亲眼看到的游戏内容优先于任何文件推断。** 「数据库里搜不到」只能说明来源不是数据库，不能说明游戏里不存在——pid 213666 就是生涯存档生成的球员（Ruben Loftus-Cheek）。
- **旧崩溃日志只能说明以前崩过**，不能证明当前修复有效；必须同一存档、同一 OBB 复现并抓新 tombstone。
- **严格区分三种状态**：已做并验证 / 已做未验证 / 未做。静态反编译推算不等于运行时生效；x86 Android 11 模拟器能装 FIFA14 但进不了 UI，就不能写「赛季/转会已验证」。
- **验证顺序**：文件层（字节 diff、CRC、属主、权限）→ 程序层（App 日志、游戏内显示）→ 用户确认；证据（截图、日志、md5）随文档入库。

### 2.2 数据来源：读现场，不读过期快照

- **内置索引 = 定时炸弹。** 2.1 的姓名错乱根因：APK 里打包的 `assets/fifa.db` 是旧快照，平板后来重排过 400000–416281 的球员槽位；32,564 个 pid 里 12,139 个显示名对不上，`Timothy Castagne` 被显示成 `Aleksandr Golovin`。
- **修复方式是删掉数据源，而不是再更新一次快照**：`PlayerIndex` 每次启动 / 刷新实时读取设备上的主库与 New DB；`build_apk.py` 发现 `src/assets` 重新出现内容就直接失败，防止旧路复发。
- **区分「库里没有」和「名字错了」**：库里有 `players` 只有 32,564 + 1 人；存档生成球员不在其中。`SaveNames.java` 不写死表偏移，扫描 72 字节球员表、抽样指针验证动态找姓名池基址，再从指针解析姓名；DB 里没有的 pid 才走存档姓名。
- **口径要对齐**：数据库存的是潜力和属性块；游戏显示的「当前综合」是运行时算的，存档里另有一张 20 字节表记录它。球探搜到的人能力与球探星级不匹配，根因是 donor 选错，不是「数据库里有单一能力值」。
- **参数是否生效要看代码是否认键**：OBB `[CAREER]` 的键若在 `libFIFA14.so` 里没有引用，改了就是空转；校验用整段逐键对比（键序 + 差异字节），不要只看 md5 猜。

### 2.3 数据完整性：donor 必须验明正身

- donor 身份同时校验 **真实位置 + 生日 + 姓名**；只按评分选会挑到同姓不同人、错位置、低评分模板。2026-11-29 审计：旧库 5,152/16,282 人 donor 位置错配、1,733 人 donor 评分高于球员潜力、52 个假 donor。
- 候选池按 sofifa ID / 生日 / 姓名去重；注意同名不同拼写、跨板块国籍不同、短名与昵称字段。140 名金球奖级球员逐人核对。
- 规则细节：donor 潜力 ≤ 球员潜力；当前能力目标取历史最高 Overall；4–9 岁球员生日夹到 9.5 岁（原版假人池最小 9.5 岁）；超长姓名缩短。
- **先确认领域规则再判 bug**：13–14 赛季搜不到姆巴佩不是 bug——他当时 14 岁，球探只搜 16 岁以上。
- **重建 pid → 球员映射后必须新建生涯**，旧档记录的是旧 pid / 潜力 / 名单；每次数据重建都要在 README 顶部用醒目标注告诉用户。
- **旧校验脚本漏查位置**（`validate_real_pool.py` 只查姓名 / 生日 / 潜力 / 国籍），所以修复必须同时补可执行守卫，而不是只改数据；检查要能指出文件与行号，并给出改法。

### 2.4 存档写入：字节、CRC、属主、时机

- roster 记录 16 字节：`team id / player id / flags / alt`，球衣号在 flags 低字节：`jersey = ((flags & 0xFF) >> 1) + 1`。改一个号码只动 1 个字节。
- 存档最后 4 字节是 `[0, len-4)` 的 CRC-32（poly `0x04C11DB7`、非反射、init/xorout `0xFFFFFFFF`）。不重算 → 游戏提示「无游戏存档可用」。
- 写回时继承原文件属主（`media_rw:u0_aXXXXX`）与权限 `660`；先写临时文件，再回读逐字节比对，不一致就报错，绝不假成功。
- 首次写入前自动备份：改号 `<存档>.bak_jersey`，改库 `.bak_attr`；长按悬浮按钮可恢复改号前备份。
- **写入时机**：游戏在生涯内退出时会重写存档覆盖改动，改号要在「读取选项」界面或完全退出后操作，改完重新读档；改属性数据库前必须完全关闭 FIFA14，保存后冷启动。
- **拉存档不要用 `exec-out cat`**：Git Bash 下 cwd 会重置导致重定向文件被截断（实测只拿到 94 字节）；先设备内 `cp` 到 `/data/local/tmp/`，再 `MSYS_NO_PATHCONV=1 adb pull`。
- **不写死偏移**：存档版本很多，球队块、72 字节球员表、姓名池基址都用扫描 + 抽样验证动态发现。

### 2.5 App 工程与发布

- 悬浮窗：targetSdk 声明影响画布行为；targetSdk 28 之后 `am startservice` 拉起服务的方式改变；拖动边界用 `getLocationOnScreen`，不要用可能停留在旧方向的 `getDisplayMetrics()`。
- 2.2 的交互决策：改能力编辑器**默认直接给当前生涯球队名单**（号码、位置、潜力），搜索框做全存档模糊搜索，清空回到当前球队；从编辑页返回保留搜索词；右上角刷新重读 DB 与存档。
- 对不能编辑的对象要**明确拒绝并解释**：生涯生成球员（不在 `fifa.db`，如 pid 213666）标记「生涯生成球员」，点击提示 `该球员是生涯生成球员，不在 fifa.db 中，无法改能力/潜力`，不进入编辑页——而不是打开一个空白或报错的编辑页。
- 姓名显示统一为「名 + 姓」，昵称/短名只作后备；`AttrBackend` 读取带 512 字节长度上限；悬浮面板对连续重复的姓去重（`Lucas Piazon Piazon` → `Lucas Piazon`）。
- **签名密钥是长期资产**：2.1 时旧 keystore 丢失，只能换新证书；旧版无法覆盖安装，升级必须先备份 `jersey.xml`（球队 id、悬浮按钮位置）→ 卸载旧版 → 安装新版并重新授权 root。新 keystore 固定放在 `~/.config/fifa14-jersey/`，口令同目录，**绝不入库**；以后所有版本只用这一把钥匙签名。
- 2.3：编辑页按屏幕宽度排 1–4 列（`screenWidthDp` ≥900 → 4 列），26 个字段按 FIFA14 式 8 组展示；名单每一行要显示该位置关心的 5 个分项能力。分组必须覆盖全部 `ATTRIBUTES`——第一版漏了 `heading`（头球），补上一组后加守卫逐 key 核对。
- 2.3：数字输入法（LatinIME）没有收起键 → App 自己提供底部常驻「收起键盘」，并把输入框设 `IME_ACTION_DONE` + `onEditorAction`、`adjustResize`。**别给 ScrollView 加「滚动就 hideKeyboard」**：窗口因 adjustResize 缩放时滚动监听触发，键盘刚弹出就被收掉。
- 2.3：按位置给建议（12 个位置各自的优先能力），建议项用 ★ + 橙色；改「位置」下拉即时更新建议，不保存就不改库。
- **2.4 的易用性教训（用 Android CLI 实际点才发现的）**：数字输入框 29dp 高不好点（提到 44dp，点字段名也能聚焦）；返回会无声丢掉修改（弹确认 + 底部常驻 `已改动 N 项 · 尚未保存` / `已保存并校验…`）；改错无法回退（加「还原」）；搜索不能一键清空（加「清空」）；搜索/从编辑返回会丢滚动位置（保留）；名单没有可点提示（加 `编辑 ›`）；位置只显示英文代码且下拉文字截断（改中英标签并加宽）。
- 用 `android layout` 读控件树当场抓到 2.4 第一版 `controlsB` 漏 `addView`（目标值/补值/还原整行消失），控件树对照比只看截图更早发现。
- **2.5 非 root 改号（2026-12-25，限时 4 小时）**：`SaveBackend` 全走 `su`（`ls -t` / `cp` / `stat` / `chown` / `chmod` / `mv`），`MainActivity.go()` 还用 `!hasRoot` 直接拦；这两处是隐性 root 硬编码。改为 **普通文件 API 优先、root 回退**（`PUBLIC_DIR`、`newestIn`、`readDirectFile`、`writeDirect` 临时文件+`fsync`+`rename`+逐字节回读），并在主界面开面板前申请存储权限。用 Magisk `policies` 对 uid 10246 设 `policy=1` 真撤根（改完恢复 2）建证：Android 10 能免 root 改号，FIFA14 内看到 #99。先建 git 备份分支/tag 再动手（`backup/root-jersey-2.4-dfcdc2f`、`archive-pre-nonroot-20261225`），失败可回 2.4。**没有 root 时不能 `am force-stop` 别人**，改为提示回游戏「读取选项」重新读档。
- 版本纪律：当前 `versionName 2.6 / versionCode 8`；仓库 APK 与平板安装包 SHA-256 一致（`8cf7cbdf…1759a47`）才算交付（2.5 是 7 / `8ead2ea4…1dc48c4`；2.4 是 6 / `8e62327c…`）。带资产检查的构建脚本比口头约定可靠。

### 2.6 号码保护与死敌转会（2026-12-25）

- **REA 可用要同时满足活动 profile、Ghidra 工具链**：本轮实际使用的 DSH profile 是 `desktop`（不是 `web`）。Ghidra 12.1.4 官方 zip 缺 macOS arm64 的 `os/mac_arm_64/decompile`，要从 decompile cpp 自编译并用 brew binutils 的 bfd.h；在活动 profile 的 `cordis.patch.yml` 的 `magpie-mcp-rea.config.env` 设 `GHIDRA_INSTALL_DIR`，重开插件后 `rea capabilities` 才显示 ghidra available。Ghidra 首次分析一次约 4.5 分钟，别按 DSH 工具默认 60 秒超时判断失败；本轮改了 JSON-RPC 会话脚本批量取证。
- **2 号不是特例，它是 `_overall` 升序的重复号码修复**：`FUN_009b9c48` 调 `FUN_009be1dc` 按 `_overall` 排序（方向 1；`FUN_009be51c` 的比较分支确认小值在前），再从前到后查同号计数；count>1 时用 `(n+1)%100` 找第一个空号并 UPDATE，count==1 的人保留原号。故能力低者在排前面先被挪，较高的新援“赢了”2 号。三个调用点（`0x494164` / `0x4974b4` / `0x522258`）覆盖签约、球探/租借、合同相关流程。
- **App 侧可配置解法**：2.6 的 `NumberRules` 用每行 `队号|保留空号|号码=球员ID`（例 `47|3,6|2=206058`）在存档层强制：先把占用保留号的人移到 2–99 的最小可用空号，再把锁定号还给 pid；走同一个 `SaveBackend.write` CRC + 回读。**它不是 .so hook**；转会/球探签约后要在主界面的「号码保护规则」再点一次「保存并应用」。真机两轮：第一轮 #6 Chiricheș→#4，#3/#6空，#2仍De Sciglio；再人工造 Balotelli #2 重复，应用后 De Sciglio 仍#2、Balotelli→#7。
- **死敌限制的真实数据与补丁**：`FUN_0051e430` 双向查 `historicrivalries`（main 表 70，New DB 103；67 行×24 字节）；任一方向命中 → 返回 0xb 且评分 −100，只有双向都不命中才走正常评分。`tools/unblock_rival_transfers.py` 把每行 `clubid1, clubid2` 改为 900000+i 幽灵 ID（保留 67 行与统计指针），并有 `.bak_rival`/`--restore`。真机只验证补丁后的 DB 能进生涯和购买球员入口（2013-09-14 已过转会期，未完成签约）。另两个引用者只读比赛历史/写赛后统计，补丁会让 rivary 历史评论失效。
- 详细地址、伪代码、截图与 md5：[docs/jersey_rules_20261225.md](jersey_rules_20261225.md)。

### 2.7 交付与协作

- **把结论落进仓库，而不是留在对话里。** 每次修复都新增 / 更新专题文档与索引；本文把分散的经验串成可复用的清单。
- **文档指代不清就立刻修正**：旧全流程经验顶部挂「已被 2026-11-29 记录取代」的更新说明，`docs/README.md` 分「当前有效」与「历史文档」；文档与代码不一致时以代码和设备实测为准，并在当轮改文档。
- **不确定就写不确定**：Python 解析存档生成球员 11,542 条、Java 日志 11,541 条，差 1 条的原因未深究——两个实现都能正确解析 pid 213666，因此如实记录差异，不影响结论。
- **共享设备和线上数据的操作先问**：推送 1.4 GB OBB 前确认用户同意、设备内留备份、替换期间不能有进程映射；生产默认只读。
- **Git 边界**：`work/`（设备取证、存档、旧 APK）、`jersey-app/out/`、`*.keystore` 都被忽略；提交的是代码、文档、已签名 APK 和可执行守卫。提交前跑守卫并检查退出码。
- **多语言交付**：本轮起用户说明提供 7 种语言（中、英、西、日、葡、俄、阿），中文为权威版本；专题深度文档保留中文，各语言 README 在顶部链接回中文原文。

## 3. 可复现的验收

静态守卫（不需要设备取证，任何机器可跑）：

```bash
python3 tools/verify_live_index.py
# OK: live index guards passed
```

加上设备取证数据后的完整守卫（`work/` 来自设备拉取，被 git 忽略）：

```bash
python3 tools/verify_live_index.py \
  --main work/device_20261224/main/fifa.db \
  --newdb work/device_20261224/newdb/fifa.db \
  --save work/device_20261224/saves/SAVECAREER.24.12.2026.21.13.51 \
  --apk jersey-app/apk/jersey-app.apk
```

2026-12-25 文档更新时复跑结果（退出码 0）：

```text
main players=32564 teams=631; newdb players=32565
save names=11542 pid213666='Ruben Loftus-Cheek'
OK: live index guards passed
```

并核对 `shasum -a 256 jersey-app/apk/jersey-app.apk` = `8e62327cbce60a8347c28c15d42c9a163e17fc1fd86945bc829ea30dea2f8e13`，与 `docs/attr_editor_2_4_20261225.md` 的平板安装包记录一致（2.3 的旧 hash `65542da5…e77b1` / 2.2 的 `9a16b6dc…a189d` 分别见对应文档）。

2.3 的真机保存验证（Mi Pad 4）：De Sciglio（pid 206058）目标 80 → 保存到两库，扑救 10→80、抢断 79→80、传中 78→80、潜力 78→80，冲刺速度 85 不变；随后用 App 生成的 `.bak_attr` 恢复原库并核对 md5（main `103e0781…` / newdb `731fe23f…`），删掉两份 `.bak_attr`。

球探库 MD5：`md5 scout/main_fifa.db scout/newdb_fifa.db` 应与 `scout/md5.txt` 一致（见第 1 节）。

## 4. 仍待解决 / 未验证（不要当成已解决）

- 赛季末闪退**未修**：当前最大嫌疑是 `libFIFA14.so` allocator 堆损坏，与 donor 数据无关；平板用 v4 OBB（`MAX_PER_TEAM_BUYS/SALES` 12→3）做手动赛季测试，结论未回填。
- 改号 App 2.1 / 2.2 只验证了读取链路：安装、实时姓名、当前球队列表、搜索、编辑页打开、返回保留搜索词、生成球员提示。**2.3 已在真机验证属性保存**（见第 3 节）；但保存后只核对了数据库，**没有进 FIFA14 游戏内看新的综合显示**。
- 2.0 属性写入仅在 Android 14 模拟器验证（Maignan，25 项补到 80，潜力 86 保持，两份库一致）；修改后综合由游戏运行时计算，未在游戏内确认显示。
- 2026-12-19 后续三问题（球探模板、未搜到球员进入转会市场、已有球员真实潜力 / 成长）只在数据库层和模拟器部署层验证，未在新开生涯中观察；产物不在本仓库。
- 2.1 更换签名证书后不能覆盖安装旧版；升级需备份 `jersey.xml` 后卸载重装。
- 改号只实测 `com.ea.game.fifa14_row` 与原版存档；号码范围 1–99。

## 5. 下次动手前的检查清单

1. 先确认设备上实际的 DB / OBB / 存档 / APK 版本（md5 / sha256 / `dumpsys package`），别假设与仓库一致。
2. 修改前备份原文件；明确回滚路径；涉及 OBB 或不可逆操作先征得用户同意。
3. 改数据同时改唯一来源，并补一条会失败的用例 / 可执行守卫。
4. 写盘后做文件层回读，再在游戏内确认显示；做不到就写「未验证」。
5. 更新对应专题文档、README（含多语言入口）与 `docs/README.md` 索引，确认密钥与取证数据没有入库。
6. 跑守卫检查退出码，提交并推送；报告分清已验证 / 未验证 / 未做。

## 6. 相关文档

- [FIFA14 全流程经验（旧，顶部有取代说明）](FIFA14_全流程经验_20260125.md)
- [FIFA14 球探池与赛季末闪退（2026-11-29 权威记录）](FIFA14_球探池与闪退修复_20261129.md)
- [球探池 donor / 数据全量修复（2026-11-29）](scout_donor_fix_20261129.md)
- [生涯存档格式与安全写入](save_format.md)
- [2026-12-19 球探与生涯三问题修复](career_three_fixes_20261219.md)
- [改号 App 2.1：实时姓名与生涯生成球员名修复](jersey_live_index_fix_20261224.md)
- [改能力 / 潜力编辑器 2.2：当前球队名单 + 搜索](attr_team_list_20261224.md)
- [改能力 / 潜力编辑器 2.3：分项能力、按位置建议、宽屏网格、键盘收起](attr_editor_2_3_20261225.md)
- [改能力 / 潜力编辑器 2.4：易用性 + Android CLI 实测](attr_editor_2_4_20261225.md)
- [2.6 号码保护与死敌转会（REA/Ghidra + 真机）](jersey_rules_20261225.md)
- [改号 App 说明](../jersey-app/README.md) · [Magisk 自动悬浮模块](../magisk-module/README.md)
- 多语言说明： [中文](../README.md) · [English](../README.en.md) · [Español](../README.es.md) · [日本語](../README.ja.md) · [Português](../README.pt.md) · [Русский](../README.ru.md) · [العربية](../README.ar.md)

## 语言切换

[中文](../README.md) · [English](../README.en.md) · [Español](../README.es.md) · [日本語](../README.ja.md) · [Português](../README.pt.md) · [Русский](../README.ru.md) · [العربية](../README.ar.md)