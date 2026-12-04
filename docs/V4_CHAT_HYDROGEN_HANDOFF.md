# PhysForge V4 · Hydrogen 独立施工线交接台账

- 分支：`cloud/v4-chat-hydrogen`（由指定基线 `feda85a67e6a2f5f5c92211faed57b9be4e23cee` 建立）
- 负责范围：`mech-constrained-velocity`（4 预设）与 `mech-conical-turntable`（6 预设），共 10 预设
- 边界守则：不修改公共组件、公共工作流、全仓台账或他人模型；不等待 Sol/Luna；不合并 `main`；所有权威构建与浏览器采证均来自 GitHub 云端（Linux runner + 系统 Noto Sans CJK，不代表真机/硬件 GPU 认证）。

---

## Batch 1：`mech-constrained-velocity`（4 预设，云端定向闭环已完成）

### 代码改动与文件范围
- `simulations/mech-constrained-velocity/plugin.ts`：
  - 收紧四模式 `layout(p)` 与 `constrainedGeometry` 语义双区构图（左物理装置运动全合法域 + 右速度空间同帧等比例分解卡片），显著消除旧版大面积留白并放大物理主体，同时保持 `boat-dock-winch` 从 $25^\circ$ 调至 $75^\circ$ 自动取景放大倍率 $\ge 1.5\times$。
  - 按 `classroomMarkScale(vp.width, vp.height)` 自适应缩放字号、线宽、箭头与发光矢量（`drawGlowVectorArrow`），新增水面/岸墩、墙地剖面线、楔块渐变与竖杆导套、双滑轮顶梁、动态物理角弧（$\theta/\alpha$）、正交分解直角方框及带胶囊底色与障碍避让的 `resolveAndDrawLabels`。
  - 新增分模式 `getTelemetryChannels`（含船瞬时加速度 $|a_{\text{船}}|$ 与双绳第二投影 $v_{\parallel 2}$），保持 `constrainedGeometry` 与 `exportDiagramIR` 几何原语完全一致。
- `simulations/mech-constrained-velocity/engine.test.ts`：新增跨四模式、极角（$15^\circ/37^\circ/75^\circ$）、尺寸（$1/4$）及初/中/终态的 `constrainedViewBounds` 全包络回归测试与 $25^\circ\to 75^\circ$ 缩放比回归测试。
- `scripts/requalification-chat-hydrogen-m03.mjs` & `.github/workflows/v4-chat-hydrogen-m03.yml`：氢气线 M03 专属单构建 + 4 预设并发云端浏览器采证工作流。

### 云端实证索引（GitHub Actions）
- 首轮构建与采证：`5cee891624393b888bdfbf09667e580fdf8d62aa`，Run `47306780222`（5/5 成功；`build` + 4 预设）。目视审查发现 `dual-rope-asymmetric` 在 `1280×720` 下双约束速度卡片内部竖直间距偏紧，导致子标题被推到卡片顶外。
- 最终候选提交：`f2bdacf2fb8a28aeeeca91db7a4fa4a7a82555d5`（放宽双约束速度卡片垂直间距）
- 云端运行：[Run 47307823879](https://github.com/riyuewuxing/PhysForge/actions/runs/47307823879)（5/5 `completed / success`，Chromium `158.0.8127.88`）
- 单测与类型检查：`pnpm --filter @physforge/web typecheck` 通过；`simulations/mech-constrained-velocity/engine.test.ts` **13 / 13** 通过。
- 产物与校验：
  - `entryGzipBytes`：`343,394 B`（`< 350 KB`）
  - `indexSha256`：`18120290d417396b40cd38caf95b3c8d4fb344de60f855f9bbd616b1037f9051`
  - `distSha256`：`fda267dfbdbca689a99ff18f554e38beadcd689c7b0d5f399be80961ef44f963`
  - 构建证据 Artifact：`15828270226`（`hydrogen-m03-build-evidence`）；Dist Artifact：`15828170328`（`hydrogen-m03-dist`）

| 预设 | Artifact ID | 实测渲染帧数 | 解析终点 $T$ (s) | 实测终点 $t$ (s) | 播放相机最大跳变 / 缩放漂移 | 16格矩阵碰撞/裁剪 | 报错 / 外链 |
|---|---|---:|---:|---:|---|---:|---:|
| `boat-dock-winch` | `15827034096` | 99 | 1.6209300 | 1.6209300 | `0 px` / `0` | 0 / 0 | 0 / 0 |
| `ladder-sliding-wall` | `15827107041` | 147 | 2.4574561 | 2.4574561 | `0 px` / `0` | 0 / 0 | 0 / 0 |
| `wedge-vertical-rod` | `15826158779` | 39 | 0.7500000 | 0.7500000 | `0 px` / `0` | 0 / 0 | 0 / 0 |
| `dual-rope-asymmetric` | `15827261823` | 31 | 0.4927670 | 0.4927670 | `0 px` / `0` | 0 / 0 | 0 / 0 |

### 逐项验证与原图/视频目视核验结论
- 物理与终态锁定：4 预设均真实播放至各自解析边界（$80^\circ$ 教学限位 / 杆端落地 / 接触达劈顶 / 双绳 $0.02D$ 安全裕量），播放全过程每一采样帧均独立验算位置、速度、投影残差（$< 10^{-8}$）、几何残差（$< 10^{-8}$）及船瞬时加速度（$< 2\times 10^{-5}$）；到达终点后点击两次单步（`btn-step`）时间与状态严格冻结。
- 交互矩阵：4 预设均在云端实测缩放、拖拽平移（`autoFit=false`）、复位视图（`autoFit=true`）、图层开关（`合速度与正交分量` 显隐）、全屏 Auto-FBD（`compact-fbd.png`，其中 `boat-dock-winch` 与 `dual-rope-asymmetric` 正确显示 `载荷重力（非合力）= 9.80 N`）、$t=0$ 初始角手柄/滑块（含 $75^\circ$ 自动取景）、驱动速率 $u=0$（速度严格为零）及载荷质量调节。
- 原图与视频帧目视审查：已下载全部 5 份 Artifact 并校验全量 84 张原始 PNG 与 4 段 WebM 哈希，使用 `ffmpeg` 抽取视频帧并逐一查看 `1280×720` / `1920×1080` / `2560×1440` / `3840×2160`、深色粉笔/浅色投影、工作台/全屏及 `compact-fbd`。`dual-rope-asymmetric` 卡片间距问题在 `f2bdacf` 的 `1280-chalkboard-workbench`、`compact-fbd` 与 `1920-projector-fullscreen` 中已确认修复，全文字与矢量清晰无重叠；仅 `dual-rope-asymmetric` 终态 `1280×720` 全屏截图因 $v$ 竖直向上、`v⊥` 紧邻子标题，使 `左绳投影` 避让移至卡片标题上方（无重叠、无裁剪，可接受保留并在台账如实说明）。

---

## Batch 2：`mech-conical-turntable`（6 预设，云端定向闭环已完成，含 1 项共享舞台建议补丁）

### 代码改动与文件范围
- `simulations/mech-conical-turntable/plugin.ts`：
  - 按 `classroomMarkScale(vp.width, vp.height)` 缩放所有标签字体、矢量线宽、箭头尺度与块体/摆球视觉尺寸，全标签加胶囊背景底色与障碍避让（`block-a`/`block-b`/`bob`/`top-bob`/`pivot`）。
  - 双物块圆盘俯视图新增共线力（`f_A`/`T_A` 与 `f_B`/`T_B` 同向时）横向 5px 错位分离渲染，避免箭头与标签相互遮盖；补充同心参考圆、逆时针角速度指示弧、`f,T–ω²` 卡片容器、图例线段与实时工作点高亮圆点。
  - 圆锥摆侧视图新增悬点天花板剖面支架及 3D 虚线圆锥包络与水平椭圆参考轨迹（`rotatingCone` 且启用几何构造图层时）。
- `simulations/mech-conical-turntable/engine.test.ts`：新增覆盖 6 预设 × 4 课堂安全视口（`1280×720` / `1920×1080` / `2560×1440` / `3840×2160`）的 `fitTurntableViewport`/`turntableBoundsFit`、`getTelemetryChannels` 与 `exportDiagramIR` 回归测试。
- `scripts/requalification-chat-hydrogen-m07.mjs` & `.github/workflows/v4-chat-hydrogen-m07.yml`：氢气线 M07 专属单构建 + 6 预设并发云端浏览器采证工作流。

### 云端实证索引（GitHub Actions）
- 候选提交：`e48b188bca42956a90a3d40ac4a355b7e148d316`
- 云端运行：[Run 47308735241](https://github.com/riyuewuxing/PhysForge/actions/runs/47308735241)（7/7 `completed / success`，Chromium `158.0.8127.88`）
- 单测与类型检查：`pnpm --filter @physforge/web typecheck` 通过；`simulations/mech-conical-turntable/engine.test.ts` **17 / 17** 通过。
- 产物与校验：
  - `entryGzipBytes`：`343,387 B`（`< 350 KB`）
  - `indexSha256`：`ccd976f33805cc64a29107a0a457d9c967ea9fad5b15484cbae37cd1c6c12f64`
  - `distSha256`：`27f7c39a6bf8df11bc6c058530572371fb8909bec250cd11b02438eae7807c68`
  - 构建证据 Artifact：`15826289942`（`hydrogen-m07-build-evidence`）；Dist Artifact：`15827792307`（`hydrogen-m07-dist`）

| 预设 | Artifact ID | 实测渲染帧数 | 关键物理/交互验证 | 相机最大跳变 / 缩放漂移 | 16格矩阵碰撞/裁剪 | 报错 / 外链 |
|---|---|---:|---|---|---:|---:|
| `turntable-friction-flip` | `15827857504` | 61 | $\omega\in[1.3,2.0]$ 扫参验证 $f_A$ 正负反号与 $\omega_1/\omega_2/\omega_3$ | `0 px` / `0` | 0 / 0 | 0 / 0 |
| `turntable-breakout` | `15828271918` | 47 | 真滑移至盘边 $t=1.0333174\text{ s}$（$r_A=2.6\text{ m}$，$Q=25.779\text{ J}$，$W=31.120\text{ J}$）、$\mu=0$ 自由旋转边界、终态单步冻结 | `0 px` / `0` | 0 / 0 | 0 / 0 |
| `conical-pendulum-steady` | `15826134833` | 111 | 完整周期 $P=2\pi/3.6\text{ s}$ 连续渲染、$T=19.44\text{ N}$、$T_y=9.8\text{ N}$、能量残差 $0$ | `0 px` / `0` | 0 / 0 | 0 / 0 |
| `turntable-a-dominant` | `15827955956` | 71 | $D<0$ 主导分支 $\omega\in[1.3,1.8]$ 验证 $f_B$ 反向与共转可行区间 | `0 px` / `0` | 0 / 0 | 0 / 0 |
| `turntable-balanced` | `15828286964` | 70 | $D=0$ 无有限 $\omega_2/\omega_3$、界面显示 `不存在`、$\omega\in[0,6]$ 始终共转 | `0 px` / `0` | 0 / 0 | 0 / 0 |
| `conical-pendulum-rest` | `15828216918` | 71 | 静止支无虚构周期；$\omega=2.5$ vs $2.6\text{ rad/s}$ 跨临界 $\sqrt{g/L}$ 切换 | `0 px` / `0` | 0 / 0 | 0 / 0 |

### 原图/视频目视核验与未闭环项（如实记录）
- 已下载全部 7 份 Artifact 并核验全量 126 张原始 PNG 与 6 段 WebM 哈希，抽取 36 张视频关键帧并目视抽检 `1280×720` / `1920×1080` / `2560×1440` / `3840×2160`、深色粉笔/浅色投影、工作台/全屏及视频动态过程。96 格矩阵图（`16 × 6`）自动碰撞/裁切均为 0，目视确认同向共线力箭头分离清晰、3D 圆锥包络与静态可行域工作点准确、投影主题高对比清晰。
- **未闭环共享舞台问题（需 Sol 集成）**：在 `turntable-friction-flip` 与 `turntable-breakout` 开启全屏 Auto-FBD（`btn-stage-fbd`）的 `compact-fbd.png` 中，因 M07 自身 `forces` 图层默认已绘制力矢量，共享组件 `apps/web/src/components/SimulationStage.tsx` 第 1999 行又叠绘了一套 Auto-FBD 矢量与标签，产生双份力标签交叉（`fbdIssues`: `T_B` vs `T_B = 2.79 N` 等）。
- **轻量残余项**：`conical-pendulum-rest` 在 $t=0$ 静止下垂态时，共享手柄文字 `L=1.5m` 与摆球圆点边缘轻微邻接（仅 $t=0$ 静止初始手柄）。

---

## 建议 Sol 集成的共享组件补丁提案（Proposed Shared Patch）
遵循并行施工边界，本线未修改任何公共文件。建议 Sol 在三线汇总集成时于 `apps/web/src/components/SimulationStage.tsx` 第 1999 行对 `mech-conical-turntable` 增加与 `em-induction-double-rod` 对等的去重守卫（影响模型仅 `mech-conical-turntable`）：

```diff
--- a/apps/web/src/components/SimulationStage.tsx
+++ b/apps/web/src/components/SimulationStage.tsx
@@ -1996,7 +1996,7 @@
         // E04 already draws these same collinear forces with its local
         // collision-aware labels. Keep the independent Auto-FBD control as
         // a fallback when the model's own force layer is hidden, not a duplicate.
-        if(p.meta.id!=='em-induction-double-rod'||!layerSet.has('forceVectors')){
+        if((p.meta.id!=='em-induction-double-rod'||!layerSet.has('forceVectors'))&&(p.meta.id!=='mech-conical-turntable'||!layerSet.has('forces'))){
           renderAutoFbdToCanvas(ctx, {
             vectors,
             viewport: contactSharedLabels ? { ...vp, theme: currentTheme } : vp,
```

## 交付清单（Hydrogen 最终检查点）
- 分支：`cloud/v4-chat-hydrogen`
- 产品最终代码 SHA：`e48b188bca42956a90a3d40ac4a355b7e148d316`
- 修改产品文件：`simulations/mech-constrained-velocity/plugin.ts`、`simulations/mech-constrained-velocity/engine.test.ts`、`simulations/mech-conical-turntable/plugin.ts`、`simulations/mech-conical-turntable/engine.test.ts`
- 独立脚本与工作流：`scripts/requalification-chat-hydrogen-m03.mjs`、`scripts/requalification-chat-hydrogen-m07.mjs`、`.github/workflows/v4-chat-hydrogen-m03.yml`、`.github/workflows/v4-chat-hydrogen-m07.yml`
- 独立台账：`docs/V4_CHAT_HYDROGEN_HANDOFF.md`
- 总控待决项：1）采纳上述 `SimulationStage.tsx` 一行补丁并复验 `compact-fbd` 后签收 `mech-conical-turntable` 严格项；2）在汇总分支统一更新 `docs/v4-visual-qualification-ledger.tsv`。

