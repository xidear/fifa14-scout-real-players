# `libFIFA14.so` 热修可行性（2026-12-25）

问题：原版 FIFA14 的赛季末崩溃/号码/转会等原生逻辑，能否用编译或反编译 `.so` 来修？
上下文：[FIFA14_球探池与闪退修复_20261129.md](FIFA14_球探池与闪退修复_20261129.md) §4 的赛季末 SIGSEGV、[jersey_research.md](jersey_research.md) 的号码 setter 研究。

## 结论

- **反汇编/反编译：能，已有工具和历史成功。** Ghidra/REA 之前已加载并反编译过 `libFIFA14.so`；号码写库函数 `MGRSetPlayerJerseyNumber` 的写库地址 `+0x603DDC`（Ghidra 中 `FUN_00613ddc`）就是这样定位的。注意载入 Ghidra 的 imagebase 是 `0x10000`，现场地址与文件偏移不能混用。
- **整库重编译：不建议把它当默认路线。** 这是 18,187,340 B 的 stripped ARM32 C++ 库；没有 EA 源码和完整工程。反编译出的 C 伪代码可以读、可以指导补丁，但做到能等价重编全库的成本很高（类型、虚表、构造器、重定位、EBLT）。
- **实用热修：可以。** 最小路线是 Frida `Interceptor.attach`（已在设备上发现 `frida-server16`）或 Zygisk 注入一个小模块/替换库；稳定后把单条指令/一个函数补丁落在 `.so` 的字节上。
- **直接改安装路径里的 `.so`**：要先处理 APK 重签/完整性；用 Zygisk 覆盖加载或 Frida 内存补丁可以不重签包。之前研究已记录过 patched `.so` 的签名约束。

## 当前可以立即确认的资产

- 本地二进制：`work/fifa_research_20261225/libFIFA14.so`，SHA-256 `cd15bbe40f7309fb689518cf6a9a240666f3f1b59731a45621311abfe024abd7`。
- `file`：ELF 32-bit LSB shared object, ARM, EABI5, dynamically linked, stripped。
- 有动态符号表，allocator 的导出符号可直接点：`EA::Allocator::GeneralAllocator::{Malloc,Free,Realloc,MallocAligned,SetOption,ValidateHeap,...}`（例如 `objdump -T` 可见 `_ZN2EA9Allocator16GeneralAllocator6MallocEji` @ `0x00f329c4`，Free @ `0x00f33188`）。
- 平板 `89e96829` 目前 `su` 可用（uid=0 / magisk）、已有 `/data/local/tmp/frida-server16` 与 `frida-inject`；`/data/tombstones` 仍可通过 root 读取。
- 本地有 159 MB 的 `objdump` 全量 `disasm.txt`、REA 快照 `rea_lib.snapshot.json` 及多份 `pseudo_FUN_*.c` 伪代码。

## 对赛季末崩溃的关键限定

- 2026-11-29 那次崩溃的 PC 对应 `EA::Allocator::GeneralAllocator::MallocInternal`（旧库那次是 `PlaceUnsortedChunkInBin`），两者都在 allocator 且伴随 `fefefefe`/非法 free-list chunk，**是堆损坏的结果，不一定是根源**。只 patch 崩溃点最多改症状，要先找哪个写越界破坏了堆。
- 最新可读的 tombstone 是 2026-12-20 07:45（`tombstone_06`）：pc `009da46c`、lr `005da5fc`、fault `0x8fa3b298`，backtrace 仍在 `libFIFA14.so` 的 `EA::Blast::UpdateHandler::HandleMessage` 栈上；它是否与本赛季末同一根因尚未核对。不能把旧 MallocInternal 的结论直接套上去。
- 如果要用 Frida 找根因，优先挂：allocator 的 Malloc/Free/Realloc/ValidateHeap；以及旧笔记里的 `MGRScoutRebirthPlayersTick` / `MGRScoutProcessRetirementsStart`；记录大小/指针/调用栈，对照 33 人超编、重生逻辑等候选。

## 路线建议（按成本）

1. **静态定位**：先在现有 Ghidra/REA 工程里定位崩溃函数和 caller；确认目标函数的起始/符号。
2. **Frida 只读验证**：attach 现有原版进程，hook allocator 或高一层赛季结算函数，记录指针/大小/调用栈；不写文件、不重签。
3. **内存热补丁**：在 Frida 中 `Memory.patchCode` 做短分支/常量补丁（仅在被验证的函数内），用于 A/B。
4. **持久化**：把确认的字节补丁写入副本 `.so` 用 Zygisk 注入；若需要自己的 C 逻辑，则编译一个很小的 ARM hook 库加载，而不是重编整个原库。

环境检查（本轮）：`ANDROID_HOME` 在本 shell 未设置、SDK 目录下暂未见 NDK；macOS 有 `/usr/bin/clang`，要编 ARM32 hook 需要安装/指定 Android NDK（或现成 clang 的 android target + sysroot）。Frida route 不需要 NDK。

## 本轮没有做的事

- 没有修改任何 `.so`，也没有重启/改变原版 FIFA14。
- 没有宣称修好赛季末崩溃；上面是可行性结论与下一步定位路线。
