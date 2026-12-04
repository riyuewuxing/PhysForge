# PF-V4-H-M10-02 — Hydrogen M10 残余整改与严格验证交接

## 1. 任务与分支归属
- **任务 ID**：`PF-V4-H-M10-02`（对应 `docs/V4_HYDROGEN_M10_FOLLOWUP.md`）
- **分支**：`cloud/v4-chat-hydrogen-m10`（从 `3643ef0` 起步，产品基线 `905f3a87cdced67542d0843f0e83a4301f2043a8`）
- **独占修改文件**：
  - `simulations/astro-orbital-mechanics/engine.ts`
  - `simulations/astro-orbital-mechanics/plugin.ts`
  - `simulations/astro-orbital-mechanics/engine.test.ts`
  - `simulations/astro-orbital-mechanics/rocheFraming.test.ts`
  - `simulations/astro-orbital-mechanics/PHYSICS_SPEC.md`
  - `scripts/requalification-chat-hydrogen-m10.mjs`
  - `.github/workflows/v4-chat-hydrogen-m10.yml`
  - `docs/V4_CHAT_HYDROGEN_M10_HANDOFF.md`
  - `HYDROGEN_RUN_STATE.json`
- **严格隔离**：未修改任何共享组件、全局台账、`main`、Dot 分支或原 `cloud/v4-chat-hydrogen` 分支。

## 2. 复用的 Turn 3 有效基线证据
- 保留 Sol Turn 3 完整动态时间线闭环 [run 47312896156](https://github.com/riyuewuxing/PhysForge/actions/runs/47312896156)（5/5 jobs、18/18 tests；3,265 采样、88 PNG、4 WebM；开普勒完整周期/等面积、霍曼双脉冲圆化、逃逸 `r=7.82`、双星 `>2π` 共转 Jacobi 守恒），产物 ID：`15829073245`、`15828923621`、`15830080638`、`15829403863`、`15828354034`、`15828354032`。
- 说明：本地执行环境未安装 `gh` 且无 `GITHUB_TOKEN`，未能直接从本机拉取旧 run ZIP 字节；云端工作流绑定当前 SHA 的最新构建与全矩阵产物，并将本轮新增边界与全交互验证固化为独立产物。

## 3. 本轮实际修复与验证（M10 局部）
1. **亚圆速近地点辛积分守恒修复（`engine.ts:322-327`）**：
   - 发现 `v0Ratio = 0.7`（`r_p = v₀²/(2−v₀²) ≈ 0.3245`）在固定 `maxSub = 0.015` 下 20 周期能量相对漂移突破 `1e-6`（实测 `checkInvariants` 失败）。
   - 修复：对 `mode === 'kepler-ellipse' && v0 < 1` 按常数近地点时标 $r_p^{3/2}$ 缩放 `maxSub`（保持整条轨道固定子步，不破坏 Yoshida4 辛结构）；`v0 ≥ 1`、霍曼转移与双星保持原步长不变。
2. **初速度滑块步长与手柄对齐（`plugin.ts:189, 340-360`）**：
   - `v0Ratio` 滑块 `step` 由 `0.02` 改为 `0.01`，使近临界椭圆 `1.41` 与上限 `1.45` 均可在 UI 滑块精确到达，并与手柄 `onDrag` 精度 `.toFixed(2)` 一致。
   - `periapsis-speed` 手柄位置从 `(1, v0Ratio - 1)`（在 `v0=1` 压住卫星、在 `v0=0.7` 反指下方、在 `v0=1.2` 压住箭杆）移至真实速度箭头末端 `(1, 0.35 * v0Ratio)` 并设置 `origin: { x: 1, y: 0 }`；逃逸预设 `v₀=√2` 标签由易混淆的 `1.41` 改为 `v₀/v_环=√2≈1.414`。
3. **按模式过滤控制台参数（`plugin.ts:195-200, 286`）**：
   - 新增 `getParamFields`，使开普勒、霍曼、双星三种模式在右侧面板首屏各自直接展示核心参数（修复双星模式下 `massRatioQ` 被藏入“更多参数与图层”、霍曼与开普勒滑块互相占位的问题），`paramSchema` 持久化定义保持不变。
4. **惯性系双星图例与避障完备性（`plugin.ts:413-432, 488-568`）**：
   - 新增 `drawLegendLines` 按 `presentationReadoutArea.right` 自动换行并全部推入 `obstacles`。
   - 双星关闭 `corotatingView` 时补绘 `惯性系 · 两主星绕共同质心旋转` 图例。
   - 为 `局部视野 · 中心天体在画面外` 补充真实 `obstacles` 占位，防止与标签重叠。

## 4. 给 Sol 的共享组件精确补丁提案（未越权修改共享文件）

### 提案 S1：归一化天体长度不标成 `m`（测量工具 + 随动参考系角标）
- **复现**：打开 `astro-orbital-mechanics` 任意预设，启用直尺/圆规可见 `L=2.000 m` / `R = 0.900 m`；切换参考系为 `卫星随动参考系` 可见画布左上角显示 `随动参考系锁定: (1.00, 0.04) m`（实测于 `kepler-ellipse-second-law`、`hohmann-geo-transfer`、`solar-escape-velocity`、`binary-lagrange-roche` 四预设）。
- **影响域**：仅 `astro-orbital-mechanics`（新增 `'r₁' | 'a'` 单位分支，不影响既有 `'m' | 'cm' | 'mm'` 模型）。
- **补丁提案**：
```diff
--- a/apps/web/src/stage/RulerToolboxOverlay.tsx
+++ b/apps/web/src/stage/RulerToolboxOverlay.tsx
@@ -9,7 +9,7 @@ interface Point2D {
   y: number;
 }
 
-export type MeasurementSpace = {kind:'metric';factor:number;unit:'m'|'cm'} | {kind:'vertical'|'horizontal';factor:number;unit:'mm'|'m'};
+export type MeasurementSpace = {kind:'metric';factor:number;unit:'m'|'cm'|'r₁'|'a'} | {kind:'vertical'|'horizontal';factor:number;unit:'mm'|'m'};
 const DEFAULT_MEASUREMENT:MeasurementSpace={kind:'metric',factor:1,unit:'m'};
```
```diff
--- a/apps/web/src/components/SimulationStage.tsx
+++ b/apps/web/src/components/SimulationStage.tsx
@@ -2214,7 +2214,9 @@
         const scale=p.meta.id==='em-capacitor-millikan'?(p as unknown as CapacitorStagePlugin).displayLengthPerM:1;
         const text=p.meta.id==='em-capacitor-millikan'?
           '随动参考系 · 相对板间中面 y='+(frameOrigin.y/scale*1000).toFixed(3)+' mm（水平位置仅示意）':
-          p.meta.id==='stse-gravity-assist-rendezvous'?`观察参考系 · 归一化坐标 (${frameOrigin.x.toFixed(2)}, ${frameOrigin.y.toFixed(2)})`:`随动参考系锁定: (${frameOrigin.x.toFixed(2)}, ${frameOrigin.y.toFixed(2)}) m`;
+          p.meta.id==='stse-gravity-assist-rendezvous'||p.meta.id==='astro-orbital-mechanics'
+            ?`观察参考系 · 归一化坐标 (${frameOrigin.x.toFixed(2)}, ${frameOrigin.y.toFixed(2)})`
+            :`随动参考系锁定: (${frameOrigin.x.toFixed(2)}, ${frameOrigin.y.toFixed(2)}) m`;
```
```diff
--- a/apps/web/src/components/SimulationStage.tsx
+++ b/apps/web/src/components/SimulationStage.tsx
@@ -3391,7 +3391,7 @@
         <RulerToolboxOverlay
           activeTool={measureTool}
           rulerRecoveryBounds={verticalStage?verticalSafeRef.current?.safe:undefined}
-          measurementSpace={capacitorStage?{kind:'vertical',factor:1000/DISPLAY_LENGTH_PER_M,unit:'mm'}:acStage&&params.mode==='oscilloscope-lissajous'?{kind:'metric',factor:CRT_CM_PER_DRAW_UNIT,unit:'cm'}:acStage&&(params.mode==='ac-square-wave'||params.mode==='ac-sine-wave')?{kind:'horizontal',factor:1,unit:'m'}:undefined}
+          measurementSpace={orbitScope?{kind:'metric',factor:1,unit:params.mode==='binary-lagrange'?'a':'r₁'}:capacitorStage?{kind:'vertical',factor:1000/DISPLAY_LENGTH_PER_M,unit:'mm'}:acStage&&params.mode==='oscilloscope-lissajous'?{kind:'metric',factor:CRT_CM_PER_DRAW_UNIT,unit:'cm'}:acStage&&(params.mode==='ac-square-wave'||params.mode==='ac-sine-wave')?{kind:'horizontal',factor:1,unit:'m'}:undefined}
```
- **验证方法**：扩展 `RulerToolboxOverlay.test.ts` 校验 `unit: 'r₁'` 与 `unit: 'a'`；浏览器切至 M10 验证直尺/圆规显示 `r₁`/`a` 且参考系角标不再带 `m`。

### 提案 S2：`ThreeStage.tsx` 双星共转系过期底部提示文案
- **复现**：`binary-lagrange-roche` 默认开启 `corotatingView` 切入全屏 3D，底部提示仍显示 `共转系不绘制无逐点时刻的历史轨迹`，但 `remainingFlagshipScenes.ts:202` 已按每点 `tNorm` 真实绘制共转轨迹（`actualTrailVertices === historyCount`）。
- **补丁提案**：
```diff
--- a/apps/web/src/stage/ThreeStage.tsx
+++ b/apps/web/src/stage/ThreeStage.tsx
@@ -1463,7 +1463,7 @@
-      {plugin.meta.id === 'astro-orbital-mechanics' && <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded bg-slate-950/80 p-2 text-[11px] text-slate-200">轨道使用归一化长度 · 天体尺寸为示意{params.mode === 'binary-lagrange' && activeLayers.has('corotatingView') ? ' · 共转系不绘制无逐点时刻的历史轨迹' : params.mode === 'hohmann-transfer' ? ' · 橙色标记为引擎记录的点火' : ''}</div>}
+      {plugin.meta.id === 'astro-orbital-mechanics' && <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded bg-slate-950/80 p-2 text-[11px] text-slate-200">轨道使用归一化长度 · 天体尺寸为示意{params.mode === 'binary-lagrange' && activeLayers.has('corotatingView') ? ' · 共转系按各采样时刻变换历史轨迹' : params.mode === 'hohmann-transfer' ? ' · 橙色标记为引擎记录的点火' : ''}</div>}
```
- **验证方法**：进入 M10 双星 3D 视图核对 `data-m10-rendered` 的 `actualTrailVertices` 与底栏文案一致。

### 提案 S3：闭区间高偏心率开普勒全屏取景 + 顶栏时间符号口径 + 单文件导出泄露基线观察
1. **闭区间全屏取景（`presentationCamera.ts`）**：当 `mode === 'kepler-ellipse'` 且 `v0Ratio = 1.30`（`closed = true, r_max = 5.45`）进入全屏演说，因 `presentationDiagramBounds` 未接入 M10，`1280x720` 下左端远日点距左边界仅 `6.12 px`（`v0Ratio = 1.31` 将越界裁切）。建议在 `presentationDiagramBounds` 为闭区间开普勒提供 `orbitAnalyticalGuide` 实测包围盒。
2. **顶栏时间符号（`apps/web/src/App.tsx:432`）**：M10 顶栏显示 `t = ... s`，但仿真步进变量 `tSim` 为无量纲归一化时间除以 `simSpeed`（真实秒数为 `observables.tPhysicalS`）。建议比照 `stse-gravity-assist-rendezvous` 标注为约化/归一化时间或显式显示 `tPhysicalS`。
3. **单文件导出基线观察（非 M10 引入）**：运行 `pnpm export:singlefile -- --model=astro-orbital-mechanics` 与参照模型 `em-bounded-magnetic-field` 均因共享外壳内的 `'builder-mechanics-lab'` 字符串而在 `apps/singlefile-exporter/export.mjs:205` 失败；M10 未改动共享外壳。

## 5. 最终验证证据与云端闭环（已核实）
- **云端一构建多检查流水线**：[run 47319364106](https://github.com/riyuewuxing/PhysForge/actions/runs/47319364106)（`completed / success`，5/5 jobs 全通过；触发于 `05eddaa5f6b8bec50a9f2c09443c421d92a23bd7`，产品源码 `f0e8727ec3b9fb04afbbf137fcdd8673073ba04f` 与当前交付树一致）：
  - `build` (`144994544896`, `10:48:33Z–10:49:34Z`): `node --check`、`@physforge/simulations` & `@physforge/web` `typecheck`、6 个 Vitest 文件实际发现与全通过、`VITE_BASE_PATH=/PhysForge/` 构建（`< 350 KiB` gzip）及 `t02-build-provenance.json` SHA-256 绑定。
  - `m10-residual (kepler-ellipse-second-law)` (`144995098804`): `success`
  - `m10-residual (hohmann-geo-transfer)` (`144995098870`): `success`
  - `m10-residual (solar-escape-velocity)` (`144995098838`): `success`
  - `m10-residual (binary-lagrange-roche)` (`144995098851`): `success`
- **云端产物 ID（6 项）**：
  - `hydrogen-m10-dist`: `15833530387`（20,568,381 B）
  - `hydrogen-m10-build-evidence`: `15831608990`（5,496 B）
  - `hydrogen-m10-kepler-ellipse-second-law`: `15833200482`（14,157,922 B，含 WebM 与 4K 全矩阵）
  - `hydrogen-m10-hohmann-geo-transfer`: `15831369506`（13,482,427 B，含 WebM 与 4K 全矩阵）
  - `hydrogen-m10-solar-escape-velocity`: `15833031020`（15,042,808 B，含 WebM 与 4K 全矩阵）
  - `hydrogen-m10-binary-lagrange-roche`: `15832636573`（14,911,367 B，含 WebM 与 4K 全矩阵）
- **本地同源实机与目视核对（最后一次源码修改后）**：
  - `pnpm --filter @physforge/simulations typecheck`、`pnpm --filter @physforge/web typecheck`
  - 6 个 Vitest 文件 / 92 用例全通过（`engine.test.ts` 17、`rocheFraming.test.ts` 4、`remainingFlagshipScenes.test.ts` 12、`wave-c-interaction.test.ts` 2、`liveFormulaSpecs.test.ts` 50、`flagshipStoryDecks.test.ts` 7）
  - `/PhysForge/` 生产构建（入口 JS gzip `344,518 B < 350 KiB`）
  - 本地 Chrome 无头实机运行 `scripts/requalification-chat-hydrogen-m10.mjs` 全四预设通过（因无本地 ffmpeg 设 `PHYSFORGE_M10_NO_VIDEO=1` 显式跳过本地 WebM，云端 CI 已完整录制），并逐张目视审查了初始工作台、边界态、4K 全屏、随动参考系+FBD 与 3D 截图。
- **口径边界与遗留 OPEN 项（交 Sol 集成与总控签收）**：
  - 4x2x2 分辨率测试为 CSS 视口仿真，**真实物理显示器/投影仪硬件实测 `NOT_RUN`**；本机无 `gh`/`GITHUB_TOKEN` 未直接下载云端 ZIP 字节（云端 job 内部已完成 `t02-build-provenance.json`、`NotoSansCJK-Regular.ttc` 与全文件 SHA-256 断言）。
  - 共享组件问题保留 OPEN 待 Sol 合入提案 S1–S3（归一化单位标成 `m`、双星 3D 过期提示文案、高偏心闭椭圆全屏取景、顶栏时间口径与既有单文件导出字符串检查）。
  - **全局 L3 严格签收与跨线集成由 Sol 负责**，本线不合并 `main`、不发布、不触碰其他分支。
