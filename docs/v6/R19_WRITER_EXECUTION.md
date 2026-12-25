# PhysForge V6 第十九轮验收与下一批施工单

在 `local/v4-a07-final-acceptance` 实际施工树（`D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`）执行，先读 `AGENTS.md`、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。保留未提交工作树、`writer-r18-20261223-2325`、`gemini-r19-20261224-0006` 及更早全部证据，新建写手批次（禁止覆盖旧批）。继承[第十八轮](R18_WRITER_EXECUTION.md)有效约束。总控差异清单与剩余 57 条外部参考索引见 [`control-delta.json`](../../artifacts/v6/gemini-r19-20261224-0006/control-delta.json)。

**接收 R18 新增最后 10 件正式离线切片（83→93 件、399→457 预设全部同源交付）、3 模型 10 个静态预设舞台面积修复（86.47%–90.84%）、C02/C09 落盘 SVG 正反例、/PhysForge/ PWA 验证与 22 条波动热学参考台账。** 本轮为 S4/S5 收官冲刺，聚焦补齐本轮总控揪出的两项 P1 工具/证据缺口、3 处轻微二维标签、3D 五模型专项验收、双基址独立留证 + 离线教室包实测，以及 57 条外部参考清零（146/146 闭环）。仍未进入 S6，严禁自行封板、提交、推送、合并或部署。

## A · 修复 R19 揪出的两项 P1 工具/证据缺口与 3 处轻微标签

1. **修复 `module-graphs.jsonl` 93/93 空图假绿（P1）**
   - 根因：`export-all-93.mjs` 以 `.replace('console.log(JSON.stringify({', ...)` 注入 `__pfLastExportMeta` 未命中 `apps/singlefile-exporter/export.mjs` 实际代码，导致全部 93 行输出 `moduleCount: 0, modules: [], dedicatedDeps: [], leaks: []`，模块级重依赖泄漏门禁实际空转。
   - 整改：改用 Vite/Rollup 正式 `generateBundle` 插件挂钩（或在 `export.mjs` 增加可控的 `--module-graph-out=<path>` 正式选项，避免脆弱字符串替换）采集全部 93 件切片的真实模块图；脚本强制断言 `moduleCount > 0`、`simDirs` 仅含目标模型目录、专用依赖严格限定 `builder-mechanics-lab`=`rapier2d` 与 `builder-custom-ode-lab`=`mathjs`、零 `three`/`@excalidraw`/`papaparse` 泄漏。
   - 回归：为模块图采集器与泄漏判定补单测（含空图拒绝、跨模型泄漏拒绝、非法重依赖拒绝负例），纳入 `scripts/r18-regressions.test.ts` 或新建 `scripts/r19-regressions.test.ts` 由 Vitest 发现并全绿。
2. **加固 `scripts/verify-r18-new10-offline.mjs` 两处弱断言（P1）**
   - `builder-mechanics-lab`（B4）：原脚本注释称推进 60 步（~1.0 s）检验动量守恒，实际仅循环 6 步（`simTime = 0.10 s`，远早于 `t ≈ 0.71 s` 碰撞时刻）且仅验无 `NaN`。须推进至碰撞完成后（撞右墙前，如 `t ≈ 1.0–1.1 s`），实测并断言碰撞前后系统动量守恒、等质量正碰速度交换及复位归零，同时核对 Atwood 解析约束触轮停驻与弹簧振子有限性。
   - 静态预设调参检查：原脚本仅断言 `body.innerText !== beforeBody`，滑块自身标签值变更即可误过。须改为断言具体物理观测量/公式/状态读数发生预期变化，并增加 `--negative-selftest`（冻结读数或未到碰撞时刻必退出 1 拦截）。
3. **清理 R18 登记的 3 处轻微二维标签轻触（P2）**
   - `gk-thermo-pv-cycle-work`：P-T 面板“过原点虚线=等容”与“等温线 T=60K”分离避让；
   - `modern-rutherford-bohr`：“α粒子初动能”胶囊避让“实线: RK45 轨迹”左端，“靶核电荷”避让“+Ze (点核符号)”；
   - `stse-gravity-assist-rendezvous`：“行星参数”胶囊避让“行星（符号）”；
   - 修后留存双主题对比截图，并同源重导受影响切片（若仅改这 3 个模型且 `export.mjs` 改动不影响输出字节，核对未改 90 件 SHA-256 保持一致；若改公共导出逻辑则全量 93 件同源重导，全部写入带真实非空模块图的 `slices.csv` 与 `module-graphs.jsonl`）。

## B · 3D 五模型专项验收（补齐矩阵 `三维适用性` 5 个 `NOT_RUN`）

针对矩阵中仅剩的 5 个 3D 模型：`em-induction-double-rod`、`astro-orbital-mechanics`、`em-3d-magnetic-fields`、`stse-tokamak-magnetic-mirror`、`stse-em-devices-suite`：

- 新增 `scripts/verify-r19-3d-models.mjs`（含 `--negative-selftest`），在真实无头浏览器（隔离配置，零外网）下逐模型实测：
  1. 2D↔3D 视图切换、Three.js 懒加载 chunk 仅在进入 3D 时加载、WebGL/Canvas 渲染非空且无 `pageerror` / `console.error`；
  2. 3D 场景交互（视角拖拽/缩放/复位、参数调整后 3D 与公式读数同步）与切回 2D 展平后的状态一致；
  3. 10 轮连续切换（含进入/退出全屏演说与切换至其他模型）后验证无 WebGL context 泄漏、无残留 `requestAnimationFrame` 重复推进；
  4. 留存 5 模型双主题（及 `em-3d-magnetic-fields` / `stse-tokamak-magnetic-mirror` 全屏）原图，并记录真实渲染后端（headless/SwiftShader），严禁把软件渲染冒充真实硬件 60 fps。
- 如 `v6-matrix-728.mjs` 接入 3D 报告，须明确区分软件渲染与真机 GPU 边界（按规程 §7，若缺少真机 GPU 证据则不得伪造硬件签收，须如实标明自动化 3D 功能通过与硬件 GPU `NOT_RUN`）。

## C · 双基址独立留证、离线教室包实测与 57 条外部参考清零

1. **双基址独立目录构建与复验**
   - 将根路径 `/` 与 `/PhysForge/` 分别保留至独立输出目录（例如 `artifacts/v6/<batch>/dist-root` 与 `artifacts/v6/<batch>/dist-subpath`，同时保持 `apps/web/dist` 为 `/PhysForge/`），避免后一次构建覆盖前一次导致总控无法独立复验根路径产物。
   - 两条路径均须跑通入口 gzip `< 350 KiB`、`verify-pwa.mjs`（冷启/深链/SW 注册/断网刷新/SW 升级/零跨基址泄漏）、`verify-v6-fix-r4.mjs`（20/120/5）与 `e2e-subpath-and-export.mjs`（分别以 `/` 与 `/PhysForge/` 跑通并记录产物路径与退出码）。
2. **离线教室一键包（`verify-offline-classroom-kit.mjs`）真断网验收**
   - 在隔离输出目录执行 `node scripts/verify-offline-classroom-kit.mjs`（空浏览器配置、阻断一切外网、仅放行本地套件服务），确认一键启动、选模型、运行/调参、演说与导出全部通过，落盘机器可读 JSON 报告与体积清单；严禁自动同步外站第三方镜像。
3. **146 条外部参考台账 100% 清零（剩余 57→0）**
   - 按 [`control-delta.json`](../../artifacts/v6/gemini-r19-20261224-0006/control-delta.json) 中的 `remaining57Refs` 清单（28 MyPhysicsLab + 11 PhET + 11 Ray Optics + 7 Falstad），逐条核查对应原生模型/预设、重合范围、缺口、上游链接与许可证（严禁复制任何外部源码，尤其 Falstad GPL-2.0），更新 `scripts/v6-generate-external-disposition.mjs` 并重生成 `docs/v6/EXTERNAL_146_DISPOSITION.{json,md}`，使 146/146 全部完成去向定案（`candidate=0`）。

## D · 矩阵剩余维度推进与交付门禁

- 在不降阈值前提下，盘点并推进矩阵剩余 `NOT_RUN` 维度（`教学` 77、`交互` 93、`公式与数据` 93、`课堂展示` 93），优先将已有强证据（48 份教研包 147 题定量验算、全仓 `paramRoundTrip`、全量 `all-models` 公式与逐预设覆盖、R13 示波器回放等）对齐 `ACCEPTANCE_AND_HANDOFF.md §7` 缺口清单，列出哪些可由自动化闭环、哪些仍需人工/真机补测；禁止放宽判据凑绿格。
- 末次相关源码编辑后，依 `AGENTS.md §8` 执行完整门禁：五包 `tsc --noEmit`、`git diff --check`、全仓 Vitest（核对新增测试文件发现与断言数）、`v6-inventory`、`run-v6-audit-449`、`packs`/`scenes`/`vault`、双基址构建+PWA+`fix-r4`+`e2e-subpath`、离线教室包、`all-models`、`preflight`、93/93 离线总检及受影响分批、`verify-r18-new10`（加固后正反例）、`verify-r19-3d-models`（正反例）、`verify-r17-c02-c09`（正反例）、全部既有负例与 5 项注入、`v6-matrix-728 --strict`。
- 同步更新 `docs/v6/PROGRESS.md` 与 `docs/WRITER_HANDOFF_LOG.md`，完整列出新批入口、命令、退出码、改动清单、产物哈希与剩余 `NOT_RUN`（四旗舰金图人工/多模态像素并排终审、真实硬件 GPU 60 fps 10 s×3 轮采样等如实标 `NOT_RUN`）。保持 `apps/web/src/index.css` 冻结哈希 `26790f989ced6018e1541347b59ad3a13c541674`。**S6 保持 HOLD，严禁自行封板、提交、推送、合并或部署。**
