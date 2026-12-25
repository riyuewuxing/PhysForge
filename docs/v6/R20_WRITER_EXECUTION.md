# PhysForge V6 第二十轮验收与下一批施工单

在 `local/v4-a07-final-acceptance` 实际施工树（`D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`）执行，先读 `AGENTS.md`、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。保留未提交工作树、`writer-r19-20261224-1152`、`gemini-r20-20261224-1342` 及更早全部证据，新建写手批次（禁止覆盖旧批）。继承[第十九轮](R19_WRITER_EXECUTION.md)有效约束。总控差异清单见 [`control-delta.json`](../../artifacts/v6/gemini-r20-20261224-1342/control-delta.json)。

**接收 R19 全部实质交付：93/93 真实非空 Rollup 模块图与 `thermo-cycles-kinetic-md` 跨模型依赖解耦、加固版 `verify-r18-new10-offline.mjs`（B4 65 步动量守恒 `3.67×10⁻⁸` + 10/10 负例）、3 处 P2 二维标签避让、3D 五模型软件渲染验收、双基址独立目录 PWA/E2E/`fix-r4` 与 `App.tsx` 副屏退全屏修复、离线教室一键包（`782` 文件零外网）以及 146/146 外部参考台账彻底清零（`candidate=0`）。** 本轮进入 S5→S6 前置矩阵总攻：修正总控揪出的 3D 第 6 模型矩阵漏计、收口 3 项既有 3D/白底视觉细节，并以零放水、先配负例的方式系统推进严格矩阵 `公式与数据`、`交互`、`教学` 三大核心列，同时备好真机硬件 GPU 60 fps 与四旗舰同工况对比采集器。仍未进入 S6，严禁自行封板、提交、推送、合并或部署。

## A · 修正 3D 第 6 模型漏计（P1）与 3 项既有 3D/白底视觉细节（P2）

1. **对齐真实 6 个 3D 模型口径（P1）**
   - 根因：`apps/web/src/stage/ThreeStage.tsx`（第 394–399 行）与 `e2e-subpath-and-export.mjs` 实际承载 **6 个** 3D 空间模型（含 `builder-composite-em-field`），但 `scripts/v6-matrix-728.mjs` 的 `THREE_D_MODELS` 遗漏 `builder-composite-em-field` 且保留失效旧名（`em-charged-particle-3d`、`stse-magnetron-mirror-tokamak`），导致该模型在 `三维适用性` 列长期误标 `N/A`。
   - 整改：更新 `scripts/v6-matrix-728.mjs` 与 `scripts/verify-r19-3d-models.mjs`，将 3D 集合严格对齐为全部 6 个规范模型（`em-induction-double-rod`、`astro-orbital-mechanics`、`em-3d-magnetic-fields`、`stse-tokamak-magnetic-mirror`、`stse-em-devices-suite`、`builder-composite-em-field`），清理失效旧 ID；在 `v6-matrix-728.mjs` 负例测试中确认 `THREE_D_MODELS` 漏计或软渲染冒充硬件仍被拦截。
   - 实测：跑通 6/6 模型无头 SwiftShader 3D 专项（懒加载/非空 WebGL/双主题/交互/2D 往返/10 轮切换无泄漏）+ 负例自检，矩阵 `三维适用性` 保持 **6 `NOT_RUN` / 87 `N/A`**（真机硬件 GPU 未测前不转 `PASS`）。
2. **收口 R19 登记的 3 项 3D/投影视觉观察（P2，严禁修改冻结 `index.css`）**
   - `astro-orbital-mechanics`：调整 `ThreeStage.tsx:1889` 左下角注定位（如对齐 `s01-torus-status`/`s02-spatial-readout` 避开左下浮动工具条），确保非演说态零重叠；
   - 5+1 个 3D 模型的投影白底模式：提升左下浮动工具条图标/`100%` 缩放标签在白底下的对比度（仅改组件内联/Tailwind 或独立样式文件，不动 `index.css`）；
   - 核查其余 5 个 3D 模型在投影白底下的画布背景与场线/标签可读性，统一合理的投影态可读方案并留存 6 模型双主题对比图。

## B · 严格矩阵三大核心列零放水自动化突破（先写负例，禁改判据凑绿格）

对照 `docs/v6/ACCEPTANCE_AND_HANDOFF.md §4 & §7` 与 `scripts/v6-matrix-728.mjs`，推进当前 361 个 `NOT_RUN` 中可自动化闭环的三列（均须按实际依赖分片或批跑并留存机器可读 JSON + 完整 `--negative-selftest`）：

1. **`公式与数据`（目标：93/93 闭环）**
   - 新增 `scripts/verify-r20-formula-data.mjs`（含 `--negative-selftest`，须覆盖缺公式 ID、NaN/Infinity、同快照数值漂移、示波器空采样、损坏 SVG 图元五类负例均 `exit 1`）。
   - 对全部 93 模型执行严格校验：
     - 核对插件声明的公式 ID 集在界面完整渲染、无裁切、无 `NaN`/`Infinity`；
     - 同快照下比对公式/读数与引擎 `computeObservables` 的数值及量纲精度一致；
     - 对适用动态模型核查示波器通道配置与运行后非空采样（复用或联动 R13 71 入口回放校验）；
     - 核查 `exportDiagramIR` 导出 SVG 非空、图元有效且与当前状态对齐（覆盖全部 93 模型无头+代表性浏览器下载）。
   - 将该报告接入 `scripts/v6-matrix-728.mjs`（仅在全部子项通过且无冲突时记 `PASS`，任一失败记 `FAIL`，缺项记 `NOT_RUN`）。
2. **`交互`（目标：93/93 闭环）**
   - 新增 `scripts/verify-r20-interaction.mjs`（含 `--negative-selftest`，须覆盖缺预设、滑块改后物理量冻结、手柄拖拽无响应、静态模型可推进、动作按钮无效五类负例均 `exit 1`）。
   - 对全部 93 模型执行真实浏览器交互审计（禁止空壳布尔值）：
     - 与 `all-models-report.json` 对齐 93 模型 / 457 预设全集无遗漏；
     - 每模型实调至少 1 个核心数值/枚举控件并验证物理观测量或状态同步变化、复位恢复初始声明值；
     - 对声明 `getControlHandles` 的模型核查画布手柄可达与拖拽后参数/位置响应（结合既有 207 教材手柄与非教材模型实测）；
     - 对声明 `actions` 的模型（如瞬时剪断）实测触发动作产生预期事件且幂等；
     - 验证播放/暂停/单步/复位状态机（动态模型推进后复位归零；静态模式锁定播放与单步且调参生效）。
   - 接入 `scripts/v6-matrix-728.mjs` 严格判定。
3. **`教学`（目标：16→59+ 或 93/93 推进）**
   - 优先覆盖已具备物理内核验算教研包的 **43 个**未覆盖模型（`content/teaching-packs/*.json` 共 48 份 / 147 题，目前 5 个已在 16 实验中，余 43 个待接入），并尽量扩展至其余 34 个模型的结构化课堂预设定量现象/教材核对。
   - 新增 `scripts/verify-r20-teaching.mjs`（含 `--negative-selftest`，拒绝缺失教研包/导读、错误预设参数、定量偏差超限），在浏览器与无头内核双端验证：对应预设加载、模型详解四栏/教研包（若有）可读无报错、教材对应核心物理现象与独立定量对照值吻合。
   - 接入 `scripts/v6-matrix-728.mjs`（严格区分已通过定量教学验算的模型与仍待补齐的模型，严禁无独立定量对照直接标 `PASS`）。

## C · 真机硬件 GPU 60 fps 采集器与四旗舰对比图包准备

- 新增 `scripts/verify-hardware-gpu-60fps.mjs`（按 `ACCEPTANCE_AND_HANDOFF.md §5` 实现：读取真实 WebGL `RENDERER`/`VENDOR` 与显示刷新率、预热 3 s 后连续 10 s × 3 轮采集有效绘制帧、rAF 计数、帧间隔 p50/p95/p99、`>33.33 ms` 占比、物理推进实时率与未结余量，以及空舞台基线），配 `--negative-selftest`：
  - 若检测到 `SwiftShader`/`llvmpipe`/`Software` 渲染后端，脚本必须明确标记 `hardwareGpuVerified: false`、`status: 'SOFTWARE_ONLY_NOT_HARDWARE'`，严禁输出硬件 `PASS`；
  - 若宿主机本轮能以非无头或硬件 ANGLE/D3D11/Vulkan 真实 GPU（如本机独立显卡）在不触发任何系统凭据弹窗的前提下实测，可额外落盘 `hardware-gpu-60fps.json` 真实数据；若环境仅限软件渲染，则如实保留 `NOT_RUN` 与可直接供用户/总控一键执行的命令。
- 同步生成 4 旗舰同工况对比图包 `artifacts/ui-audit/v6/<batch>/flagship-4/`（`01_workbench_em`、`02_optics_clean`、`03_circuit_mna`、`04_fullscreen_3d` 对应实图与四图拼板），供人工/多模态并排终审；**`课堂展示` 在缺少真实硬件 GPU 60 fps 与人工/多模态四旗舰终审前，矩阵继续如实标 `NOT_RUN`**。

## D · 门禁、双基址同源与交接

- 末次相关源码编辑后，保持 `apps/web/src/index.css` 冻结哈希 `26790f989ced6018e1541347b59ad3a13c541674` 不变；
- 若改动 `apps/web` 或 `simulations`，须重新构建并独立保留 `artifacts/v6/<batch>/dist-root`（`/`）与 `dist-subpath`（`/PhysForge/`，并恢复 `apps/web/dist`），双基址均跑通 gzip `< 350 KiB`、`verify-pwa`、`e2e-subpath-and-export`、`verify-v6-fix-r4` 及离线教室包；若改动模型或导出器，受影响切片须同源重导并产出 93/93 真实非空 `module-graphs.jsonl`（`leaks=0`、`minModules>0`）；
- 全量门禁：五包 `tsc --noEmit`、`git diff --check`、全仓 Vitest（含新增 R20 单测发现核对）、`v6-inventory`、`run-v6-audit-449`、`packs`/`scenes`/`vault`、`all-models`、`preflight`、93/93 离线总检及受影响分批、R11–R16 定向、C02/C09 正反例、全部新增与既有 `--negative-selftest` + 5 项浏览器注入、`v6-matrix-728 --strict`、`r19-gap-inventory`；
- 同步更新 `docs/v6/PROGRESS.md` 与 `docs/WRITER_HANDOFF_LOG.md`，列明入口、命令、退出码、改动清单、矩阵新增通过明细与剩余 `NOT_RUN`。**S6 保持 HOLD，严禁自行封板、提交、推送、合并或部署。**
