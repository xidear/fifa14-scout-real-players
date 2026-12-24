# 改能力 / 潜力编辑器 2.2：当前球队名单 + 搜索（2026-12-24）

> 2026-12-25 后续：界面升级到 2.3（分项能力、按位置建议、宽屏网格、键盘收起），见 [attr_editor_2_3_20261225.md](attr_editor_2_3_20261225.md)。

## 需求

用户要求「改能力，改潜力 也做成当前球队列表+搜索」。此前 `AttrEditorActivity` 只有一个空的搜索输入框，必须输入名字才出现结果，没有当前球队视图。

## 改动

- `AttrEditorActivity` 启动后除了读两个 `fifa.db`，还通过 `SaveBackend.newestPath/read/parse` 读取最新 `SAVECAREER`，按存档头的球队 id 取当前球队块（读不到时回退到 `jersey` 偏好里的 team_id，再不行取最大球队块）。
- 默认页面显示当前球队：`当前球队：Milan (id 47) · 23 人`，按球衣号排序，每行 `#号码 姓名 · 位置 · 潜力`。
- 搜索框输入即防抖 120ms 搜索全存档球队块，显示 `#号码 姓名 · 球队 · 潜力`；清空搜索回到当前球队。存档搜索无结果时回退到 `fifa.db` 的 `searchByName`。
- 姓名来自 `PlayerIndex`（实时读设备 DB + 存档生成球员名），不会再用旧内置索引。
- 不在 `fifa.db` 里的生涯生成球员（如 pid 213666）显示为「生涯生成球员」，点击提示 `该球员是生涯生成球员，不在 fifa.db 中，无法改能力/潜力`，不进入编辑页。
- 系统返回键 / 页面「返回」从编辑页回到列表并保留搜索词；搜索行有「刷新」重读 DB 与当前存档。
- 主界面按钮文案从「打开改能力编辑器（免 root）」改为「打开改能力 / 潜力编辑器」。
- 版本号 2.2 / versionCode 4。

## 平板验证（Mi Pad 4 `89e96829`，Android 10）

- 已 `adb install -r` 安装 2.2；`dumpsys package`：`versionName=2.2 versionCode=4`。
- 安装包与仓库 APK SHA-256 一致：`9a16b6dcca8d33c7fdb740796370f57f0f028452923a38400017dda9ab5a189d`。
- 打开编辑器默认界面（uiautomator 文本）：
  - `当前球队：Milan (id 47) · 23 人`
  - `主库 32564 人 / New DB 32565 人`
  - 列表前几行：`#1 MARCO AMELIA · GK · 潜力 75`、`#2 MATTIA DE SCIGLIO · RB · 潜力 78`、`#5 NATHAN AKÉ · CB · 潜力 84`、`#16 MIKE MAIGNAN · GK · 潜力 87` …
- 搜索 `Castagne`：`搜索 “Castagne”：全存档 1 人 · 清空搜索返回当前球队`，结果 `#19 TIMOTHY CASTAGNE · MILAN · 潜力 79`；点击进入编辑页显示 `Timothy Castagne 潜力 79`，按系统返回键回到搜索页且搜索词/结果仍在。
- 清空搜索文本后回到当前球队列表。
- 搜索 `Loftus`：`#27 RUBEN LOFTUS-CHEEK · MILAN · 生涯生成球员`；点击后屏幕 toast：`该球员是生涯生成球员，不在 fifa.db 中，无法改能力/潜力`，没有打开编辑页。
- 可执行守卫 `tools/verify_live_index.py` 已更新为 2.2，并额外检查 `AttrEditorActivity` 含 `renderTeam` / `loadCareer`；运行通过。

## 未做 / 注意

- 本轮同样**没有执行属性保存**，没有改任何数据库或存档；只验证读取、球队列表、搜索、编辑页打开和生成球员提示。
- 改能力写入流程仍是 2.0 的代码；真机保存未在 2.1/2.2 这两轮复测。
