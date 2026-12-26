# FIFA14 Plus：FIFA14 原版内增强（v0.21，全游戏 / 当前生涯两个 Plus tab 明确拆分）

v0.14 按用户要求把自研 UI 从产品里删掉：ModernActivity、assets/modern 全部、2D 现代经理模式与 3D 训练赛均不再包含在 APK。增强直接长在 FIFA14 原版画面上：设置页顶栏「全游戏 PLUS」tab、经理生涯顶栏「PLUS」tab，原版阵型设置的球队管理/训练页另有情境入口。操作、返回与赛事流程都走原版 FIFA14。

> v0.1 曾多放一个 LAUNCHER 入口，v0.2 已去掉；v0.3 加了「号码永久保护」弹窗与自动再执行；v0.4 又加了按真实存档日期的限时号码窗口与「锁定号码」；v0.5 在同一个窗口内增加第三格「现代足球」，嵌入完整的现代足球经理引擎；v0.6 又把它里的死敌转会改成可配置的「永不交易 / 自定义溢价 xx%」；v0.7 再增加国家队模式、欧洲杯/美洲杯/亚洲杯与 64 队世界杯；v0.8 加入其他俱乐部之间的频繁转会与全俱乐部青训；v0.9 加入每周训练专项、按训练质量/年龄/伤病调整成长曲线，并把 3D 训练赛上滑射门与左右/下滑传球拆开；v0.10 通过 FifaNative 桥只读原版 SAVECAREER，把球队/日期→赛季/资金/阵容上下文与现代状态合并；v0.11 加入俱乐部永久空缺号码设置（默认 AC 米兰 3/6 等）、新援手动选号/老将让号/新援抢号与全队号码编辑；v0.12 将入口并入 FIFA14 原版设置页的 FIFA14 PLUS 卡片（不再有三颗悬浮胶囊），现代页改 FIFA14 银白蓝皮肤并直达号码设置。v0.13 纠正入口流程：打开 FIFA14 PLUS 先到分类增强首页，不再强制弹号码设置；“继续经理生涯”回到原版而不是现代模拟；训练增强只在原版「阵型设置 → 训练」出现。请用 v0.13。

## 成品

| 文件 | 值 |
|---|---|
| APK | [`apk/fifa14-plus-v0.21.apk`](apk/fifa14-plus-v0.21.apk) |
| 大小 / SHA-256 | 16,538,922 B / `880fc9f4ef66ba0146ee6815c2a8b4a6ce33400048197ebf5b96539eae25bd84` |
| 原始基座 | [`base/fifa14_base.apk`](base/fifa14_base.apk)，16,289,280 B，SHA-256 `9eb3ee787613c2803cd9ea61f34f5c90a7a294b5a42ead97e36015b26ff33636` |
| 包名 / 版本 | `com.ea.game.fifa14_row` / 1.3.6（versionCode 136，未改；OBB 仍是 `main.136…obb`） |
| 桌面入口 | 只有 `com.ea.game.fifa14.Fifa14Activity` 一个 LAUNCHER；`JerseyActivity`、`ModernActivity` 均 `exported=false`、无 intent-filter |
| 改动 | manifest 加 READ + `JerseyActivity` + `ModernActivity`；`Fifa14Activity.onResume` 两行 smali 调 `GameEntry.install(Activity)`；APK 多 `classes2.dex` 与 `assets/modern/`（约 18 MB，含 Replica 引擎/数据） |
| 签名证书 | 沿用改号 App 的 `CN=FIFA14 Jersey`，SHA-256 `04:62:67:E8:34:C6:96:01:02:02:9D:A1:9B:F3:02:C3:77:C2:54:16:10:F2:B6:66:6F:04:06:BD:C0:62:8B:79` |

## v0.3：号码永久保护（已实测）

点 FIFA14 窗口里的 **「号码保护」** → 弹出「号码永久保护」：

1. 显示当前球队（`球队：Milan（47）`）；点「选择球队」可从全量球队列表选任意队（实测选到 `1. FC Kaiserslautern（29）`，文本与号码输入随之更新）。
2. 输入一个或多个号码（逗号/空格分隔，1–99；实测输入 `2` 与 `2,6`）。
3. 点「保存并执行」：把该队这些号码写入 `number_rules`（旧 `队号|保留空号|号码=球员ID` 文本，无损保留其他队/其他规则），立刻调用 `NumberRules.apply` 改存档——当前占号的球员会被移到队伍的空号，原号留空；`.bak_jersey`、CRC 与回读校验照旧。
4.  实测：保护 #2 → **Mattia De Sciglio #2→#3**，再载入生涯，阵型设置里 De Sciglio 球衣显示 **3**，换号名单是 #1 Amelia、#3 De Sciglio（没有 #2）。再输入 `2,6` → #6 Marco Amelia → #8。
5. **自动再执行 / 永久**：`Fifa14Activity.onResume` 的 `GameEntry.install()` 会读 `number_rules` 并在线程里调用 `NumberRules.apply`。实测：保护 #2 后，用「换号」把 Marco Amelia 的 #1 改成 #2；点「返回游戏」后没有按键，日志自动出现 `onResume enforce rules: … 保留 #2：Marco Amelia #2→#6`，存档 md5 随即改变，名单里 #2 又空了。
6. 规则保存在 `/data/data/com.ea.game.fifa14_row/shared_prefs/jersey.xml` 的 `number_rules`；原存档 md5 与测试后清空规则/恢复的原档见下文。

## v0.4：限时号码窗口 + 锁定号码（已实测）

- **限时号码窗口**：从真实存档头的游戏日期（当前 2013-09-14）判定，夏窗 `7/1–9/15`、冬窗 `1/1–2/1`。换号编辑器状态行显示「号码窗口：夏窗开放（至 2013-09-15）」；窗口外点「改」会被拒绝并 toast「号码窗口：已关闭 … 只能等夏窗/冬窗再改号」。当前日期在夏窗内，改号通过；测试时临时把存档日期改为 2013-10-01、重算尾部 CRC 后刷新，状态变「已关闭」，点改只出 toast 不弹号码框（之后已恢复 07dd 原档）。
- **锁定号码**：在「号码保护」弹窗底部新增「锁定号码…」。点它 → 列出本队球员（`#号码  姓名 (pid)`）→ 选人 → 确认 1–99 号 → 把 `号码=球员ID` 写进同一条 `number_rules` 并立即 `NumberRules.apply`。实测选 Mattia De Sciglio（#2，pid 206058）输入 2 保存，保存 `47||2=206058`，提示「规则已满足」。
- **锁定的自动恢复**：规则存好后在「换号」把 Marco Amelia #1→#2，和 De Sciglio 交换（De Sciglio #1、Amelia #2）。点「返回游戏」后无操作，日志自动 `给 Mattia De Sciglio 让出 #2：Marco Amelia #2→#3 锁定 #2 → Mattia De Sciglio（原 #1）`；名单回到 #2 De Sciglio、#3 Amelia。
- 截图：`screenshots/v04_number_window_status.png`、`v04_protect_dialog_lock_button.png`、`v04_lock_player_picker.png`、`v04_lock_number_dialog.png`、`v04_lock_enforce_roster.png`、`v04_window_closed_status.png`、`v04_window_closed_toast.png`。

## v0.21：全游戏 / 当前生涯 明拆成两个 Plus tab（已实测）

- 用户问「Plus 是对经理职业生涯有效还是全游戏有效？位置不对」，要求全游戏生效的放设置里加 tab，针对当前生涯生效的放经理模式里加 tab。
- 实测根本原因：v0.20 的 `isSettingsTab` 同时命中「设置」与生涯页「生涯」深色标签，旧 FIFA14 PLUS 大卡片两处都出现，作用域不清。
- v0.21：移除旧右下卡片；设置页顶栏 「全游戏 PLUS」 tab（全游戏说明：原版引擎、原版脸/球场/对抗、2D/3D 已移除），经理模式顶栏 (返回箭头与主界面间) 「PLUS」 tab（只对当前经理生涯 SAVECAREER 生效）。经理 PLUS 弹窗显示当前球队 Milan 与三个明确按钮：球员号码增强 / 保留空号 / 每周训练专项与强度。
- 实测：设置点击「全游戏 PLUS」→ 全游戏对话框；经理 PLUS 出现于 主界面 / 阵型设置 / 生涯 等经理顶栏页；三按钮分别开 JerseyActivity、直达 1–99 保留空号网格、开训练专项面板。存档 md5 b21ee002… 与规则 47|3,6 未变。
- APK 16,538,922 B，sha256 880fc9f4…。证据：`screenshots/v021_*.png`、`evidence/plus_scope_v021.log`、`evidence/check_plus_scope.py`。

## v0.20：号码保护文本框改成「保留空号」点选方格（已实测）

- 用户怒斥 `47|3,6` 这种要手填队号和逗号竖线的文本框看不懂。前端彻底去掉文本格式：顶部标签「号码规则」改名「保留空号」。
- 新界面：标题「保留空号」+ 人话说明「点一下球衣号，选中后这个号以后一直空着。现在有人穿着它？保存后会被改到别的空号。」；显示当前球队；1–99 十列方格，深色=现在有人穿、白=现在空着、蓝=设为保留空号；「已选空号：3、6」实时汇总；底部 全部清空 / 取消 / 保存并应用。内部仍自动存 `47|3,6`，用户不用看见。
- 实测：选 #99 → 已选 3、6、99 → 保存并应用（返回「规则已满足，无需改写存档」）→ 重开仍高亮 #99；点掉 #99 → 保存 → 重开回 3、6。shared_prefs 内部文本 `47|3,6`；存档 md5 未变。第一次截图底部按钮被 10 行网格挤出，已收紧 38→34dp、边距 2→1dp 后按钮完整可见。
- APK 16,694,641 B，sha256 `2fed48d7dd2244f7144a0b3449dee1e91f1d9ed5c26a61cce19ccaeea3b15bc5`。
- 证据：`screenshots/v020_empty_numbers_grid.png`、`v020_empty_numbers_selected99.png`、`v020_empty_numbers_applied.png`、`v020_empty_numbers_restored.png`、`evidence/build_v020.log`、`evidence/number_tablet_v020.log`。

## v0.19：按原版实测尺寸把号码编辑器对齐到 FIFA14「显示」页（已实测）

- 用户说 v0.18 还是不行。把原版「显示」页与 v0.18 并排量出：原版顶部 142px 无状态栏，行高 161px，行色 #E6E6E6 / #D0D4D7，左字 x≈122，中心 1px 白线；v0.18 带状态栏、100px 行、200px 偏移（都不对）。
- v0.19：`FLAG_FULLSCREEN` 去状态栏；80dp=142px header，背景用从原版截图 inpaint 掉旧标签的 FIFA14 天空纹理 `assets/plus/native_form_header.png`；68×52dp 深蓝返回块、24sp 标签；90dp=161px 行；精确两色、54+4dp 左缩进、中心白线、23sp 文字；搜索行也同结构。
- 实测：uiautomator 找 改号 [998,353][1878,513] → 浅色号码弹窗 → 取消 → 返回箭头 [21,25][142,118] → FIFA14 原版 Settings。存档 md5 b21ee002… 未变。javac / apksigner PASS。
- APK 16,694,641 B，sha256 `e47dc077a9de0503d9e04d9063b02c427fde08f8de1f99d3f9737fdec3d0bbf9`。
- 证据：`screenshots/v019_number_editor_measured_form.png`、`v019_number_dialog.png`、`evidence/build_v019.log`、`evidence/number_tablet_v019.log`。

## v0.18：号码编辑器按 FIFA14 真正的「显示」表单结构重做（已实测）

- 用户指出 v0.15 的表格不是 FIFA14 原生表单。先实机拍下原版 `设置 → 显示` 上/下半屏（`screenshots/v018_reference_fifa14_display_form*.png`），按真实结构改：
  - 顶部不是按钮卡片，而是横向标签条：返回箭头 + 「号码增强 / 球队 / 刷新 / 号码规则 / 恢复备份」；激活项深色粗体，其余灰色。
  - 列表不是深蓝方卡，而是浅灰白隔行双栏：`#E9EFF2` / `#D8E2E8` 交替，行间白色缝，深蓝 `#0B2B40` 文字；右半栏居中 `改号 ›`。
  - 搜索区改成「搜索球员」左标签 + 右输入的原版双栏型。号码输入、选择球队、完成确认的弹窗也由深蓝改成同一浅色表单 + 深蓝矩形按钮。
- 平板 89e96829 实测：设置卡→新表单；点改号→浅色号码弹窗；取消；顶部箭头→回 FIFA14 原版 Settings；原生存档 md5 仍 `b21ee002…`。javac / apksigner PASS。
- APK 16,563,489 B，sha256 `d83de154860d65f21045b3a2ccb182c706762249d2af0261bad1dbbbb73c1810`。
- 证据：`screenshots/v018_number_editor_native_form.png`、`v018_number_dialog_light_form.png`、对照 `v018_reference_*`，`evidence/build_v018.log`、`evidence/number_tablet_v018.log`。

## v0.17：清掉剩余 3D / 现代足球无障碍文案（已装平板验证）

- 两处 `contentDescription` 仍写 3D 训练赛/现代足球：设置页 FIFA14 PLUS 改为「原版内号码增强、训练增强」，训练增强入口改为「每周训练专项与强度」。
- 其余布局与 v0.16 相同；v0.16 的训练面板截图继续有效。APK sha256 `fba3d1b3d3f5707511db4cf52f23c62c2818d8b6ee3c8ff0d1877b594590bc34`。
- 平板 89e96829 冷启后 uiautomator 读到设置 tile 新文案，确认不再向用户宣读已删的 3D/现代界面。
- 证据：`evidence/number_tablet_v017.log`、`evidence/build_v017.log`。

## v0.16：训练增强改为 FIFA14 风格原生面板（已实测）

- 原版经理模式 `阵型设置 → 训练` 右下角的 `FIFA14 PLUS 训练增强` 不再打开白底系统 AlertDialog。
- 新面板为原生 Android Dialog + FIFA14 银白/深蓝：居中大标题「FIFA14 PLUS · 训练增强」、4×2 的每周训练专项（均衡/跑位/配合/套边/无球跑位/阵型保持/主动逼抢/主动收缩）、训练强度三选一（轻量/标准/高强度）和 保存/取消 按钮。
- 选择写入同一 `jersey` shared_prefs（`plus_training_drill` / `plus_training_intensity`）；实测选「配合 + 高强度」保存后重新打开，两个选中块都正确回显。取消回原训练日历，原生存档未动。
- APK 16,563,489 B，sha256 `74841ee1e38f655e86b2ca59dfcd7d4aaf3e4cab2ec3a520ff58b5af6bc4ec0b`。
- 证据：`screenshots/v016_training_panel.png`、`v016_training_selected_reopened.png`、`evidence/build_v016.log`、`evidence/number_tablet_v016.log`。
- 边界：训练选项目前只保存设置，尚未把训练成长效果写进 FIFA14 原本的训练/赛季结算。

## v0.15：原生号码编辑器改为 FIFA14 银白深蓝风格（已实测）

- 仍是原生 `JerseyActivity`，不新增页面，不改号码写入/校验逻辑。
- 全屏由黑绿改为 FIFA14 银白渐变菜单底：居中大标题「FIFA14 PLUS · 号码增强」、深蓝灰列表卡、蓝色 `改`/`完成` 强调按钮、浅色说明字；顶栏操作仍是 球队/刷新/号码规则/恢复备份/返回游戏。
- 号码输入弹窗保留在同一套深蓝底色（原版白+深蓝），取消、确定、返回原版设置实测正常。
- v0.15 APK sha256 `b1ed380459ec37335dc53871b342ede2d4809eaf3d4700be1e7a828054137d35`，16,559,393 B。
- 证据：`screenshots/v015_jersey_restyled.png`、`v015_number_dialog.png`、`v015_returned_to_settings.png`、`evidence/build_v015.log`、`evidence/number_tablet_v015.log`。

## v0.14：删除自研 WebView 与现代经理，只留原版内增强（已实测）

- 用户明确要求忘记/删掉自研界面，直接在 FIFA14 原版上增强。v0.14 **删除 `ModernActivity.java`、整个 `assets/modern/`、WebView、2D 现代经理模式/首页/导航与 3D 训练赛**。manifest 只有原版 `Fifa14Activity` 与原生 `JerseyActivity`。
- 设置页 FIFA14 PLUS 卡片 → 直接开原生 `JerseyActivity` 号码编辑器（不再经过现代页、无号码弹窗首页）。卡片仍是同格 FIFA14 照片底，只改副标题为“原版增强 · 号码设置 · 训练增强”。
- 原版经理模式 `阵型设置 → 球队管理`（真实球场阵容页）右上角新增 `FIFA14 PLUS 号码增强` 按钮（模板 96×60 检测只在阵容页显示）→ 原生号码编辑器。
- 原版 `阵型设置 → 训练` 日历右下角继续有 `FIFA14 PLUS 训练增强`；点它不再是 WebView，而是原生 Android 选择框「每周训练专项」（均衡/跑位/配合/套边/无球跑位/阵型保持/主动逼抢/主动收缩），选择写入 shared_prefs。
- 全量去除旧 JS/引擎测试（HTML 界面已删）；验证为 `javac` 全通过、apksigner、aapt2 manifest/资产检查、平板实测。APK 19,632,115 → 16,559,393 B，说明确实删掉 WebView 资源。
- 平板 89e96829 最终 APK sha `5038fc16…`：设置卡→JerseyActivity；训练日历卡→原生训练选择框；阵型页号码按钮→JerseyActivity。原生存档由 FIFA14 自己 autosave，md5 `07dd…`→`b21ee002…`，JerseyActivity 无写入。
- 截图：`screenshots/v014_main_original.png`、`v014_settings_tile_native.png`、`v014_settings_opens_native_number_editor.png`、`v014_training_native_dialog.png`、`v014_lineup_native_number_button.png`、`v014_lineup_opens_native_number_editor.png`；证据 `evidence/build_v014.log`、`evidence/number_tablet_v014.log`。
- 边界：原生号码编辑器仍是旧布局；v0.14 先完成“删掉 WebView/现代界面 + 入口原位化”。原版风格一致化继续由下轮做。

## v0.13：回到“增强原版”的定位与情境入口（已实测）

- 纠正 v0.12 的三处流程错误：①点设置卡片不再带 `OPEN_NUMBERS`，`onPageFinished` 默认调 `__openPlusHome()` → 分类增强首页，无强制号码弹窗；②首页「回到 FIFA14 继续经理生涯」走新 JS bridge `FifaNative.leave()` 结束 ModernActivity 回原版设置页，再由原版「进行游戏 → 经理模式 → 读取选项 → 继续职业生涯」进入 FIFA14 原经理主页（Torino vs Milan），不自动比赛；③原版继续生涯不再经过现代模拟，`state.week` 不变。
- 增强首页改为 FIFA14 银白菜单底 + 原版主菜单球员照，分组「经理模式 / 球探、俱乐部与数据 / 球衣号码」；不再一打开就是深色 2D 模拟仪表盘。
- 训练归位：真实经理模式「阵型设置」页有「球队管理 / 训练 / 球员简历」三格；从「训练」进入日历后，右下角空白处显示 `FIFA14 PLUS 训练增强` 卡（800×128），用 96×60 灰阶模板比对保证只在训练日历出现；点击带 `open=training` 打开 `经理模式 · 训练` 增强页，「返回游戏」回原训练日历；3D 训练入口从总览移进该训练页。不遮挡原版训练格/翻周箭头。
- 设置卡防误显：除“设置”暗之外，还要求另三个 top tab 暗像素亮度都 >90；修复 384×240 PixelCopy 下 `读取选项` 四栏全暗被误判设置、导致卡片盖住原版「继续其他职业生涯」的问题。修后该页原按钮可见。
- 「推进一周 · 模拟比赛…」变为先弹确认框，确认前 `state.week` 不变；确认后才模拟。
- 测试：全部引擎 242 项 + 5 UI smoke PASS；`number_ui` 41→47（增强首页无需弹窗、继续回原版 bridge、周次不变、推进前必须确认），`training_ui` 改为从训练页开 3D。
- 平板实测（89e96829，最终 APK sha256 `6929ab19…`）：设置卡只在设置页显示；点卡进首页且无弹窗；点「回到 FIFA14 继续经理生涯」回原设置；原版继续职业生涯到原经理主页，未自动比赛；`阵型设置 → 训练` 出现训练增强，点入后返回原日历；`读取选项` 不再被设置卡遮挡；原生存档 md5 仍 `07dd4e84…`。
- 截图：`screenshots/v013_main_unchanged.png`、`v013_plus_home.png`、`v013_settings_tile.png`、`v013_returned_to_settings.png`、`v013_read_menu_tile_hidden.png`、`v013_original_career_continues.png`、`v013_training_entry_in_original.png`、`v013_training_enhancement.png`。证据：`evidence/v013_test_summary.txt`、`evidence/number_tablet_v013.log`、`evidence/build_v013.log`。
- 边界：旧现代模拟仍然保留为首页分类里的可选工具；训练增强页仍是同 APK 的 WebView 页面，尚未做到逐像素原生 UI。

## v0.12：FIFA14 PLUS 入口并入原版设置页（已实测）

- **入口**：FIFA14 窗口右侧的「换号 / 号码保护 / 现代足球」三颗常驻悬浮胶囊已删除。打开 FIFA14 原版「设置」页，右下角原「球队更新」格位换成同尺寸同排版的 **FIFA14 PLUS** 卡片（使用 FIFA14 原菜单照片作底 + 深蓝渐变，按 1920×1200 网格 `[1434,893]-[1900,1175]` 对齐）。设置页只在 `SurfaceView` 像素检测到 top tab「设置」为当前页时显示卡片，回到主界面即隐藏（不靠截图工具，不用悬浮窗权限，也不改 EA 菜单数据）。
- **点击**：FIFA14 PLUS 卡片 → `ModernActivity` 深链直接打开「号码设置 · 俱乐部永久空缺」对话框，无需再点「资料 → 号码设置」。旧的「原版换号（直接改存档）」「原版号码保护」两个入口保留在号码设置对话框底部，仍分别打开 `JerseyActivity`（回退回 FIFA14 PLUS，不丢现代窗口）和原版永久空缺对话框。
- **视觉**：ModernActivity 顶栏/HTML topbar 改 FIFA14 银白渐变，主按钮与页签 accent 改 FIFA14 蓝，正文深蓝灰；页面更名 FIFA14 PLUS。3D 训练赛仍是本项目的简化 3D 画布（不是 EA 比赛引擎），同一个 FIFA14 PLUS 窗口内可玩可上滑射门。
- 测试：`number_ui` 新增 3 项（深链直达号码设置、原版入口存在、原生桥调用）→ **41 项** PASS；原引擎 242 项 + 其余 4 个 UI smoke 全 PASS。
- 平板实测（89e96829，v0.12，APK sha256 `205cc6c5…`）：安装后 cold start，主界面无任何悬浮按钮；点「设置」→ 右下角出现 FIFA14 PLUS 卡片（logcat `JerseyApp: plus settings tile visible=true`）；点卡片 → ModernActivity 置于前台并直接展开号码设置；返回游戏再回设置，卡片仍在；点「主界面」，卡片隐藏（visible=false）；再点「设置」，卡片重新出现；原生存档 md5 仍 `07dd4e84…`。原版换号可打开，返回后回到 FIFA14 PLUS。
- 截图：`screenshots/v012_main_clean.png`、`v012_settings_plus_tile.png`、`v012_deeplink_numbers.png`、`v012_number_dialog_bottom.png`、`v012_main_tile_hidden.png`、`v012_back_to_settings_tile.png`、`v012_3d_training_skin.png`；日志/汇总：`evidence/number_tablet_v012.log`、`evidence/v012_test_summary.txt`、`evidence/build_v012.log`。

## v0.11：俱乐部永久空缺号码 + 新援手动选号 / 老将让号 / 抢号（已实测）

- 新增全局 `state.retiredNumberRules`：AC 米兰 #3 Paolo Maldini、#6 Franco Baresi；Sevilla FC #16 Antonio Puerta；Brescia #10 Roberto Baggio；Napoli #10 Diego Maradona；Ajax #14 Johan Cruyff。现代「资料 → 号码设置」/阵容「号码设置」中可逐条勾选生效、取消勾选或删除规则（即手动解锁，号码可重新使用），也可输入任意俱乐部+号码+备注新增规则；生效时若有人穿该号，会先把他改到自由号。旧 v0.10 的本队 reserved 规则自动迁移。
- AC 米兰 #2 是**内置 bugfix，不是设置选项**：引擎默认仍把它归 Mattia De Sciglio（206058），普通改号不能占；界面不再有「锁定号码」输入框/按钮。新援选号时可显式要 #2 并先给 De Sciglio 选新空号（抢号）；原版 Java `NumberRules.apply` 也在每次执行时自动把米兰 #2 归回 206058（Marco Amelia #2 → De Sciglio #1 交换后，onResume 实测自动恢复 De Sciglio #2、Amelia 改穿 #8）。
- 新援不再顺序分号：`attemptBuy`、`loanIn`、`promoteYouth` 到本队后号码记 0（待选号）；成交/租借/青训提拔后自动弹出手动选号。号码下拉包含 1–99（空号 / 现由某球员使用 / 永久空缺），选空号直接穿；选占用号会先让老将选一个新空号，再把原号交给新援；老将也可先在球员详情「改号码」或「全队号码」改号让号。阵容页展示待选号警示与按钮。
- 「全队号码」：一次编辑全队 1–99，重复/封存号/未填会拒绝且不改部分数据；实测 32 人全队号码保存成功。设置页支持删除/新增，v0.11 的迁移只清理旧 reserved 保留空号并转为新规则，不丢自定义。
- 测试：新增 `retired_numbers.test.js` 53 项 + `number_ui.test.js` 38 项；总 **242 项引擎检查 + 5 UI smoke** 全 PASS。
- 平板实测（89e96829，v0.11，APK sha256 `edbd29e9…`）：资料/号码设置显示 6 条默认规则，Milan #3 取消勾选显示「已停用」，再次勾选恢复；用 €0.8M 签下 Chris Day 后弹出新援选号，先手选空号 #10 成功（预算 €39.4M→€38.6M）；青训提拔 Kévin Appin 后选占用的 #7，弹出老将改号，Robinho 选 #13 后新援得 #7（截图为证）；「全队号码」32 人保存成功；一段时间后原版号码保护对话框预填 `3,6`、无「锁定号码…」按钮，返回游戏自动应用；人为把 Amelia 换到 #2 再返回，日志 `AC 米兰 2 号内置保护：Marco Amelia #2→#3 → Mattia De Sciglio（原 #1）…保留 #3：Marco Amelia #3→#8` 自动恢复，随后恢复备份，原档 md5 回到 `07dd4e84…`。
- 截图：`screenshots/v011_squad_default_retired.png`、`v011_number_settings.png`、`v011_retired_toggle_off.png`、`v011_new_signing_picker.png`、`v011_manual_jersey_10.png`、`v011_squad_chris_day_10.png`、`v011_snatch_old_player_step.png`、`v011_snatch_confirmed.png`、`v011_robinho_now_13.png`、`v011_team_numbers_modal.png`、`v011_team_numbers_saved.png`、`v011_native_protect_default_3_6.png`；日志 `evidence/number_tablet.log`。

## v0.10：原生存档桥 + 预算 / 赛季 / 阵容上下文合并（已实测）

- `ModernActivity` 注册 `FifaNative`（`@JavascriptInterface`，`web.addJavascriptInterface`）。`FifaNative.context()` 只读 `SAVECAREER`：`SaveBackend.headerTeam`（47 Milan）、`NumberWindow.date`（2013-09-14 → 2013/14 赛季）、头偏移 0x10 的俱乐部资金（39,372,100 → €39.4M）、`SaveBackend.parse` 的球队 23 人名单与球衣号。返回 path/file/teamId/date/funds/roster。
- 新增 `assets/modern/native_sync.js`（在 app.js 前加载）：日期→赛季（7–12 月为当年、1–6 月为前一年）；校验球队/日期/资金；首次合并用原版资金设置现代转会预算，之后同原版资金不变、资金有变化才把差额并入（不覆盖现代已花的钱）；首个赛季对齐原版赛季，已有完成赛季则保留现代并报告冲突；阵容记作只读快照，报告同队人数/库外人数（当前 10/23 同队、1 名原版 id 不在 32,564 数据库）。
- 开始页新增 **FIFA14 原生存档 · 只读** 卡片（实际显示 Milan · 2013/14 · 2013-09-14 · 俱乐部资金 €39.4M · 23 人 · 真实文件名）与 **用原版存档开局** 按钮；已选联赛/球队默认来自原生存档。资料页新增 FifaNative 卡片和 **合并原生存档** 确认框。原版 SAVE 只读，不改写任何字节。
- 测试：`tests/native_sync.test.js` → `PASS native sync 35 checks`；`tests/native_ui.test.js` → `UI FifaNative start + original-save merge smoke PASS`（模拟真实桥 JSON，验证新开局绑定队伍/赛季/预算，确认框入账差额，重复合并幂等）。
- 平板实测（89e96829，v0.10）：FifaModern logcat 出现 `FifaNative context team=47 funds=39372100 roster=23`；开始页显示真实原生存档；点继续→资料→合并→确认，顶部预算 **€41.6M → €39.4M**，第 **3/38** 轮与训练进度保留，卡片显示「上次合并 2026/12/26 03:44:53 … 同队球员 10/23，库外 1 人」；重装冷启后合并状态仍在，预算仍 €39.4M；原存档 md5 `07dd4e84…` 未变。
- 截图：`screenshots/v010_start_native_context.png`、`v010_about_native_before.png`、`v010_merge_confirm.png`、`v010_after_native_merge.png`、`v010_after_reinstall_merge_persisted.png`；桥日志 `evidence/native_bridge_tablet.log`。

## v0.9：每周训练专项 + 训练质量/年龄/伤病成长 + 3D 手势拆分（已实测）

- 训练医疗页新增 **每周训练专项**：均衡、跑位、配合、套边、无球跑位、阵型保持、主动逼抢、主动收缩。选中后 `state.trainingDrill` 保存；每次 `advanceWeek` 给当前专项累计 1 周（`state.trainingWeeks`，切换专项不会丢掉已累计周数）。
- 季末 `finishSeason` 把专项周数转成定向属性成长（跑位→跑位/加速/反应；配合→短传/控球/沉着；套边→传中/冲刺/体能；无球→跑位/战术意识/加速；阵型→战术意识/盯人/沉着；逼抢→侵略性/体能/抢断；收缩→战术意识/盯人/跑位）。成长量 = 专项周数 × 0.045 × 训练质量 × 年龄系数 × 伤病出勤系数；训练质量 = 强度(0.82/1.00/1.16) × 体能教练系数；并记录到 `seasonEnd.training` 后清零。
- 年龄曲线加大：≤18 的 +2.85 / 19–20 的 +2.4 / 21–22 的 +1.9 / 23–24 的 +1.1 / 25–26 的 +0.45 / 27–28 的 +0.05 / 29–30 的 −0.5 / 31–32 的 −1.3 / 33–34 的 −2.1 / 35–36 的 −3.0 / ≥37 的 −3.8 OVR/季，另外再叠加表现；测试 seed 下五个年龄段平均 +3.19 / +2.06 / +0.27 / −0.82 / −2.58，年轻组−老年组差 5.77 分。伤病周数现在对所有球员都扣减成长（即使 0 出场）。
- 3D 训练赛新增 **专用手势区**（位于摇杆和射门/传球按钮之间，不抢占原有拖动旋转视角）：上滑=射门；左右或下滑=传球；24px 以下短促滑动不触发，避免误触。方向由主轴决定（竖向向上与横向/向下各走不同分支），不再是原来同一滑动既可能传球又可能射门。按钮与键盘仍保留。
- 测试：`tests/training_gestures.test.js` → `PASS training + swipe classifier 38 checks`；`tests/training_ui.test.js` → `UI training programmes + swipe pad smoke PASS`（真实页面选配合→推进一周→本季累计 1 周；打开 3D→指针事件→上滑射门/左右滑传球）。原 53/10/33/20 引擎与 3 个旧 UI smoke 全部 PASS。
- 平板实测（89e96829，v0.9，final APK sha256 `2884a2c8…`）：旧 v0.8 档迁移成功；训练医疗显示全部八个选项，点「配合」出现选中绿色边框和“本周训练专项：配合”提示，推进一周后显示「本季已累计 1 周」「配合 · 1 周」。打开 3D 训练赛：点「重新开球」后向上滑 → 「射门！Stephan El Shaarawy」且顶部射门计数 0–0→1–0；再重新开球向右滑 → 「传球给 Mario Balotelli」，射门计数仍 0–0。点 3D「关闭」→ 返回游戏 → Fifa14Activity，原存档 md5 07dd 未变。
- 截图：`screenshots/v09_training_medical.png`、`v09_training_choices.png`、`v09_training_linkup_selected.png`、`v09_training_week1_proof.png`、`v09_3d_swipepad.png`、`v09_upswipe_shot.png`、`v09_sideswipe_pass.png`。

## v0.8：AI 球队之间频繁转会 + 全俱乐部青训（已实测）

- 现代引擎在每个转会窗周次 `advanceWeek` 后自动运行 `runAiTransferWindow`：全部 583 家非玩家俱乐部各自有赛季转会预算（`state.aiBudgets`，按球队预算初始化，季前重置），买方出价从自身预算扣减，不花玩家 €41.6M。每季测试 seed 产生 **239 笔 AI-to-AI 转会**，触达全部 34 联赛；最小阵容 19 人、买方最多 29 人；卖人/买人、`state.playerTeam`、`state.squads`、`state.transfers` 同步；死敌规则也约束 AI-AI。
- 转会页顶栏新增可展开的 **其他俱乐部转会动态**：本季笔数 + 最近 12 笔的球员/俱乐部/费用。AI 转会新闻单独标为 `ai-transfer`，总览的新闻中心过滤它，不让玩家自己的消息被淹没。
- 季末 `startNextSeason` 新增全俱乐部青训：**583 家 AI 俱乐部各提拔 1 名 15–20 岁免签新星（原自由球员池）**，玩家自己的 6 名青训候选仍保留、未被抢走；并重置 AI 转会预算。
- 测试：`tests/ai_market.test.js` → `PASS AI market + academy 20 checks`（239 笔、预算与费用精确对账、阵容不变量、无重复球员、二代所有权、青训、预算重置）；`tests/ai_market_ui.test.js` → `UI AI-transfer feed smoke PASS`。原 53/10/33 项测试和 national-team UI smoke 继续通过。
- 平板实测（89e96829，v0.8）：从 1/38 轮点「推进一周」→ 2/38 轮（夏季窗），转会页顶部显示 **其他俱乐部转会动态 本季 52 笔**；展开后看见 Liam Marrs · Sunderland → Napoli · €7.4M 等；搜索 `Liam Marrs` 后俱乐部列确实显示 **Napoli**。点「返回游戏」→ Fifa14Activity，原存档 md5 `07dd4e84…` 未变。
- 截图：`screenshots/v08_overview_before.png`、`v08_match_report.png`、`v08_ai_feed_summary.png`、`v08_ai_feed_open.png`、`v08_ai_transfer_player_napoli.png`。

## v0.7：国家队模式 + 欧洲杯 / 美洲杯 / 亚洲杯 / 64 队世界杯（已实测）

- 现代足球中心顶部新增 **国家队** tab。国家名与大洲取自 FIFA14 主库 T66 国家表（玩家 `nat = countryid−1`），共 152 个有国籍的球员国家；117 个有至少 11 名球员能组队。默认 Italy，按综合排名列出可选国家；改选后即时显示该国籍候选池与 23 人名单。
- **选人建队**：候选池显示该国籍 OVR 最高的 60 人，可搜姓名找任何人。点「＋ 入选」加入、点「已入选」移出；上限 23、下限 11；「按总评自动选 23 人」一键恢复。国家队综合 = 名单中能力最高 11 人的平均 OVR（使用当季 effectiveOvr），换人即时改变战力。
- **杯赛**：欧洲杯（UEFA，16 队）、美洲杯（美洲/中北美，16 队）、亚洲杯（AFC，16 队）、**2026 世界杯（全球 64 队）**。当前国家队不属于某杯赛大洲时按钮会提示改选；若排名在前 N 之外但合资格，会自动把该国家队纳入该杯赛名单。开赛后按名单与 `Engine.poisson` 实力差模拟进球，淘汰赛平局按实力点球；「模拟本轮」逐轮推进，直到 `冠军`；全轮比分保留，可在国家间切换后另开杯赛。
- 新测试：`tests/national_teams.test.js` → `PASS national teams 33 checks`（T66 映射、23 人选择会改变实力、10 人限制、四杯入资格、16 强欧洲/亚洲杯冠军、64 队 6 轮世界杯冠军、JSON 存档）；`tests/nationals_ui.test.js` → `UI national-team smoke PASS`（12 个 tab 都能渲染；一键移出/加回 23↔22；点击 6 轮完成 64 队世界杯；切换 Japan）。原 53 项引擎 + 10 项死敌测试继续 PASS。
- 平板实测（89e96829，v0.7，`--out apk/fifa14-plus-v0.7.apk`）：默认 Italy / 世界第 4 / 117 / 大名单 23-23；开 2026 世界杯 → 64 强赛 32 场 → 逐轮 → 冠军 Italy；改选 Japan（世界 38，77.64）→ 亚洲杯启用；点 Shinji Kagawa「已入选」→ 大名单 22/23 + `已移出大名单`，再点「＋ 入选」回到 23/23；开亚洲杯 16 强，逐轮到决赛，Korea Republic 0:3 胜 Indonesia 夺冠。点「返回游戏」后回归 Fifa14Activity，原存档 md5 `07dd4e84…` 未变。
- 截图：`screenshots/v07_national_tab.png`、`v07_national_cups.png`、`v07_wc64_started.png`、`v07_wc64_round1.png`、`v07_wc64_champion.png`、`v07_nation_spinner_japan.png`、`v07_japan_selected.png`、`v07_japan_squad22.png`、`v07_asian_cup_started.png`、`v07_asian_cup_champion.png`。

## v0.6：可配置死敌转会规则（已实测）

- 在「转会」页右上角有「死敌规则 N」按钮 → 弹窗可选 **球队 A / 球队 B**（全部俱乐部；默认 Milan ↔ Inter），规则选 **永不交易** 或 **必须溢价（才可交易）**，填 `溢价（%）`；下方可看到并删除已配置规则。规则按球队对对称生效（如 47↔44 与 44↔47）。
- **永不交易**：报价/买人提交被挡（toast「死敌规则：Inter ↔ Milan 永不交易」），租入同样被挡；AI 买家候选与待处理报价也跳过该对。弹窗计入「已配置」。
- **必须溢价 xx%**：不用默认的 +18%，改用你填的百分比替代关系系数。实测把同一对的规则从 永不交易 改成 必须溢价 25% 后，Samir Handanovič 的「购买球队关系」系数从 1 变为 1.3，正式要价从 €25.8M 变为 €33.5M，弹窗仍可提交。
- 引擎回归：新增 `tests/rival_rules.test.js` → `PASS rival rules 10 checks`（block、40% 自定义、双向、买/租/报价路径、删除恢复默认）；原 53 项引擎测试仍 `PASS 53 checks`。
- 截图：`screenshots/v06_rival_rules_modal.png`、`v06_rival_mode_block_selected.png`、`v06_rival_block_saved.png`、`v06_block_value_breakdown.png`、`v06_block_reject_toast.png`、`v06_premium25_saved.png`、`v06_premium_breakdown.png`。

## v0.5：现代足球中心（已实测）

- 右侧第三格 **「现代足球」**（bounds `[1765,638][1913,701]`，1920×1200）→ `com.zcode.jersey.ModernActivity`（非 launcher、exported=false）。顶部绿色 bar 有 **「返回游戏」**，系统返回键也回 Fifa14Activity；同 task、同进程。
- 该窗口用本地 WebView 载入 `assets/modern/index.html`（来自已验证的 FIFA14 Replica v0.2 引擎；32,564 名球员、631 队、36 联赛，完全离线）。实测 logcat：`FifaModern: [REPLICA] ready 32564 631`。
- 平板实测：开始新生涯 → Italy Serie A / Milan → 进入「总览」：2013/14、第 1/38 轮、转会预算 €41.6M、队医/体能教练、赛程、伤病室、号码窗口 开放中。顶部页签有 阵容、战术、转会、球探、训练医疗、赛程、积分榜、赛事、俱乐部、资料。
- 实测「转会」页：共 15,997 名可搜索球员、夏季转会窗剩 30 天。点 Lionel Messi 的「报价」→ 弹窗显示 **基础身价（能力/年龄/潜力）€53.1M；赛季表现 ×1；购买球队关系 ×1；购买紧迫性 ×1；球员本人意愿 ×1；卖方心理总价 €53.1M**；可输入报价（预算 €41.6M）、提交报价，或先租借一季。页面文字明确 身价 = 基础身价 × 赛季表现 × 买方关系 × 买方紧迫性 × 球员离队意愿。
- 返回后 `mResumedActivity=Fifa14.Fifa14Activity`，原存档 md5 仍是 `07dd…`，换号/号码保护/现代足球三格都在。现代模式是同一 APK 内的 WebView localStorage 经理状态；v0.10 已通过 FifaNative 只读桥合并原版球队/赛季/资金/阵容上下文。
- 已重跑随包引擎的测试：`node tests/engine.test.js` → `PASS 53 checks`；`node tests/ui.smoke.test.js` → `UI SMOKE PASS`。
- 截图：`screenshots/v05_modern_start.png`、`v05_modern_dashboard.png`、`v05_modern_transfer_page.png`、`v05_modern_value_breakdown.png`、`v05_back_to_fifa_menu.png`。

## 入口 / 使用（v0.14，无 WebView）

1. 原版 FIFA14 **设置** 右下角 FIFA14 PLUS 卡片 → 原生 `JerseyActivity` 号码编辑器（直接，没有现代首页）。
2. 原版经理模式 **阵型设置 → 球队管理** 的球场阵容页右上角 `FIFA14 PLUS 号码增强` → 同一个原生号码编辑器。
3. 原版经理模式 **阵型设置 → 训练** 日历右下角 `FIFA14 PLUS 训练增强` → 原生 Android 每周训练专项选择框（当前只保存选择）。
4. 所有界面退出/返回都回原版 FIFA14；APK 内已无 `ModernActivity`、`assets/modern` 或 3D 训练赛。

## 换号 / 规则 / 备份这些已有功能

- 从 `SAVECAREER.*` 读取当前执教的球队（存档头 team id）；显示 23 人名单并按号码排序。
- 「球队」可筛选中英文球队名（如 `Manchester`），选择其他球队的名单；搜索框模糊搜全存档球员（如 `raya`）。
- 每人「改」→ 输入 1–99 → 确定；号码被占用时**自动与对方交换**。
- 「号码规则」仍可手工编辑 `队号|保留空号|号码=球员ID`（保留空号 / 锁定号码）；「恢复备份」恢复 `.bak_jersey`；「刷新」重读存档。
- 写存档前自动生成 `.bak_jersey`（不存在时）、重算末尾 CRC-32、临时文件替换、逐字节回读校验。只改出生涯存档，不改两份 `fifa.db`。
- 不需要 root 就能读写（Android 10 / 目标设备已验证）。有 root 时写入后还能「强退游戏」，没有 root 则回 FIFA14「读取选项」重进生涯。
- 改完不要留在生涯里：回 FIFA14 的「读取选项」→「继续职业生涯」重新读档；否则退出游戏时内存里的旧名单可能覆盖文件。

## 它是怎么进 FIFA14 的

`Fifa14Activity` 还是原来的 `com.ea.game.fifa14.Fifa14Activity`；apktool 解码后的 `smali/.../Fifa14Activity.smali` 在 `onResume()` 的 `invoke-super …MainActivity->onResume()` 之后多一行：

```smali
invoke-static {p0}, Lcom/zcode/jersey/GameEntry;->install(Landroid/app/Activity;)V
```

`GameEntry.install` 用 `activity.addContentView(panel, params)` 把「换号 / 号码保护」两个 TextView 加到**当前 Activity 的窗口**（不是 `WindowManager.addView` 的 overlay window，不申请 `SYSTEM_ALERT_WINDOW`，没有 Service）。同一进程；同 task；每次 onResume 用 tag 复用旧 view，不重复添加，并执行已保存的号码保护规则。

## 安装前必读：签名变了

原版 EA 的签名无法保留，所以本 APK 用改号 App 的本地证书重签。**从原版升级会因签名不一致失败；必须先卸载原版，再安装本 APK。** 卸载会清 `/sdcard/Android/data/com.ea.game.fifa14_row`（两份 `fifa.db`、全部生涯存档和 `.bak_jersey`）和 `/sdcard/Android/obb/com.ea.game.fifa14_row`，务必先完整备份，安装后再恢复，并修正文件 owner/SELinux 以及 `data/data/com.ea.game.fifa14_row/lib` 指向新安装路径的符号链接。

这台 Mi Pad 4 的实际迁移（UID 10245→10249）与全部 md5 见 [docs/fifa14_apk_plus_20261225.md](../docs/fifa14_apk_plus_20261225.md)。备份 tar 留在设备 `/data/local/tmp/fifa14_pre_plus_20261225.tar`，本地副本在 `work/fifa14_apk_patch/fifa14_pre_plus_20261225.tar`（2026-12-27 清理已删；设备上的副本仍在）。v0.3 是通过同签名 `adb install -r` 从 v0.2 升上来的（数据保留，UID 仍 10249）。

## 重新构建

`src/java` 的 Java 源文件含旧依赖类、JerseyActivity、GameEntry、NumberWindow、ModernActivity。`build_apk.py` 从 `base/fifa14_base.apk` 完整重建：apktool 解码 → 修改 manifest → 给 `Fifa14Activity.onResume` 插入 smali hook → 复制 `assets/modern/` → javac+d8 → apktool 打包 → 加入 `classes2.dex` → zipalign → apksigner。

```bash
cd fifa14-apk-plus
APKTOOL_JAR=/path/to/apktool_2.11.1.jar \
ANDROID_HOME=/path/to/android-sdk \
FIFA14_PLUS_KEYSTORE=/path/to/release.keystore \
FIFA14_PLUS_KS_PASS=file:/path/to/password.txt \
FIFA14_PLUS_KEY_ALIAS=jersey \
python3 build_apk.py --out apk/fifa14-plus-v0.21.apk
```

脚本已在 macOS + JDK 21 + build-tools 35.0.0 + platform android-35 上跑通；v0.21 是这次脚本直接产出的，并用 `apksigner` / `aapt2` 检查。

完整实测记录见 [docs/fifa14_apk_plus_20261225.md](../docs/fifa14_apk_plus_20261225.md)。

## 验证摘要（v0.21）
- v0.21：全游戏/当前生涯明确拆成设置页「全游戏 PLUS」tab 与经理模式顶栏「PLUS」tab；卡片退出，三种生涯入口实测；APK sha 880fc9f4…。
- v0.20：保留空号从助记符文本框改成 1–99 点选方格（深色已穿/白空/蓝选中），显示已选空号，实测选择 + 重开回显 + 恢复；内部仍自动存文本；APK sha 2fed48d7…。
- v0.19：按实测 142px 顶栏/161px 行/#E6E6E6/#D0D4D7 颜色/左缩进把号码编辑器对齐原版「显示」页；全屏；便签弹窗；md5 不变；APK sha e47dc077…。
- v0.18：号码编辑器改用 FIFA14 真正「显示」表单解剖（横排标签 + 隔行浅灰双栏 + 深蓝文字），弹窗改浅色；平板测；APK sha d83de154…。
- v0.17：清理两处残留的 3D/现代足球无障碍文案；uiautomator 平板验证；APK sha fba3d1b3…。
- v0.16：训练增强从白底系统对话框改为 FIFA14 银白/深蓝原生面板，含 8 项每周专项与 3 档强度；选择配合+高强度保存并重开回显；取消回训练日历且存档 md5 不变；APK sha 74841ee1…。
- v0.15：原生 JerseyActivity 改为 FIFA14 银白标题、深蓝列表与蓝色按钮，实测号码弹窗/取消/返回；APK sha b1ed3804…。
- v0.14：`ModernActivity`/`assets/modern`/WebView/2D 现代经理与 3D 训练赛全部删除；设置卡→原生 JerseyActivity；原版阵型设置→球队管理/训练有情境入口；APK 16,559,393 B，sha 5038fc16…；javac+apksigner+平板实测通过。
- v0.13：打开 FIFA14 PLUS 是分类增强首页（无号码弹窗）；「继续经理生涯」退回原版 FIFA14（非现代模拟，无自动比赛）；原版阵型设置→训练日历出现「FIFA14 PLUS 训练增强」并可返回；读取选项不再被设置卡遮挡；原生存档 07dd 未变；number_ui 47 项、其余全过。
- v0.12：主界面三颗悬浮胶囊移除；设置页出现同格 FIFA14 PLUS 卡片，点它直达号码设置；回主界面卡片隐藏、再进设置复现；原版换号桥可用且返回现代窗口；原生存档 07dd 未变。全引擎 242 项 + 5 UI smoke（number_ui 41）PASS。
- v0.11：号码设置勾选/停用 Milan #3；新签 Chris Day 手动选 #10；青训 Kévin Appin 抢 Robinho #7、Robinho 改 #13；全队 32 人号码保存；原版 Java 号码保护预填 3,6 无锁定按钮，Amelia→#2 后 onResume 内置 bugfix 恢复 De Sciglio #2，并恢复备份到 07dd。

- `apksigner verify`：v1/v2/v3 全过；1 个 signer，`CN=FIFA14 Jersey`。平板安装的 APK sha256 与成品相同（`205cc6c5…`）。
- 平板 Android 10（`89e96829`）：v0.2→v0.3 same-signature `install -r` 成功，`aapt2 dump badging` 只列出 `Fifa14Activity` 一个 launchable。
- 主菜单右侧同时显示 `换号`、`号码保护`。`号码保护` 弹窗：队 Milan(47)、选择球队弹出全量列表；选择 `1. FC Kaiserslautern(29)` 后 title/field 更新；输入 `2` 保存 → 日志 `保留 #2：Mattia De Sciglio #2→#3`，md5 `07dd…`→`35cae40f…`（与 07dd 字节 diff 只有 1 个 roster flag 字节 + 4 字节 CRC）；reread 生涯阵型中 De Sciglio 显示 #3、换号名单 #1/#3/#4/#5/#7…（#2 空）。
- 自动再执行：再在「换号」把 Amelia 改成受保护的 #2，回游戏后 onResume 自动在后台应用规则 → `保留 #2：Marco Amelia #2→#6`，名单 #2 又空；输入 `2,6` 再次保存 → `保留 #6：Marco Amelia #6→#8`。
- 测试完毕：点「恢复备份」回 `07dd4e84…`，清空测试 `number_rules`，回主菜单；两库仍 `597f52d0…`/`7a145b18…`。截图：`screenshots/v03_mainmenu_panel.png`、`v03_protect_dialog.png`、`v03_team_picker.png`、`v03_ingame_de_sciglio_3.png`、`v03_multi_protect_result.png`、`v03_auto_enforce_roster.png`。

- v0.4：install -r 保留数据；编辑器状态显示夏窗开放（至 2013-09-15）；临时改存档日期为 2013-10-01 并 CRC 校验后刷新变「已关闭」，点改只 toast。锁定号码选人→输入 2 保存 `47||2=206058`；换号 Amelia→#2 后回游戏，onResume 自动「锁定 #2 → De Sciglio（原 #1）」并把 Amelia 移到 #3；恢复 07dd 后清空规则。安装的 APK sha256 = 成品。
- v0.5：`install -r` 后主菜单出现第三格「现代足球」；点开 log `[REPLICA] ready 32564 631`；Milan 开生涯到 1/38 轮，转会页 Messi 五因子 €53.1M 弹窗；返回 Fifa14Activity 后存档 07dd 未变；launchable 仍只有 Fifa14Activity。

- v0.10：FifaNative 读出原生存档 Milan/2013-09-14/€39.4M/23人；资料页合并后预算 €41.6M→€39.4M、第3/38轮保留；重装冷启后合并仍持久；原档 07dd 未变。
- v0.9：平板选择配合→推进一周→本季累计 1 周；3D 上手滑→射门 1–0，横滑→传球给 Balotelli；原档 07dd 未变。
- v0.8：平板 1/38→2/38 轮后，转会页显示其他俱乐部转会动态 52 笔；展开见 Liam Marrs Sunderland→Napoli €7.4M，搜 Liam Marrs 俱乐部确实 Napoli；原档 07dd 未变。
- v0.7：国家队 Italy 开 64 队世界杯并六轮夺冠；切 Japan 后 23 人名单移出 Kagawa→22、加回→23；开 16 队亚洲杯到冠军。详见 v0.7 段与 v07_*.png。
- v0.6：平板打开 死敌规则 → 对 Milan↔Inter 选 永不交易 保存，重开列表显示；Samir Handanovič 五因子显示「死敌规则：Inter ↔ Milan 永不交易」，提交 €25.8M 报价被 toast 拒绝、预算不变。再改为 必须溢价 25% 保存，五因子关系 ×1.3/正式要价 €33.5M（原 €25.8M）；改回后仍可编辑；原 53 项+新 10 项测试通过。返回 FIFA14 后原存档 07dd 未变。

## 状态与边界

- 原始目标的功能均已实现并有回归/平板记录：换号与号码保护、现代经理引擎、国家队、AI 市场/青训、训练专项与 3D 滑射拆分；v0.10 补齐 FifaNative 只读原生存档桥和球队/日期→赛季/资金/阵容上下文合并；v0.11 补齐俱乐部永久空缺号码、新援手动选号/让号/抢号、全队号码编辑与 #2 内置保护。
- 边界：现代赛程、比赛与赛季演进走本 APK 的现代引擎；现代中心的「原生存档合并」只读球队/日期/资金/阵容快照，不回写；原版「换号 / 号码保护」按设计单独写入原版 SAVE。v0.11 测试后已恢复 07dd 存档。国家队杯赛也是现代引擎内的独立赛事。

## 测试时对平板做的设备侧改动

- 原来独立的 `com.zcode.jersey` 已 `disable-user`；Magisk 自启模块加了 `disable` 文件，避免再拉起旧悬浮按钮。想回去：移除 disable 文件并 `pm enable com.zcode.jersey`。
- 存档 uid 从 10245 变成 10249；旧 `.bak_jersey` 保留为 `SAVECAREER.24.12.2026.21.13.51.bak_jersey.pre_plus_20261225`（md5 `988bd994…`），当前 `.bak_jersey` 是当前存档的备份（md5 `07dd4e84…`）。
- Magisk 给新 UID 10249 设为 `policy=2`（允许 root）；旧独立 App 的 uid 10246 的授权记录还在。
- 未改任何 .so；未改 OBB；两份 fifa.db 原样；测试结束后 `number_rules` 已清空、存档已恢复 `07dd…`。
