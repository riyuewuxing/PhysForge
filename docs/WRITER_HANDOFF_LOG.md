# PhysForge - 写手跨会话交接日志（Writer Handoff Log）

> **声明**：本文件仅作**写手角色（Writer）跨会话状态交接日志**，不替代项目权威规则（[AGENTS.md](../AGENTS.md)）或总控施工方案（[V6_UNIFIED_ARCHITECTURE_AND_NATIVE_PLAN.md](V6_UNIFIED_ARCHITECTURE_AND_NATIVE_PLAN.md)），也不得写入或修改 `docs/ARCHITECT_HANDOFF_LOG.md`。
> **滚动上限**：不超过 **250 行 / 15 KB / 5 条会话增量**；超限写入时保留顶部当前权威快照、最近 1–2 轮详细增量及所有未闭环事项，将更早增量压缩为 3–8 行历史归档摘要。

---

## 当前权威状态快照（2026-12-24T21:57+08:00 · 第二十四轮极轻量视觉精修交付 `writer-r24-20261224-2125`，S6 保持 HOLD / 禁止自行封板）

* **工作树 / 分支 / 基线**：`D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final` · `local/v4-a07-final-acceptance` · `HEAD=99786679d77bdef6cae97d82095d5c7fb8b367d7`（`git status --short` 287 项 / `-uall` 343 项，`git diff --check` exit 0，**未提交、未推送、未合并、未部署**）。
* **锁定资产与旧证据保护**：`apps/web/src/index.css` blob = `26790f989ced6018e1541347b59ad3a13c541674`（冻结未改）；`apps/web/src/stage/e10PoseClock.ts` 与 `e10PoseClock.test.ts` 原样未改；`packages/physics-core/`、`simulations/`、`apps/singlefile-exporter/`、`content/` 零改动；`writer-r23-20261224-1912`、`gemini-r24-20261224-1955` 及更早全部证据保留未覆盖；本轮新建 `writer-r24-20261224-2125`（含 5 个 `writer-r24-*-negative`）。
* **核心成果摘要（`R24-VIS-01..04` + `01` 高屏公式零溢出闭环，严格矩阵维持 `564/0/93/87`、`FAIL=0`，7/8 列全绿）**：
  * **定点视觉精修（仅改 `ThreeStage.tsx` / `spatialMaterials.ts` / `v6-workbench-layout.css` + 新增 `scripts/r24-regressions.test.ts` 4/4 PASS）**：`R24-VIS-01`（`heroFrame` 留白与 `minFill: 0.78`、`padding: 0.135*min(rw,rh)`，1440×900 实测 `body=425..891×271..613`, `fitOverlaps=0`）、`R24-VIS-02`（`e10-legend-stack` 收窄停靠左上角 `left: 16px, width: fit-content, max-width: min(440px, 34vw)`）、`R24-VIS-03`（`finite-solenoid` `forceLabelAnchor` 外推 `0.56`，`a洛` 落暗背景零压圈）、`R24-VIS-04`（保留全部 33 条场线与 `spatialMaterials.test.ts` 未改，`context` core/halo opacity `0.21/0.012` 且线径 `0.0026/0.007`；右上公式卡 `min(340px, 25vw)` + `clamp(28px, calc(24 * var(--pf-ref-unit)), 36px)`，1440×900 实测 `33.75 px` 零滚动条）及 `01/02/03` 高屏 `14px` 公式零溢出（`cw===sw, ch===sh`）。
  * **末次构建同源全门禁一次出清**：`/`（`index-YL-wOUwD.js`, `292,516 B gzip[9]`, `index.html=823F23D6...`）与 `/PhysForge/`（`index-4zyb9JsI.js`, `292,560 B gzip[9]`, `index.html=8CB817B4...`，`liveMatchesSubpath=true`，同源绑定全 `true`）。`pnpm typecheck`、`git diff --check`、Vitest **1016/1016·2914/2914**（`r18..r24`、`e10PoseClock=12`、`spatialMaterials=15`、`cameraMorphController=12`、`e10SceneFocus=6`、`visualStyle=9`）、`inventory`/`449`/`packs`（80/211）/`scenes`（13）/`vault`（93/93）、93 件切片（`carried-r22-identical`, SHA-256 93/93 一致, `module-graphs` 93/93 `min=70/max=85/leaks=0`）离线 **93/93** + `r18-new10` **10/10·58/58** + `c02/c09`（正 0/负 1）、双基址 PWA & E2E（0 错 0 外网）、离线教室包（`782 files, 36,824,526 B, blockedExternal=0`, 默认清理无错）、`fix-r4`（20/120/5）、`all-models`（93/93）、`preflight`（38/44/48）、3D 软渲染 **6/6**、`r13`/`r16`、`formula-data`（93/93·5/5 SVG）、`interaction`（93/93·145 手柄·19/19 实拖）、`teaching`（93/93·211 题）、`classroom-presentation`（93/93·11/11 工具往返）、11 套负例自检 + 5 项真浏览器注入全 `exit=1`、**RTX 5070 独占 6/6 × 3 轮 = 18/18 PASS（`207.79–209.99 fps`, `glP50=4.8 ms`, `glP95=4.9 ms`, `0% > 33.33 ms`, `rr=1.0000–1.0029`）** 与 `matrix-93x8 --strict`（**`564/0/93/87`**）全通过。
  * **硬件 GPU 四旗舰拼板**：同工况 `artifacts/ui-audit/v6/writer-r24-20261224-2125/flagship-4/compare-flagship-4-same-condition.png`（`1,994,926 B`, `sha256=7B2C2A17...`）与默认 `compare-flagship-4.png`（`1,929,950 B`, `sha256=03DDBF2A...`），已亲自逐张打开确认 `R24-VIS-01..04` 全部消除且 `01/02/03` 无回退。
* **剩余唯一 `NOT_RUN`（93 格）**：`课堂展示` 93 格（待用户上传新版 RTX 5070 四旗舰拼板交总控终审签收）。**S6 保持 HOLD，严禁自行封板、提交、推送、合并或部署**。

---

## 会话增量记录

### 2026-12-24 · 第二十四轮极轻量视觉精修：`R24-VIS-01..04` 与 `01` 高屏公式零溢出（writer-r24-20261224-2125 · S6 HOLD）
* **墙钟**：`T0=2026-12-24T21:23:34+08:00` → `T1=2026-12-24T21:57:26+08:00`（约 33.9 分钟实测，写文档前采样）。
* **核心改动与实证**：仅改 `ThreeStage.tsx`、`spatialMaterials.ts`、`v6-workbench-layout.css` 并新增 `scripts/r24-regressions.test.ts`（4/4 PASS）；冻结 `index.css`、`e10PoseClock.ts`/`.test.ts`、`simulations/`、`packages/physics-core/` 与 93 件切片全部零改动。`R24-VIS-01..04` 全部消除、`01/02/03` 高屏 14 px 公式零溢出零滚动条；RTX 5070 独占 **6/6 × 3 轮 = 18/18 PASS（207.79–209.99 fps, `glP95=4.9 ms`, `0%>33.33ms`）**；双基址终版构建（`index-YL-wOUwD.js` / `index-4zyb9JsI.js`）绑定全门禁一次出清，Vitest **2914/2914**、11+5 负例全拦停、严格矩阵 **`564/0/93/87`**（`课堂展示` 93 格待总控像素终审）。详见 [docs/v6/PROGRESS.md](v6/PROGRESS.md)。

### 2026-12-24 · 第二十三轮收官：`ThreeStage` 解锁高刷呈像、严格 `>= 60.0 fps` 与 RTX 5070 18/18 全绿（writer-r23-20261224-1912 · S6 HOLD）
* **墙钟**：`T0=2026-12-24T19:12:32+08:00` → `T1=2026-12-24T19:51:49+08:00`（约 39.3 分钟实测，写文档前采样；含 1 次宿主重启续跑）。
* **核心改动与实证**：P1-01（`ThreeStage.tsx` 解锁健康高刷屏原生 VSync、保持 `e10PoseClock.ts`/`.test.ts` 与 `index.css` 原样未改、`!dirty` 零空转与 30 fps 降频；`verify-hardware-gpu-60fps.mjs` 恢复严格 `>= 60.0 fps` 移除 `59.95` 特例，19/19 负例 exit 1；收紧 `r22-regressions.test.ts` + 新增 `r23-regressions.test.ts` 4/4）。RTX 5070 独占 **6/6 × 3 轮 = 18/18 PASS（207.09–209.99 fps, `glP95=4.9 ms`, `0%>33.33ms`）**；重拍硬件四旗舰拼板 `2,111,591 B` 并亲查零遮挡。末次双基址构建（`index-DVdsbY1N.js` / `index-D8KxEQnI.js`）绑定全门禁一次出清，Vitest **2910/2910**、严格矩阵 **`564/0/93/87`**（**7/8 列全绿**，`三维适用性` **6/6 PASS**，仅余 `课堂展示` 93 格待人工肉眼终审）。详见 [docs/v6/PROGRESS.md](v6/PROGRESS.md)。

### 2026-12-24 · 第二十二轮 A/B/C 执行与末次构建同源全门禁交付（writer-r22-20261224-1724 · S6 HOLD）
* **墙钟**：`T0=2026-12-24T17:24:02+08:00` → `T1=2026-12-24T18:25:05+08:00`（约 61.1 分钟实测，写文档前采样；含 1 次宿主服务重启）。
* **核心改动与实证**：P1-01（`verify-hardware-gpu-60fps` 改为 WebGL 提交帧间隔 + 首末帧对齐窗口 + `>=59.95 fps` + 一次性 D3D11 预热，16 负例 exit 1；RTX 5070 终版 **5/6 模型 3/3 PASS、17/18 轮 60.00 fps**，仅首模首轮 `59.3 fps` 如实保持 `FAIL` 待裁决）；P2-01（新增 `verify-r22-classroom-presentation` **93/93 · 11/11 工具往返**、8 负例 exit 1，矩阵 `课堂展示` 严格保持 `NOT_RUN`；01 `visualStyle.ts` 重导 + E10 `spatialMaterials.ts` + `v6-workbench-layout.css` 修复 04 图例单行与 26 px 公式，亲查 RTX 5070 四旗舰拼板 `2,111,737 B` 零遮挡）；P1-02（末次编辑后统一双基址终版构建 `index-CpkSkLt1.js` / `index-D3zohGW3.js` 并一次出清全门禁，`r22-regressions.test.ts` 4/4、Vitest **2906/2906**、矩阵 **`558/0/99/87`**）。详见 [docs/v6/PROGRESS.md](v6/PROGRESS.md)。

### 2026-12-24 · 第二十一轮 A/B/C 执行与全矩阵突破（writer-r21-20261224-1537 · S6 HOLD）
* **墙钟**：`T0=2026-12-24T15:27:45+08:00` → `T1=2026-12-24T16:40:08+08:00`（约 72.4 分钟实测，写文档前采样）。
* **核心改动与实证**：P1-01（`ThreeStage.tsx` 非节流 `pfGlFrameCount`/`pfSimTimeRaw` + 推广 `E10PoseClock` 修复 5 模型高刷 52.5→60.0 fps；`verify-hardware-gpu-60fps` 12 负例 + 完整 Chrome 无弹窗实测 RTX 5070 全 18 轮 `p95=4.9 ms, 0%>33.33ms, 59.68–60.08 fps`，严守 `>= 60` 诚实报 `FAIL` 待裁决）；P1-02（`DeclarativeSimCanvas` SVG 手柄 + `SimulationStage` `data-pf-handles`；`verify-r20-interaction` 93/93·**19/19 浏览器拖拽**）；Track B（+32 独立物理教研包 **80 份/211 题**，`verify-r20-teaching` **93/93 PASS**）；P2（四旗舰同工况拼板 2,042,153 B 亲查、动态缺口盘点、Windows 清理重试、J06 原子快照、`r21-regressions.test.ts` 6/6）。双基址终版构建、5 项真浏览器注入 exit 1、`matrix-93x8` **`558/0/99/87`**（较 R20 **+32 PASS**）。详见 [docs/v6/PROGRESS.md](v6/PROGRESS.md)。

### 2026-12-24 · 第二十轮 A/B/C/D 执行与矩阵核心列闭环（writer-r20-20261224-1356 · S6 HOLD）
* **墙钟**：`T0=2026-12-24T13:56:16+08:00` → `T1=2026-12-24T14:50:17+08:00`（约 54.0 分钟实测，写文档前采样）。
* **核心改动与实证**：A（`THREE_D_MODELS` 对齐 6 模型补入 `builder-composite-em-field`、清旧 ID；修复 `astro-orbital-mechanics` 左下角注避让与投影 `stage-tool-dock` 高对比度；`verify-r19-3d-models` 6/6 软件渲染 PASS）；B（新增 `verify-r20-formula-data` **93/93** + 5/5 SVG 真实下载、`verify-r20-interaction` **93/93** + 145 手柄、`verify-r20-teaching` **61/93** + 147 教研包题 + C02/C09 F 表 + 四栏导读，均配负例 exit 1 接入 `v6-matrix-728.mjs`）；C（新增 `verify-hardware-gpu-60fps` 防作弊诚实标 `SOFTWARE_ONLY_NOT_HARDWARE` 与 `build-flagship4-pack` 产出并亲查 `compare-flagship-4.png`）；D（`r20-regressions.test.ts` 7/7、Vitest **2896/2896**、双基址构建/PWA/E2E/`fix-r4`/离线教室包/离线 **93/93**/R18 强化 **10/10·58/58**/10 套负例自检全符合预期）。严格矩阵 **`526/0/131/87`**（较 R19 **+231 PASS**）。详见 [docs/v6/PROGRESS.md](v6/PROGRESS.md)。

## 历史归档摘要（Archive Digest · 2026-11-22—2026-12-24）
* **R19（2026-12-24，`writer-r19-20261224-1152`）**：`export.mjs` 正式 `generateBundle`+`--module-graph-out` 产出 93/93 非空模块图并修复 `thermo-cycles-kinetic-md` 跨模型导入；加固 `verify-r18-new10-offline` 与 10/10 负例；3D 五模型软渲染 PASS、双基址独立留证与离线教室包 `782 files/0 blockedExternal`；146/146 台账 `33/80/33/0`；Vitest 2889/2889，矩阵 `295/0/361/88`。
* **R18（2026-12-23，`writer-r18-20261223-2325`）**：保留 CRLF 与 R17 快照守卫，新增 `r18-regressions.test.ts` 与 `verify-r18-new10-offline`（10/10·58/58）；3 模型 10 静态预设面积升至 86.47%–90.84%；93/93 同源重导、双基址 PWA 与 C02/C09 SVG 下载正反例；22 条波动热学台账 `33/56/57`；Vitest 2881/2881，矩阵 `295/0/361/88`。
* **R17（2026-12-23，`writer-r17-20261223-1311`）**：三段场 `EVENT_TIME_TOL=1e-13` 与正交场 `K_char` 归一化；`LiveFormulaCard` 全模式钳制+5 处可读性；新增 11 件 EM 切片（83/93 离线 PASS）；16 条 EM 台账 `33/42/71`；C02/C09 对照 PASS；Vitest 2875/2875，矩阵 `285/0/371/88`。
* **R16（2026-12-23，`writer-r16-20261223-1208`）**：三段场有限极板回穿/冲量二碰停驻、拖拽冻结 `scopeHiddenStatic`、核能双口径、切片 62→72、16 条力学 `nextRefs` 台账 `33/30/83`，Vitest 2873/2873。
* **R15（2026-12-23，`writer-r15-20261223-0019`）**：三段场 Rodrigues 旋转+`restore-bmin`、12 模型滑块对齐+`paramRoundTrip.test.ts`、冲量动量精确积分 `dy/dt=vM`、切片 52→62、`verify-r15-targeted` 与 `new8`（8/8·32/32）PASS。
* **R14（2026-12-22，`writer-r14-20261222-2337`）**：开普勒自定义圆轨道与 `t*`、共用 `paramControl.ts`、5 静态模型 `classroomStatic`、切片 42→52（`10/10·40/40 PASS`）、16 条 EM 参考台账。
* **R13（2026-12-22，`writer-r13-final-20261222-2302`）**：修复 42/71 示波器绘图区塌缩与回放单位遮挡，切片 31→42（必修一二 11 模型 45 预设 PASS），核查 7 条 `astroRefs`。
* **R12（2026-12-22，`writer-r12-final-20261222-2209`）**：三体物理时间 `t*`+防重叠、力合成零向量方向无定义、混联电路静态收起示波器、切片 24→31，Vitest 2858/2858。
* **R11（2026-12-22，`writer-r11-final-20261222-2034`）**：三体自适应局部误差 Velocity-Verlet、五静态+O01 数值态 ≥85%、力合成静态锁钟、离线覆盖 20 实验 18/18（24 切片）。
* **R6–R10 / R5 / V1—V3.0 与未闭环约束**：`v3.0.0` 合入 `main`；BYOK 正式保险库与四旗舰金图同工况人工肉眼终审（余 `课堂展示` 93 格）仍未闭环；冻结 `apps/web/src/index.css`（`26790f989ced6018e1541347b59ad3a13c541674`）及 `e10PoseClock.ts`/`.test.ts`；未授权不提交/推送/合并/部署/触发用户凭据弹窗。
