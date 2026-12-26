# FIFA14 内置改号（v0.2：改在 FIFA14 自己窗口里）实测记录 — 2026-12-25

目标：把改号做进 **FIFA14 本体**，不是在 FIFA14 旁边再装一个「改号软件」。v0.2 起桌面上只有原来的 `FIFA 14` 一个图标；`Fifa14Activity` 自己的窗口里多了一个「改号」控件；点它才打开号码名单，返回后还是原来的游戏画面。

CLI 概述见 [fifa14-apk-plus/README.md](../fifa14-apk-plus/README.md)；最新成品是 [`fifa14-apk-plus/apk/fifa14-plus-v0.20.apk`](../fifa14-apk-plus/apk/fifa14-plus-v0.20.apk)；v0.19 及更早被 v0.20 替代。

## 1. v0.2 改了什么

- `Fifa14Activity.smali`：在 `onResume()` 的 `invoke-super …MainActivity->onResume()` 之后插入一行 `invoke-static {p0}, Lcom/zcode/jersey/GameEntry;->install(Landroid/app/Activity;)V`。
- 新 `GameEntry.install(Activity)`：`activity.addContentView(button, params)` 把 `TextView` 直接加入 **Fifa14Activity 自己的 Activity 窗口**。位置 `Gravity.END|CENTER_VERTICAL`、右侧 4dp、圆角绿色「改号」；`setTag("zcode_jersey_entry")`，onResume 重入时复用同一 view，不重复添加。
- 这是 Activity 的普通子 View，不是 `WindowManager.addView` 的悬浮窗；不需要 `SYSTEM_ALERT_WINDOW` 权限，不启 Service。点它用显式 Intent 开 `JerseyActivity`，同 task、同进程；「返回游戏」`finish()` 回原 `Fifa14Activity` 原画面。
- `AndroidManifest.xml` 只加 `READ_EXTERNAL_STORAGE` 与 `com.zcode.jersey.JerseyActivity`：**无 intent-filter、`exported=false`、无 taskAffinity**，不是 LAUNCHER。`aapt2 dump badging` 的 launchable-activity 只剩 `com.ea.game.fifa14.Fifa14Activity`（1 个）。
- APK 加 `classes2.dex`（70,640 B）：7 个旧 `jersey-app` 存档/索引/规则类 + 重写的 `JerseyActivity` + `GameEntry`。没有改 `libFIFA14.so`、`fifa.db`、OBB、资源值。
- v0.2 相对 v0.1 还改了编辑器：去掉「打开 FIFA14/关闭」，换成「返回游戏」（`finish()`）；完成对话框加「返回游戏」；提示改成从 FIFA14 内按钮打开；不重设 focus 的旧问题已保留修复。
- v0.1 的实际测试：同签名 install -r → Activity 干净打开不弹键盘 → #1→#2 → md5 `b847…` → 恢复 `07dd…` → 重开 Fifa14Activity 到主菜单（v0.1 的数据和改号功能已验）。v0.2 是同一套代码加新入口，见下面 v0.2 专门回归。

## 2. 功能（改号部分）

1. 读最新 `SAVECAREER.*`，从存档头取当前队（本机队 47，米兰）；名单 23 人按号码排序。
2. 球队筛选/切换；球员模糊搜索跨全存档；清空回到本队。
3. 输入新号 1–99；被占用自动与对方互换。保存 `.bak_jersey`（若不存在）→ 重算整档 CRC-32 → 临时文件替换 → 逐字节回读校验。
4. 号码保护规则（旧 App 的 `队号|保留空号|号码=球员ID` 格式）；恢复备份；刷新。
5. 无需 root 读写；有 root 时「完成」可弹「强退游戏/返回游戏」；无 root 直接完成，回游戏读取生涯。
6. 只在存档上改号，不改两个 `fifa.db`、不改 .so。

## 3. 签名与数据迁移（v0.1 首次安装时已做，v0.2 沿用）

原版签名无法保留，本 APK 用改号 App 的本地证书重签（`CN=FIFA14 Jersey`, SHA-256 `04:62:67:E8:34:C6:96:01:02:02:9D:A1:9B:F3:02:C3:77:C2:54:16:10:F2:B6:66:6F:04:06:BD:C0:62:8B:79`）。**原版 → 本 APK 不能覆盖安装，必须卸载重装**；直接卸载会删存档、两个 db 与 1.4GB OBB，先完整备份。

实测平板 `89e96829`（Android 10 / Mi Pad 4）：

- 先 `am force-stop com.ea.game.fifa14_row` 和旧 `com.zcode.jersey`；旧 App `disable-user`，Magisk 模块 `fifa14_jersey_auto/disable` 已建。
- 完整 root tar 备份：`/data/local/tmp/fifa14_pre_plus_20261225.tar`，3,378,066,432 B，md5 `665ac066a89ffdf76c3d8725b0902433`，含 app data、device-protected data、`Android/data`、`Android/obb`、旧 base.apk。Mac 副本在 `work/fifa14_apk_patch/fifa14_pre_plus_20261225.tar`（不在 git 中；2026-12-27 清理已删，设备上的 tar 仍在）。
- 原版 UID 10245 → 卸载 → 安装改版（UID **10249**）→ 恢复 tar 的 data/user_de/Android data/obb → `chown 10249`、`restorecon -R`、修 `data/data/…/lib` 符号链接。
- 恢复后校验：main db `597f52d0883372c636c5328d25eed7cc`，New DB `7a145b18737be40a086405032283253d`，`SAVECAREER.24.12.2026.21.13.51` `07dd4e84751830807b3435291bfbb18c`；与卸载前一致。
- 旧 `.bak_jersey`（`988bd9949676536848fb70ee3f09da7c`）保留为 `…bak_jersey.pre_plus_20261225`；当前 `.bak_jersey` 是当前 `07dd…`。
- Magisk 给新 UID 10249 policy=2；旧 UID 10246 记录还在。
- v0.1 → v0.2：同证书 `adb install -r` 成功，UID 仍 10249。 Android 每次更新仍会换 `/data/app/…==` 路径并自动更新 data/lib 符号链接：之前核对过 `/data/app/…-bair-Dt2qT6KsIbapbU7qA==/lib/arm`，v0.2 现为 `/data/app/com.ea.game.fifa14_row-YnCvV7IDzAFGiu9WkLOS5A==/lib/arm`，`readlink data/data/…/lib` 已确认指对。

## 4. v0.2 真机回归（与 v0.1 的差别就是入口）

1. `adb install -r fifa14-plus-v0.2.apk` 成功；当前安装 APK sha256 = `58d7ec2f…`，存档 md5 仍 `07dd…`。`aapt2 dump badging`：launchable-activity **只剩** Fifa14Activity。
2. 启动原 `Fifa14Activity`（过已知 `false/false` 弹窗 & 标题继续）→ 主菜单**右侧中部出现「改号」**（控件 bounds `[1815,568][1913,631]`，分辨率 1920×1200）。截图 `screenshots/v02_mainmenu_button.png`。
3. 点该「改号」→ 进入 `JerseyActivity`（`mResumedActivity` 同一 task `t1207`、同一进程 pid 1722）；列表队 47 · 23 人 · 校验✓；界面顶部只留 球队/刷新/号码规则/恢复备份/返回游戏。截图 `screenshots/tablet_roster.png`。
4. 点 Marco Amelia #1 的「改」→ 输入 2 → 确定：`write: direct verified OK in 224ms`，`apply … #1 -> #2 (swap with Mattia De Sciglio) ok=true`。md5 `07dd4e84…` → `b8470c4b…`；名单变 #1 De Sciglio / #2 Amelia。截图 `screenshots/tablet_swap_done.png`。
5. 点编辑器「返回游戏」→ `mResumedActivity` 回 `Fifa14Activity`（同一 task、原主菜单画面），「改号」仍只有一个（uiautomator 计数=1）——没有重复视图。
6. 从主菜单：进行游戏 → 经理模式 → 读取选项 → 继续职业生涯 → 阵型设置 → 球队管理。**De Sciglio 球衣号码显示 1**（`screenshots/ingame_desciglio_1.png`，同时能看到右侧「改号」控件）。
7. 在阵型设置里再点「改号」→「恢复备份」→ md5 回到 `07dd…`；「返回游戏」回到原阵型画面；`am force-stop com.ea.game.fifa14_row` 后 md5 仍 `07dd…`（避免旧内存状态写回）。两个 db 仍 `597f…` / `7a14…`。截图 `screenshots/v02_restored_after_swap.png`。
8. 最终在平板：v0.2 哈希与安装 base.apk 哈希一致；存档 md5 07dd、被 force-stop，无进程处于会重写的中间态。
9. 同逻辑的字节级样本（Android 14 模拟器，非平板档）：`save_after_rules.bin` → 交换 #1/#2 后恰改 2 个 roster flags：`0x8b0c 01→02`、`0x8bdc 03→00`；尾部 4B CRC 从 `4ad87779` 变 `30cd33fc`（非反射 CRC-32，poly 04C11DB7，小端存），其余 3,423,794 B 全同。
10. 当前设备日志在 [`fifa14-apk-plus/evidence/jersey_tablet.log`](../fifa14-apk-plus/evidence/jersey_tablet.log)（看到 23:45:59 的 direct verified OK / apply ok=true 与 23:48:37 restore ok=true）。

## 5. v0.2 APK 与构建

- 最终测试成品：**16,362,401 B，SHA-256 `58d7ec2fe4d5f721575e68cbdb193fbc318e8d7bb8cab0b5c7d01bf63fceb202`**。
- 基座：16,289,280 B，SHA-256 `9eb3ee787613c2803cd9ea61f34f5c90a7a294b5a42ead97e36015b26ff33636`。
- `apksigner verify`：v1/v2/v3 true，1 signer。`aapt2 dump badging`：同包名，targetSdk 18，**1 个 launchable activity** `com.ea.game.fifa14.Fifa14Activity`。
- `build_apk.py` 现在会：apktool 解码 → 改 manifest（非 launcher JerseyActivity）→ 用 `patch_smali()` 给 `Fifa14Activity.onResume` 插 `GameEntry.install` → javac+d8 → apktool 打包 → 加入 `classes2.dex` → zipalign → apksigner。本次产出的 v0.2 即上机测试的文件。构建日志 `evidence/build_v02.log`。

## 6. v0.2 边界

- 改号入口是 `Fifa14Activity` 自己窗口里追加的普通 TextView，**不是** EA `.apt` 脚本里的 Native 菜单项；但已无第二桌面入口/第二 app，不申请悬浮窗，不走 WindowManager overlay。
- 只改存档；不改变游戏转会时 EA 的自动选号逻辑；转会/新签约后还可能需手动改或应用「号码规则」。
- 改能力编辑器未并入；原独立改号 App 仍在旧项目里。
- 只在 Mi Pad 4 / Android 10 / 原版 1.3.6 验证；其他设备/OBB/targetSdk 未验证。


## 7. v0.3：号码永久保护（2026-12-26）

- 交付：`fifa14-apk-plus/apk/fifa14-plus-v0.3.apk`，16,366,497 B，SHA-256 `e176fbedc5de86b431be66c1a96a46b64e5d113e9ab47c9a3ebde714acb1dd0c`。同签名 `adb install -r` 到 v0.2；UID 10249、`lib` 符号链接随 Android 自动更新，安装后 `pm path` 确认 `/data/app/com.ea.game.fifa14_row-SC44CdU1alazNDD4b_pGaQ==/base.apk`，其 sha256 与成品一致。
- `GameEntry.install()` 现在在 Fifa14Activity 窗口里放一个竖向两格 panel：`换号`（bounds `[1765,533][1913,596]`，打开 JerseyActivity）和 `号码保护`（`[1765,603][1913,666]`，弹「号码永久保护」）。仍不是新增 LAUNCHER，`aapt2 dump badging` 只有 Fifa14Activity。
- 号码保护弹窗：显示当前球队（Milan 47）；「选择球队」打开全量球队列表（实测选 `1. FC Kaiserslautern (29)` 后标题与输入更新，选后未保存即取消）；EditText 可输入一个或多个 1–99 号码（`2` 与 `2,6` 都实测）；「保存并执行」把该队号码加入 `number_rules`（保留其他队的 vacant/locked），马上调 `NumberRules.apply`。
- 实测 保护 #2：`保留 #2：Mattia De Sciglio #2→#3`，存档 md5 `07dd4e84…`→`35cae40ff950fa7f233c053e642cef18`。与 07dd 的字节 diff 恰 5 个：offset 35805 一个 roster flag（2→3）+ 尾部 4B CRC；没有动队伍/阵容字节。经「读取选项 → 继续职业生涯」后，阵型设置里 De Sciglio 球衣显示 3；换号名单 #1,#3,#4,#5…，没有 #2。
- 自动规则：`GameEntry.install()` 每次 Fifa14Activity.onResume 读取 prefs 中已存 `number_rules` 并在线程里 `NumberRules.apply`。实测在换号里把 Marco Amelia #1 → 受保护 #2（写盘 md5 由 `35ca…`→`c32dfc…`），点「返回游戏」后无其它手工操作，log 自动 `onResume enforce rules: … 保留 #2：Marco Amelia #2→#6`，md5 变 `13f9f8…`；换号名单里 #2 消失、Amelia 到 #6。再输入 `2,6` → `保留 #6：Marco Amelia #6→#8`（md5 `466a0d85…`）。
- 测试结束清理：编辑器「恢复备份」回 `07dd…` → force-stop → 用 root 删 `shared_prefs/jersey.xml` 的 `number_rules`（保留 team_id=47）→ 重开 Fifa14 主菜单；md5 07dd、main db 597f52d0…、New DB 7a145b18…，无残留规则。
- 新证据截图：`screenshots/v03_mainmenu_panel.png`（两格入口）、`v03_protect_dialog.png`、`v03_protect_force_result.png`、`v03_team_picker.png`、`v03_team_selected.png`、`v03_ingame_de_sciglio_3.png`、`v03_roster_no2.png`、`v03_multi_protect_result.png`、`v03_auto_enforce_roster.png`。日志 `evidence/jersey_tablet.log`（00:14:04 enforce、00:15:55 `nums=2,6`）。
- 本阶段只完成换号入口 + 号码永久保护；其余目标仍在 todo（动态身价/OVR/伤病/国家队等）。


## 8. v0.4：限时号码窗口 + 锁定号码（2026-12-26）

- 交付 `fifa14-apk-plus/apk/fifa14-plus-v0.4.apk`：16,370,593 B，SHA-256 `fefeb4e9509e5fd32557c865745100b349621bcad1c1516089283cf331505aa1`；安装到平板后的 base.apk sha256 相同。
- **限时号码窗口**：原生存档头 28 起有游戏日期文本（这份档是 `14/9/2013`，同一处还有真实时间戳 `24/12/2026 21:53`；代码只取第一处无时间的日期）。`NumberWindow` 把窗口定义为夏窗 7/1–9/15、冬窗 1/1–2/1；编辑器状态行显示窗口状态，窗口外 `askNumber` 直接 toast 并不弹号码框。实机：状态行 `号码窗口：夏窗开放（至 2013-09-15）`；临时改这条日期（等长 ASCII `1/10/2013`，offset 28，改后重算 CRC；md5 `ef8bd2fe…`）并点刷新，状态变 `号码窗口：已关闭（2013夏窗 7/1–9/15、冬窗 1/1–2/1）`，点改后 toast 同样内容、没有号码框。测完恢复 07dd。
- **锁定号码**：号码保护 dialog 的 neutral 按钮「锁定号码…」→ `AlertDialog.setItems` 列出本队 23 人 `#号 姓名 (pid)` → 选 Mattia De Sciglio（#2，pid 206058）→ 输入 2 → 写 `47||2=206058`（prefs number_rules）并调用 `NumberRules.apply`，返回「规则已满足，无需改写存档。」
- **锁定自动恢复**：随后「换号」把 Amelia #1→#2，自动交换后 De Sciglio #1、Amelia #2。点「返回游戏」触发 onResume → log `给 Mattia De Sciglio 让出 #2：Marco Amelia #2→#3 锁定 #2 → Mattia De Sciglio（原 #1）`，md5 b8470c4b…→4b6732ab…；名单 #2 De Sciglio、#3 Amelia。实测后「恢复备份」回 07dd、force-stop、清 number_rules，重开主菜单。
- v0.4 截图：v04_number_window_status.png、v04_protect_dialog_lock_button.png、v04_lock_player_picker.png、v04_lock_number_dialog.png、v04_lock_enforce_roster.png、v04_window_closed_status.png、v04_window_closed_toast.png。
- 目前号码系统已覆盖：永久留空、保留空号、锁定号码、锁定后突袭自动恢复、队友自动换号、按真实存档日期限时窗口。


## 9. v0.5：FIFA14 窗口内「现代足球」中心（2026-12-26）

- 交付 `fifa14-apk-plus/apk/fifa14-plus-v0.5.apk`：18,968,039 B，SHA-256 `167a5f3e3b4f7d2327bb47fa955277b5a78213c41fdb85475b578276675c281f`；安装后 base.apk sha256 相同；`aapt2 dump badging` launchable-activity 仍只有 Fifa14Activity。
- `GameEntry` 右侧面板加第三格「现代足球」（bounds [1765,638][1913,701]）→ 新 `ModernActivity`（exported=false，同 task）→ WebView `file:///android_asset/modern/index.html`；顶部绿栏 title + 返回游戏，系统返回也 finish。
- 复制已验收的 Replica v0.2 引擎及数据到 `fifa14-apk-plus/assets/modern/`（engine.js/app.js/style.css/index.html/match3d.js/vendor + replica_data.js 17.8MB）。build_apk.py 解码后复制 assets、manifest 加 ModernActivity、打包。总 APK 18.97MB。
- 平板实测：主菜单三格；点现代足球，logcat `FifaModern: [REPLICA] ready 32564 631`；开始新生涯 Italy Serie A/Milan → 总览 2013/14 第1/38轮，预算 €41.6M，队医15/20、体能13/20、伤病0人、号码窗口开放。顶部 tabs：阵容/战术/转会/球探/训练医疗/赛程/积分榜/赛事/俱乐部/资料。
- 平板点转会：15,997名可搜索球员、夏窗剩30天；点 Messi 的报价 → 基础身价(能力/年龄/潜力) €53.1M；赛季表现×1；购买球队关系×1；购买紧迫性×1；球员本人意愿×1；卖方心理总价 €53.1M；可填写报价/提交/租借一季。实测截图 83/84b。
- 点「返回游戏」后 mResumedActivity=Fifa14Activity；07dd 存档 md5 未变；三格入口存在。重跑 Replica engine.test.js → PASS 53 checks；ui.smoke.test.js → UI SMOKE PASS。
- 边界：这是一个同 APK 窗口内的**独立 modern 状态**（WebView localStorage），还不与原 FIFA14 生涯存档/预算合并；国家队/洲际杯/2026 64队世界杯等仍未确认/补齐。
- 截图：v05_modern_start.png、v05_modern_dashboard.png、v05_modern_transfer_page.png、v05_modern_value_breakdown.png、v05_back_to_fifa_menu.png。


## 10. v0.6：可配置死敌转会规则（2026-12-26）

- 交付 `fifa14-plus-v0.6.apk`：18,968,039 B，SHA-256 `33a476491769cf9b95af3b313a839b15c686cd97e13a88fc70f1b0463877ac5c`；安装后 base.apk sha256 相同。
- 引擎：`state.rivalRules` 以 `minTeamId-maxTeamId` 为 key；`rivalRuleFor/isRivalBlocked` 先于默认死敌 +18% 生效。block 使 `relationshipFactor` 标记 blocked；premium 以用户 pct 替换默认死敌/同联赛/跨联赛的关系系数（其他豪门 +5% 等仍照常叠加）。`attemptBuy`、`generateOffers` 过滤、`respondToOffer`、`loanIn`、`loanOut` 都接入 block。
- 页面：转会页右上「死敌规则 N」按钮 → 弹窗选两队/模式/百分比；默认 Milan↔Inter；可列出并删除规则。实测将 Milan↔Inter 设 永不交易 并保存，再用搜索框搜 `Samir` 打开 Inter 门将 Samir Handanovič：五因子显示「死敌规则：Inter ↔ Milan 永不交易」，提交 €25.8M 报价被 toast 拒绝、预算 €41.6M 不变；重开弹窗显示已配置 1。
- 再将同一对改为 必须溢价 25%（默认值）保存：五因子显示关系系数 1.3（+25% 且含豪门 +5% → 1.3125 四舍五入）、正式要价 €33.5M（之前 €25.8M）。之后关闭弹窗「返回游戏」→ Fifa14Activity，原存档 07dd、三格按钮不变。
- `tests/rival_rules.test.js`：10 项全部 PASS（默认 18%、block symmetric、买/租、40% 自定义、AI offer 过滤、pending offer 拒绝、删除恢复默认）。原 53 项 engine tests 重新 PASS（evidence/engine_v05_rival_tests.log）。
- 证据：v06_rival_rules_modal.png、v06_rival_mode_block_selected.png、v06_rival_block_saved.png、v06_block_value_breakdown.png、v06_block_reject_toast.png、v06_premium25_saved.png、v06_premium_breakdown.png；日志 rival_rules_test.log / build_v06.log。
- 仍缺：国家队/洲际杯/2026 64队世界杯、AI 俱乐部之间频繁转会、现代状态与原版生涯合并等。


## 11. v0.7：国家队模式 / 欧洲杯 / 美洲杯 / 亚洲杯 / 64 队世界杯（2026-12-26）

- 交付 `fifa14-plus-v0.7.apk`：18,976,301 B，SHA-256 `454709471614080c10ec76ee53542daaaf8c552b5fa5f49f4d7225c9db725782`；安装后 base.apk sha256 相同。
- 新增 `assets/modern/nations.js`：从 FIFA14 主库 T66 的 countryid/name/continent 表生成 `nat→国家/大洲`（nat=countryid−1），152 个国家码、117 国有≥11 球员；四个杯赛名额/大洲/联赛池；23 人默认名单、综合=top11 平均 OVR、toggle、16 队淘汰、64 队 6 轮淘汰、泊松进球 + 点球。国家视角为独立现代状态，不改原版。
- `app.js` 新增 国家队 tab、候选/搜索自动名单、四杯卡片、轮次比分表、租用 `state.national`；`ensureState` 自动补默认 Italy 23 人。`index.html` 在 app.js 前加载 nations.js。
- 测试：national_teams 33 checks PASS、nationals_ui smoke PASS、replica_engine 53 PASS、rival_rules 10 PASS。
- 平板：Italy → 2026 世界杯 64 强32场 → 6 轮冠军 Italy；切换 Japan → 23 人(77.64)，Kagawa 移出 22/23 + tost 已移出大名单，再加入 23/23；亚洲杯16强→决赛 Korea Republic 3:0 Indonesia 冠军。返回 Fifa14Activity，原档 07dd。
- 证据：`screenshots/v07_*.png`，`evidence/national_teams_test.log`、`nationals_ui_test.log`、`build_v07.log`。


## 12. v0.8：AI 俱乐部间频繁转会 + 全俱乐部青训（2026-12-26）

- 交付 `fifa14-plus-v0.8.apk`：18,976,301 B，SHA-256 `63b7a46c9980a68d85991f806bad81187f8a79fcac0a21757b98d93aab9cb694`；安装后 base.apk sha256 相同。
- 引擎新增 `runAiTransferWindow`：每次处于转会窗而 `advanceWeek` 后，按 583 家 AI 俱乐部预算自动完成交易；测试 seed 全季 239 笔，覆盖 34 联赛；买家预算扣减，卖家≥19、买家≤29，遵守死敌规则，转会/薪资/所有权一致。`state.aiBudgets` 季前按球队预算重置。
- 引擎新增 `runAiAcademyIntake`：`startNextSeason` 时为 583 家 AI 俱乐部各提拔 1 名 15–20 岁免签少年（583 名，不抢玩家 6 名 youth candidate）。
- UI 在转会页顶部展示 `其他俱乐部转会动态`：本季笔数 + 最近 12 笔；总览过滤 ai-transfer 新闻。
- 平板：Italy Milan 1/38 点推进一周→2/38（夏窗）：显示 52 笔；展开见 Liam Marrs Sunderland→Napoli €7.4M 等，搜索 Liam Marrs 的俱乐部列确为 Napoli。返回 Fifa14Activity，原档 07dd。
- 测试：AI market 20 PASS、AI-transfer feed UI smoke PASS；原 53 + 10 + 33 与 national UI smoke 全部 PASS。
- 证据：`screenshots/v08_*.png`，`evidence/ai_market_test.log`、`ai_market_ui_test.log`、`build_v08.log`。


## 13. v0.9：训练专项、质量/年龄/伤病成长、3D 手势拆分（2026-12-26）

- 交付 `fifa14-plus-v0.9.apk`：18,976,301 B，SHA-256 `2884a2c89f215f930585ad6567382eca4585b2e90bbdb1d99b566bab5e7e5272`；平板安装 base.apk sha256 相同。
- 新增 `state.trainingDrill`（均衡 + 跑位/配合/套边/无球跑位/阵型保持/主动逼抢/主动收缩）、`state.trainingWeeks` 周计数；`advanceWeek` 累计，`finishSeason` 按质量×年龄×伤病出勤换算为定向属性成长并写 `seasonEnd.training`。
- 年龄曲线加强到 ≤18 +2.85 … ≥37 −3.8 OVR/季；测试 seed 五年龄段平均 +3.19 / +2.06 / +0.27 / −0.82 / −2.58；伤病周数对所有球员扣成长。
- 3D 训练赛新增 #match3dSwipe 专用手势区：上滑=射门；左右/下滑=传球；<24px 忽略；`Match3D.classifySwipe` 可单测；按键和按钮仍保留。
- 平板：训练页 8 个专项显示完整；选配合→推进一周→「本季已累计 1 周」「配合 · 1 周」。3D 中重新开球→上滑→「射门！Stephan El Shaarawy」、射门 0–0→1–0；再开球→右滑→「传球给 Mario Balotelli」、射门仍 0–0。关闭 3D→返回游戏→Fifa14Activity，原档 07dd。
- 测试：training_gestures 38 PASS、training_ui smoke PASS；原 53/10/33/20 引擎与 national/ai_market/旧 UI smoke 全 PASS。
- 证据：`screenshots/v09_*.png`、`evidence/training_gestures_test.log`、`training_ui_test.log`、`build_v09.log`。


## 14. v0.10：FifaNative 原生存档桥 + 预算/赛季/阵容合并（2026-12-26）

- 交付 `fifa14-plus-v0.10.apk`：18,980,471 B，SHA-256 `2b5662de1808a7099139ceb8e0f9ccdf5db41a45044e8b7541674acaa18f5613`；平板安装 base.apk sha256 相同。
- `ModernActivity` 注册 `FifaNative` JS 接口；`context()` 从最新 SAVECAREER 只读取球队（47）、日期（2013-09-14）、资金（39372100 → €39.4M）、23 人名单及球衣号；日志 `FifaNative context team=47 funds=39372100 roster=23`。
- 新增 `native_sync.js`：日期→赛季、资金→预算（首次设置；之后同资金不变，有变化才并入差额）、首个赛季对齐、历史赛季冲突报告、阵容快照与重叠/库外统计。开始页可「用原版存档开局」，资料页可「合并原生存档」。
- 平板：资料页合并确认 → 顶部 €41.6M→€39.4M，第3/38轮与训练进度保留，卡片「上次合并 2026/12/26 03:44:53 … 同队球员 10/23，库外 1 人」；重装冷启后预算 €39.4M 与合并时间仍在；原存档 md5 07dd 未变。
- 测试：native_sync 35 PASS、native_ui smoke PASS；原 53/10/33/20/38 引擎与 national/ai_market/training UI smoke 全部 PASS。
- 证据：`screenshots/v010_*.png`、`evidence/native_sync_test.log`、`native_ui_test.log`、`native_bridge_tablet.log`、`build_v010.log`。


## 15. v0.11：俱乐部永久空缺号码 + 新援手动选号 / 老将让号 / 抢号（2026-12-26）

- 交付 `fifa14-plus-v0.12.apk`：18,988,663 B，SHA-256 `edbd29e98ddfb475b4bd1340c8c37e605ae205575847be53c0ca2a6068aeca51`；平板安装 base.apk sha256 相同。
- 默认 6 条：Milan #3 Paolo Maldini、#6 Franco Baresi；Sevilla FC #16 Antonio Puerta；Brescia #10 Roberto Baggio；Napoli #10 Diego Maradona；Ajax #14 Johan Cruyff。资料/阵容的号码设置可勾选/取消、删除、新增；停用/删除即解锁。状态保存在现代 localStorage 的 `state.retiredNumberRules`；v0.10 的 `numberRules.reserved` 自动迁移。
- AC 米兰 #2 内置 bugfix：引擎默认保留给 Mattia De Sciglio (206058)，界面不再提供锁定号码输入框或按钮；原版 Java `NumberRules.apply` 每次执行时强制归位米兰 #2。平板实测用换号把 Amelia 换到 #2 后返回，logcat 自动 `AC 米兰 2 号内置保护：Marco Amelia #2→#3 → Mattia De Sciglio（原 #1）…保留 #3：Marco Amelia #3→#8`；随后恢复备份，存档 md5 回到 07dd。
- 新援不再自动顺位分号：`attemptBuy` / `loanIn` / `promoteYouth` 给本队的号码为 0（待选号）并自动开新援选号。可手选空号；选占用号先弹「老将改号」给原持有人选新空号，再把号码转给新援；「全队号码」可一次手填全队。平板：Chris Day €0.8M 签入后选手动空号 #10；青训 Kévin Appin 选 #7，Robinho 改穿 #13；全队 32 人号码保存。
- 测试：新增 retired_numbers 53 项 + number_ui 38 项；总 242 引擎检查 + 5 UI smoke 全 PASS。
- 证据：`screenshots/v011_*.png`、`evidence/number_tablet.log`、`evidence/retired_numbers_test.log`、`evidence/number_ui_test.log`、`evidence/build_v011.log`。


## 16. v0.12：FIFA14 PLUS 入口并入原版设置页（2026-12-26）

- 交付 `fifa14-plus-v0.12.apk`：19,173,130 B，SHA-256 `205cc6c5651ec16628a46db0c91ba4ce6ebfbdb276bf32fa973834e049cd8b59`；平板安装 base.apk sha256 相同。
- 用户反馈 v0.9 3D 训练截图的绿色 WebView 距 FIFA14 太远、入口不应是另外的悬浮按钮。v0.12：删除主界面上常驻的三个悬浮胶囊；在 FIFA14 原版「设置」页右下角（原「球队更新」格位）覆盖一张同尺寸、同版式的 FIFA14 PLUS 卡片。只有 PixelCopy 检测到设置页激活时显示；主界面隐藏。
- 点卡片：`ModernActivity` 带 `EXTRA_OPEN=numbers`，Web 的 `__openPlusNumbers()` 在页面加载后调用 `switchTab('about')` 并打开号码设置对话框。旧原生「原版换号（直接改存档）」「原版号码保护」移入号码设置底部，经 JS bridge `openJersey()` / `protectNumbers()` 调用。
- Theme：`assets/modern/fifa14plus.css` 覆盖为 FIFA14 银白 topbar/nav、FIFA14 蓝 accent 与深蓝灰卡片；`ModernActivity` 顶栏银白；文件名为 `FIFA14 PLUS`。3D 训练仍是项目简化画布。
- 测试与实测：`number_ui` 41 项 PASS（新增深链和 bridge 断言）；其余引擎 242 项 + 4 个 UI smoke PASS。89e96829 平板：主界面无悬浮按钮；设置页 tile 出现，点它直达号码设置；返回设置 tile 仍在；回主界面 tile 消失（log `visible=false`）；再进设置恢复（`visible=true`）；原生存档 md5 `07dd4e84…` 未变；原版换号可打开并返回 ModernActivity。
- 证据：`screenshots/v012_*.png`、`evidence/number_tablet_v012.log`、`evidence/v012_test_summary.txt`、`evidence/build_v012.log`。

## 17. v0.13：回到“增强原版”的定位与情境入口（2026-12-26）

- 用户连续反馈：打开 PLUS 强弹「俱乐部永久空缺」、想继续经理生涯却进了自动比赛、现代 2D 界面割裂、整体像接管 FIFA14。v0.13 主流程改为：设置卡片不再传 `OPEN_NUMBERS`，默认 `__openPlusHome()` 分类增强首页（无弹窗）；首页「回到 FIFA14 继续经理生涯」走 `FifaNative.leave()` 回原版设置页；原版「继续职业生涯」进入原版经理主页（Torino vs Milan），无自动比赛。
- 增强首页重做为 FIFA14 银白菜单底 + 原版主菜单球员照；分组 经理模式 / 球探、俱乐部与数据 / 球衣号码。训练相关群组写明在经理模式 → 训练。
- 情境训练入口：原版「阵型设置 → 训练」日历的空白右下角新增 `FIFA14 PLUS 训练增强` 卡（800×128），以 96×60 原版画面模板识别，仅训练日历显示；点击 `open=training` 打开 `经理模式 · 训练` 增强页（含每周训练专项、强度、3D 训练赛），点「返回游戏」回原训练日历；3D 训练按钮从总览移入该页。
- 修正设置 tile 误显：384×240 PixelCopy 下 `读取选项` 四栏全暗时旧检测会把“设置”误判为当前 tab，卡片盖住原「继续其他职业生涯」。现要求其余三个 tab 暗像素亮度 >90；修复后 `读取选项` 无卡片。
- 防手滑：`推进一周 · 模拟比赛…` 先弹确认框，确认前 `state.week` 不变。
- 测试：242 引擎 + 5 UI PASS；number_ui 47（+6），training_ui 适应迁移后的 3D 入口。平板 89e96829 完成上述设置卡/首页/返回/原版继续生涯/训练入口/返回原日历的最终 APK 实测；原生存档 md5 `07dd4e84…` 未变。
- 成品 `fifa14-plus-v0.20.apk`：19,632,115 B，SHA-256 `6929ab196ddef343e3c766afbc94257b8bba9bc018f382f7535bbd047423af28`。证据：`screenshots/v013_*.png`、`evidence/v013_test_summary.txt`、`evidence/number_tablet_v013.log`、`evidence/build_v013.log`。
- 边界：旧 2D 现代模拟仍保留在增强首页作为可选工具；训练增强页仍是现代 WebView 页面，尚未完成逐像素原生重绘。

## 18. v0.14：删除自研 WebView/现代经理/3D，原版内增强（2026-12-26）

- 用户明确说自研 2D 界面/3D 训练截图都是垃圾，要求忘记并删掉，直接在 FIFA14 原版上增强。删除 `ModernActivity.java`、全部 `assets/modern/`（约19MB）、WebView、现代经理首页/导航、3D 训练赛；旧 JS/引擎测试一并移除。
- 三处原版内入口：原版设置右下 FIFA14 PLUS 卡 → 原生 JerseyActivity；原版阵型设置→球队管理球场页右上 `FIFA14 PLUS 号码增强` → JerseyActivity（96×60 模板，仅球场页显示）；原版阵型设置→训练日历右下 `FIFA14 PLUS 训练增强` → 原生 AlertDialog 每周训练专项（8项，写 shared_prefs）。
- 设置卡副标题改「原版增强 · 号码设置 · 训练增强」，训练条去掉 3D 字样。
- 验证：javac 全通过；apksigner verify；aapt2 只列 Fifa14Activity launcher 与 JerseyActivity；APK 无 assets/modern 和 ModernActivity；平板 89e96829：设置卡打开 JerseyActivity；训练条打开原生训练选择框；阵型页号码增强按钮打开 JerseyActivity。新 APK 16,559,393 B sha256 `5038fc16e8af482ecb44a8a87695af809946634d8814aa90db8b8b6c95afc06a`。
- 注意：原生存档 md5 在测试期间由 FIFA14 自己 autosave 为 `b21ee002…`（JerseyActivity 日志：规则已满足无需改写）；非增强写入。

## 19. v0.15：原生 JerseyActivity 按 FIFA14 风格重做（2026-12-27）

- 只改 `JerseyActivity` 的原生配色与排版，不新增页面、不改存档读写：银白渐变菜单底、居中大标题、深蓝灰列表卡、蓝色 改/完成 按钮，深蓝号码弹窗。
- 平板 89e96829：设置卡→原生编辑器；第一行改→号码弹窗；取消；返回游戏→FIFA14 Settings。弹窗测试未写存档，md5 仍 `b21ee002…`。APK sha256 `b1ed380459ec37335dc53871b342ede2d4809eaf3d4700be1e7a828054137d35`，16,559,393 B。
- 证据：`screenshots/v015_*`、`evidence/build_v015.log`、`evidence/number_tablet_v015.log`。

## 20. v0.16：训练增强改为 FIFA14 风格原生面板（2026-12-27）

- 训练入口不再弹白底系统单选。GameEntry 新增银白/深蓝自定义 Dialog：4×2 每周训练专项 + 三档训练强度 + 保存/取消；选「配合+高强度」保存后重开回显。两键写入 jersey prefs（plus_training_drill / plus_training_intensity）。
- 实测：设置→训练日历→训练增强→面板；保存后重开高亮正确；取消回原训练日历，存档 md5 仍 b21ee002…。APK 16,563,489 B sha256 74841ee1e38f655e86b2ca59dfcd7d4aaf3e4cab2ec3a520ff58b5af6bc4ec0b。
- 边界：专项/强度仍只保存设置，尚未接入 FIFA14 原版训练结算效果。

## 21. v0.17：清掉最后的 3D / 现代足球无障碍文案

- 设置页 tile 的 contentDescription「号码设置、3D 训练、现代足球」改为「原版内号码增强、训练增强」；训练 tile 去掉「3D 训练赛」。
- 平板冷启后 uiautomator 验到新文案；布局同 v0.16。APK 16,563,489 B sha256 fba3d1b3d3f5707511db4cf52f23c62c2818d8b6ee3c8ff0d1877b594590bc34。
- 证据：evidence/build_v017.log、evidence/number_tablet_v017.log。

## 22. v0.18：号码编辑器按 FIFA14 真正「显示」表单重做（2026-12-27）

- 先实机拍原版设置→显示上/下半屏作参照：顶部 4 个横向标签，主区浅灰两栏隔行条带，左行名深色字，右控件（toogle/箭头/数值），底部深蓝矩形按钮。
- JerseyActivity 按此改：顶部返回箭头+5个文字标签；每行浅灰 #E9EFF2/#D8E2E8 交替、白缝、深色 #0B2B40、右半栏 改号 ›；搜索行左「搜索球员」右输入；号码弹窗、球队选择、完成确认都改浅色表单+深蓝按钮。
- 平板 89e96829：设置卡→新表单；改号弹窗浅色；取消；箭头→FIFA14 Settings；md5 b21ee002… 未变。APK sha256 d83de154860d65f21045b3a2ccb182c706762249d2af0261bad1dbbbb73c1810, 16,563,489 B。
- 对照证据：screenshots/v018_reference_fifa14_display_form*.png；结果：v018_number_editor_native_form.png 等。

## 23. v0.19：按原版实测尺寸对齐「显示」表单（2026-12-27）

- 量 v0.18 vs 原版：去状态栏；顶部 142px；行 161px（v0.18 100px）；行色 #E6E6E6 / #D0D4D7；左缩进 122px；中心白线；字 23sp。已全量应用。header 用 inpaint 掉原标签的 FIFA14 天空纹理截图，后缀 assets/plus/native_form_header.png。
- 平板 89e96829：改号 [998,353][1878,513] → 浅色弹窗 → 取消；back [21,25][142,118] → FIFA14 Settings；存档 md5 b21ee002… 未变。APK 16,694,641 B sha256 e47dc077a9de0503d9e04d9063b02c427fde08f8de1f99d3f9737fdec3d0bbf9。

## 24. 2026-12-27 收尾清理（用户明确要求）

- 用户要求及时清掉自己废文件、写进约束。新项目约束 `AGENTS.md` 的「收尾清理」；全局 `~/.dsh/AGENTS.md` §14 同步写入。
- 清掉的全是本项目自己的东西：`work/` 里 3.1GB `fifa14_pre_plus_20261225.tar`、1.3GB `main.obb`、152MB `disasm.txt`，以及旧迭代 APK (17个) 371MB、apktool 解码目录/旧 tablet_shots 等；`work/` 5.2GB → 260MB，仓库 5.5GB → 573MB。设备上的 pre-plus tar 仍在 `/data/local/tmp/…`。
- 清 `/private/tmp` 中自己项目前缀的临时文件 168 个（`v0*`/`FIFA14*`/`fifa*`），199MB；`/private/tmp` 2.4GB → 2.2GB，未清空、未动其它项目或系统文件。
- 实测 df 可用空间 43Gi → 62Gi（清理前后同一台机）。

## 25. v0.20：号码保护改成「保留空号」点选方格（2026-12-27）

- 用户怒斥 `47|3,6` 文本输入难懂；`号码规则` 标签改名 `保留空号`。新弹窗 1–99 十列点选：深色已穿、白空、蓝选中；实时「已选空号：3、6」；全部清空/取消/保存并应用。内部自动序列化为 47|3,6。
- 实测 #99 选中 → 保存 → 重开回显 → 取消 #99 → 保存 → 恢复 3,6；存档 md5 不变。初版按钮被挤出屏幕，收紧 34dp/1dp 后完整显示。APK sha 2fed48d7…，16,694,641 B。
- 证据：screenshots/v020_empty_numbers_*.png、evidence/number_tablet_v020.log。

## 26. v0.21：全游戏 / 当前生涯 Plus 入口明确拆分（2026-12-27）

- 用户追问范围并要求：全游戏生效的放设置里加 tab；针对当前生涯生效的放经理模式里加 tab。现有号码/保留空号/训练都读写当前经理生涯 SAVECAREER，不是全游戏存档修改。
- 根因：v0.20 的 isSettingsTab 同时命中设置和生涯页；旧右下 FIFA14 PLUS 卡片在两个页面都出现。v0.21 去掉卡片；设置页顶栏新增「全游戏 PLUS」（全游戏说明：原版比赛引擎、原版脸/球场/对抗），经理模式顶栏返回箭头后新增「PLUS」，在经理主界面/阵型设置/生涯均显示。
- 经理 PLUS 弹窗：当前球队 Milan；球员号码增强 -> JerseyActivity，保留空号 -> 直接 1–99 点选网格，每周训练专项与强度 -> 原训练面板；三个按钮均点通。总存档 md5 b21ee002… 不变。APK 16,538,922 B，sha 880fc9f4…；证据 screenshots/v021_*.png、evidence/plus_scope_v021.log、check_plus_scope.py。
