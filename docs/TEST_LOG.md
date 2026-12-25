# 测试日志与证据（TEST_LOG）

测试日期：2026-12-25（Asia/Shanghai）。所有输出来自本轮实际运行，不是计划值。

## 1. 环境

| 项 | 值 |
|---|---|
| 主项目 | `/Users/xidear/Projects/fifa14-replica`（独立 git，未改原版仓库） |
| 平板 | model 见 `device_checks`；Android 10；ADB serial `89e96829` |
| 屏幕 | 物理 1200×1920，横屏截图 1920×1200 |
| WebView | 86.0.4240.185 |
| 新包 | `com.xidear.fifa14replica`，versionName 0.1，versionCode 1，minSdk23/target35 |
| 原版包 | `com.ea.game.fifa14_row`（测试时仍在后台，pid 1719） |
| 构建依赖 | Android build-tools 35.0.0、JDK 21；无 Gradle |
| UI 测试 | Node v26.15.1 + jsdom 24（仅 dev 依赖，位于 `work/domtest/node_modules/jsdom`） |

最终 APK：`build/fifa14-replica-v0.1.apk`，2,200,339 B，SHA-256 `3931c8e9f6c33ecf93aef09dcd17332dafb72e3c9fcee24388049f8befb4b43b`。

## 2. 主测试命令（最终构建后）

| 命令 | 结果 | 覆盖 |
|---|---|---|
| `node tests/engine.test.js` | **PASS 53 checks** | 数据身份、轮次、号码、身价、买人、报价、整季伤病、32,564 人评分更新、换年规则 |
| `node tests/ui.smoke.test.js` | **UI SMOKE PASS** | jsdom 启动米兰、9 个页面、球员详情、1 场报告、38 轮赛季、赛季总结、下一季，0 console.error |
| `node tests/ui.flows.test.js` | **UI FLOWS PASS** | 改号对话框→10 号；35M 买 Lahm；球探 3 周报告；自定义要价成交；整季总结只列现阵容；重置后切换英超并开 Arsenal |

引擎测试使用固定种子（`seed=20261225`，RNG `mulberry32(7)`）的一整季：伤病 **186** 次（20 队）、米兰第 2（70 分）、冠军 Juventus（72 分），32,564 人被算分，ratingOffset 共 31,390 条。

- `state.ratingOffset` 条目：31,390（首次整季样本）；全联盟 topGainers 包含 Joe Walsh +3、Bojan +3、Eden Hazard +3 等（详见测试输出）。
- 额外粗测 5 个种子（seed 20261225/1/2/3/4 配 rng 7+seed）在 20 队 × 38 轮下的总伤病为 **[165, 157, 185, 173, 175]**；与上面 186 一起，本轮样本范围 157–186。

> 注：测试/设备各自使用随机种子，所以界面上的名次/比分可以不同（真机第一季为第5、63分；第二季第2、75分；这些不是固定脚本结果）。

## 3. 真机验收（平板 89e96829）

真机流程按时间：

1. `aapt2 dump badging`：package `com.xidear.fifa14replica`，label FIFA14 Replica，minSdk23 target35，landscape（manifest），无 INTERNET。
2. 第一次 `adb install -r` 后从启动页选择 Italy Serie A / Milan 并开始生涯；之后多次 `-r` 重装都保留 localStorage 存档。
3. 九个页面全部打开验证：总览、阵容、战术、转会、球探、训练医疗、赛程、积分榜、资料。
4. 改号：球员详情 → 手动分配号码 → 输入 10；Ricardo Montolivo 从 #18 变 #10，toast「Riccardo Montolivo 换至 #10」；保留空号/锁定与交换逻辑另外由 engine.test 覆盖。
5. 战术页：修复 11 个球员坐标后 4-3-3 边锋的 11 人分散在球场；8 个阵型、逼抢 62/防线 55/宽度 58 可见可调。
6. 第 1 轮 0:0 Lazio–Milan；比赛报告显示 xG 1.38–1.30、射门 10–10、全队逼抢动作 59/73、套边跑位 5/4、交叉无球跑动 4/9、关键事件、评分。修复「米兰客场时本队评分显示主队球员」后，第 2 轮 1:0 Parma 显示 Milan 自己的 El Shaarawy 7.8、Montolivo 7.5 等。
7. 第 1 轮后收到 Hannover 96 求购 Bryan Cristante 报价 €8.2M；在出售报价页输入要价 €8.5M → 「成交！Bryan Cristante 以 €8.5M 售出」、预算 40.1→48.6。
8. 球探：花 €1.5M 派往 Italy Serie A，3 周后返回 12 名 15–25 岁候选（Petković、Bruno Fernandes、Zieliński 等）；报告可点球员。
9. 继续打完 **2013/14**：通过 UI 逐轮「推进一周」38 次，比赛报告后返回；最终 5 名 63 分（17胜12平9负，52:34），冠军 Juventus 76 分；赛季总结显示 Balotelli 83→85、Montolivo 84→85、Abbiati 78→75、Bonera 77→75 等变化。
10. 点「进入 2014/15 赛季」：顶栏变 2014/15，周次 1/38，预算 62.6M，下一场 Milan–Catania，转会窗重开。
11. 再通过 UI 打完 **2014/15**：第 2，75 分，冠军 Napoli 83；赛季总结变化列表已只含当前米兰球员（卖掉的 Cristante 不再出现）。
12. 进入 **2015/16**：顶栏 2015/16，第 1 轮，预算 80.6M；资料页历史赛季列出 2014/15 第2/冠军 Napoli 与 2013/14 第5/冠军 Juventus。
13. 重新启动 app 并继续，已验证 localStorage 能持久化（多次重装 `-r` 未清数据）。

可复看截图在 `screenshots/`（本次公开拷贝的精选）或本地 `work/device_checks/`；关键索引：

- `01_start.png` 初始启动页；`04_overview_fixed.png` 总览；`05_squad.png` 阵容；`06_player_detail.png` 球员 25 细项；
- `07_number_dialog.png` 号码窗口；`08b_after_number_change.png` 改号后 #10 + toast；`10_tactics_fixed.png` 球场/战术；
- `19_transfers_filtered.png` 过滤掉传奇的转会市场；`12_transfer_detail.png` 五因子拆解；`23_offer_ui.png` 自定义要价；`24_offer_accepted.png` 成交；
- `13_scouts.png` / `14_scout_assigned.png` / `27_scout_report.png` 球探；`15_medical.png` 队医/体能/伤病模型；`16_fixtures.png`、`17_table.png`、`18_about.png`；
- `20_match_report.png`（首轮）、`26_match_report_week2.png`（修复后米兰主场已显示本队球员）；
- `28_season_review.png`（2013/14，注意这是修复前快照，变化列表仍含已售 Cristante）、`30_season_review_bottom.png`、`31_next_season_overview.png`；
- `32_2015_season_review.png`、`33_2015_season_review_bottom.png`（2014/15，修复后只列现阵容）、`34_about_history_after_2seasons.png`（两季历史）。

## 4. 隔离证据（原版 FIFA14 未被改动）

安装前（`work/device_checks/before.txt`，11:16:47）与完成两季后（`after.txt`，11:47 + 最终复算）md5 逐字相同：

| 文件 | MD5（before = after） |
|---|---|
| `/storage/emulated/0/Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db` | `597f52d0883372c636c5328d25eed7cc` |
| `.../data/cmn/New DB/fifa.db` | `7a145b18737be40a086405032283253d` |
| `.../SAVECAREER.24.12.2026.21.13.51` | `07dd4e84751830807b3435291bfbb18c` |

- 原版 `pidof com.ea.game.fifa14_row` 测试后仍为 1719。
- 安装前往前：包列表只有 `com.zcode.jersey`、`com.ea.game.fifa14_row`；安装后新增 `com.xidear.fifa14replica`，其余仍在。
- `dumpsys package com.xidear.fifa14replica`：codePath `/data/app/com.xidear.fifa14replica-...`，dataDir `/data/user/0/com.xidear.fifa14replica`，独立 uid 0_a248；原版数据目录为 u0_a245。
- `aapt2 dump permissions build/fifa14-replica-v0.1.apk` 输出只有 `package: com.xidear.fifa14replica`（没有 uses-permission，尤其没有 INTERNET）。
- `apksigner verify`：v1/v2/v3 都通过，1 个 signer。
- 新包使用自己的 WebView localStorage key `fifa14replica.career.v1`；Android 数据目录 own uid；不读写原版 App 文件。

## 5. 没做/不保证

- 2017/18 之后的年代规则只在 engine 层测过，未在真机实际玩到该年份。
- 未在手机竖屏、WebView 其它版本、其它 Android 版本做兼容回归。
- 平板当前测试档为第 3 季（2015/16）开始；测试中第一季曾修改 Montolivo #10、卖出 Cristante，所以它不等同于全新存档。要重新体验从 fresh start 用 `资料 → 重置生涯`。
- 真机没有逐项走完「买入」按钮：买人流程由 jsdom flows（Philipp Lahm 35M，预算 41.6→6.6）与 engine.test 覆盖；真机检验到打开 Messi/Trésor 的弹窗、显示 5 因子与报价输入。
