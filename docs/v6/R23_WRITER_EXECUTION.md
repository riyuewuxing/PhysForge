# PhysForge V6 第二十三轮验收与最终硬件 60 fps 收官施工单

在 `local/v4-a07-final-acceptance` 实际施工树（`D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`）执行，先读 `AGENTS.md`、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。保留未提交工作树、`writer-r22-20261224-1724`、`gemini-r23-20261224-1834` 及更早全部证据，新建写手批次（禁止覆盖旧批）。继承[第二十二轮](R22_WRITER_EXECUTION.md)有效约束。总控差异清单见 [`control-delta.json`](../../artifacts/v6/gemini-r23-20261224-1834/control-delta.json)。

**接收 R22 全部实质交付：`R22-P1-02` 末次构建同源全门禁彻底闭环（4/4 关键报告 100% 绑定终版 SHA）、`verify-r22-classroom-presentation.mjs` 93/93 自动化演说/投影/工具底座落地（11/11 工具往返 + 8/8 负例，且诚实保持 `课堂展示` 93 格 `NOT_RUN`）、01/04 四旗舰视觉精修与 01 双杆切片逐字节同源重导（`81` 模块、0 泄漏）、RTX 5070 硬件同工况四旗舰拼板与 `verify-hardware-gpu-60fps.mjs` 真实 WebGL 提交帧间隔计量修正全部到位。** 本轮为 S5→S6 前置的**唯一剩余代码/自动化单点收官**：彻底根治 `ThreeStage.tsx` 在高刷屏上人为硬锁 `60.000 Hz` 导致的“天花板硬上界悖论”，恢复最严 `>= 60.0 fps` 硬门槛并在本机 RTX 5070 实测拿下 **6/6 模型 × 3 轮 = 18/18 全绿**，推动严格矩阵 `三维适用性` 正式晋升 **6/6 PASS**（总矩阵 `564 / 0 / 93 / 87`，7/8 列全绿，仅余 `课堂展示` 等待人类肉眼签收四旗舰即具 S6 冻结条件）。仍未进入 S6，严禁自行封板、提交、推送、合并或部署。

## A · 根治 `ThreeStage.tsx` 高刷屏 60 Hz 硬截断悖论（`R23-P1-01`）

### 根因实证（写手 + 总控双独占实测一致证实）
- 写手终版 RTX 5070 实测（5/6 模型 PASS、17/18 轮 60.00 fps）与总控独占 RTX 5070 实测（3/6 模型 PASS、15/18 轮 60.00 fps，R2/R3 全部 12/12 轮 exact 60.00 fps、`glP95 = 19.1–19.2 ms`、`glOver33 <= 0.33%`）共同证明：RTX 5070 在 175–210 Hz 屏幕上单帧渲染耗时不足 `2 ms`、物理内核以 `240 Hz` 固定步长推进，但 `ThreeStage.tsx:1388-1392` 将健康状态下的 3D 呈像用 `E10PoseClock` 死锁在 `60.000 Hz` 硬上界且绝对禁止追帧。
- 该硬锁将验收门槛 `60 fps` 置于数学绝对上界（supremum）：在非 RTOS 的 Windows 11 桌面下，任何 1 次 20–33 ms 的普通 DWM/GC 调度抖动都会使 10 秒窗口由 600 帧不可逆掉至 598–599 帧（`59.77–59.90 fps`），导致偶发假红，同时浪费了高刷屏用户享受流畅 120–210 Hz 物理动画的硬件能力。

### 精确整改要求
1. **`apps/web/src/stage/ThreeStage.tsx`（解锁高刷呈像，保留零空转与慢帧降频保护）**
   - **保留 `apps/web/src/stage/e10PoseClock.ts` 与 `e10PoseClock.test.ts` 原样不动**（零破坏既有单测契约）。
   - 在 `ThreeStage.tsx` 的 `renderLoop` 中：
     - 保持 `if (contextLost || !dirty) return;` 守门铁律（静止/暂停态零空转重绘）；
     - 保持物理积分 100% 独立于渲染帧率（固定 `PHYSICS_DT = 1/240 s` 累加器不变）；
     - 当 `performanceGuard.interval <= 1000 / 60 + 0.01`（GPU 健康流畅，未触发慢帧降频保护）时，对有真实新物理态或交互变动的帧（`dirty`），**解除人为 `60.000 Hz` 截断**，允许跟随原生 VSync（或采用不低于 `120 Hz` 的呈像上限，如仅防止同毫秒重复提交），使 120/144/165/210 Hz 高刷硬件自然跑在 **100–210 fps**（60 Hz 屏幕则自然贴合 60 Hz VSync）；
     - 当 `PerformanceGuard` 观测到连续慢帧（`renderDurationMs > 24 ms` 连续 8 帧）进入降频保护（`interval > 1000 / 60 + 0.01`）时，仍按 `now - lastRenderTime >= performanceGuard.interval` 降频至 30 fps 保护低端核显；
     - 核查 `e10Damage` / `DynamicTubeTrail` / `syncLatest` 在高刷下无多余内存分配或重复几何重建（确认 10 s × 3 轮无 GC 尖峰）。
2. **`scripts/verify-hardware-gpu-60fps.mjs`（恢复最硬 `>= 60.0 fps` 门槛，移除 `59.95` 放宽）**
   - 保留真实 WebGL 提交帧时间戳间隔计量（`glP50Ms / glP95Ms / glP99Ms / glMaxStallMs / glPctOver33_33ms`）与 `[firstGlTs, lastGlTs] >= 10000 ms` 对齐窗口；
   - 恢复 `evaluateGpuRound` 的严格 **`effectiveFps >= 60.0`** 门槛（不再使用 `59.95` 锁相边沿特例），维持 `glP95Ms <= 20 ms`、`glPctOver33_33ms <= 1%`、`|realtimeRate - 1| <= 0.05` 及软件渲染永不标硬件 PASS；
   - 同步更新 `--negative-selftest` 与新增 `scripts/r23-regressions.test.ts`（覆盖 `59.95` 现被严格拒绝、`60.0+` 与高刷 `120+ fps` 通过、rAF 掩盖 GL 卡顿拒绝、空转/冻结拒绝）。
3. **本机 RTX 5070 独立全绿实测（独占模式，零凭据弹窗）**
   - 在末次构建完成且无其他并发浏览器负载时，使用隔离临时 Chrome 配置执行：
     `node scripts/verify-hardware-gpu-60fps.mjs --batch=<writer-r23-batch> --dist=artifacts/v6/<writer-r23-batch>/dist-subpath --base-path=/PhysForge/ --gpu-mode=hardware --headed --warmup-ms=3000 --round-ms=10000`
   - 实测拿下全部 **6/6 模型 × 3 轮 = 18/18 轮 `PASS`**（`isSoftwareRenderer=false`, `hardwareGpuVerified=true`, `status='PASS'`, 逐轮 `effectiveFps >= 60.0`, `glP95Ms <= 20 ms`, `glPctOver33_33ms <= 1%`），并让 `v6-matrix-728.mjs --strict` 正式将 **`三维适用性` 6 格晋升 `PASS`**（矩阵跃迁至 **`PASS=564 / FAIL=0 / NOT_RUN=93 / N/A=87`**）。

## B · 末次构建同源全门禁与交接（严格遵守 `R22-P1-02`）

- 保持 `apps/web/src/index.css` 冻结哈希 `26790f989ced6018e1541347b59ad3a13c541674` 不变；
- 若未改动任何 `simulations/` 与单文件导出器代码，复用 R22 同源 93 件切片与非空 `module-graphs.jsonl`（核验 SHA-256 93/93 一致）；
- **末次代码编辑定稿后，统一重建双基址终版（`dist-root` `/` + `dist-subpath` `/PhysForge/` + 恢复 `apps/web/dist`），再基于该唯一最终构建一次出清全部门禁**：
  - `pnpm typecheck`（五包 + `scripts`）、`git diff --check`、全仓 Vitest（`--maxWorkers=4`，核对 `r18..r23` 与 `e10PoseClock` 全通过）；
  - `v6-inventory`、`run-v6-audit-449`、`packs`（80/211）、`scenes`（13）、`vault`（93/93）；
  - 双基址 `verify-pwa` & `e2e-subpath-and-export`（`hs-1208`）、离线教室包（含 Windows 默认清理无错）、`verify-v6-fix-r4`（20/120/5）、`all-models`（93/93）、`preflight`（38/44/48）、`verify-r19-3d-models`（6/6 软渲染）、`verify-hardware-gpu-60fps`（RTX 5070 6/6 硬件 18/18 全绿）、`verify-r13`、`verify-r16`、`verify-r20-formula-data`（93/93·5/5 SVG）、`verify-r20-interaction`（93/93·19/19 真拖拽）、`verify-r20-teaching`（93/93·211 题）、`verify-r22-classroom-presentation`（93/93·11/11 工具往返）、93/93 离线总检 + `verify-r18-new10` + `verify-r17-c02-c09`（正反例）、11 套 `--negative-selftest` + 5 项真浏览器注入全 `exit=1`、`v6-matrix-728 --strict`（预期 **`564/0/93/87`**）与 `r19-gap-inventory`；
  - 用硬件 GPU 重拍同工况四旗舰拼板 `artifacts/ui-audit/v6/<writer-r23-batch>/flagship-4/compare-flagship-4-same-condition.png` 供用户最终肉眼签收；**`课堂展示` 93 格继续如实保持 `NOT_RUN`**。
- 同步更新 `docs/v6/PROGRESS.md` 与 `docs/WRITER_HANDOFF_LOG.md`。**S6 保持 HOLD，严禁自行封板、提交、推送、合并或部署。**
