# 非 root 改号研究（2026-12-25，2.5）

## 结论

**能。** 在 Mi Pad 4（Android 10，targetSdk 28）上，只给本 App **存储权限** 就可以直接读写
`/storage/emulated/0/Android/data/com.ea.game.fifa14_row/SAVECAREER.*`，改号码并重算 CRC。
用 Android CLI 在 **Magisk 对本 App 撤掉 root** 的状态下把 De Sciglio 的 #2 改成 #99，
再进 FIFA14 → 经理模式 → 读取选项 → 继续职业生涯 → 阵型设置 → 球队管理，
画面上的 RB 已显示 **99**（截图 `nonroot_jersey_20261225_ingame_99.png`）。
root 改号能力没有回退：仍在原 Magisk 授权下完成一次 #2→#99、完成并强退游戏（日志 `KILLED`），
再恢复原存档；强退按钮、确认框和校验都正常。

限时 4 小时：**06:53 开始，07:17 在游戏里看到 #99，07:24 全部恢复**；提前成功，不使用失败回滚路径。
（若失败，预定回滚点是 2.4 的 `dfcdc2f`；备份分支/标签仍留在远端。）

## Git 存档（动手前先做）

- 研究基线 commit：`dfcdc2f8745ee482feb4f5de3b6f5a22c312d91d`（2.4）。
- 备份分支：`backup/root-jersey-2.4-dfcdc2f`（指向 `dfcdc2f`）。
- 备份标签：`archive-pre-nonroot-20261225`（指向 `dfcdc2f`）。
- 两个引用都 push 到 origin；研究成功后分支/标签不删。

## 怎么模拟“没有 root”

设备是 Magisk 30.7。Magisk 的 `policies` 表里本 App uid=10246 一行是 `policy=2`（允许）；
`policy=1` 是拒绝。先 `force-stop com.zcode.jersey`，把 policy 改 1，重启 App：

```
root: 未授权 — 非 root 模式可用：改号 / 改能力（不能强退游戏）
```

测完已把两行 policy 恢复为 2（shell uid 2000 一直是 2，做 adb `su` 用）。真正没装 Magisk 的机器
没有 `su` 可执行文件，`RootUtil.hasRoot()` 同样是 false；本机用 policy=1 拒绝来获得相同的“su 不可用”路径。

## 代码改了什么（2.5 / versionCode 7）

1. `SaveBackend`：以前全部靠 `su`（`ls -t`、`cp` 到 cache、`stat`/`chown`/`chmod`/`mv`）。
   现在先走普通文件 API，失败才回退 root：
   - 新增 `PUBLIC_DIR`（`/storage/emulated/0/Android/data/com.ea.game.fifa14_row/`）和 `newestIn()`：
     `listFiles()` 找最新 `SAVECAREER*`（跳过 `.bak`、`.app_`）；
   - `readDirectFile()` 直接 `FileInputStream`，`read()` 先直读、再走原 root 路径；
   - `writeDirect()`：写同目录 `.app_tmp` → `fsync` → `renameTo`（失败才就地写），
     没有 `.bak_jersey` 时先存原字节；写后逐字节回读校验；原 root 写入路径原样保留为回退；
   - `restoreBackup()`、`hasBackup()` 同样先直读/直写/`File.exists()`。
2. `MainActivity`：删掉「`!hasRoot` 就不让开面板」的拦截；开面板前在 Android 6+ 申请
   `READ/WRITE_EXTERNAL_STORAGE`；状态行写明「root 未授权 — 非 root 模式可用：改号 / 改能力（不能强退游戏）」。
3. `PanelService`：非 root 时改完号的按钮/提示是「已写入 N 处 · 回游戏『读取选项』读档」，点击弹出
   「非 root 模式不能强退游戏。请回到 FIFA14 的『读取选项』重新载入生涯，或手动关闭 FIFA14 后再打开。」；
   root 已授权时仍是「完成并强退游戏」+ 确认框 + `am force-stop`。
4. `AttrEditorActivity` 的「未读到当前球队存档」不再说“需要 root”，改为提示存储权限。
5. `tools/verify_live_index.py`：版本闸改 2.5 / >=7；新增 `PUBLIC_DIR`、`writeDirect`、`readDirectFile`、
   `newestIn`、`hasStoragePermission`、`ensureOverlayThenStart`、「非 root 模式」文本，以及
   `MainActivity` 不得再含 `!RootUtil.hasRoot()` 的静态检查。

## 实测（adb + Android CLI，Mi Pad 4 / 1920×1200）

设备状态：已安装 2.5（versionCode 7）。改号写入的 SAVECAREER 大小 3,423,800 B。

### 1) 先验 root 路径（2.5 安装后，Magisk policy=2）

- 主界面显示 `root: 已授权（可强退游戏）`；开面板加载 `队 47 · 23 人 · … · 校验✓`。
- 点 De Sciglio 的「改」→ 对话「新号码 · Mattia De Sciglio（当前 #2）」→ 输入 99 → 确定 →
  出现「完成并强退游戏（已改 1 处）」；点它 → 确认框文字「改号已写入并校验（本次 1 处）…」→ 点「强退游戏」→
  日志 `su: am force-stop … -> KILLED`、`force-stop result=KILLED`。

### 2) 撤掉 root（Magisk uid 10246 policy=1）再改号

- 重启 App → 状态 `root: 未授权 — 非 root 模式可用：改号 / 改能力（不能强退游戏）`。
- 点「开启改号面板」→ 列表正常（日志 `read: direct 3423800 bytes in 8ms`，不是 su 读的）→
  点 De Sciglio「改」→ 输入 99 → 确定。
- 日志：`write: direct verified OK in 173ms`、`apply Mattia De Sciglio #2 -> #99 ok=true`；
  界面：「已写入 1 处 · 回游戏「读取选项」读档」；点它 → 弹出非 root 无法强退的说明。
- SAVECAREER md5 `9dc39c6a…` → `280aa3eafb4bc0ad721590e9b53920a6`；Team 47 的 pid 206058 球衣字段=99，
  文件尾 CRC32 重算正确；`.bak_jersey` 的旧文件没有被覆盖。
- **进 FIFA14 验证**：启动 → 点击继续 → 进行游戏 → 经理模式（Milan）→ 读取选项 → 继续职业生涯 →
  阵型设置 → 球队管理：RB **De Sciglio 球衣 99**（截图见下）。

### 3) 非 root 下的改能力也没坏

- policy 仍=1 时打开「改能力 / 潜力编辑器」：Milan · 23 人正常。
- 搜索 De Sciglio → 编辑 冲刺速度 85→84 → 保存：`已保存并校验（临时文件替换）· 冷启动 FIFA14 生效`。
- 两份 DB md5：`103e0781…`→`b3eb0d53…`，`731fe23f…`→`0be4b0d2…`；拉回两份 DB 解析都是 冲刺速度 84。

### 4) 收尾（恢复原状）

- `am force-stop com.ea.game.fifa14_row`；`su cp` 用研究前拉出的 3,423,800 B 原始 SAVECAREER 写回，
  `chown 10245:1015`、`chmod 660`：md5 回到 `9dc39c6ab86839e57dc03931a05044aa`。
- DB 用 `work/ui_20261225/db_backup` 的原库写回：main `103e07812947f666c5143a1c4718b5fb`、
  New DB `731fe23f925c600c42378c726d2a6d65`；删除测试产生的 `.bak_attr`。
- Magisk policy 恢复 `uid=2000=2, uid=10246=2`：App 主界面回到 `root: 已授权（可强退游戏）`。
- 结束：游戏没运行，App 停在主界面，面板未开启；无 `.app_tmp` / `.bak_attr`。

![FIFA14 阵型设置：De Sciglio 是 99](nonroot_jersey_20261225_ingame_99.png)

## 手动命令（复现）

```bash
# 撤掉本 App 的 root（测完改为 2）
adb -s 89e96829 shell "su -c \"magisk --sqlite 'UPDATE policies SET policy=1 WHERE uid=10246;'\""
adb -s 89e96829 shell am force-stop com.zcode.jersey
adb -s 89e96829 shell am start -n com.zcode.jersey/.MainActivity
# 点「开启改号面板」→ 改号；无 root 时不再被 hasRoot 拦截
# 恢复：
adb -s 89e96829 shell "su -c \"magisk --sqlite 'UPDATE policies SET policy=2 WHERE uid=10246;'\""
```

## 限制 / 未验证

- 只在 Mi Pad 4 / Android 10（targetSdk 28）验证。Android 11+ 对 `/Android/data/<other>` 的 scoped storage
  规则不同，未测；如有问题会回退 root。
- 不是真正卸载 Magisk 的机器测试：用 policy=1 让本 App 的 `su` 被拒（和没有 root 时 `hasRoot` 为 false 的路径相同）。
- 非 root 下不能 `am force-stop` 别的进程，所以需要用户回 FIFA14「读取选项」重新载入（已写入弹窗会提示）。
- 直写在 `/data/media/0` 的属主由 root 写入时的 `u0_a245:sdcard_rw` 变成 `media_rw:u0_a20245`（`/storage/emulated/0`
  的 FUSE 视角仍是 `u0_a245 sdcard_rw 660`），游戏读取/进游戏已验；root 回退路径的 `chown/chmod` 仍保留原样。
- 2.4 的 UI 布局、7 语言 README 已在上一轮验证，本轮未重新做整套点击测试（只回归了与改号/改能力相关的路径）。
