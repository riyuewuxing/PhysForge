# PF-V4-H-M04-04 — M04 抛体运动与斜面/曲面耦合最终验收交接

## 1. 任务与分支归属
- **任务 ID**：`PF-V4-H-M04-04`（对应 `docs/V4_HYDROGEN_M04_FOLLOWUP.md`）
- **分支**：`cloud/v4-chat-hydrogen-m04`
- **起点基线 SHA**：`70d3809e800b00bfe41714dc42a878e010803d99`（Sol 产品基线，验证 `simulations/mech-projectile-coupling/` 相对 `cloud/v4-visual-requalification-chat` 零源码差异）
- **产品源码 SHA**：`7f2d4493c9eff45e11b335e77eb3f66ee504dde2`
- **施工墙钟记录**：`T0 = 2026-12-04T21:06:03+08:00` → `T2 = 2026-12-04T21:39:22+08:00`（单线连续实测施工，无伪造时间或等待凑时）
- **独占边界遵循情况**：
  - 仅修改/新增 M04 独占路径：`simulations/mech-projectile-coupling/diagram.ts`、`simulations/mech-projectile-coupling/plugin.ts`、`simulations/mech-projectile-coupling/engine.test.ts`、`scripts/requalification-chat-hydrogen-m04.mjs`、`.github/workflows/v4-chat-hydrogen-m04.yml`、`docs/V4_CHAT_HYDROGEN_M04_HANDOFF.md`、`HYDROGEN_RUN_STATE.json`。
  - 未修改 `simulations/mech-projectile-coupling/engine.ts`、`presets.ts`、`PHYSICS_SPEC.md`；未修改 `apps/web/**`、`apps/singlefile-exporter/**`、其他模型、Sol/Luna/Dot 分支、全局台账或 `main`。

---

## 2. M04 基线实机诊断与整改详情

### 2.1 基线实机检查暴露的真实缺陷
1. **4K 分辨率可读性失效**：基线 `plugin.ts` 硬编码 `'13px sans-serif'` 与固定 `1.7px/2.5px` 线宽，在 `3840×2160` 投影白底模式下文字与线条极小。
2. **标注压线与 FBD 碰撞**：基线 `resolveAndDrawLabels(ctx, labels, vp.width, vp.height)` 未传入几何线条/圆弧/轨迹/箭杆障碍物与主机浮层矩形，`撞击 · 0.923 s`、`撞击 · 0.711 s`、`R=2.5 m` 直接压在斜面、圆弧与轨迹上；`oblique-safety-envelope` 开启 Auto-FBD 后 `f_空 = 3.02 N` 直接与 `撞击 · 1.208 s` 文字重叠；带阻力时 `v` 箭头标签侧与反向阻力 `f_空` 冲突。
3. **物体身份与越缘/包络边界清晰度不足**：运动中真实抛体缺乏与“同刻真空对照”区分的身份标注，真空对照末端缺乏空心参考点；`oblique-escape-rim` 越过右槽口时缺少 `x = 2R` 右槽口垂直参照虚线；`safety-envelope` 缺少包络最远射程 `Rₘₐₓ` 米制标注。
4. **单位与实时状态完整度**：初始速度手柄标签 `v₀=${params.v0.toFixed(1)}` 缺少 `m/s` 单位；全屏公式卡未实时显示轨迹坐标 `(x, y) m`、速率 `|v| m/s`、机械能 `E J` 及终止位置坐标。
5. **低速跨度膨胀与动态缩放漂移**：`diagram.ts` 原 `span = Math.max(0.8, ...)` 在低速 `v0=1` 时把 0.055 m 跨度强行撑成 0.8 m；且若将瞬时速度末端动态计入 `projectileBounds`，会在播放末期诱发相机缩放漂移。

### 2.2 M04 独占路径实际修复
1. **等比例 4K 自适应尺度（`simulations/mech-projectile-coupling/plugin.ts`）**：
   - 采用与 M01/M02/M08 一致的 `mark = Math.max(1, Math.min(3, vp.width / 1280, vp.height / 720))`（`1280p=1x`、`1920p=1.5x`、`2560p=2x`、`3840p=3x`），同步缩放字号 `fontPx = Math.round(13 * mark)`、标签碰撞盒高 `labelHeight = Math.round(fontPx + 10 * mark)`、线宽、虚线间隔、箭头尺寸与粒子半径。
   - 投影白底主题下速度箭头采用高对比 `#059669`，所有标签统一配半透明衬底以增强投影可读性。
2. **全几何与主机障碍物避让（`plugin.ts` & `diagram.ts`）**：
   - `renderCanvas` 将主机传来的 `vp.hostLabelObstacles` 与所有可见图层图元（直线、箭头及尖端、半圆槽弧、轨迹、圆点）采样为 `LabelObstacle[]` 传入 `resolveAndDrawLabels`。
   - 带二次阻力 `dragCoeff > 0` 时，将 `v` 标签默认置于箭杆对侧（`flip = -1`），并在 `vx > 0 && vy < 0` 撞击时优先将终止标签向右上偏移，使之在即使不改动宿主的情况下也与 Auto-FBD 的 `mg` 与 `f_空` 零重叠。
3. **物体身份、边界语义与单位完整化（`diagram.ts` & `plugin.ts`）**：
   - 起抛点 `O(0,0)` 与半圆槽右端 `(2R, 0)` 增加明确端点标记；`oblique-escape-rim` 越缘终止时绘制粉红垂直虚线标明 `右槽口 x=2.0 m` 与 `飞出槽口 · 0.500 s`，直观区分右槽口越界与不存在的上半圆。
   - 运动中抛体标注 `'抛体 m'`，带阻力的同刻真空对照末端增绘空心参照圆点；安全包络地面端点标注 `Rₘₐₓ=... m`；手柄 `launch-vec` 标签补全 `m/s` 单位；`formatFormulas` 补齐 `(x, y) m`、`v_x, v_y, |v| m/s`、`E J` 与终止点坐标。
   - `projectileBounds` 改用 `rawSpan > 1e-3 ? rawSpan : 1.0` 并采用固定静态外扩 `[-0.15, +0.17] / [-0.16, +0.18] * span`（严格包络 `0.13 * span` 最大速度箭头），同时 `fitProjectileViewport` 扣除按 `mark` 缩放的内边距，确保播放全程相机缩放漂移 `< 1e-9`。
4. **物理内核复用**：`engine.ts` 与 `presets.ts` 零修改，完整保留既有解析特例与 `1e-9 s` `bisectEvent` 精度。新增 2 项回归单测至 `engine.test.ts`（总计 17/17 通过）。

---

## 3. 共享宿主文件缺陷诊断与建议最小 Patch（已实测对比后还原，供 Sol 集成）

遵照分支独占边界，本分支未提交对共享文件的修改。下列 3 项共享宿主缺陷已在本地应用最小补丁实测通过后干净还原，现附上精确 diff 与实测证据供 Sol 审阅集成：

1. **终止后 UI 按钮未禁用锁定（`apps/web/src/App.tsx`）**：虽然 `engine.ts` 返回 `halt: true` 且物理状态与时间严格锁定，但宿主按钮 `btn-play-pause` / `btn-step` 仍处于可点击状态。补丁在 `App.tsx` 新增 `projectileHalted`（仅当 `mech-projectile-coupling` 且 `observables.terminal` 为真时禁用运行/单步按钮与 `Space`/`S` 快捷键，复位或调参立即解锁）。
2. **单步触发未列入示波器强制刷新名单（`apps/web/src/components/SimulationStage.tsx:2774`）**：与此前 M03 相同，50ms throttle 在快速连点单步时可能吞掉末点刷新；将其加入强制刷新白名单即可同步刷新。
3. **非 `mech-block-conveyor` 模型在 Auto-FBD 下未透传白底主题与 `mg`/`drag` 配色（`SimulationStage.tsx:2141` & `AutoFbdOverlay.tsx:80,153`）**：`SimulationStage.tsx` 仅在 `contactSharedLabels` 为真时向 `renderAutoFbdToCanvas` 传递 `theme: currentTheme`，且 `AutoFbdOverlay.tsx` 仅映射 `gravity`/`normal`/`friction` 白底色并硬编码深色标签框。

**本地实测对比证据（应用下列 patch 后于 `oblique-safety-envelope` 实机测得）**：
- `terminalWorkbench.playDisabled`: `false` → **`true`**
- `terminalWorkbench.stepDisabled`: `false` → **`true`**
- 白底 `projector` 模式 FBD：`mg` 由亮黄 `#fbbf24` 黑框转为高对比 `#92400e` 浅底框、`f_空` 转为 `#9d174d` 浅底框，且 `fbdProjectorIssues = []`、`fbdChalkboardIssues = []`。

```diff
diff --git a/apps/web/src/App.tsx b/apps/web/src/App.tsx
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ -161,6 +161,7 @@ const ClassroomApp: React.FC = () => {
   const nuclearStatic=plugin.meta.id==='modern-nuclear-recoil-decay'&&store.params.mode!=='half-life-mc';
   const mechanicsTapeStatic=plugin.meta.id==='exp-mechanics-error-lab'&&store.params.scenario==='synthetic-tape';
   const thermoStatic=mechanicsTapeStatic||(plugin.meta.id==='thermo-piston-gas-laws'&&store.params.mode!=='stop-pin-cylinder')||(thermalCycle&&store.params.mode!=='kinetic-md-box')||quantumStatic||atomicStatic||nuclearStatic||relativityStatic;
+  const projectileHalted=plugin.meta.id==='mech-projectile-coupling'&&Boolean(store.telemetry.observables.terminal);
   const v2Plugin = plugin as SimulationPluginV2<ParamRecord, unknown>;
@@ -365,11 +366,11 @@ const ClassroomApp: React.FC = () => {
       if (e.key === ' ') {
         e.preventDefault();
-        store.togglePlaying();
+        if (!projectileHalted) store.togglePlaying();
       } else if (e.key === 'r' || e.key === 'R') {
         store.triggerReset();
       } else if (e.key === 's' || e.key === 'S') {
-        store.triggerStepOnce();
+        if (!projectileHalted) store.triggerStepOnce();
       } else if (e.key === 'p' || e.key === 'P') {
@@ -437,13 +438,13 @@ const ClassroomApp: React.FC = () => {
           <button
             type="button"
             data-testid="btn-play-pause"
-            disabled={plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic} onClick={store.togglePlaying}
+            disabled={plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic||projectileHalted} onClick={store.togglePlaying}
             aria-label={store.isPlaying ? '暂停' : '运行'}
-            className={plugin.meta.id==='optics-wave-interference'||thermoStatic?"grid h-7 w-7 place-items-center rounded-full text-slate-400 opacity-40 cursor-not-allowed":"grid h-7 w-7 place-items-center rounded-full bg-sky-400 text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.7)] transition hover:bg-sky-300 cursor-pointer"}
+            className={plugin.meta.id==='optics-wave-interference'||thermoStatic||projectileHalted?"grid h-7 w-7 place-items-center rounded-full text-slate-400 opacity-40 cursor-not-allowed":"grid h-7 w-7 place-items-center rounded-full bg-sky-400 text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.7)] transition hover:bg-sky-300 cursor-pointer"}
           >
             {store.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
           </button>
-          <button type="button" data-testid="btn-step" disabled={plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic} onClick={store.triggerStepOnce} className="h-7 rounded-full px-2.5 text-[11px] text-slate-300 hover:bg-white/10 cursor-pointer">前移</button>
+          <button type="button" data-testid="btn-step" disabled={plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic||projectileHalted} onClick={store.triggerStepOnce} className="h-7 rounded-full px-2.5 text-[11px] text-slate-300 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">前移</button>
@@ -469,8 +470,8 @@ const ClassroomApp: React.FC = () => {
           <button
             type="button"
             data-testid="menu-btn-play-pause"
-            disabled={plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic} onClick={store.togglePlaying}
-            className={plugin.meta.id==='optics-wave-interference'||thermoStatic?"pf-touch-target inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border opacity-40 cursor-not-allowed":"pf-touch-target inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold hover:bg-sky-400 transition cursor-pointer"}
+            disabled={plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic||projectileHalted} onClick={store.togglePlaying}
+            className={plugin.meta.id==='optics-wave-interference'||thermoStatic||projectileHalted?"pf-touch-target inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border opacity-40 cursor-not-allowed":"pf-touch-target inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold hover:bg-sky-400 transition cursor-pointer"}
           >
             {store.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
             <span>{store.isPlaying ? '暂停' : '运行'}</span>
@@ -480,7 +481,7 @@ const ClassroomApp: React.FC = () => {
           <button
             type="button"
             data-testid="menu-btn-step"
-            disabled={plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic} onClick={store.triggerStepOnce}
+            disabled={plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic||projectileHalted} onClick={store.triggerStepOnce}
             className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
@@ -926,7 +927,7 @@ const ClassroomApp: React.FC = () => {
               <div data-testid="fullscreen-controls" inert={store.isBlackout} className={`z-30 flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 p-2 text-slate-100 shadow-2xl backdrop-blur-2xl ${dockPresentationControls ? 'relative mx-auto my-1 max-w-full shrink-0 flex-wrap justify-center' : 'absolute bottom-6 left-1/2 -translate-x-1/2'} ${portraitDockedControls?'[&>button]:whitespace-nowrap [&>button]:shrink-0 max-sm:[&>button]:px-2 max-sm:gap-1 max-sm:p-1.5':''}` }>
-                <button type="button" data-testid="btn-play-pause" disabled={store.isLessonTransitioning||plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic} onClick={store.togglePlaying} aria-label={store.isPlaying ? '暂停' : '运行'} className="grid h-9 w-9 place-items-center rounded-full bg-sky-400 text-slate-950 hover:bg-sky-300 disabled:opacity-40 disabled:cursor-not-allowed">
+                <button type="button" data-testid="btn-play-pause" disabled={store.isLessonTransitioning||plugin.meta.id==='em-transformer-grid'||plugin.meta.id==='optics-wave-interference'||thermoStatic||projectileHalted} onClick={store.togglePlaying} aria-label={store.isPlaying ? '暂停' : '运行'} className="grid h-9 w-9 place-items-center rounded-full bg-sky-400 text-slate-950 hover:bg-sky-300 disabled:opacity-40 disabled:cursor-not-allowed">
diff --git a/apps/web/src/components/SimulationStage.tsx b/apps/web/src/components/SimulationStage.tsx
--- a/apps/web/src/components/SimulationStage.tsx
+++ b/apps/web/src/components/SimulationStage.tsx
@@ -2138,7 +2138,7 @@ export const SimulationStage: React.FC<SimulationStageProps> = ({
         if(p.meta.id!=='mech-vertical-circular'&&p.meta.id!=='mech-conical-turntable'&&(p.meta.id!=='em-induction-double-rod'||!layerSet.has('forceVectors'))){
           renderAutoFbdToCanvas(ctx, {
             vectors,
-            viewport: contactSharedLabels ? { ...vp, theme: currentTheme } : vp,
+            viewport: { ...vp, theme: currentTheme },
             frameOrigin: { x: 0, y: 0 },
@@ -2771,7 +2771,7 @@ export const SimulationStage: React.FC<SimulationStageProps> = ({
     renderFrameToCanvas();
-    syncUPlotData(latestRef.current.plugin.meta.id==='exp-mechanics-error-lab'||['em-induction-double-rod','comp-relativity-quantum-tunneling','comp-chaos-normal-coriolis','comp-rigid-rolling-slip','mech-constrained-velocity','mech-block-conveyor','mech-vertical-circular','mech-conical-turntable','mech-spring-separation','mech-collision-recoil','mech-shm-resonance','em-electrostatic-field','em-capacitor-millikan','em-ac-field-oscilloscope','em-wireframe-rotation','em-eddy-vortex-field','em-ac-generator-rms','em-lc-rlc-oscillation','em-3d-magnetic-fields','wave-vibration-coupling','wave-2d-ripple-fdtd'].includes(latestRef.current.plugin.meta.id));
+    syncUPlotData(latestRef.current.plugin.meta.id==='exp-mechanics-error-lab'||['em-induction-double-rod','comp-relativity-quantum-tunneling','comp-chaos-normal-coriolis','comp-rigid-rolling-slip','mech-constrained-velocity','mech-projectile-coupling','mech-block-conveyor','mech-vertical-circular','mech-conical-turntable','mech-spring-separation','mech-collision-recoil','mech-shm-resonance','em-electrostatic-field','em-capacitor-millikan','em-ac-field-oscilloscope','em-wireframe-rotation','em-eddy-vortex-field','em-ac-generator-rms','em-lc-rlc-oscillation','em-3d-magnetic-fields','wave-vibration-coupling','wave-2d-ripple-fdtd'].includes(latestRef.current.plugin.meta.id));
diff --git a/apps/web/src/stage/AutoFbdOverlay.tsx b/apps/web/src/stage/AutoFbdOverlay.tsx
--- a/apps/web/src/stage/AutoFbdOverlay.tsx
+++ b/apps/web/src/stage/AutoFbdOverlay.tsx
@@ -77,8 +77,8 @@ export function renderAutoFbdToCanvas(
-    const paperColor = item.id === 'gravity' ? '#92400e' : item.id === 'normal' ? '#0369a1' : item.id === 'friction' ? '#9d174d' : '#be123c';
-    const color = props.sharedLabels && viewport.theme === 'projector' ? paperColor : item.color ?? '#f43f5e';
+    const paperColor = (item.id === 'gravity' || item.id === 'mg') ? '#92400e' : item.id === 'normal' ? '#0369a1' : (item.id === 'friction' || item.id === 'drag') ? '#9d174d' : '#be123c';
+    const color = viewport.theme === 'projector' ? paperColor : item.color ?? '#f43f5e';
@@ -150,7 +150,7 @@ export function renderAutoFbdToCanvas(
-    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
+    ctx.fillStyle = viewport.theme === 'projector' ? 'rgba(255, 255, 255, 0.92)' : 'rgba(15, 23, 42, 0.85)';
```

---

## 4. 本地与云端验证证据（产品 SHA `7f2d4493c9eff45e11b335e77eb3f66ee504dde2`）

### 4.1 本地独立验证（最后一次代码改动后）
- **脚本语法与包级 typecheck**：`node --check scripts/requalification-chat-hydrogen-m04.mjs`、`pnpm --filter @physforge/simulations typecheck`、`pnpm --filter @physforge/web typecheck` 均通过。
- **定向 Vitest 回归**：`simulations/mech-projectile-coupling/engine.test.ts` (17/17)、`apps/web/src/stage/RulerToolboxOverlay.test.ts` (4/4)、`apps/web/src/presentation/liveFormulaSpecs.test.ts` (50/50)、`simulations/wave-c-interaction.test.ts` (2/2) — **73/73 用例全通过**。
- **全套本地浏览器矩阵**：4 预设全部完成 4 尺寸（`1280×720`、`1920×1080`、`2560×1440`、`3840×2160`）× 双主题（`chalkboard`/`projector`）× 工作台/全屏 64 组合及动态边界、缩放平移复位、3 图层、FBD、随动参考系、直尺/量角器、单步/倍速/复位、手柄拖拽与非默认参数校验。

### 4.2 云端 GitHub Actions 验收（已下载并校验全部产物）
- **Run**：[47344925031](https://github.com/riyuewuxing/PhysForge/actions/runs/47344925031)（`completed / success`，5/5 Jobs 全通过；触发 SHA：`7f2d4493c9eff45e11b335e77eb3f66ee504dde2`）：
  - `build` (`145081998803`): `success`
  - `m04-qualification (flat-throw-onto-37deg)` (`145082600416`): `success`
  - `m04-qualification (semicircle-trough-hit)` (`145082600233`): `success`
  - `m04-qualification (oblique-safety-envelope)` (`145082600426`): `success`
  - `m04-qualification (oblique-escape-rim)` (`145082600441`): `success`
- **精确构建溯源**：
  - `index.html` SHA-256：`a4771ed0a5586ee5834ff32b6055dece948ee715dd0838fb1947fc8e1c1ffddf`
  - `dist` SHA-256：`55c120b72954131a1d3f8e34b76027eae86839d7f8ec84c8e1a2ee20c2658759`
  - 首屏主 JS gzip 体积：`346,096 B`（`< 350 KiB` 红线）
- **云端产物与完整性核验（6 项产物，已实际下载解压核验）**：
  - `hydrogen-m04-dist`: `15845293588`（20,589,966 B）
  - `hydrogen-m04-build-evidence`: `15844734069`（4,272 B；ZIP SHA-256 `2d77eb5fd2a3bf8a700da1ba387ebea21985f099a3bbda40c2003c7f6a466e67`；73/73 测试实际通过）
  - `hydrogen-m04-flat-throw-onto-37deg`: `15846448212`（12,096,883 B；ZIP SHA-256 `f1d2545f38307738eb5a750e3d6f5e03aad47ac741dc61e4754e59fa6498d001`；22 PNG 哈希 0 失配、50 渲染帧、`video.webm` 983,475 B 校验通过、16 矩阵 0 碰撞、`errors=[]`、`outside=[]`）
  - `hydrogen-m04-semicircle-trough-hit`: `15847073054`（11,809,243 B；ZIP SHA-256 `1cc29a12c814f4bbe0d8762c27d8a0b30a27f03343ff51656afd9e67641a0327`；22 PNG 哈希 0 失配、44 渲染帧、`video.webm` 765,108 B 校验通过、16 矩阵 0 碰撞、`errors=[]`、`outside=[]`）
  - `hydrogen-m04-oblique-safety-envelope`: `15846778139`（11,575,631 B；ZIP SHA-256 `8d310d64e62a860f1c67810ce9b5d52d90701c790216f0143f4315abae7170eb`；22 PNG 哈希 0 失配、74 渲染帧、`video.webm` 774,215 B 校验通过、16 矩阵 0 碰撞、FBD 双主题 0 碰撞、`errors=[]`、`outside=[]`）
  - `hydrogen-m04-oblique-escape-rim`: `15847278869`（11,249,964 B；ZIP SHA-256 `d009a98a631f7f2e1c6b462c88bb7bd0741aa13943c5963e88d2b342305de619`；22 PNG 哈希 0 失配、29 渲染帧、`video.webm` 674,270 B 校验通过、16 矩阵 0 碰撞、`errors=[]`、`outside=[]`）
- **原图与项目金图人工多模态审查**：已亲自调看云端实际产出的 4K 白底、1280 工作台、全屏终态及 FBD 原图（`3840-projector-fullscreen.png`、`compact-terminal-fullscreen.png`、`compact-fbd-chalkboard.png`、`1280-projector-workbench.png`），确认 4K 字号/线宽清晰、斜面/槽壁/安全包络/越缘边界准确、抛体身份与真空对照区分明确、全屏与工作台净空无重叠，与项目金图视觉一致性达标。

---

## 5. 口径边界与未执行项
- 浏览器分辨率矩阵为无头 Chromium CSS 视口仿真；**真实物理显示器/投影仪与硬件 GPU 实测 `NOT_RUN`**。
- 共享宿主最小补丁（终态 UI 按钮禁用锁定、单步示波器强制刷新、FBD 白底配色与主题透传）与全局 L3 封板集成由 Sol 负责；本线未等待 Sol，未创建 Work，未恢复 Dot/Luna，未合并 `main`、未发布。
