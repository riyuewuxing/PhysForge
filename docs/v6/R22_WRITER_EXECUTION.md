# PhysForge V6 第二十二轮验收与 S6 前置终极冲刺施工单

在 `local/v4-a07-final-acceptance` 实际施工树（`D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`）执行，先读 `AGENTS.md`、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。保留未提交工作树、`writer-r21-20261224-1537`、`gemini-r22-20261224-1652` 及更早全部证据，新建写手批次（禁止覆盖旧批）。继承[第二十一轮](R21_WRITER_EXECUTION.md)有效约束。总控差异清单见 [`control-delta.json`](../../artifacts/v6/gemini-r22-20261224-1652/control-delta.json)。

**接收 R21 全部实质交付：新增 32 份独立物理推导教研包（48→80 份、147→211 题，`maxTol ≤ 0.001`）推动严格矩阵 `教学` 达 93/93 PASS（严格矩阵由 `526/0/131/87` 跃迁至 `558/0/99/87`、`FAIL=0`，六大列已全绿）；打通 5 V5 SVG + 14 核心 Canvas 真实浏览器指针拖拽（19/19 PASS）；`ThreeStage.tsx` 推广 `E10PoseClock` 修复 5 个 3D 模型高刷屏 52.5→60.0 fps 真实丢帧并在本机 RTX 5070 完成无弹窗真机采集；四旗舰同工况拼板、动态缺口盘点、Windows 清理重试与原子 `readJ06Snap` 全部落地。** 本轮为进入 S6 冻结终验前的最后一道系统级冲刺：落定 RTX 5070 60 fps 硬件计量裁决并拿下 `三维适用性` **6/6 PASS**，补齐 `课堂展示` 93 模型自动化演说/投影/工具审计与 01/04 旗舰视觉精修（同时在硬件 GPU 下重拍同工况四旗舰拼板供用户终审），并在**末次源码编辑与双基址终版构建后**一次出清全部同源门禁。仍未进入 S6，严禁自行封板、提交、推送、合并或部署。

## A · RTX 5070 硬件 GPU 60 fps 正式裁决与 `三维适用性` 6/6 闭环（`R22-P1-01`）

**总控正式工程裁决**（保留 `e10PoseClock.test.ts` 对 `E10PoseClock` 60.000 Hz 节拍上限的锁定，不破坏既有单测契约，同时严禁放水）：

1. **修复 `scripts/verify-hardware-gpu-60fps.mjs` 两处计量失真**
   - **WebGL 提交帧间隔替代 rAF 间隔**：当前 `sampleFrames` 对 `210 Hz` rAF 回调间隔算 `p50/p95/p99` 与 `>33.33 ms`（报出失真的 `4.9 ms`），无法反映真实 `60 Hz` WebGL 呈像抖动或掉帧。必须按每次 WebGL 真正提交新帧（`cur.glCount > prevGlCount`）的时间戳序列计算 `glP50Ms / glP95Ms / glP99Ms / glMaxStallMs / glPctOver33_33ms`（同时保留 `rafFps / rafP95Ms` 作对照），门槛 `glP95Ms <= 20 ms`、`glPctOver33_33ms <= 1%` 严格作用于 **WebGL 提交帧间隔**！
   - **对齐首末 WebGL 提交帧边界（消除栅栏相位误差）**：10 s 采样须以首帧提交时刻 `firstGlTs` 为起点、满 `>= 10000 ms` 后的末帧提交时刻 `lastGlTs` 为终点，按 `presentedFrames = lastGlCount - firstGlCount` 与 `spanSec = (lastGlTs - firstGlTs) / 1000` 计算 `effectiveFps`。对受 `E10PoseClock`（60.000 Hz）锁相的硬件呈像允许 `<= 0.05 fps` 的半个 VSync 边沿量化抖动（即 `effectiveFps >= 59.95` 且 `glPctOver33_33ms <= 1%`、`glP95Ms <= 20 ms`、`|realtimeRate - 1| <= 0.05`），但严格拦截任何真实掉帧（如 `< 59.95 fps` 或首轮掉 3 帧的 `59.68 fps`）。注：R21 `em-induction-double-rod` 首轮 `600 / 10.0106 s = 59.94 fps` 即属非对齐窗口栅栏效应示例，改用首末 GL 帧对齐后可如实消除伪失败。
   - 同步升级 `--negative-selftest` 与 `r22-regressions.test.ts`：新增负例拦截“用 210 Hz rAF 间隔掩盖 60 Hz WebGL 卡顿（`rafP95=4.9 ms` 但 `glP95=28 ms` 必失败）”及“`59.68 fps` 真实掉帧必失败”，并验证 `600 帧 / 10.004 s` 对齐窗口边界不假红。
2. **消除 `em-3d-magnetic-fields` 首轮预热掉帧并完成本机 RTX 5070 6/6 全绿实测**
   - R21 报告显示 `em-3d-magnetic-fields` 仅第 1 轮出现 1 次 `33.3 ms` 抖动（`597 帧 / 59.68 fps`，第 2、3 轮均 `60.07 / 59.99 fps`），核查并确保 3 s 预热阶段充分完成首次着色器编译/帧缓冲稳定（不修改物理内核或降画质）。
   - 在本机独立临时 Chrome 配置下（零用户凭据、零弹窗，遵守 `AGENTS.md §12`）对**最终构建产物**执行 `verify-hardware-gpu-60fps.mjs --gpu-mode=hardware --headed`，实测空舞台基线 + 全部 6 个 3D 模型（3 s 预热 + 10 s × 3 轮），拿下 `isSoftwareRenderer=false, hardwareGpuVerified=true, status='PASS'`，推动严格矩阵 `三维适用性` 由 6 `NOT_RUN` 正式晋升 **6/6 PASS**（总 `PASS` 迈向 **564+**）。

## B · `课堂展示` 93 模型自动化审计与 01/04 四旗舰视觉精修（`R22-P2-01`）

1. **补齐 93 模型课堂演说/投影/工具自动化审计（为 `课堂展示` 铺平自动化底座）**
   - 新增 `scripts/verify-r22-classroom-presentation.mjs`（含 `--negative-selftest`，须覆盖演说未隐藏顶栏/右栏、投影白底未切换、公式浮层裁切、工具菜单失效、退出演说状态泄漏五类负例均 `exit 1`）。
   - 对全部 93 模型在最终 `/PhysForge/` 构建下逐一实测：
     - 进入全屏演说模式 → 核验舞台可见区扩展、无 `pageerror`/`console.error`、无溢出裁切、黑板/投影主题切换正常 → 退出演说恢复原工作台状态；
     - 代表性工具入口（标尺/量角器、白板叠画开关、导出菜单）可达且退出无残留；
     - 产出机器可读报告 `artifacts/v6/<batch>/r22-classroom-presentation.json` 与代表性演说截图。
   - **注意矩阵红线**：按 `ACCEPTANCE_AND_HANDOFF.md §7`，`课堂展示` 除自动化演说/投影/工具与真机 GPU 60 fps 外，仍需**人工/多模态并排签收四旗舰金图**；因此 `v6-matrix-728.mjs` 可接入 `r22-classroom-presentation.json` 并在 evidence 中记录自动化 93/93 状态，但在未经人工/用户最终签收四旗舰视觉前，**保持 `课堂展示` 93 格为 `NOT_RUN`**（严禁自行转绿替代人工审图）。
2. **针对 R21 亲查暴露的 01/04 四旗舰视觉差距做克制精修（不动冻结 `index.css`）**
   - `01_workbench_em`（`em-induction-double-rod`）：适度增强轨道金属高光、冷暖磁感线/安培力发光层次与舞台层次对比（保留物理坐标、零文字重叠与单文件预算）；
   - `04_fullscreen_3d`（`em-3d-magnetic-fields` `finite-solenoid-3d` 全屏 3D）：梳理左上图例与虚线密度减少视觉杂乱、适当优化全屏右侧公式卡可读字号/边距（零裁切、零遮挡）；
   - 升级 `scripts/build-flagship4-pack.mjs` 支持 `--gpu-mode=hardware --headed` 选项，在本机 RTX 5070 真实硬件渲染下重拍 `compare-flagship-4-same-condition.png`（同时保留默认板），对比软件渲染与硬件渲染的 Fresnel/辉光真实观感并如实记录剩余差距，供用户直接肉眼签收。

## C · 末次构建同源全量回归与交接（`R22-P1-02`）

- 严格遵守 `R22-P1-02` 同源纪律：**所有代码修改全部定稿并完成最终双基址构建（`dist-root` + `dist-subpath` + 同步恢复 `apps/web/dist`）之后，再统一跑通全部门禁**，确保本批 `writer-r22-*` 每一份报告都绑定同一最终构建 SHA（禁止再出现末次编辑后部分报告沿用旧构建哈希）。
- 若改动了 `simulations/em-induction-double-rod/plugin.ts`（01 视觉精修），须同源重导该切片并更新 `slices.csv` 与 `module-graphs.jsonl`（确保 93/93 全部非空、`minModules > 0`、`leaks = 0`、与源码同源）；未改动模型核验沿用哈希一致。
- 保持 `apps/web/src/index.css` 冻结哈希 `26790f989ced6018e1541347b59ad3a13c541674` 不变；
- 最终构建后完整门禁清单：五包 `tsc --noEmit`、`git diff --check`、全仓 Vitest（含新增 `scripts/r22-regressions.test.ts` 发现与断言数核对）、`v6-inventory`、`run-v6-audit-449`、`packs`（80/211）、`scenes`（13）、`vault`（93/93）、双基址 PWA + E2E（`hs-1208`）+ `fix-r4`（含原子 J06）、离线教室包（含默认清理验证无 `ENOTEMPTY`/`EPERM`）、`all-models`（93/93）、`preflight`（0 fail）、`verify-r19-3d-models`（6/6）、`verify-hardware-gpu-60fps`（RTX 5070 6/6 真机硬件 10 s×3 轮）、`verify-r20-formula-data`（93/93 + 5/5 SVG）、`verify-r20-interaction`（93/93 + 19/19 浏览器实拖）、`verify-r20-teaching`（93/93）、`verify-r22-classroom-presentation`（93/93）、93/93 离线总检 + `verify-r18-new10` + `verify-r17-c02-c09`（正反例）、`verify-r13` & `verify-r16` 定向、全部 11 套 `--negative-selftest` + 5 项浏览器注入、`v6-matrix-728 --strict`、`r19-gap-inventory`；
- 同步更新 `docs/v6/PROGRESS.md` 与 `docs/WRITER_HANDOFF_LOG.md`，明确列明 RTX 5070 硬件 6/6 实测表、四旗舰同工况对比板路径与剩余唯一待人工签收项（四旗舰肉眼终审）。**S6 保持 HOLD，严禁自行封板、提交、推送、合并或部署。**
