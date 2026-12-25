# 架构（ARCHITECTURE）

## 分层

```
Android WebView (MainActivity.java, assets/)
  └─ src/web/index.html + style.css + app.js      UI / 状态机 / 对话框
       └─ src/web/engine.js                       纯逻辑引擎（无 DOM、可 Node 执行）
            └─ data/replica_data.js (window.REPLICA_DATA)   导出快照
```

没有构建期 JS 打包器、没有运行时第三方库、没有网络调用。数据是一个约 17 MB 的 JSON（同时提供 `window.REPLICA_DATA=...;` 版本，Android WebView 通过 `<script src=...>` 载入）。

## 代码布局

| 文件 | 作用 |
|---|---|
| `src/tools/export_data.py` | 从旧项目两个 `fifa.db` 的字节表只读导出；生成 `data/replica_data.json` 与 `.js` |
| `src/web/engine.js` | 世界构建、赛程、阵型、比赛、伤病、身价、号码、转会、球探、赛季末 |
| `src/web/app.js` | 9 个页面、原生 `<dialog>` 模态、事件委托、localStorage 存档与 toast |
| `src/web/index.html` / `style.css` | 单页外壳、深绿球场主题、响应式与打印式布局（主要针对 1920×1200 横屏） |
| `src/android/java/.../MainActivity.java` | WebView：JS+DOM Storage、console→logcat、硬件返回键回调 `window.__replicaBack()` |
| `src/android/AndroidManifest.xml` | 竖屏锁定经 Activity 的 `screenOrientation=landscape`；allowBackup=false；无 uses-permission |
| `src/tools/build_apk.py` | 无 Gradle 的 APK 构建/签名/安装脚本 |
| `tests/*.js` | Node 断言 + jsdom；不需要真机 |

## 启动流程

1. `init()`：从 `localStorage['fifa14replica.career.v1']` 读旧生涯（若存在），加载世界并恢复当前页面状态。
2. 开始页会按存档恢复上次联赛/球队选择；新的选择在保存后不会被 `showStart()` 重置（回归用例：ui.flows）。
3. 开始新生涯调用 `E.startCareer(world, teamId, {seed})`：初始化球队、预算、阵型 4-3-3、默认战术、号码规则、赛程与空统计。
4. 已保存的生涯经「继续生涯」进入总览；每步改状态后 `saveState()` 全量序列化。

## 状态模型（version 1）

生涯状态单对象，存档在 WebView localStorage，约几十 KB 到 1 MB 级。重要字段：

| 字段 | 含义 |
|---|---|
| `teamId, leagueId, seasonStartYear, seasonIndex, week` | 球队、联赛、真实年份（2013...）、赛季计数、已赛轮数 |
| `squads` | 只含当前联赛球队的 20 支现役名单（转会会增删）；外部球队名单按原始 `world.squads` 取 |
| `playerTeam` | 球员→新球队覆盖（仅转会过的人）；`playerTeamOf` 优先用它 |
| `jerseys` | 球员→号码覆盖；`getJersey` 优先用它；换号/转会写这里 |
| `numberRules` | 每队 `{reserved:[], locks:{号码:球员id}}`；米兰默认 `[3,6]` 与 `'2':206058` |
| `stats` | 每球员：出场/首发/分钟/进球/助攻/评分累计/射门/跑动/压迫/黄红/被换下/60 分钟前被换下/伤病周数 |
| `ratingOffset` | 球员→累计 OVR 位移；`effectiveOvr = clamp(round(base ovr + offset),35,99)` |
| `injuries` | 球员→剩余伤停周数；`fatigue` | 球员→0–100 疲劳 |
| `table`, `fixtures` | 当前联赛积分表（补赛前含 `[h,a,hg,ag]`）与 38 轮双循环赛程 |
| `offers`, `transfers`, `news`, `askingPrices`, `listed` | 买方报价、历史转会、新闻、自定义要价、挂牌标记 |
| `scout` | `{rating:12, assignments:[{leagueId,weeksLeft,done,report:[pid]}]}` |
| `seasonEnd`, `lastSeasonReport`, `history` | 赛季总结、上一季报告、历史赛季（年/名次/冠军） |

`world` 是只读的共享数据（players/teams/leagues + `squads` Map），`state` 是可变存档；`effectiveOvr` 只在读时叠加 `ratingOffset`，不会改原 `attrs` 或 `p.ovr`。

## 周推进（`advanceWeek`）

1. 从 `state.fixtures[state.week]` 取本轮 10 场。
2. 用户所在场：`simulateMatch` 用详细引擎（阵型适配、选 XI、xG、Poisson 进球、手球判罚、点球、黄红牌、自动换人、评分、体能、关键事件）。
3. 其他 9 场：`simulateQuick` 用快速引擎（仅 xG、比分、进球/助攻/最小统计），不输出逐分钟事件。
4. `addTableResult` 更新积分/净胜球；`recoverAndTickInjuries` 将伤停周数 -1、疲劳 -22；随后对当前联赛全部球队滚一遍 `weeklyInjuryRoll`。
5. `state.week++`；若达到 38 轮则 `finishSeason`：生成本季排名、全 32,564 人的 `ratingOffset` 调整与 topGainers/topDecliners，并写 `state.seasonEnd`。
6. UI：`advanceGame` 还调用 `tickScout` 与（转会窗开着时）`generateOffers`，保存并刷新页面；有用户比赛时弹出比赛报告，弹窗关闭后若赛季结束则弹赛季总结。
7. 赛季总结的「进入下赛季」调 `startNextSeason`：年份 +1、`seasonIndex` +1、清空本轮赛季统计/伤病/疲劳/报价、重算赛程和积分表，并按名次给预算奖励。

## 九个页面

总览 · 阵容 · 战术 · 转会 · 球探 · 训练医疗 · 赛程 · 积分榜 · 资料。

- 总览：下一场、赛季进度、规则、训练医疗摘要、伤病房、待处理报价、新闻、队内最佳得分手。
- 阵容：搜索、位置筛选、25 细项 + 潜力、赛季统计、疲劳条、号码、号码规则入口、球员详情；详情内可改号/要价/挂牌。
- 战术：8 个阵型卡片 + 可点击球场（11 个 slot 按 x/y 绝对定位）+ 4 个滑块（压迫、防线高度、宽度、节奏）和 3 个预设。
- 转会：引援市场/出售·报价两个子页；市场搜索、位置筛选、排序、身价拆解与报价；待处理报价「提出要价」；自定义要价表。
- 球探：选联赛、派一名球探（3 周、€1.5M）、倒计时、最近报告候选。
- 训练医疗：队医/体能教练升级（8.5M/6.9M 起）、轻/标准/高强度（×0.72/1/1.5）、伤病房、伤病史、风险模型说明。
- 赛程：轮次下拉的本轮结果；我的赛程；推进按钮。
- 积分榜：同分按净胜球、进球数；我的球队高亮。
- 资料：数据、规则年代、隔离与身份、历史赛季、限制与重置。

## Android 外壳与隔离

- 包名 `com.xidear.fifa14replica`，Activity `.MainActivity`，`forced landscape`，minSdk 23 / target 35。
- `WebSettings`：JS、DOM Storage；`WebViewAssetLoader`/`file:///android_asset/` 加载内置资源；console 日志前缀 `[REPLICA]`→logcat `ReplicaWebJS`。
- 硬件返回：JS 的 `window.__replicaBack()` 若发现 `<dialog open>` 则关闭并返回 true；否则非总览页返回总览；否则允许 Activity 默认回退。
- `AndroidManifest.xml` 没有 `<uses-permission>`；`allowBackup=false`。
- 不动原版：新包从不打开 `/storage/emulated/0/Android/data/com.ea.game.fifa14_row`；原版的 DB/存档 md5 测试前后相同。

## 构建链（无 Gradle）

`python3 src/tools/build_apk.py [--install]`：

1. 把 `src/web/*` 与 `data/replica_data.js` 复制到 `build/assets`。
2. `aapt2 compile` 处理 res，`aapt2 link -A assets` 生成 base APK。
3. `javac --release 8` 编译 Java（含 aapt2 生成 R）；`d8 --min-api 23` 生成 classes.dex。
4. `zipalign` → `apksigner sign`（复用旧项目 keystore：`KEYSTORE` 环境变量可覆盖，默认 `~/.config/fifa14-jersey/release.keystore`；密码从环境/ `password.txt` 读，不写进仓库）→ 回写 `build/SHA256SUMS.txt`。
5. `--install` 时 `adb -s $SERIAL install -r`（默认 serial 89e96829）。

`ANDROID_HOME` 默认 `/opt/homebrew/share/android-commandlinetools`；`JAVA_HOME` 默认 `/opt/homebrew/opt/openjdk@21`。SDK 的 build-tools 中需要 `aapt2`、`d8`、`zipalign`、`apksigner`。

## 设计取舍

- **纯函数引擎**：`engine.js` 可在 Node 快速验证；UI 只做渲染和事件，避免 jsdom 中依赖真实布局。
- **不重写属性**：赛季动态只累积 `ratingOffset`，这样原始数据库和 `attrs` 可回溯；代价是细项数值不会随赛季变化。
- **原始数据 + 派生态分离**：`data/replica_data.js` 不写入生涯变化。
- **事件级模拟**：用可解释的 xG、Poisson、加权射手/助攻与参数化跑动统计换取无依赖、秒级推进赛季；不假装是 3D 比赛。
- **兼容老 WebView 86**：UI 不依赖构建工具/现代 CSS 容器查询；`<dialog>` 在 WebView86 支持（真机验证），`<dialog>` 关闭事件与重开模态都做过真机路径。
