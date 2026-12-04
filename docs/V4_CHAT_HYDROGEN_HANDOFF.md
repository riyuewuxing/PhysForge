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

## Batch 2：`mech-conical-turntable`（6 预设，施工中）
- 本地改动已就绪并过 17/17 单测与 `@physforge/web typecheck`，即将提交推送并触发 `.github/workflows/v4-chat-hydrogen-m07.yml` 云端实证。
