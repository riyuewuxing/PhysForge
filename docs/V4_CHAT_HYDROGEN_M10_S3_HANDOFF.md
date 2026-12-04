# PF-V4-H-M10-S3-03 — M10 最后一组共享边界问题交付交接

## 1. 任务与分支归属
- **任务 ID**：`PF-V4-H-M10-S3-03`（对应 `docs/V4_HYDROGEN_M10_S3_FOLLOWUP.md`）
- **分支**：`cloud/v4-chat-hydrogen-m10-s3`
- **起点基线 SHA**：`1d30bfa22e8dad8ebbee0a786d1d765b862e7213`
- **产品源码 SHA**：`db728eebfaa17e75132fd2522c7df72916696020`
- **独占边界遵循情况**：
  - 仅修改/新增 M10 scoped 文件：`simulations/astro-orbital-mechanics/orbitGuide.ts`、`simulations/astro-orbital-mechanics/plugin.ts`、`simulations/astro-orbital-mechanics/rocheFraming.test.ts`、`apps/web/src/stage/presentationCamera.ts`、`apps/web/src/stage/presentationCamera.test.ts`、`apps/web/src/components/SimulationStage.tsx`、`apps/web/src/App.tsx`、`scripts/requalification-chat-hydrogen-m10-s3.mjs`、`.github/workflows/v4-chat-hydrogen-m10-s3.yml`、`HYDROGEN_RUN_STATE.json`、`docs/V4_CHAT_HYDROGEN_M10_S3_HANDOFF.md`。
  - 未修改 `apps/singlefile-exporter/`、`ThreeStage.tsx`、`RightControlPanel.tsx`、M03/M05/M06/M07、Luna 四模型、全局台账、`main` 或其他 Agent 分支。

---

## 2. 三项任务整改详情与根因结论

### 2.1 高偏心率闭合开普勒轨道全屏取景整改
- **问题根因**：
  1. `apps/web/src/stage/presentationCamera.ts` 中 `presentationDiagramBounds` 对 `astro-orbital-mechanics` 返回 `null`，导致闭合开普勒全屏演说沿用 `defaultView` 固定比例，`1280×720` 下 `v0Ratio=1.30`（`r_max=5.4516`）远日点距左边缘仅约 `6 px`，`v0=1.309` 越界裁切。
  2. 全屏演说态下（横屏覆盖式标题/公式/控制条）若仅用固定 `24px` 边距，仍会与右侧浮层公式卡、底部控制条及顶部标题/图例重叠；且原 `SimulationStage.tsx` 将 `periapsis-speed` 手柄标签置于箭头左侧（`labelOutsideLeft`），导致与 `plugin.ts` 在 `(b.x - 20*mark, b.y)` 绘制的速度标签 `v` 发生文字重叠（实测于 `v0=0.70`）。
- **实际修复**：
  1. 抽取纯数学、零重型依赖的 `simulations/astro-orbital-mechanics/orbitGuide.ts`（`orbitAnalyticalGuide` 与 `closedKeplerOrbitBounds`），由 `plugin.ts` 复用导出，确保 **不将 M10 拖入首屏主 chunk**（`/PhysForge/` 主入口 JS gzip `345,864 B < 350 KiB`）。
  2. `presentationCamera.ts` 的 `presentationDiagramBounds('astro-orbital-mechanics', p)` 接入 `closedKeplerOrbitBounds`，**严格依据 `orbitAnalyticalGuide.closed` 判定**（`e < 1 && v2/(1-e) <= 6`），对 `v0Ratio = 1.31 / 1.41 / √2 / 1.45` 等解析裁切/开放轨道及 `hohmann-transfer` / `binary-lagrange` 均返回 `null`，绝不误把裁切椭圆当完整闭合轨道。
  3. `SimulationStage.tsx` 新增 `m10ClosedPresentationAutomatic`，在全屏 2D 自动视角下实测 `fullscreen-title`、画布图例、`fullscreen-formula`（区分 `overlay` 与竖屏 `docked`）和 `fullscreen-controls` 真实 DOM 矩形，并将 `periapsis-speed` 手柄标签与中心天体 `M` 标签纳入 `fitAtomicCamera`；同时移除 `periapsis-speed` 的 `labelOutsideLeft`，将手柄标签放在右侧并与 `v`（左侧）完全分离；在 `onPointerUp`/`onPointerCancel` 中为 `m10KeplerStage` 补齐放手重适配。
  4. 开放轨道实时跟随（`m10OpenAutomatic`）、工作台（`finiteWorkbenchAutomatic`）、Hohmann、Binary、用户手动缩放拖拽、Story、回放、随动参考系与 3D 均保持原行为不变，物理积分器零修改。

### 2.2 演示时间、归一化时间与实际物理时间显示语义修正
- **核查对应关系**：
  - `SimulationStage.tsx` 中 `telemetry.t` 累计的是固定演示步长 `FIXED_DT = 1/240`，对应 `engine.ts` 的 `state.tSim`（演示秒）。
  - `state.tNorm`（公式中记为 `τ`）为无量纲归一化物理时间 $\tau = t_{\text{phys}} / T_0$，且 `dtNorm = dt * simSpeed`（当 `simSpeed ≠ 1` 时 `tNorm ≠ tSim`）。
  - `observables.tPhysicalS = scale.toSI(state.tNorm, 'time')` 为 `ScaleContext` 换算后的真实 SI 物理秒（近地轨道量级 `~10^3 s`，日地 AU 量级 `~10^6–10^7 s`）。
- **实际修复**：
  1. `apps/web/src/App.tsx` 顶栏不再对 M10 显示误导性的 `t = ... s`，改为显式区分三者：`演示时间 <tSim> s · τ = <tNorm> · 物理 <tPhysicalS>`（保留 `演示时间 <num> s` 前缀兼容现有布局检查）。
  2. `apps/web/src/components/SimulationStage.tsx` 将 M10 回放游标文本改为 `演示回放 <tSim> s`，将底部示波器表头与横轴标签改为 `示波器 · 演示`、`演示时间 (s)` 及 `演示时间（非物理秒或 τ）`。
  3. `simulations/astro-orbital-mechanics/plugin.ts` 的 `orbitRenderSnapshot` 暴露 `tPhysicalS`，并在 `formatFormulas`（2D 与 3D 全屏共用的 `fullscreen-formula` 卡片）中统一输出 `τ`（`tNorm`）与独立物理时间读数 `t_phys`（`tPhysicalS`），不改变任何数值积分。

### 2.3 单文件导出 `builder-mechanics-lab` 泄漏诊断与最小修复方案
- **复现结果（未打补丁基线 `db728ee` 之前 / 当前共享壳层）**：
  - 执行 `pnpm export:singlefile -- --model=astro-orbital-mechanics` 失败（exit 1）：
    `Error: Singlefile bundle .../astro-orbital-mechanics.html leaked unrelated simulation models: builder-mechanics-lab at main (apps/singlefile-exporter/export.mjs:205:11)`
  - 执行 `pnpm export:singlefile -- --model=em-bounded-magnetic-field` 同样失败（exit 1）：
    `Error: Singlefile bundle .../em-bounded-magnetic-field.html leaked unrelated simulation models: builder-mechanics-lab at main (apps/singlefile-exporter/export.mjs:205:11)`
- **确切根因与共享引用**：
  - 提交 `b40e60ee915ed25eeee1e99b7c7ab9977e02f5fe`（“Integrate independently verified core B4 standalone offline Han and exact WASM transport”）在所有单文件切片共用的壳层 `apps/singlefile-exporter/src/SingleFileApp.tsx:738` 新增了字体加载副作用：
    ```ts
    if (targetPlugin.meta.id !== 'builder-mechanics-lab' ||
        !document.getElementById('pf-b4-standalone-han-style') || !document.fonts) return;
    ```
  - 该处违背了同文件第 73–74 行明确约定的能力探测规范（`Capability detection avoids embedding an unrelated model ID into every isolated singlefile bundle`），将字面量 `'builder-mechanics-lab'` 编入了每一个模型的单文件 HTML 产物，从而触发 `apps/singlefile-exporter/export.mjs:203-207` 的无关模型 ID 泄漏门禁。
  - 文件第 84 行早已定义能力标志 `const mechanicsSlice = targetPlugin.paramSchema.some(f => f.key === 'scenario' && f.kind === 'select' && f.options.some(o => o.value === 'atwood-constrained'));`（并在第 477 行已使用）。
- **最小修复补丁建议（遵照边界未直接提交到共享 `apps/singlefile-exporter/`，交 Sol 审查集成）**：
```diff
--- a/apps/singlefile-exporter/src/SingleFileApp.tsx
+++ b/apps/singlefile-exporter/src/SingleFileApp.tsx
@@ -735,7 +735,7 @@ export const SingleFileApp: React.FC = () => {
   // The exported target is immutable. On real embedded-face readiness, repaint
   // the current snapshot once even when the regular animation loop is paused.
   useEffect(() => {
-    if (targetPlugin.meta.id !== 'builder-mechanics-lab' ||
+    if (!mechanicsSlice ||
         !document.getElementById('pf-b4-standalone-han-style') || !document.fonts) return;
     let cancelled = false;
     void document.fonts.load(`bold 13px ${JSON.stringify(B4_STANDALONE_HAN_FAMILY)}`, '引擎状态').then((faces) => {
```
- **补丁实测验证证据（临时验证后已还原 `SingleFileApp.tsx`）**：
  - 应用上述 1 行补丁后：`pnpm --filter @physforge/singlefile-exporter typecheck` 通过；`pnpm export:singlefile -- --model=astro-orbital-mechanics` 成功导出 `astro-orbital-mechanics.html (2119.5 KB)`；`pnpm export:singlefile -- --model=em-bounded-magnetic-field` 成功导出 `em-bounded-magnetic-field.html (2112.9 KB)`，均无 `builder-mechanics-lab` 泄漏。
  - **附带 Windows 环境发现**：在 Windows 工作树上测试 `pnpm export:singlefile -- --model=builder-mechanics-lab` 时，`embedB4StandaloneHan`（`apps/singlefile-exporter/b4-standalone-han.mjs:46`）在**通过**第 20 行 `html.includes('builder-mechanics-lab')` 校验后，因 Git 检出 `apps/singlefile-exporter/typography/b4-standalone-han.OFL.txt` 将 LF 转为 CRLF（92 行导致字节数 `4301 !== 4393`）而报错；建议后续在 `.gitattributes` 为该 `.OFL.txt` 固定 `eol=lf`（或在 Ubuntu CI 验证）。

---

## 3. 本地与云端验证证据（产品 SHA `db728ee`）

### 3.1 本地验证（最后一次代码编辑后）
- **工作区类型检查**：`pnpm -r --if-present typecheck`（全部 10 个有脚本子包通过；注：全局 `pnpm typecheck` 末尾的 `tsc -p scripts/tsconfig.json --noEmit` 因基线既有 `scripts/b4-compression.test.ts` 与 `scripts/b4-standalone-visible-operation.test.ts` 失败，与本轮改动无关）。
- **脚本语法检查**：`node --check scripts/requalification-chat-hydrogen-m10-s3.mjs` 通过。
- **Vitest 回归**：`pnpm exec vitest run simulations/astro-orbital-mechanics simulations/wave-c-interaction.test.ts apps/web/src/stage apps/web/src/presentation apps/web/src/store` — **29 个测试文件 / 258 用例全通过**（含 `rocheFraming.test.ts` 6 用例、`presentationCamera.test.ts` 48 用例、`engine.test.ts` 17 用例、`remainingFlagshipScenes.test.ts` 12 用例、`flagshipStoryDecks.test.ts` 7 用例、`liveFormulaSpecs.test.ts` 50 用例、`wave-c-interaction.test.ts` 2 用例等）。
- **生产构建（`/PhysForge/`）**：入口主 JS gzip `345,864 B`（`< 350 KiB` 红线）。
- **S3 浏览器实机与包围盒证明**：`node scripts/requalification-chat-hydrogen-m10-s3.mjs` 通过，实测：
  - `1280×720`、`1920×1080`、`3840×2160`（横屏 overlay 公式卡）及 `720×1280`（竖屏 docked 公式卡）下 `v0Ratio = 0.7 / 1.0 / 1.2 / 1.30` 共 16 组闭合椭圆屏幕包围盒全部安全居中（`1280×720` `v0=1.30` 左边距从 `6.12 px` 提升至 `66.87 px`，`720×1280` 左边距 `24.00 px`），与 `fullscreen-title`、`fullscreen-formula`、`fullscreen-controls` 及画布内 `M`/`v`/图例/`v₀/v_环=` 零重叠、零裁切；进出全屏前后物理状态严格一致。
  - `v0Ratio = 1.31` 实测 `guideClosed = false`、`presentationFit = null`、`openAutomatic = true`（不误判为闭合轨道）。
  - 全屏态 `v0=1.30` 下直接拖拽 `periapsis-speed` 手柄可将 `v0Ratio` 拖至 `1.20` 且保持 `tNorm = 0`。
  - 工作台顶栏、示波器表头与横轴、回放游标（`演示回放 0.600 s`）、全屏 2D/3D 公式卡（`τ` 与 `t_phys`）及 `solar-au` / `binary-lagrange` 预设时间口径完全一致且 `errors = []`、`outside = []`。
  - 已逐张人工多模态查验 `artifacts/chat-hydrogen-m10-s3/*.png` 共 9 张实机截图，确认渲染质量与文字净空。
- **既有 M10 回归验证**：`PHYSFORGE_M10_NO_VIDEO=1 node scripts/requalification-chat-hydrogen-m10.mjs kepler-ellipse-second-law` 通过（边界、交互、S1 测量工具 `r₁` 单位、4×2×2 全矩阵 16 图与 2D/3D 一致性）。

### 3.2 云端 GitHub Actions 验收（已核实）
- **Run**：[47333778544](https://github.com/riyuewuxing/PhysForge/actions/runs/47333778544)（`completed / success`，6/6 jobs 全通过；触发 SHA：`db728eebfaa17e75132fd2522c7df72916696020`）：
  - `build` (`145043823611`): `success`
  - `m10-s3-proof` (`145044391187`): `success`
  - `m10-regression (kepler-ellipse-second-law)` (`145044391173`): `success`
  - `m10-regression (hohmann-geo-transfer)` (`145044391350`): `success`
  - `m10-regression (solar-escape-velocity)` (`145044391325`): `success`
  - `m10-regression (binary-lagrange-roche)` (`145044391334`): `success`
- **云端产物 ID（7 项）**：
  - `hydrogen-m10-s3-dist`: `15841426115`（20,583,313 B）
  - `hydrogen-m10-s3-build-evidence`: `15841216262`（7,431 B）
  - `hydrogen-m10-s3-proof`: `15840971382`（4,434,405 B）
  - `hydrogen-m10-s3-kepler-ellipse-second-law`: `15841661113`（14,408,256 B）
  - `hydrogen-m10-s3-hohmann-geo-transfer`: `15841557541`（13,761,250 B）
  - `hydrogen-m10-s3-solar-escape-velocity`: `15840178143`（15,416,973 B）
  - `hydrogen-m10-s3-binary-lagrange-roche`: `15840776171`（15,342,626 B）

## 4. 口径边界与后续说明
- 浏览器分辨率矩为无头 Chromium CSS 视口仿真；**真实物理显示器/投影仪硬件实测 `NOT_RUN`**。
- 全局 L3 严格签收及单文件导出共享补丁集成由 Sol 负责；本线未合并 `main`、未发布、未触碰其他 Agent 分支或状态。
