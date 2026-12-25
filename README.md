# FIFA14 Replica — 技术资料与验证记录

**FIFA14 Replica / Matchday 14** 是一个与原版 FIFA14 完全隔离的离线经理模式复刻的**公开技术文档**。
游戏源码、导出数据与 APK 未开源；这个分支只放技术资料、设计说明与真机截图。

> 公开地址：<https://github.com/xidear/fifa14-scout-real-players/tree/fifa14-replica-notes>（原项目公共仓库的 docs-only 分支，原 `main` 未改）。

![FIFA14 Replica 在平板上的总览](docs/screenshots/04_overview_fixed.png)

## 30 秒结论

- Android WebView 独立包 `com.xidear.fifa14replica`；**无任何权限**（连 INTERNET 都没有），无在线对战、无充值。
- 从旧项目真实球员池导出的 **32,564 名球员 / 631 队 / 36 联赛（34 个可选）**。
- 经理生涯主流程：38 轮双循环 → 积分榜 → 赛季总结 → 下季；已在平板 Android 10 / WebView 86 上完整玩了 **2013/14 与 2014/15**。
- 还在真机验证：限时改号（Montolivo #18→#10）、比赛报告、球探 3 周报告、自定义要价 €8.5M 卖 Cristante、连续跨年与两季历史。
- 原版 `com.ea.game.fifa14_row` 的两个 DB 与当前存档在安装/测试前后 **md5 完全一致**。

## 文档

- [VISION.md](docs/VISION.md) — 范围、验收清单、明确不做的部分
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — 模块、存档状态、周推进、UI 与构建链
- [DATA_LINEAGE.md](docs/DATA_LINEAGE.md) — 源库哈希、位偏移、多球会链接修复、派生字段
- [FEATURES.md](docs/FEATURES.md) — 已验证 / 简化 / 未做 的完整清单
- [RULES_AND_TACTICS.md](docs/RULES_AND_TACTICS.md) — 号码窗口、手球规则年代、8 阵型、体能/伤病、五因子身价
- [GAPS_FIXED.md](docs/GAPS_FIXED.md) — FIFA14 不合理点与已修/未修列表
- [TEST_LOG.md](docs/TEST_LOG.md) — 测试命令、结果、截图索引、前后哈希
- [screenshots/](docs/screenshots/README.md) — 26 张真机截图说明

## 值得先看的数字

- 53 条 engine 断言 PASS；UI smoke、UI flows（jsdom）PASS。
- 固定 `seed=20261225` / rng 7 的整季：20 队 **186 次伤病**；样例 5 个种子整季 **157–186** 次。
- 最终 APK 2,200,339 B，SHA-256 `3931c8e9f6c33ecf93aef09dcd17332dafb72e3c9fcee24388049f8befb4b43b`。
- 原版 DB 哈希（安装前后相同）：`597f52d0883372c636c5328d25eed7cc` / `7a145b18737be40a086405032283253d`；原存档 `07dd4e84751830807b3435291bfbb18c`。
- 旧项目 scout 源副本 md5：`dfa2df76162b8fa0221b0bc727e758e8` / `11e2438f72f1c5966f26dc4033a29a6f`（与平板原版不同，见 DATA_LINEAGE）。

## 许可

文档与截图：**CC BY 4.0**（参见 [LICENSE.md](LICENSE.md)）。
源码、数据与 APK 未公开，保留所有权利。俱乐部/球员名称与商标归其权利人。
