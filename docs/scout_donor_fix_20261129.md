# 球探池 donor/数据全量修复（2026-11-29）

本次不是只修一两个球员，而是把 donor 选择、候选池去重、年龄、姓名长度、国家码、
主库/New DB 一致性全部重新审计并重建。最终产物在 `scout/main_fifa.db`、
`scout/newdb_fifa.db`。

## 1. 审计发现（旧库）

| 问题 | 数量 | 说明 |
|---|---:|---|
| donor 位置组错配 | 5,152 / 16,282 | 门将拿到 CAM/CM/RB 属性；Ndombele（CM）拿到门将 Liam Kelly |
| donor 首卡评分 > 球员潜力 | 1,733 | 实际当前能力可能更高，赛季末发展/重生高风险 |
| 假 donor（DB 生日与 FC24 生日差 >1 年） | 52 | Johnny Maddison vs James Maddison、Shaun Phillips vs Kalvin Phillips、Connor Roberts 生日不符 |
| 候选池重复球员（同 sofifa/同生日同名） | 23 组 | 例如 Pablo Sabbag、Diham Ousou、Jalil Elías 同时在两个板块 |
| 4-9 岁球员 | 3,182 | 生日 2005-2009；原版假人池最小 9.5 岁 |
| 姓名 >31 UTF-8 字节 | 12 | 最长 48 字节（António João Pereira Albuquerque Tavares Silva） |
| donor 主库/New DB 属性不一致 | 1 | Diego Costa |

另外，旧库的 `validate_real_pool.py` 只校验姓名/生日/潜力/国籍，**不校验位置和 donor 位置**，
所以这些问题没有被发现。

## 2. 修复规则

1. **候选池去重**
   - 按 `sofifa_id` 去重（同一球员只占一个槽）；
   - 按 `(name_key, dob)` 精确去重；
   - 按生日全局分组，再做跨国籍/跨板块的姓名相似度合并（同一球员在不同来源里国籍/板块可能不同）。
2. **donor 身份**
   - DB 生日与 FC24 生日差 ≤366 天；
   - 姓名规则：首字母/姓氏 token 重叠，或全名 token 重叠，或精确生日 + 位置组兼容；
   - 拒绝不同球员的同姓误配（Nicolai Poulsen vs Yussuf Poulsen、Rui Silva vs Bernardo Silva 等）；
   - donor 主库/New DB 的 7-bit 属性值必须一致。
3. **donor 位置**
   - 先按 FC24 精确位置选（GK/CB/LB/RB/CDM/CM/CAM/LM/RM/LW/RW/ST/CF）；
   - 没有精确位置时退回同组（GK、CB、FB、MID、WIDE、ST）；
   - 门将只能配门将。
4. **能力**
   - donor 的 FIFA14 潜力必须 ≤ 球员最终潜力；
   - 当前能力目标改为球员历史最高 Overall（`max_overall`），不再用首卡评分；
   - 低潜力球员没有合适 donor 时，把潜力抬到该组最低 donor 潜力（407 人），保证当前 ≤ 潜力。
5. **年龄**
   - 2013-07-01 时小于 9.5 岁的球员，生日统一夹到 2003-12-31（2,797 人）；
   - 与原版假人池的最小年龄 9.5 对齐，避免 4-5 岁球员进入赛季末重生流程。
6. **姓名**
   - 超过 31 UTF-8 字节的显示名缩短为「名 + 姓」或「首字母 + 姓」（8 人）；
   - 同显示名 + 同生日的重复，改用全名或加出生年后缀；同名的不同球员（namesake）保留。
7. **主库/New DB**
   - 同一球员两库的位置、潜力、国籍、属性块逐条校验；
   - 主库/New DB 的属性值一致性检查。

## 3. 最终产物与校验

| 文件 | 大小 | md5 |
|---|---:|---|
| `scout/main_fifa.db` | 4,141,385 B | `dfa2df76162b8fa0221b0bc727e758e8` |
| `scout/newdb_fifa.db` | 4,742,345 B | `11e2438f72f1c5966f26dc4033a29a6f` |

校验（`scout/validation.json`）：

- 16,282 条：姓名 / 生日 / 国籍 / 潜力 / 引擎位置（bit175/207）/ 次选位置（bit189/221）0 错误；
- donor 位置组错配 0；
- donor 潜力 > 球员潜力 0；
- donor 主库/New DB 属性不一致 0；
- 属性块只改允许的位；
- 与 base 库的差异只落在 400k 记录区和 1,826 个已有球员潜力字节，表头/表偏移/行数不变；
- 剩余 `dup_display` 88 是**不同生日/不同球员的真实同名**（namesake），不是重复球员。

## 4. 重要：必须新建生涯

重建候选池后，pid → 球员的映射与旧库不同（例如旧库 412617 是 Ndombele，新库 412617 是
Boubacar Kamara）。旧存档只能用于查问题，不能继续使用；**请新建生涯**。

## 5. 关于赛季末闪退

修复版数据库**没有**消除赛季末闪退。2026-11-29 09:56:35 用修复库 + v3 OBB 仍然复现：

```
SIGSEGV in EA::Allocator::GeneralAllocator::MallocInternal
GLThread 79, fault addr 0x2f713
```

旧库 2026-11-25 22:35:21 是同一类 allocator 堆损坏（`PlaceUnsortedChunkInBin`）。
两次都发生在赛季结算 → 董事会 → 续约 → 赞助商 → 季前赛之间，说明闪退是**赛季切换/重生逻辑**
或 **OBB 的 CPU 转会参数**造成的，不是 donor 属性。

下一步建议：
1. 用 `MAX_PER_TEAM_BUYS/SALES` 回 3 的 v4 OBB + 新建生涯，跑到赛季末；
2. 若仍闪退，用 Frida 挂钩 `MGRScoutRebirthPlayersTick` / `MGRScoutProcessRetirementsStart`；
3. 原版 OBB 在当前网络下会被「Origin 不可用」在线检查卡住，不能直接做 A/B。

## 6. 姆巴佩

生日 1998-12-20，2013-14 赛季 14 岁；球探只搜 16 岁以上，所以 13-14 搜不到是规则，不是数据丢失。
最早 2014-12-20 满 16，2014-15 后半段/最迟 2015-16 可搜到。

## 7. 相关文档

- 本会话完整记录（含 tombstone、存档 overall 表、v4 OBB、回滚命令）：
  [`FIFA14_球探池与闪退修复_20261129.md`](FIFA14_球探池与闪退修复_20261129.md)
- 旧全流程经验（已作废的 md5/donor 规则）：
  [`FIFA14_全流程经验_20260125.md`](FIFA14_全流程经验_20260125.md)
- 旧球探构建笔记：`scout_full_notes.md`
- OBB 参数审计（v3/v4）：`obb-param-audit-20261026.md`
- 存档格式与 overall 表：`save_format.md`

当前平板：最终库 + v4 OBB（`1a7577e4cbb567d918ceb4971e29ac48`，`MAX_PER_TEAM_BUYS/SALES` 12→3），
生涯存档已清，用户手动新建生涯跑一个赛季验证闪退。
