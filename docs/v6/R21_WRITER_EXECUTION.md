# PhysForge V6 第二十一轮验收与下一批施工单

在 `local/v4-a07-final-acceptance` 实际施工树（`D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`）执行，先读 `AGENTS.md`、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。保留未提交工作树、`writer-r20-20261224-1356`、`gemini-r21-20261224-1458` 及更早全部证据，新建写手批次（禁止覆盖旧批）。继承[第二十轮](R20_WRITER_EXECUTION.md)有效约束。总控差异清单与剩余 32 个未覆盖教学模型列表见 [`control-delta.json`](../../artifacts/v6/gemini-r21-20261224-1458/control-delta.json)。

**接收 R20 全部实质交付：3D 六模型口径对齐（补入 `builder-composite-em-field`、清理 2 个失效旧 ID）与 3D 投影角注避让/高对比度工具条（WCAG 14.63–17.85）6/6 软件渲染通过；严格矩阵三大核心列零放水跃迁（`公式与数据` 93/93、`交互` 93/93、`教学` 16→61/93，严格矩阵由 `295/0/361/88` 推进至 `526/0/131/87`、`FAIL=0`）；双基址独立留证 PWA/E2E/`fix-r4`、离线教室包与全部 10 套负例自检 + 5 项注入全绿。** 本轮为 S5 终极收官冲刺：修复总控在 R21 审查中揪出的两项 P1 采集/交互工具缺陷与两项 P2 细节，补齐 `教学` 列最后 32 个模型（冲刺 61→93/93），并以修复后的硬件 GPU 采集器在本机实测真实独显 60 fps（严禁软件渲染伪装、严禁触发任何系统凭据弹窗）。仍未进入 S6，严禁自行封板、提交、推送、合并或部署。

## A · 修复 R21 揪出的两项 P1 工具缺陷与两项 P2 细节

1. **修复 `scripts/verify-hardware-gpu-60fps.mjs` 采样失真与 `--headed` 可执行路径（`R21-P1-01`）**
   - 根因一：`sampleFrames` 当前读取 `[data-testid="topbar"]` 文本 `t = ...` 的变化作为 `effectivePresentedFrames` 依据；但 `App.tsx` 遵循渲染性能红线对 React 遥测做了约 10 Hz 节流，导致在 60 fps 真机渲染下 `effectiveFps` 也会被严重低估至 ~10 fps（写手 R20 报告中 `em-3d-magnetic-fields` 实测 `rafCount=54` 而 `effectivePresentedFrames=18`），造成真机假红。
   - 根因二：`--headed` / `--gpu-mode=hardware` 模式仍默认回落至 `chromium_headless_shell-1228`，无法在真机有头模式启用真实硬件 GPU（须选用完整 `chromium-1228/chrome-win/chrome.exe` 或 Playwright 默认完整 Chromium，保持独立临时 context、零用户配置文件、零系统凭据弹窗）。
   - 整改：改为读取真实未节流的渲染帧推进证据（如 `ThreeStage` / `SimulationStage` 仅在真实渲染回调提交新画面或物理状态推进时递增的只读帧计数器，或在 Canvas/WebGL 渲染钩子统计真实绘制帧，同时独立核对起止物理时间与实时率 `realtimeRate`）；保留全部防作弊负例（软件渲染永不得标硬件 PASS、短轮/低帧/高 p95/高卡顿/实时率漂移必拦停），并新增负例验证“10 Hz 节流 UI 不会误杀 60 fps 真绘制、静止假 rAF 空转仍被拒绝”。
2. **加固 `scripts/verify-r20-interaction.mjs` 浏览器真实手柄拖拽覆盖（`R21-P1-02`）**
   - 根因：当前 `handleDragOk` 为 `ssr.ssrHandlesOk && browserCanvasPresent`（Node SSR `onDrag` 契约 + 画布可见），未对非教材 Web 画布/SVG 手柄做真实浏览器鼠标指针拖拽。
   - 整改：保留全量 92 模型 145 手柄 SSR 契约的同时，新增真实浏览器指针拖拽审计（`page.mouse.move/down/move/up`），至少覆盖全部 5 台 V5 声明式 SVG 旗舰 + 代表性核心老 Canvas 模型（力学/电磁/光学/电路/热学/近代至少 12 台以上，与已有 32 台教材离线实拖互补），实测拖动手柄后物理参数与公式/观测量真实同步变化且无异常，并新增 `--negative-selftest` 拦截假拖拽/坐标失配。
3. **同工况四旗舰拼板与缺口清单动态文案（`R21-P2-01`）**
   - 升级 `scripts/build-flagship4-pack.mjs`，补充与四张金图同工况一致的实机对照视图：`01_workbench_em` 对齐 `em-induction-double-rod`（同时可保留 `builder-composite-em-field` 默认态）、`02_optics_clean` 对齐 `builder-optics-ray`、`03_circuit_mna` 对齐 `builder-circuit-mna`、`04_fullscreen_3d` 对齐 `em-3d-magnetic-fields` 的 `finite-solenoid` 全屏预设，生成清晰并排拼板 `compare-flagship-4-same-condition.png` 并亲查记录真实差距。
   - 更新 `scripts/r19-gap-inventory.mjs`，使 `notRunBreakdown` 动态依据当前 `byDim` 生成（已清零的维度不再残留旧的“77/93 remaining”静态描述）。
4. **修复离线教室包脚本 Windows 清理句柄抖动与 J06 Web 跨帧采样健壮性（`R21-P2-02`）**
   - `scripts/build-offline-classroom-kit.mjs:237` 与 `scripts/verify-offline-classroom-kit.mjs:236` 的 `fs.rmSync` 补充 `{ recursive: true, force: true, maxRetries: 5, retryDelay: 200 }`，消除 Windows 本地服务器退出瞬间 `ENOTEMPTY`/`EPERM` 偶发失败。
   - `scripts/verify-v6-fix-r4.mjs` 对 J06 实时切力（`j06LiveEndUniformDisp`）当前在浏览器分别读顶栏 `t` 与公式卡 `x`（非原子快照），高并发负载下跨帧可达 0.1–0.25 s 触发 `tSwitch` 估计偏差；建议优先读取单帧原子快照或收窄切力采样窗口（保留原并发证据，不放宽物理容差）。

## B · `教学` 列最后 32 个模型零放水闭环（61→93/93）

针对 `r20-teaching.json` 余下全部 32 个 `NOT_RUN` 模型：
- **构建器（2）**：`builder-mechanics-lab`、`builder-custom-ode-lab`
- **力学与天体（9）**：`mech-kinematics-chase`、`mech-dynamic-equilibrium`、`mech-constrained-velocity`、`mech-projectile-coupling`、`mech-vertical-circular`、`mech-conical-turntable`、`mech-spring-separation`、`mech-collision-recoil`、`astro-orbital-mechanics`
- **电磁与电路（8）**：`em-electrostatic-field`、`em-capacitor-millikan`、`em-ac-field-oscilloscope`、`em-wireframe-rotation`、`em-eddy-vortex-field`、`em-ac-generator-rms`、`em-transformer-grid`、`em-3d-magnetic-fields`
- **波动、光学与热学（4）**：`wave-2d-ripple-fdtd`、`optics-wave-interference`、`thermo-piston-gas-laws`、`thermo-cycles-kinetic-md`
- **近代、STSE 与实验（9）**：`modern-photoelectric-compton`、`modern-rutherford-bohr`、`modern-nuclear-recoil-decay`、`stse-tokamak-magnetic-mirror`、`stse-em-devices-suite`、`stse-em-launch-regen-brake`、`stse-gravity-assist-rendezvous`、`exp-mechanics-error-lab`、`exp-electrical-error-lab`

要求（严格遵循 `AGENTS.md §3` 与 `ACCEPTANCE_AND_HANDOFF.md §7`，禁止无独立定量依据放水）：
- 为这 32 个模型逐一补齐符合 `packages/pedagogy-schema` Zod 契约的教研包 `content/teaching-packs/<model-id>.json`（每包至少 1 份 POE 任务单、1 条迷思概念、2 道含物理内核 `expectedMetrics` 独立定量验算的变式题，并与人教版/竞赛课标及真实预设 ID 精确对齐），使 `pnpm verify:packs` 从 48 包扩充至 **80 包**（或覆盖全部 32 缺口模型）且 100% 物理内核定量验算通过；
- 严禁用生产计算函数直接生成期望值冒充独立验算，所有 `expectedMetrics` 须有清晰解析公式或独立物理守恒依据（如能量/动量/周期/临界角/截断电压/能级跃迁/误差传递等）；
- 复跑 `scripts/verify-r20-teaching.mjs`（含 32 个新增模型的浏览器四栏 `模型详解` 核验与定量断言）与 `--negative-selftest`，推动严格矩阵 `教学` 列达 **93/93 PASS**（总 `PASS` 迈向 **558+**）。

## C · 本机真机硬件 GPU 60 fps 实测（`三维适用性` 6 格验证）

- 修复 `R21-P1-01` 后，在本机隔离临时浏览器配置下（零用户凭据/零 Chrome profile，严格遵守 `AGENTS.md §12`）尝试以真实硬件 GPU（`--gpu-mode=hardware --headed`，启用 D3D11/ANGLE 真实显卡，**绝不启用 SwiftShader**）执行 `scripts/verify-hardware-gpu-60fps.mjs`，完整采集空舞台基线 + 全部 6 个 3D 模型（3 s 预热 + 10 s × 3 轮）。
- 如实记录实际捕获到的 `UNMASKED_RENDERER_WEBGL`、`UNMASKED_VENDOR_WEBGL`、显示刷新率与 3 轮完整帧率/p95/>33.33ms/实时率原始数据：
  - 若 6 模型均在真实硬件 GPU 上稳定通过（`isSoftwareRenderer=false`, `hardwareGpuVerified=true`, 逐轮 `effectiveFps >= 60`, `p95Ms <= 20`, `pctOver33_33ms <= 1%`, 实时率误差 `<= 5%`），`v6-matrix-728.mjs` 的 `三维适用性` 6 格可凭此报告晋升 `PASS`；
  - 若受当前沙箱/环境限制仍仅落回软件渲染，必须如实标 `SOFTWARE_ONLY_NOT_HARDWARE` 并保持 `三维适用性` 6 格 `NOT_RUN`，不得强行过关；
  - 若真实硬件实测某模型掉帧未达 60 fps，如实标 `FAIL` 并记录瓶颈供定向优化，严禁降门槛。
- **`课堂展示` 93 格**在人工/多模态并排签收四旗舰金图之前，继续如实保持 `NOT_RUN`。

## D · 门禁、双基址同源与交接

- 保持 `apps/web/src/index.css` 冻结哈希 `26790f989ced6018e1541347b59ad3a13c541674` 不变；
- 末次相关源码编辑后，若改动 `apps/web`，须重建并独立保留 `artifacts/v6/<batch>/dist-root`（`/`）与 `dist-subpath`（`/PhysForge/`，并恢复 `apps/web/dist`）；若未改动 `simulations/` 与单文件导出器，可复用 R19 同源 93 份切片与非空 `module-graphs.jsonl` 并在本批复跑离线核验（若改动则受影响切片同源重导并刷新模块图）；
- 完整门禁：五包 `tsc --noEmit`、`git diff --check`、全仓 Vitest（新增 `scripts/r21-regressions.test.ts` 覆盖 GPU 帧计防节流、浏览器手柄实拖与新增教研包契约）、`v6-inventory`、`run-v6-audit-449`、`packs`（扩充后全量）、`scenes`、`vault`、双基址构建/PWA/E2E（`hs-1208`）/`fix-r4`、离线教室包、`all-models`、`preflight`、`verify-r19-3d-models`（6/6）、`verify-r20-formula-data`（93/93）、`verify-r20-interaction`（93/93 含浏览器实拖）、`verify-r20-teaching`（93/93）、`verify-hardware-gpu-60fps`、93/93 离线总检 + `verify-r18-new10` + `verify-r17-c02-c09` 正反例、全部 10+ 套 `--negative-selftest` + 5 项浏览器注入、`v6-matrix-728 --strict`、`r19-gap-inventory`；
- 更新 `docs/v6/PROGRESS.md` 与 `docs/WRITER_HANDOFF_LOG.md`。**S6 保持 HOLD，严禁自行封板、提交、推送、合并或部署。**
