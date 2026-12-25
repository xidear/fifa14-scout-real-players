# 数据血缘（DATA_LINEAGE）

## 来源：两个 FIFA14 `fifa.db` 的真实球员池副本

数据从旧项目 `fifa14-scout-real-players/scout/` 的两个数据库副本导出，**只读**，不修改文件：

| 文件 | 大小 | MD5（导出源） | 导出后 JSON 字段 |
|---|---:|---|---|
| `scout/main_fifa.db` | 4,141,385 B | `dfa2df76162b8fa0221b0bc727e758e8` | `meta.sourceMainMd5` |
| `scout/newdb_fifa.db` | 4,742,345 B | `11e2438f72f1c5966f26dc4033a29a6f` | `meta.sourceNewMd5` |

这两个 md5 与旧项目 README 中列出的「球探真实球员池」库一致。旧项目说明：它把原版 400000–416281 的 16,282 个假球员替换成真实职业球员，并给 1,826 名已有球员写入历史最高潜力；本复刻只是消费这两个副本。

> 注意：**导出源不是平板原版当前那两个 DB 的字节**。平板原版（未改动、新 app 不读）md5 为 `597f52d0883372c636c5328d25eed7cc`（main）、`7a145b18737be40a086405032283253d`（New DB）；同大小但内容有差异（例如 400000 段的国籍/位置、部分潜力）。因此 `资料` 页显示的 md5 是「export source copy」的 md5，而隔离校验里的 md5 是「tablet original」的 md5，两者用途不同。真正的数据血缘来自 `scout/` 副本，不来自平板原版文件。

## 导出结果

`python3 src/tools/export_data.py`（可设 `FIFA14_SOURCE_REPO=...`）生成 `data/replica_data.json` 与 `data/replica_data.js`：

- `meta.format = fifa14-replica/0.1`；`meta.generated = 2026-12-25`；`seasonStart = 2013`。
- **32,564 名球员**、**631 支球队**、**36 个联赛**（其中 34 个联赛有 ≥8 队，可在开始页选择）。
- **16,282 人**有俱乐部归属（`linked`）；剩余无俱乐部/特殊链接的球员保留在球员库（球探池、Classic XI 等）。
- `meta.attrKeys` 为 25 个细项 key；`potential` 是独立字段。`note` 明确 `ovr` 是本项目复合模型，非 EA 私有 overall。
- 缺失姓名 0；非法位置 0；随机快照：Messi 241（Barcelona）/ RW / OVR91 / 潜93 / 26 岁 / 10 号。

## 位偏移与字段解析

沿用旧项目 `AttrBackend` / `PlayerIndex` 已验证的字节位偏移：

- 球员记录 72 字节：`id` 4B；`first/last/nick` 字符串指针；`dobDays` 4B（1582-10-14 起）；后 52 B 放 7-bit MSB-first 小端位域。
- 25 项属性值 = 7-bit 值 + 1（1–99）；`potential` = bit 374 的 7-bit 值 + 1。
- `position` = 4-bit；0 GK、1 RB、2 CB、3 LB、5 CDM、7 RM、8 CM、9 LM、10 LW、11 CAM、13 RW、15 ST；未知回落 ST。
- `nationality` = 8-bit，bit 518（使用旧项目 FifaDB 的验证读取器），以数字国籍码输出为 `nat`，不做国家名映射。
- `age` 是 2013-08-01 的周岁（`dobDays` 也完整保留）；运行时 `effectiveAge = age + seasonIndex`，不是按生日精确递增。
- 姓名取 `first + last`，为空依次退 `nick`、`pid n`。
- 球队间死敌关系来自 main 表 70（双向）。
- 球衣号来自球员-球队链接的 flags：`((flags & 0xff) >> 1) + 1`；球员-球队-联赛成员来自链接表。

### 修复：俱乐部 / 国家队 / World XI 一球员多链接

原始导入把 `player-team links` 按出现顺序覆盖，导致 De Sciglio、Balotelli 被国家队或 World XI 覆盖。导出器改为：

1. 收集同一 pid 的全部 team links。
2. 先丢弃属于 **league 78（International 国家队）** 和 **league 2028（World League/Classic XI 等）** 的链接。
3. 有俱乐部链接时取第一个；否则退回第一个任意链接。

回归断言（`tests/engine.test.js`）：De Sciglio = Milan (47)，Balotelli = Milan，Messi = FC Barcelona (241)，De Sciglio 仍为 #2、RB、finishing=32。

## 派生字段（不是源库原值）

- `ovr`：位置加权的细项平均值，权重表在 `engine.js` 的 `WEIGHTS`；四舍五入到整数。它**不是** EA 的 overall 公式，只是一个透明、可复算的代理值。
- `team.rating`：队内 OVR 最高 11 人的均值；`attack`/`defense` 为其中前场/后场组的均值（无双位置/无前锋时回落 rating）。
- `team.budgetM`：`max(1.0, (rating-58)*1.8 + 2)`（Milan 80 → 41.6）。`wageBudgetM` 存储但还没有实际工资系统。
- `leagues[*].teamIds` 按队名字母排序；`leagues` 包含无队伍的联赛已移除（仍保留 78/2028 的特殊队）。
- 运行时 `effectiveOvr` 读基础 `ovr + ratingOffset`；这些派生值不写回源文件。

## 数据量与运行内存

- `replica_data.json` 17,512,332 B；`replica_data.js` 17,512,354 B。两者内容完全同构。
- WebView 载入一次性 JSON 为 JS 对象，再建 `world` 索引 Map；平板实测 `am start` 后等待 4 秒即可点击继续/开始生涯，无外部依赖。
- `data/` 为生成物；重新导出是确定性字段值（`generated` 日期固定），除新增 `nat` 与 `attrKeys` 修正外不改变源数据语义。

## 可复现命令

```bash
cd /Users/xidear/Projects/fifa14-replica
python3 src/tools/export_data.py
node tests/engine.test.js   # PASS 53 checks
```

导出打印：`players 32564 teams 631 leagues 36 linked 16282`、`missing names? 0 bad pos 0`。完整设备与隔离证据见 [TEST_LOG.md](TEST_LOG.md)。
