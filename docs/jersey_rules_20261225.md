# 2.6 号码保护与死敌转会（2026-12-25）

> **v0.20 更新（2026-12-27）**：当前 FIFA14 Plus 界面已把下方的文本格式改成「保留空号」1–99 点选方格，用户不用再输入 `47|3,6`；文本仍是内部存储格式。见 `docs/fifa14_apk_plus_20261225.md` §25。

本轮目标：开启 Magpie 的 REA，弄清三件事——如何让特定球队的特定号码长期空缺、
为什么高能力新援会抢走原有 2 号、如何取消国米↔米兰 / 巴萨↔皇马 / 热刺↔阿森纳这类死敌的转会限制。
最后把前两项做成可配置、可在真机上验证的 App 规则，并给出死敌表的可回滚补丁。

## 结论一览

| 问题 | 结论 | 状态 |
|---|---|---|
| 3、6 号保持空缺 | FIFA14 没有“退役号码/保留空号”字段；由 2.6 App 的 `NumberRules` 在存档上强制：把占用保留号的球员移到最小可用空号 | App 配置 + 两轮真机验证通过 |
| 新援凭能力抢 2 号 | `FUN_009b9c48` 按 `_overall` **升序**遍历；同号时**排在前面（能力低）的球员先被改号**，能力高的人保留原号。不是 2 号特例 | 汇编/伪代码 + App 对照实验 |
| 2 号不再被替换 | 规则可写 `2=206058`（De Sciglio）。应用时把别的 2 号持有者移到空号，把 2 号还给 206058 | 真机验证：模拟 Balotelli 也被改成 2，应用后 De Sciglio 仍为 2，Balotelli → 7 |
| 死敌之间允许转会 | `FUN_0051e430` 双向查 `historicrivalries`；任一方向命中就 `return 0xb` 且出价评分 `-100`。把 67 行里的 clubid1/clubid2 改成幽灵 ID 即可全部不再命中 | 静态证据 + DB 补丁 + 游戏可载入；未完成一笔跨死敌签约 |

## 1. REA 环境（这次真的能用了）

- 安装 Hopper 时用 `rea setup --yes --install-hopper`；Hopper 在 `/Users/xidear/Applications/Hopper Disassembler.app`，
  `/Applications/Hopper Disassembler.app` 是 symlink。Hopper 的 AppleEvents 没有授权，最终**不使用 Hopper**。
- 采用 **Ghidra 12.1.4**：`/Users/xidear/.local/share/ghidra-12.1.4/ghidra_12.1.4_PUBLIC`。
  官方 12.1.4 zip 没有 macOS arm64 的 native decompiler；从 Ghidra 源码 `Features/Decompiler/src/decompile/cpp` 编译：
  `make ghidra_opt sleigh_opt ARCH_TYPE='-arch arm64' ADDITIONAL_FLAGS='-w -mmacosx-version-min=11.0'`
  （brew 的 binutils 提供 bfd.h），把 `decompile`、`sleigh` 放到 `Ghidra/Features/Decompiler/os/mac_arm_64/`。
- 当前活动 DSH profile 是 **desktop**（`/Users/xidear/.dsh/profiles/desktop`）。在它的 `cordis.patch.yml` 的
  `magpie-mcp-rea.config.env` 加了 `GHIDRA_INSTALL_DIR`，然后把 `include:magpie-mcp-rea` 关→开让子进程重载；
  **web** profile 的同名字段也加了。REA 子进程新环境变量已确认存在。
- `GHIDRA_INSTALL_DIR=... rea capabilities` 中 `analysis_provider_candidates → id: ghidra`，
  `availability.status: available`，native decompiler 指向 `os/mac_arm_64/decompile`（退出码 0）。
- DSH 的 REA 工具调用常超过 60 秒超时；本轮用自带 JSON-RPC 会话脚本 `work/fifa_research_20261225/rea_session.mjs`
  一次 `open_binary` 后批量调用。Ghidra 第一次分析约 4.5 分钟，之后同会话的调用很快；
  `batch_decompile` 只认函数入口，`analyze_function` 接受函数内部地址。

二进制：`work/fifa_research_20261225/libFIFA14.so`（APK `fifa14_base.apk` 里的 arm32 库），
SHA-256 `cd15bbe40f7309fb689518cf6a9a240666f3f1b59731a45621311abfe024abd7`，18,187,340 B。
Ghidra 默认加载基址 `0x10000`，因此**文件偏移 + 0x10000 = Ghidra 地址**（第一段）；下文地址都按此。
数据来自 main OBB + 两个 `fifa.db`；相关研究保存在 `work/fifa_research_20261225/`（被 git 忽略）。

## 2. 2 号为什么会被高能力球员抢走

### 2.1 号码写入链路

`jerseynumber` 字符串在 Ghidra 地址 `0x1006e35`，xref 有 50 个、指向 20 个唯一函数（批量反编译结果在
`work/fifa_research_20261225/pseudo/*.c`）。真正处理“同队同号”的关键函数是：

- **`FUN_009b9c48`** — duplicate-jersey resolver，`0x9b9c48`（反编译见 `work/fifa_research_20261225/pseudo/0x9b9c48.c`）。
- 它的三个调用点：`0x494164`（`FUN_004932f0`，转会/签约完成，内有 `pendingtransferspending`、`career_extra_user_team_info`、`career_youth_accademy`），
  `0x4974b4`（`FUN_00496da4`，球探/租借相关，内有 `career_loaned_list`、`MIN_USER_SCOUT_AGE`），
  `0x522258`（`FUN_0052185c`，合同相关，读 `yearcontractvalidtil`）。
  三条路径都会在加完人后调用它；这解释了为什么转会市场和球探签约都能复现。
- 相邻的 `FUN_004932f0` 调用 `FUN_00492a6c` 加 `teamplayerlinks` 行，随后 `FUN_009b9c48(param_1)`。

### 2.2 排序方向是“能力低的先挪”

`FUN_009b9c48` 所做的关键步骤（伪代码简化）：

```c
// 重新查 teamplayerlinks JOIN players/playerstats/career_players_grown_attributes
// teamid = param_1；取 playerid / position / preferredposition1 / jerseynumber
local_38 = "_overall";
local_34 = 1;                         // 排序方向
FUN_009be1dc(local_70[0], &local_38, "_overall", 0);   // 按 _overall 排序
for (每个排好序的球员 i) {
    n = 该球员当前 jerseynumber;
    if (FUN_00612ab4("teamplayerlinks","teamid",team,"jerseynumber",n) > 1) {
        do { do { n = (n + 1) % 100; } while (n < 2); } while (该号码仍有人);
        FUN_00613490("teamplayerlinks","teamid",team,"playerid",pid_i,"jerseynumber",n);
    }
}
```

`FUN_009be1dc`（`0x9be1dc`）把值/原下标组成 pair，再交给 `FUN_009be51c`（`0x9be51c`）比较排序。
后者用 `direction = *(int *)(sortSpec + 4) = 1` 做乘法；其比较分支对 `new < cur` 返回 −1 时向左移，
即 **`_overall` 越小越靠前**。`0x9b9c48` 按这个顺序从前往后处理：

- 先遇到同号对的低能力球员：count>1，进入循环找空号，用 `(n+1)%100` 跳过 0/1，然后 SQL UPDATE；
- 后遇到的高能力球员：count 已经变为 1，条件 `1 < iVar3` 不成立，**原号码保留**。

所以这不是“2 号有特殊算法”，而是“重复号处理按整体能力升序，low first”。
若新援比原 2 号强，原 2 号较低，先被挪走；新援随后保留 2。用户观察到的现象与伪代码完全一致。

## 3. 保留空缺号码 + 2 号锁定（2.6 App 实现）

### 3.1 为什么放在 App 层

`fifa.db` 中每队号码只存在 `teamplayerlinks.jerseynumber`（插表/视图 join）。
没找到以球队为单位保存“退役/一直空缺号码”的字段；引擎的 `FUN_009b9c48` 也没有保留号或球衣主人概念。
因此 2.6 用 `NumberRules.java` 在**存档层**执行可配置规则，每次“保存并应用”生效，
与 2.5 的非 root 存档直写、CRC、回读校验复用同一条写入路径。

### 3.2 配置格式

主界面 `号码保护规则（保留空号 / 锁定号码）` → 多行文本框，每行：

```text
# 队号|保留空号|号码=球员ID
47|3,6|2=206058
```

- **队号**是 FIFA 队 ID（teamid；AC 米兰 47），不是球衣号。
- 第 2 列是必须保持空缺的号码（逗号/空格分隔，可用中文逗号）。
- 第 3 列是 `号码=球员ID`（可多项，逗号/分号分隔）。`2=206058` 是 De Sciglio 的现有生涯 pid。
- `#` 开头的行与空行忽略；首次打开时 `NumberRules.initialText` 会按当前存档头读取队号并自动带上当前 #2 持有者。
- 配置保存在 App 私有的 `jersey` SharedPreferences 的 `number_rules` 键，卸载 App 才清掉。
- 数据只改**最新存档**（`SaveBackend.newestPath()`）；读、留 `.bak_jersey`、CRC、逐字节回读沿用 2.5。

### 3.3 规则算法

1. 对每个队取最大的 teamplayerlinks block（`SaveBackend.teamBlock`）。
2. 保护集合 = `保留空号 ∪ 固定号码`。
3. 每个保留号上若有球员，就把他改到从 2 开始的**最小空号**（跳过保护集合）。若不止一个也全部移走。
4. 对每个 `号码=球员ID`：该 pid 必须还在队里；先把别的占用该号的球员移到最小空号，再把号给 pid；
   若 pid 原来已穿该号则不动。
5. 批量改 flags 低字节 → `SaveBackend.write`（CRC + 回读）→ 对话框报告 `保留 #N：...→#M`。
6. 若规则已经满足，仍会输出“无需改写存档”，不重复写盘。**每次转会/球探签约后需要再点一次**。

代码：`jersey-app/src/java/com/zcode/jersey/NumberRules.java`、`MainActivity.java`（按钮 + 对话框 + REQ_RULES 权限流）、
`res/layout/activity_main.xml`。2.6 的版本是 versionCode 8。

### 3.4 真机验证

设备：Mi Pad 4 / Android 10 / 原版 FIFA14 `com.ea.game.fifa14_row`；存档 `SAVECAREER.24.12.2026.21.13.51`。
测试前的原始存档 MD5 = `9dc39c6ab86839e57dc03931a05044aa`，队 47 有 23 行：
#3 本来空缺，#6 = Vlad Chiricheș（pid 205943），#2 = Mattia De Sciglio（206058）。

**第一轮：真实存档 + `47|3,6|2=206058`。** 点「保存并应用」后的 App 报告：

```text
已应用并校验。回 FIFA14 选「读取选项」读档生效。
保留 #6：Vlad Chiricheş #6→#4
```

写盘后 MD5 = `51125e79aaddc13d7f4ace9592e88404`；队 47 更新为：
#4=205943、#2=206058，#3/#6 无持有者（23 人，无重复号）。
进 FIFA14 读档，阵型设置里的 Chiricheș 确实显示 4 号；
替补/预备名单里 De Sciglio 仍为 2 号，#3/#6 不在名单。

![Chiricheș 已改穿 4 号](jersey_rules_20261225_xi.png)

![De Sciglio 仍为 2 号，3/6 空缺](jersey_rules_20261225_subs.png)

**第二轮：手动制造双 2 号。** 在第一轮存档上把 Balotelli（186627）#45 改成 #2（只改这一字节 + 重算 CRC），
得到 `save_dup2.bin`，MD5 `33cf72b9247a80087275ba1fc8c77754`。再用同一个已保存的规则对话框点「保存并应用」：

```text
已应用并校验。回 FIFA14 选「读取选项」读档生效。
给 Mattia De Sciglio 让出 #2：Mario Balotelli #2→#7
```

写盘后 MD5 = `07dd4e84751830807b3435291bfbb18c`；队 47：206058 → #2（唯一），186627 → #7，
#3/#6 仍空，没有重复号。进游戏读档，De Sciglio 仍显示 #2。

![模拟重复 #2 后 De Sciglio 仍为 2 号](jersey_rules_20261225_dup2.png)

**边界：** 本轮验证的是 App 的存档规则，不是引擎热修；不点「保存并应用」时，游戏后续转会仍会按
`FUN_009b9c48` 的 `_overall` 算法跑。所以“永久”要让 App 在每次转会/球探签约后执行一次。
这能保证 #2 在引擎重排后恢复；如果 206058 已经转会离队，本规则会跳过该锁定（不会覆盖新队里的球员）。

## 4. 死敌转会（historicrivalries）

### 4.1 表与引用

- `.rodata` 字符串 `historicrivalries`：`0x1016f33`；Ghidra xrefs = `0x51e734, 0x51e75c, 0x5f0054, 0x5f01e8, 0x620c84, 0x620edc`。
  6 个 xref 落在 3 个函数里，且只有这 3 个函数用到这张表。
- **`FUN_0051e430`**（两名 xref 0x51e734 / 0x51e75c）：报价/合同接受评分函数，是死敌限制的入口。
- `FUN_005effc0`（0x5f0054 / 0x5f01e8）：读取历史战绩/评论数据。
- `FUN_00620c10`（0x620c84 / 0x620edc）：赛后写回 rivalry 统计。
- 表在两库的位置：
  - main `fifa.db`：表索引 70，偏移 `0x20be0`（134112），67 行 × 24 字节，数据从 `off+8`；
  - New DB `fifa.db`：表索引 103，偏移 `0x36ebc`（224956），同样 67 行 × 24 字节；
  - 每行前两个 u32 是 `clubid1, clubid2`（例：`1,18` = Arsenal–Tottenham；`47,44` = Milan–Inter；表中也存 243→241 的方向）。
  后面可能有 clubname 指针与 stats 字段；补丁只改前 8 字节。

### 4.2 关键分支（`FUN_0051e430` 伪代码）

```c
uVar6 = FUN_004ee230(param_4);
uVar7 = FUN_004ee230(param_3);
FUN_0060f418(local_80, "historicrivalries", "clubid1", uVar6, "clubid2", uVar7);
// 再反向查一遍：clubid1=uVar6(来自param_3), clubid2=uVar7(来自param_4)
// 只有两个结果集都为 0 时才进入正常评分：
if (count(local_80) < 1 && count(local_88) < 1) { FUN_0051ec74 / FUN_0051f3ec ... }
else {
    uVar2 = 0xb;            // 返回码：死敌
    *param_5 = *param_5 + -100;  // 评分 -100
}
```

此外在这个 rival 检查之前还有两条：人数 `<= CAREER/TRANSFER_MIN_TEAM_SIZE`（默认 20）返回 6 并 -100，
以及 `FUN_004ee36c < FUN_004ee39c` 的同样处理（能力/定位不匹配）。所以并非所有报价失败都来自死敌。

### 4.3 补丁方式

新增 `tools/unblock_rival_transfers.py`。它对每个 67×24 表把所有行的前 8 字节写成**互不重复的幽灵 ID**
`900000+i, 900000+i`，保留 clubname 与统计字节。任何真实 `(clubid1, clubid2)` 查询都不再命中，
两个方向都是 0 行 → 直接进入正常评分分支。

```bash
# 先备份原库，关掉 FIFA，拉出两个 DB：
python3 tools/unblock_rival_transfers.py --check  main.db
python3 tools/unblock_rival_transfers.py          main.db 'New DB/fifa.db'
python3 tools/unblock_rival_transfers.py --check --patched main.db
python3 tools/unblock_rival_transfers.py --restore main.db 'New DB/fifa.db'   # 从 .bak_rival 原样恢复
```

本轮在 `/tmp/rivalpatchtest` 的副本上跑过 apply → patched check → restore，并 `cmp` 确认恢复到与原件逐字节一致。
然后设备实测：补丁前 main md5 `103e07812947f666c5143a1c4718b5fb`、New DB `731fe23f925c600c42378c726d2a6d65`；
补丁后 main `597f52d0883372c636c5328d25eed7cc`、New DB `7a145b18737be40a086405032283253d`，
两文件都推回原路径并核对 md5。重新打开 FIFA14、读旧生涯正常（阵容/比赛页可见），
转会中心 →「购买球员」能进入；当时是 2013-09-14，提示“当前不是转会期。你仍然要搜索吗？”
（这个弹窗在本机触摸/方向键上没有继续推进；没有完成一笔跨死敌签约，因此**转会是否成功还没在游戏内闭环**）。

**副作用：** `historicrivalries` 的 67 对真实配对失去关联，所以死敌评论/历史胜负统计会失效；
不要时从 `.bak_rival` 原样恢复即可。

## 5. 可复跑的验证与产物

- 2.6 APK：SHA-256 `8cf7cbdfa2c44dca9ae1e93433a999619ff928620a2288a47b0f7a69c1759a47`，78,367 B，versionName 2.6 / versionCode 8；
  与平板安装包版本一致（`dumpsys package com.zcode.jersey`）。
- `python3 tools/verify_live_index.py --main work/device_20261224/main/fifa.db --newdb ... --save ... --apk jersey-app/apk/jersey-app.apk`：
  2026-12-25 复跑退出码 0，输出 `OK: live index guards passed`。守卫今次要求 versionName 2.6，并检查 NumberRules / dialog / rival script 存在。
- 存档实验副本（`work/`，不入库）：`save_after_rules.bin` md5 `51125e79aaddc13d7f4ace9592e88404`，
  `save_dup2.bin` md5 `33cf72b9247a80087275ba1fc8c77754`，`save_after_dup2_rules.bin` md5 `07dd4e84751830807b3435291bfbb18c`。
- 移动端当前存档就是 `save_after_dup2_rules.bin`（De Sciglio #2、Balotelli #7、3/6 空）；DB 仍是补丁版。
- 一次性把原库推回：work 里的 `rival_db/main_before_rival.db(.bak_rival)` / `newdb_before_rival.db(.bak_rival)`，
  再 `adb push` 到原路径、`chown 10245:1015`、`chmod 660`。

## 6. 未做 / 未闭环

- 死敌补丁后**没有完成一次真正的跨死敌报价→接受→签约**（窗口已关闭，提示弹窗未能推进）。
- 保留号/锁号是 App 的后处理，不是 .so hook；游戏进程里下一次转会仍可能先按旧算法改号，再让用户应用规则。
- 保留/锁定规则只在当前新建的 AC 米兰存档上测过；其他队号、多队规则、相邻保留号只做了代码与临时副本推演。
- 若需要“真正的引擎级永不改号”，下一步是 Frida hook `FUN_009b9c48`：跳过 reserved 号、并在重复时优先移动新加盟者，
  或读 App 写入的规则（SharedPreferences/Aid file）——当前没做，不把设计说成已完成。
