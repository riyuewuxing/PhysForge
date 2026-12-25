# PhysForge V6 第二十四轮极轻量四旗舰视觉精修施工单

在 `local/v4-a07-final-acceptance` 实际施工树（`D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`）执行，先读 `AGENTS.md`、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。保留未提交工作树、`writer-r23-20261224-1912`、`gemini-r24-20261224-1955` 及更早全部证据，新建写手批次（如 `writer-r24-YYYYMMDD-HHMM`，严禁覆盖旧批）。总控像素终审清单见 [`control-delta.json`](../../artifacts/v6/gemini-r24-20261224-1955/control-delta.json)。

**接收 R23 全部自动化与真机 RTX 5070 硬件成果（Vitest `2910/2910`、RTX 5070 18/18 轮 `208.89–209.99 fps`、严格矩阵 `564 / 0 / 93 / 87` 7/8 列全绿，`三维适用性` 6/6 PASS、`课堂展示` 自动化 93/93 + 11/11 工具往返 PASS）。** 随后总控对 RTX 5070 四旗舰对比板完成逐像素终审：`02_optics_clean` 与 `03_circuit_mna` 达近 1:1 复刻级 PASS，`01_workbench_em` 干净达标 PASS，但 `04_fullscreen_3d` 同工况（`em-3d-magnetic-fields` / `finite-solenoid-3d`）暴露 4 处肉眼视觉瑕疵（`R24-VIS-01..04`）。经用户拍板走**方案 A（极轻量视觉精修单）**：本轮严格限定在 Web 视图与样式层定点修净 `04` 的 4 处瑕疵，并顺带微提 `01` 高屏右侧公式字号，随后用硬件 GPU 重拍四旗舰并排对比板供复核，干净后直入 S6。**仍未进入 S6，严禁自行封板、提交、推送、合并或部署。**

## 硬性边界（严禁越界）

1. **零物理内核 / 零单文件切片改动**：严禁修改 `packages/physics-core/`、`simulations/` 下任何物理求解器或插件文件、`apps/singlefile-exporter/` 及任何 `content/` 教研包；确保 R22/R23 同源 **93 件单文件切片与 `module-graphs.jsonl` 93/93 逐字节保持不变**（本轮无需重导 93 切片，核验 SHA-256 一致即可）。
2. **锁定资产绝对不动**：
   - `apps/web/src/index.css` 严禁修改，冻结哈希必须保持 **`26790f989ced6018e1541347b59ad3a13c541674`**；
   - `apps/web/src/stage/e10PoseClock.ts` 与 `e10PoseClock.test.ts` 保持原样不动；
   - `ThreeStage.tsx` 中 R23 已闭环的高刷 VSync 解锁、`!dirty` 零空转与慢帧 30 fps 降频保护不得回退。
3. **修改范围克制**：产品改动严格收敛于 `apps/web/src/v6-workbench-layout.css`、`apps/web/src/stage/ThreeStage.tsx`、`apps/web/src/stage/spatialMaterials.ts`、`apps/web/src/stage/e10SceneFocus.ts`（仅按需最小改动），不重构无关组件，不引入外部 CDN 或新增重型依赖（首屏 gzip 保持 `< 350 KiB`）。

## A · 定点修复 `04_fullscreen_3d` 四处肉眼瑕疵（`R24-VIS-01..04`）

对照金图 `docs/ui-benchmark/04_fullscreen_3d.png` 与同工况 `em-3d-magnetic-fields` / `finite-solenoid-3d` 全屏 3D 态（`1440×900` 及 `1280×720`）：

1. **`R24-VIS-01`（3D 相机取景过近、上下吃紧）**
   - **定位**：`apps/web/src/stage/ThreeStage.tsx:1534-1568`（`finite-solenoid` 全屏默认 `mode='body'` 的 `heroFrame` 拟合，当前 `padding: 94, minFill: .96` 仅紧贴铜圈本体，上下仅留极窄间隙，导致上方磁感线穿过顶部 `点击修改参数` 胶囊与左上图例，底部线圈与场线直抵底部 `2D 剖面` 控制栏）。
   - **要求**：适当增大 `heroFrame` 顶部/底部留白安全距并调松 `minFill`（例如降低至 `0.78–0.84` 区间或增大 `padding`），将默认 3/4 透视镜头温和拉远约 `15%–22%`，让螺线管铜圈与核心磁感线在舞台中部拥有接近金图与默认亥姆霍兹双线圈的呼吸留白；同时确保 `cameraMorphController.test.ts`（水平占比 `> 0.32`）与 `e10SolenoidBounds.fitOverlaps === 0` 全绿，且不破坏用户手动缩放/拖拽、`e10-frame-domain` / `e10-frame-body` 切换及 Story 分镜镜头。

2. **`R24-VIS-02`（左上图例条过宽压线且左贴边）**
   - **定位**：`apps/web/src/v6-workbench-layout.css:400-427`（叠加冻结 `index.css:613-627, 1706-1709`），当前 `e10-legend-stack` 被设为 `width: calc(100% - 344px)`（横跨约 75% 屏宽），直接压在铜圈上方与亮青场线上，最左 `v 速度` 紧贴左边缘。
   - **要求**：在 `v6-workbench-layout.css` 中使用高特异性规则（覆盖 `[data-e10-compact-hero="true"]` 与 `[data-e10-solenoid-presentation="true"]`）将 `e10-legend-stack` 收窄停靠于左上角克制区块（左留足安全边距如 `left: 16px`，`width: fit-content; max-width: min(440px, 34vw);`，按紧凑单列或精简两行排布，降低视觉侵略性并彻底让出中上方主舞台）；保留 `three-vector-legend`、`e10-focus-legend`、`e10-frame-domain`、`e10-frame-body` 全部教学信息与可点击热区，确保 `v 速度` 不贴边、不裁切且不遮挡顶栏按钮或螺线管主体。

3. **`R24-VIS-03`（`a洛` 标牌压住铜线圈下缘）**
   - **定位**：`apps/web/src/stage/ThreeStage.tsx:630, 861-863, 947-950` 与 `apps/web/src/stage/e10SceneFocus.ts`（`placeE10ScreenLabels`）。
   - **要求**：在不改变三维加速度矢量箭头真实物理方向的前提下，优化 `finite-solenoid` 初始/常规态下 `a洛`（及 `v`/`B`）标牌的偏移与屏幕避让策略（例如适度外推 `forceLabelAnchor` 或在 `placeE10ScreenLabels` 中避开铜线圈下缘投影区），使红色 `a洛` 标牌清晰落在暗背景空旷区、不叠压在铜丝绕组与青色底线上；保持 `spatialMaterials.test.ts` 与 `e10SceneFocus.test.ts` 全绿。

4. **`R24-VIS-04`（外围回流场线偏密 + 右上公式卡主层级偏小）**
   - **定位**：
     - 场线：`apps/web/src/stage/spatialMaterials.ts:46-52` 与 `apps/web/src/stage/ThreeStage.tsx:1070-1084`；
     - 公式卡：`apps/web/src/v6-workbench-layout.css:428-453`（vs 冻结 `index.css:1682-1683` 与 `useReferenceFormulaFit.ts`）。注意已查明根因：`v6-workbench-layout.css:442` 将 `.katex` 写死为 `26px`，在 `1440×900` 下反而压低了 `index.css:1682` 的 `calc(24 * var(--pf-ref-unit))`（约 `33.75px`）。
   - **要求**：
     - **场线层次**：保持全部 33 条真实采样场线不删减（守住 `spatialMaterials.test.ts` 的 `lines.length === 33` 与 `meridian > context` 契约），温和压低非主剖面 `role='context'` 外围回流场线的不透明度与线径（如 `context` core opacity 调低至约 `0.12–0.16`、halo 保持极淡或近乎隐去、线径微收），突出暖金属铜线圈、主剖面亮青场线与金色粒子螺旋轨迹的视觉层次。
     - **右上公式卡主视觉**：以覆盖 `[data-e10-solenoid-presentation="true"][data-e10-compact-hero="true"]` 的高特异性规则调整右上毛玻璃公式卡宽度（如 `min(340px, 25vw)`）与 `R = mv_\perp / |q|B`、`T = 2\pi m / |q|B` 主公式字号（采用 `clamp(28px, calc(24 * var(--pf-ref-unit)), 36px)` 或匹配金图大字号，同时确保不被 `useReferenceFormulaFit` 挤压回缩、不触发水平截断或越出视口）；`verify-r22-classroom-presentation` 黑板/投影双主题零裁切全绿。

## B · 顺带微调：`01_workbench_em` 高屏右侧公式可读性（非阻断轻量项）

- **定位**：`apps/web/src/v6-workbench-layout.css:188-191`（当前右侧 272px 面板公式统一 `font-size: 13px`）。
- **要求**：保留 `@media (min-width: 1000px) and (max-height: 760px)` 紧凑分支不变（严守 `1280×720` 舞台占比与零裁切），仅在宽裕高屏（如 `@media (min-width: 1200px) and (min-height: 780px)`）下将右侧面板主公式字号温和提升至约 `14px–14.5px`（核查 `01` 双杆/`02` 光学/`03` 电路无横向滚动截断、无面板溢出、画布可见面积与 272px 宽度红线不变）。

## C · 末次构建同源全门禁、RTX 5070 硬件重拍与交接（严守 `R22-P1-02`）

1. **新增轻量回归单测**：新增 `scripts/r24-regressions.test.ts`（或并入 `apps/web/src/stage/` 对应单测），静态/程序化验证：
   - `index.css` 冻结未改、93 件切片与 R23 同源一致；
   - `v6-workbench-layout.css` 不再对 `e10-legend-stack` 使用 `width: calc(100% - 344px)` 全宽横跨，且 `e10-local-helical-hero` 主公式字号不低于 `28px`/不反向缩小 `index.css` 基线；
   - `spatialMaterials.ts` 保持 `meridian` 显著高于 `context` 对比度且 `context` 明显收敛。
2. **末次代码定稿后，统一重建双基址终版（`dist-root` `/` + `dist-subpath` `/PhysForge/` + 恢复 `apps/web/dist`），并基于该唯一终版一次出清全门禁**：
   - `pnpm typecheck`、`git diff --check`、全仓 Vitest（`--maxWorkers=4`，核对 `r18..r24`、`e10PoseClock`、`spatialMaterials`、`cameraMorphController`、`e10SceneFocus` 全通过）；
   - `v6-inventory`、`run-v6-audit-449`、`packs`（80/211）、`scenes`（13）、`vault`（93/93）；
   - 核验 93 件切片与 R23/R22 逐字节一致（`carried-r22-identical`，SHA-256 93/93 一致，`module-graphs.jsonl` 93/93 非空零泄漏）；
   - 双基址 `verify-pwa` & `/PhysForge/` `e2e-subpath-and-export`（`hs-1208`）、离线教室包（含 Windows 默认清理无错）、`verify-v6-fix-r4`（20/120/5）、`all-models`（93/93）、`preflight`（38/44/48）、`verify-r19-3d-models`（6/6 软渲染）、`verify-r20-formula-data`（93/93·5/5 SVG）、`verify-r20-interaction`（93/93·19/19 真拖拽）、`verify-r20-teaching`（93/93·211 题）、`verify-r22-classroom-presentation`（93/93·11/11 工具往返）、93/93 离线总检 + `verify-r18-new10` + `verify-r17-c02-c09`（正反例）、全部 `--negative-selftest` + 5 项真浏览器注入全 `exit=1`；
   - **RTX 5070 独占无并发实测**：
     1. 复跑 `verify-hardware-gpu-60fps.mjs --batch=<writer-r24-batch> --dist=artifacts/v6/<writer-r24-batch>/dist-subpath --base-path=/PhysForge/ --gpu-mode=hardware --headed --warmup-ms=3000 --round-ms=10000`，确保仍保持 **6/6 × 3 轮 = 18/18 PASS（严格 `>= 60.0 fps`）**；
     2. 跑 `v6-matrix-728.mjs --batch=<writer-r24-batch> --strict`（保持 **`564 / 0 / 93 / 87`**，`FAIL=0`，`课堂展示` 93 格继续如实保持 `NOT_RUN`）；
     3. 用 RTX 5070 硬件 GPU 重拍两张四旗舰拼板（`compare-flagship-4-same-condition.png` 与 `compare-flagship-4.png`）并逐像素自检确认 `R24-VIS-01..04` 全部消除、`01/02/03` 无任何回退，写明清晰的文件路径供用户上传给总控做最终像素终审。
3. 同步更新 `docs/v6/PROGRESS.md` 与 `docs/WRITER_HANDOFF_LOG.md`。**S6 继续保持 HOLD，严禁自行封板、提交、推送、合并或部署。**
