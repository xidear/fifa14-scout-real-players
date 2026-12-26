# 文档索引

**多语言说明：** [中文](../README.md) · [English](../README.en.md) · [Español](../README.es.md) · [日本語](../README.ja.md) · [Português](../README.pt.md) · [Русский](../README.ru.md) · [العربية](../README.ar.md)

## 当前有效（以这些为准）

- [fifa14_apk_plus_20261225.md](fifa14_apk_plus_20261225.md) — v0.21：作用域明确拆分——设置页「全游戏 PLUS」/经理生涯顶栏「PLUS」各一个 tab；v0.20：自研 WebView 已删；号码编辑器按 FIFA14 真正「显示」表单（浅灰隔行双栏、横排标签）重做，保留空号用 1–99 方格点选，训练增强是 FIFA14 银白/深蓝面板；原版设置/阵型设置→球队管理/训练三处情境入口；含此前号码、训练、存档等需求记录。
- [jersey_rules_20261225.md](jersey_rules_20261225.md) — 2.6：号码保护规则（保留空号 / 锁定 #2）、死敌转会解禁、REA+Ghidra 证据与真机验证。
- [nonroot_jersey_20261225.md](nonroot_jersey_20261225.md) — 2.5：非 root 改号研究（Android CLI 实测、FIFA14 内看到 #99、git 存档与恢复）。
- [attr_editor_2_4_20261225.md](attr_editor_2_4_20261225.md) — 改能力编辑器 2.4：易用性（触控、未保存确认、还原、状态、清空）与 Android CLI 实测。
- [attr_editor_2_3_20261225.md](attr_editor_2_3_20261225.md) — 改能力编辑器 2.3：分项能力、按位置建议、宽屏网格、键盘收起。
- [work_experience.md](work_experience.md) — 跨模块工作经验：证据链、数据完整性、存档写入、App 发布、交付纪律与未验证事项。
- [attr_team_list_20261224.md](attr_team_list_20261224.md) — 改能力/潜力 2.2：当前球队名单 + 全存档搜索 + 生涯生成球员提示。
- [jersey_live_index_fix_20261224.md](jersey_live_index_fix_20261224.md) — 改号 App 2.1：删除内置索引，实时读设备库；存档生成球员名解析；2.1 安装与验证。
- [FIFA14_球探池与闪退修复_20261129.md](FIFA14_球探池与闪退修复_20261129.md) —
  本会话权威记录：最终库、全量审计、存档 overall 表、赛季末闪退 tombstone、v4 OBB、部署/回滚。
- [scout_donor_fix_20261129.md](scout_donor_fix_20261129.md) — donor/候选池数据修复细节。
- [save_format.md](save_format.md) — 生涯存档格式、CRC、球衣号、**当前 overall 表**。
- [obb-param-audit-20261026.md](obb-param-audit-20261026.md) — OBB `[CAREER]` 参数 v2/v3/v4 审计。
- [jersey_research.md](jersey_research.md) — 改号 App 的逆向记录。

## 历史文档（部分结论已作废）

- [FIFA14_全流程经验_20260125.md](FIFA14_全流程经验_20260125.md) — 旧全流程；顶部有 2026-11-29 更新说明。
- [scout_full_notes.md](scout_full_notes.md) — 旧球探构建笔记；顶部有 2026-11-29 更新说明。

## 最终产物

- `scout/main_fifa.db` — md5 `dfa2df76162b8fa0221b0bc727e758e8`，4,141,385 B
- `scout/newdb_fifa.db` — md5 `11e2438f72f1c5966f26dc4033a29a6f`，4,742,345 B
- `fifa14-apk-plus/apk/fifa14-plus-v0.21.apk` — SHA-256 `880fc9f4ef66ba0146ee6815c2a8b4a6ce33400048197ebf5b96539eae25bd84`
- `jersey-app/apk/jersey-app.apk` — 2.6 / versionCode 8，SHA-256 `8cf7cbdfa2c44dca9ae1e93433a999619ff928620a2288a47b0f7a69c1759a47`
- GitHub 提交：`aba9f93`（数据修复）+ 本次文档更新
