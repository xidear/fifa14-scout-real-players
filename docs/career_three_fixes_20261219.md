# FIFA14 球探与生涯三问题：最终修改、证据与交付（2026-12-19）

> 结论先说：三项都做了可落地的数据/OBB 修改，数据库层验证 **0 错误**，并已把最终文件部署到 Android 11 x86 模拟器逐字节核对 MD5。  
> **尚未完成游戏内新开生涯实测**：原小米平板 4 当前未连接 ADB；本机 x86 模拟器安装原版 FIFA14 后在其 ARM 转译 GL 线程崩溃。因此“CPU 是否实际完成交易、Maignan 实际多少场到多少综合”仍需在真机新档观察；下文把静态反编译推算与已验证数据分开写。

## 0. 最终交付文件

| 项目 | 路径 | 大小（字节） | MD5 |
|---|---|---:|---|
| 主库 | `work/career_fix_final_20261219/main_fifa.db` | 4,401,897 | `b3115295662bae0b7616ac103bfafe11` |
| New DB | `work/career_fix_final_20261219/newdb_fifa.db` | 5,002,857 | `abd4d8c1401f8f7b093c66d3ca2e279a` |
| 最终 OBB | `modified_copy_20261219/main.136.com.ea.game.fifa14_row.obb` | 1,386,236,976 | `2319dd740bc17acc76f3d95b06a42a1d` |

- 数据源是仓库当前 2026-11-29 最终球探库的 pid/姓名/生日映射，保留 400000–416281 全部 16,282 个槽位。
- 交付目录另含 `validation.json`、三份子报告、`assignment_donors.csv`、`assignment_links.csv`、可复现脚本和一键部署脚本。
- **必须新建生涯**。旧存档记录的是旧数据库pid/潜力/名单；本次还把主库与 New DB 的表整体移位了 260,512 字节。

---

## 1. 问题一：球探新球员模板贴近真实外观与细项属性

### 1.1 旧模板的两个独立原因

1. 旧 `choose_donor` 只按位置、总评接近度和轮转选模板，不看肤色/国籍/细项。韦世豪 pid 400052 因此整块复制了法国边锋 Jérémie Béla（pid 212035）：DB `skintonecode=9`、`headtypecode=5000`、`assetid=212035`，所以是黑人外观。
2. 进一步解码主库 schema 发现旧 `build_final_pool.py` 写了并不存在的 LSB“双位置”字段：
   - 主库 `preferredposition1` 实际是 row bit175 开始的 **5-bit MSB** 字段；高 4 位是位置枚举，最低 1 位属于donor。旧脚本在 bit179 LSB 再写一次，污染了相邻位；又在 bit189 LSB 写所谓第二位置，实际压到 `hairtypecode/headtypecode`。
   - 所以即使选了正确人种 donor，旧产物也不能保证头发/头型/惯用脚仍是donor原值。

### 1.2 新选择器与写库方法

- 新原型 `donor/prototype_match.py`：从 1,743 个唯一有效 donor pid（原 donor CSV 有 19 个重复、5 个元数据冲突，先规范化）中，按以下约束和评分匹配全部 16,282 人：
  - **硬约束**：位置组兼容（GK 只配 GK）；`donor db_pot ≤ 最终潜力`；最终潜力保留旧 2026-11-29 分配值，不额外抬高任何人的潜力；东亚目标启用肤色 guard。
  - **评分权重**：细项属性相似度 0.48、肤色亲和 0.14、外观大区 0.08、同国籍 0.06、位置/同侧 0.24；另有动态复用惩罚与 `first_ovr` 软惩罚。
  - 目标 / donor 细项来自 FC24/FIFA15–24 面板及 FC26 的详细属性表；15,552 / 16,282（95.5%）目标有真实细项向量，其余 730 人退化为位置+外观大区+总体评分匹配。
- 新构建器 `build_career_fix.py`：对每个新球员从原始 pristine DB 复制 52 B 属性块，只改两处：
  1. `preferredposition1` 高 4 位目标位置枚举；
  2. 真实潜力字段（块 bit219，主库行 bit379 / New DB 行 bit411，MSB 7-bit，存储值=潜力−1）。
  **不再写任何 LSB 位置字段**；其余 52 B 外观/细项位与donor逐位相同。

### 1.3 结果（旧 → keep_pot 新版，15,552 个可比重叠样本）

| 指标 | 旧模板 | 新模板 |
|---|---:|---:|
| 细项向量平均绝对误差 MAE 中位 | 10.0345 | **8.2069** |
| 细项 MAE 均值 | 10.7305 | **8.9892** |
| 肤色代理“众数一致” | 30.162% | **66.503%** |
| 同外观大区 | 34.265% | **71.158%** |
| 同国籍 | 1.965% | **14.673%** |
| 位置组兼容 | 100% | **100%** |
| 主位置精确 | 96.487% | 90.499%（同侧家族 93.94%，用少量精确位置换细项/外观） |
| 使用到的不同 donor | 762 | **1,147** |
| 单 donor 最大复用 | 765（Mathias Jensen） | **621** |

另有 raise 变体 `donor_assignment_v2.csv`：把 `first_ovr > final` 从 3,519 人降到 0、整体肤色一致更高，但需给 937 人额外抬潜力（+1..+25，中位+9）。本交付选 **keep_pot**：不扭曲任何新球员潜力，MAE 只差 0.0345。该权衡与完整消融在 `donor/REPORT.md`。

### 1.4 韦世豪具体结果

- 新 donor：**Cho Young-cheol（曹永哲，pid 205094，韩国，LM/WIDE，DB 潜力66，首卡61）**；东亚左翼同侧；与目标最终潜力71兼容。
- 最终主库实测：`skin=4`、`haircolor=6`、`hairstyle=58`、`head=506`、`asset=205094`、`preferredposition1 top4=10(LW)`、真实潜力=71。旧 donor Béla 为 `skin=9/head=5000/asset=212035`。
- 候选比较：Béla 细项 MAE 更低（4.55）但肤色9不满足东亚；Han Kyo-won 细项7.52但主位置是右路RM；Lee Chung-yong 需潜力抬到78；Kwon Chang-hoon是右翼。Cho 是外观、左路、潜力不抬的综合最优。
- 局限：这是把新球员模板换成同人种、同侧、属性较近的真实 FIFA14 球员 **Cho 的现成脸/发型**，不是为韦世豪生成他本人的真实脸模；属性仍是 FIFA14 原有属性刻度，不是把 FC24 数值逐项硬写成 99 刻度。

---

## 2. 问题二：让未搜到的球探球员也进入俱乐部/转会市场

### 2.1 结构事实

- 原最终库 `teamplayerlinks`：主库表80、New DB表113，16 B/行 `(teamid, playerid, flags, alt)`，17,112 行、631 队；17,112 行中 16,282 个唯一球员全部是原有球员（有830条额外租借/重复关联）。
- 400000–416281 的 16,282 个新球员原本 **全部没有球队链接**，所以既不是俱乐部球员，也没有转会入口；只靠球探发现。
- 仅提高发现概率只能缓解。因此本次把全部 16,282 人各写入一条俱乐部链接，主库/New DB 同时写入。

### 2.2 分配与扩表

- 名单最终目标：由原每队19–33人均衡扩到 **52–53人**（49队52人、582队53人）。新增16,282条后总链接=17,112+16,282=**33,394**；主库32,564名球员全部有链接（New DB原有1条额外的未关联老记录pid 221445，保持不动）。
- 尽量真实分派（`transfer/assign_links.csv`，脚本 `make_assignment.py`）：T1 精确/可信模糊映射到最新俱乐部 7,979人；T2 同联赛 1,296人；T3 同国家有该联赛 1,948人；T4 余下按位置组/容量均衡 5,059人。最近俱乐部里可精确映射6,072人、可信模糊2,571人，受每队53容量约束后溢出的进入较低层。
- 新链接的 `flags` 按同一公式 `jersey=((flags&0xff)>>1)+1`，选同队未占用号码；其余 flags 位/alt 采用该队出现最多的既有 `(flags&0xffffff00, flags&1, alt)` 作常态模板（语义未完全逆向，属占位假设）。
- **保持原表排序不变量**：旧 links 严格按 `(teamid, playerid)` 升序；新旧行合并后重新按同一键排序（旧行内容不变），不是把pid顺序的新行直接附在尾部。校验中显式断言全表有序、旧行作为多重集合全部保留、新行每个pid恰一条、每队球衣1..99唯一。
- 扩表采用连续标准格式：在表末尾插入 `16,282×16=260,512` 字节，后续表整体移位、更新表偏移，并重定位所有绝对字符串指针。最终验证：
  - 主库更新非零记录字符串指针 83,199 个、schema 名字指针1,265个；New DB分别108,188、1,757个；每个目标字符串内容逐字节一致。
  - 两库全部各32,564条被关联球员的姓名解析成功且与扩表前一致；所有表名/行数除 links 外不变；`DB`解析器回读通过。
  - 每名新球员恰有一条链接；最终队人数最小52、最大53 ≤ 最终 OBB `MAX_PLAYERS=60`。

### 2.3 预期机制与未实测风险

- 预期：引擎原转会/租借/阵容查询按 `teamplayerlinks` 把这些人当作真实球队成员，因此不必先被用户球探搜到即存在于俱乐部；最终 OBB 的 scout chance=99、`RATING_DIFF_FOR_CPU_SCOUT=99`、`IDEAL_NUM_PLAYERS=50` 与原有积极 CPU 转会参数促使球队买卖。
- **静态结构推断，不是赛季实测**：能保证“已挂到俱乐部、可被引擎当阵容成员”；不能保证每个具体球员在第一个窗口必定被挂牌/成交。引擎是否对“预置但未被球探发现”的池球员有额外过滤，需要新档跑窗口看。若发现他们虽然挂队但仍不参与交易，下一步应 Frida 跟踪 `MGRTransferTickEngineProcess` / `MGRGetPlayerTeamForTransfer` 并用原版小样本做 A/B。
- 全局影响：每队52–53人比原版厚很多，UI/训练/财政可能不同；这是为了把全部16,282人同时放进世界。若不稳，可把分配表截取部分（如只保留约8,000条）并在OBB用更小 `MAX_PLAYERS` 做回退。

---

## 3. 问题三：已有球员真实潜力与从当年能力快速成长

### 3.1 修正旧构建写坏的潜力

- 真实字段：属性块 bit219 的 MSB 7-bit，实际潜力=`raw+1`；主库=row bit379，New DB=row bit411。旧构建 `build_final_pool.py` 写的是主库row bit374 LSB7 / New DB row406 LSB7，跨到了 `positioning` 和 `potential` 的真实位域。
- 旧最终库审计：1,826名已更新目标中 **1,500人真实潜力不等于目标**；16,282名新球员中 **13,556人真实潜力不等于目标**。
- 新构建：
  - 新球员从 pristine donor 重写整块，再写真潜力；
  - 已有目标从 pristine 原始块恢复整块（清掉旧bit374对相邻 `positioning` 的破坏），再只写真潜力字段；
  - 目标潜力取 `players_matched.csv.max_overall`（FIFA15–FC26 最高综合；即覆盖最新版本的峰值上限），1,826名有新版评分者全部更新，其余无新评分的冷门球员保持原版。
- 验证结果：1,826人属性块除真潜力字段外与pristine逐字节相同，0错误；迈尼昂 pid215698 的目标潜力=**87**（旧最终真实读回86），FIFA14原始属性未动（原版综合起点57）。旧库中Maignan到过86只是写坏位的复合值，不是正确字段。

### 3.2 成长机制（静态反编译）

- 新建 `fixtures` 证据见 `growth/REPORT.md`，来自 `libFIFA14_live.so`/Ghidra：
  - 比赛后 `0x00463b84` 计算 `level_up_xp`：`delta=int(XP_EARNED * growthF * matches * teamF * ratingMult * rating/AVG_RATING)`，其中 `growthF=0.05+DIST*(potential/age)`（非下降阶段）。
  - 训练 `0x005c1f9c` 用 `TRAINING_ATTEND_XP` 加 `level_up_xp`，不读 `XP_EARNED`；`0x005c090c` 用 `TRAINING_ATTRIB_XP_OFFSET` 给各训练属性加属性XP，也不读 `XP_EARNED`。
  - `0x00467178` 只有 `level_up_xp≥1000` 且 `overall<potential` 时才把达到1000的属性XP转成 `attr_xp/100` 点属性，然后清 `level_up_xp`；到潜力即硬停。
- 因此只把 `XP_EARNED` 乘大并不等于综合19倍，真正瓶颈是属性XP。最终 OBB 同时加速门槛与训练：

| OBB键（等长原地替换） | v4值 | 最终值 | 效果（静态） |
|---|---:|---:|---|
| PLAYER_GROWTH_XP_EARNED_MULTIPLIER | 0.5 | **9.5** | Maignan评分65每场约8→167 `level_up_xp`；1000门槛约125→6场 |
| TRAINING_ATTEND_XP | 100.0 | **300.0** | 训练门槛XP/节约44→132，约8节到1000 |
| TRAINING_ATTRIB_XP_OFFSET | 10 | **90** | 受训属性XP/节约18–37→93–111，约10–11节产出一批+10该属性 |
| PER_WEEK_SCOUT_CHANCE_OF_FIND | 13 | **99** | 球探发现速度约7.6倍（仅是辅助） |
| RATING_DIFF_FOR_CPU_SCOUT | 40 | **99** | 放宽CPU球探/引援范围（既有v4方向） |
| MAX_PLAYERS | 30 | **60** | 容纳52–53人阵容 |
| IDEAL_NUM_PLAYERS | 23 | **50** | 让52–53人阵容略高于理想值2–3人，鼓励CPU卖人/买卖轮换；若实际过猛可改52或53趋于稳定 |

- `MAX_PER_TEAM_BUYS/SALES`保持3（不回到曾疑引发闪退的12）；`DIST_FROM_POTENTIAL`0.6、`TEAM_PRESTIGE`0.7、评分参数等不动。最终 OBB 相对 v4 全文件仅 **10个字节** 不同，全在 CAREER 配置文本；大小/偏移不变，MD5 `2319dd…`。
- 对 Maignan 的静态估算：18岁、初始57、潜力87、评分65，门槛约6场解锁、训练约8节满足门槛，聚焦GK关键属性约30–40节训练（不是实测）可望逐步到87；正常比赛也会给属性XP，实际更快/更慢取决于出场、训练与结算。会全局作用于受训/出场球员，不只Maignan；想减小全局影响可把 XP_EARNED 改 `2.0`（约24–35场门槛），训练两项保持即可。
- **必须真机验证**：开档 Maignan 当前是否57、真实潜力是否读到87、若干场/训练节后的 overall 斜率、是否到顶及是否出现个别属性越过潜力（算法是加前检查、非硬钳）。

---

## 4. 已实际验证 vs 尚需真机

### 已直接验证
- 最终三文件大小/MD5。
- 1,826 已有球员属性块恢复正确、真实潜力到目标；16,282 新球员52B块与所选donor逐位一致（只差目标位置top4与潜力）；全部16,282 DOB保留。
- 主/New `teamplayerlinks` 均33,394行且严格按 `(teamid,playerid)` 升序；旧17,112行作为多重集合全保留；新球员各恰一条；631队52–53人、队内球衣不重复；两库全部球员姓名正常解析；19万多记录字符串指针与3,022个schema指针正确重定位。
- 最终DB/OBB部署脚本在 emulator-5554 (Android11 x86) 上实际推送成功，设备端 `md5sum` 与本地三者一致（日志 `deploy_emulator.log`）。
- OBB 相对 v4 只差10字节，7个配置键值回读符合上表。

### 未完成/限制
- 原小米平板4（ADB serial `89e96829`）当前不在线，ADB上是另一台无FIFA的小米设备。
- x86 Android11 模拟器能安装FIFA14，但启动时在 `libndk_translation` 的 `GLThread` 发生原生 SIGSEGV（ARM转译器问题），不能进UI；故没有实际赛季/训练/转会窗口观察，也没有新截图。静态与数据库验证不等于游戏实测。
- 新球员模板是基于欧洲数据库细项+国籍/肤色代理的近似，不是逐个球员的真实3D脸；730人无细项向量。
- 没有修改APK：本次核心改动落在游戏DB与OBB；现有改号/改能力APK仍可用，不需要重装。

## 5. 部署（真机）

```powershell
# 连接原平板并确认 adb devices 后；脚本默认要求设备有 root/su
python D:\FIFA14\work\career_fix_final_20261219\scripts\deploy_career_fix.py --serial 89e96829
```

- 脚本先本地校验MD5，再停FIFA、推送两库和OBB、备份旧库（`*.bak_before_20261219`）、保留属主权限、设备端再MD5核对。默认会备份旧OBB为 `.bak_before_20261219`，需要约1.4GB额外空间；可加 `--no-backup-obb`。
- 原厂/Magisk授权可能弹root确认。只测DB可加 `--no-obb`。
- 首次进入游戏前建议先把旧 `SAVECAREER.*` 移走备份，再新开生涯。若真机发现异常，用设备内 `.bak_before_20261219` 回滚两库和OBB并重启。

## 6. 可复现路径（均在 `work/fix_20261219/`）

- 球探模板：`donor/prototype_match.py` → `donor/donor_assignment_v2_keep_pot.csv`；结果与消融见 `donor/REPORT.md`、`metrics_v2_keep_pot.json`、`weishihao_candidates_keep_pot.csv`。
- 修正已有/新球员潜力与模板：`build_career_fix.py --donors donor/donor_assignment_v2_keep_pot.csv --out final_prelink`。
- 转会分配/链接数据：`transfer/make_assignment.py` → `transfer/assign_links.csv`、`team_sizes.csv`、`assign_stats.json`。
- 扩表与指针重定位：`lead_insert_links.py`（使用 `transfer/db14.py` 的schema指针检测；结合最终prelink与最新assign），输出 `lead_insert_linked/`，即交付两库。
- OBB：`growth/make_recommended_obb.py` 生成成长推荐版，再由 `build_final_obb.py` 在同一份上补 `MAX_PLAYERS=60`、`IDEAL_NUM_PLAYERS=50`，输出 `modified_copy_20261219/…obb`。
- 完整校验：`validate_final.py` → `validation_final.json`；最终日志 `validate_final.log`；部署烟测 `deploy_emulator.log`。
