# PF-V4-H-M10-STRICT-05 — M10 四预设严格 A–G 验收闭环交接报告

## 1. 任务归属、基线与独占范围
- **任务 ID**：`PF-V4-H-M10-STRICT-05`（对应 `docs/V4_HYDROGEN_M10_STRICT_FOLLOWUP.md`）
- **独立分支**：`cloud/v4-chat-hydrogen-m10-strict`（从产品基线 `ac561dc73e919799202f09ce24c25214ee0a8433` 派生于隔离 worktree `artifacts/hydrogen-m10-strict-worktree`）
- **产品代码 SHA**：`5b299247423d788fc242d8c432b4387d52e018c6`（含 M10 局部 `plugin.ts` 与 `rocheFraming.test.ts` 修复）
- **云端严格闭环验证 SHA**：`5e3e3651946e3a2df37aed395dd803f9fce91e73`（产品二进制构建与 `5b29924` 等价，仅同步更新 `scripts/requalification-chat-hydrogen-m10-strict.mjs`）
- **独占修改文件（严守边界，未修改 Sol 共享文件、全局台账、`main` 或其他 Agent 分支）**：
  - `simulations/astro-orbital-mechanics/plugin.ts`
  - `simulations/astro-orbital-mechanics/rocheFraming.test.ts`
  - `scripts/requalification-chat-hydrogen-m10-strict.mjs`
  - `.github/workflows/v4-chat-hydrogen-m10-strict.yml`
  - `docs/V4_CHAT_HYDROGEN_M10_STRICT_HANDOFF.md`
  - `HYDROGEN_RUN_STATE.json`

---

## 2. 本轮发现并修复的 2 项真实 M10 局部视觉缺陷（Gate G）
在 Turn 1/Turn 2 多模态实图逐张核验时发现原 `ac561dc` 存在两项 M10 局部渲染缺陷，已在 `plugin.ts` 根治且**未修改任何物理求解器或公共共享代码**：
1. **全屏公式卡片“实时数值”内层裁切**：
   - **根因**：`KatexFormulaCard` 的 `[data-testid="stage-formula-values"]` 受 `max-h-[24vh]` 约束，`720p` 下仅 `172.8 px`、`576p` 下仅 `138.2 px`、`720×1280` 竖屏外框 `max-h-[25vh]` 仅 `318 px`。原 `orbit-state` 占 5 行导致 `kepler-area`（`A_n/r_1^2`）与 `hohmann-dv`（`Δv₂`）被裁切。
   - **修复**：压缩 `formatFormulas` 中 `orbit-state`（2 行）、`orbit-integrals`（1 行）、`hohmann-dv`（1 行）、`kepler-area`（1 行）及 `binary-state`（1 行）的排版，保留全部数值与精度；在 `rocheFraming.test.ts` 增补断言，并在严格浏览器脚本增加 `fullscreen-formula` 与 `stage-formula-values` 零溢出强门禁。
2. **霍曼远地点 `Δv2` 标签与 Auto-FBD `F_g` 矢杆碰撞**：
   - **根因**：`orbitalBurnMarkers` 原在 `drawArrow` 中沿法向偏移标签，使 `(-r₂, 0)` 处的 `Δv2` 标签落入沿 `y=0` 水平指向中心天体的 `F_g` 矢杆走廊。
   - **修复**：在 `plugin.ts` 将点火矢标签置于切向点火箭头前方（`{ x: burn.dx * 20 * mark, y: -burn.dy * 20 * mark }`），实图验证 `Δv1` 位于右翼上方、`Δv2` 位于左翼下方，与 `v` 箭头及 `F_g` 矢杆完全无碰撞。

---

## 3. 已有有效证据复用与云端权威补齐清单
### 3.1 复用的未变更依赖闭包云端证据（基线 `ac561dc`）
- **[run 47347270636](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270636)**（`V4 Chat M10 full physical timeline and classroom qualification`，`completed/success`）：保留 4 预设全周期时间线（3,265+ 采样口径）与 `1280/1920/2560/3840 × chalkboard/projector × workbench/fullscreen` 共 64 格静态矩阵与 4 份 1280×720 WebM（产物：`15848385927`、`15848665702`、`15847199305`、`15849050456`、`15848098259`、`15848211134`）。
- **[run 47347270554](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270554)**（`V4 Chat scoped control and compact classroom closure`，`completed/success`）：保留控制闭包与 S3/单文件导出记录（产物 `15849645195` 等）。
- **注**：由于 `5b29924` 修改了 `simulations/astro-orbital-mechanics/plugin.ts`，所有受影响构建产物均已在下方新云端 Run `47365926469` 基于同源 `5e3e365` 全量重新构建与重验，未用旧 `dist` 冒充新源码通过。

### 3.2 新增权威云端全通验收（SHA `5e3e3651946e3a2df37aed395dd803f9fce91e73`）
- **Run**：[47365926469](https://github.com/riyuewuxing/PhysForge/actions/runs/47365926469)（`completed / success`，**7/7 Jobs 全通过**）
  - `build` (`145155558117`): `completed/success`（Vitest 7 个测试集全发现且 0 失败、`@physforge/simulations` + `@physforge/web` typecheck、`/PhysForge/` 构建与 provenance 绑定）
  - `strict-audit (kepler-ellipse-second-law)` (`145156343298`): `completed/success`
  - `strict-audit (hohmann-geo-transfer)` (`145156343368`): `completed/success`
  - `strict-audit (solar-escape-velocity)` (`145156343280`): `completed/success`
  - `strict-audit (binary-lagrange-roche)` (`145156343352`): `completed/success`
  - `strict-audit (story-deck)` (`145156343318`): `completed/success`
  - `s3-and-export-recheck` (`145156343297`): `completed/success`（在更新后的 `plugin.ts` 上重跑 `requalification-chat-hydrogen-m10-s3.mjs` 与 `pnpm export:singlefile -- --model=astro-orbital-mechanics` 防泄漏门禁）
- **云端产物 ID（8 项）**：
  - `hydrogen-m10-strict-dist`: `15854909541`（`20,595,061 B`）
  - `hydrogen-m10-strict-build-evidence`: `15856197732`（`7,410 B`）
  - `hydrogen-m10-strict-kepler-ellipse-second-law`: `15856754247`（`10,936,708 B`）
  - `hydrogen-m10-strict-hohmann-geo-transfer`: `15857206546`（`13,254,822 B`）
  - `hydrogen-m10-strict-solar-escape-velocity`: `15857206074`（`11,372,736 B`）
  - `hydrogen-m10-strict-binary-lagrange-roche`: `15858220020`（`10,274,023 B`）
  - `hydrogen-m10-strict-story-deck`: `15858015651`（`1,143,985 B`）
  - `hydrogen-m10-strict-s3-recheck`: `15857550464`（`4,387,241 B`）

---

## 4. 四预设逐项 A–G 严格验收矩阵（含独立目视审查结论）

| 预设 ID | A 关键帧与周期/终态 | B 视口/DPR2/4K/主题 | C 物理 Oracle 同帧核对 | D 连续动画/暂停/复位 | E 目视与金图对比 | F 完整交互与 3D | G 物理/单测/边界 | 建议结论（待 Sol 复核） |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `kepler-ellipse-second-law` | PASS (`t=0` 工作台/全屏、`sector1`、`sector2`、`full-cycle τ=15.40`、退出保留状态) | PASS (`1024×576@DPR2` 工作台/全屏、`1024×768` 投影、`720×1280` 竖屏、`3840×2160` 4K；零公式溢出) | PASS (像素卫星 <2.5px；等时扇区 `0.55±1e-9`、多边形面积 `0.33±3.3e-5`；过近心点完整一圈) | PASS (原生 RAF + 云端 `ffprobe/ffmpeg` WebM 解帧与抽帧；350ms 暂停零漂移；Reset 零残留) | PASS (已查看本地 9 格 `contact-sheet.png` 与原图；对标金图 `01/04` 清晰、零碰撞、无裁切) | PASS (`btn-step`×3、`simSpeed`、`v0Ratio` 手柄拖拽、`r1Ratio` 实时公式拖拽、`keplerSectors` 图层像素还原、缩放平移复位、随动系 `r₁` 单位、示波器回放、3D 实播+拖拽+2D 连续 + 4 拍 Story) | PASS (`engine.test.ts` 17/17 + `rocheFraming.test.ts` 6/6；`50` 周期能量 `<1e-6`、角动量 `<1e-7`) | **CANDIDATE_STRICT_PASS** |
| `hohmann-geo-transfer` | PASS (`t=0` 点火1、`mid-transfer`、`pre-burn2`、`post-burn2`、`post-burn-cycle τ=30.63`、退出保留) | PASS (`1024×576@DPR2`、`1024×768` 投影、`720×1280` 竖屏、`3840×2160` 4K；`Δv₁/Δv₂` 全量无裁切) | PASS (`bisectEvent` 窗口 `≤1e-7`、`r=2.4±1e-4`、`e<1e-4`、`Δv₁/Δv₂` 误差 `<0.02 m/s`) | PASS (原生 RAF + 云端 `ffprobe/ffmpeg` 解帧；350ms 暂停零漂移；Reset 清空 `Δv₂=0`) | PASS (已查看 `contact-sheet.png`、`720x1280` 竖屏、`1024x576 DPR2`、`3d-played-orbited.png`；`Δv1/Δv2` 完全避开 `F_g` 与 `v`) | PASS (`btn-step`×3、`simSpeed`、`target-r2` 手柄、`r2OverR1` 实时公式拖拽、`orbit` 图层开关、缩放复位、示波器回放、3D 实播+拖拽+2D 连续 + Story Beat 3) | PASS (保持原四阶辛积分与严格 `bisectEvent`，零静态动画替代) | **CANDIDATE_STRICT_PASS** |
| `solar-escape-velocity` | PASS (`t=0`、`mid-escape τ=3.67`、`long-range τ=11.68, r>6`、出视野中心天体提示、退出保留) | PASS (`1024×576@DPR2`、`1024×768` 投影、`720×1280` 竖屏、`3840×2160` 4K；零公式溢出) | PASS (精确抛物线临界 `v₀=√2`、`E=0±1e-6`、`e=1±1e-6`、长程不误缩且卫星零遮挡) | PASS (原生 RAF + 云端 `ffprobe/ffmpeg` 解帧；350ms 暂停零漂移；Reset 零残留) | PASS (已查看 `contact-sheet.png` 及 4K 原分辨率 `3840x2160` 图；虚线解析范围与实线轨迹清晰) | PASS (`btn-step`×3、`simSpeed`、`v0Ratio` 手柄、`r1Ratio` 实时公式拖拽、`keplerSectors` 图层像素重绘、缩放复位、随动系 `r₁`、示波器回放、3D 实播+拖拽+2D 连续) | PASS (保持精确逃逸阈值与开轨只缩小不放大相机约束) | **CANDIDATE_STRICT_PASS** |
| `binary-lagrange-roche` | PASS (`t=0`、`mid-corotating τ=2.67`、`full-synodic τ=6.67 > 2π`、退出保留) | PASS (`1024×576@DPR2`、`1024×768` 投影、`720×1280` 竖屏、`3840×2160` 4K；零公式溢出) | PASS (独立纯 JS 布伦特求根 `L₁–L₅` 核验；雅可比积分 `|C-C₀|<1e-6`；共转轨迹按逐点时刻变换) | PASS (原生 RAF + 云端 `ffprobe/ffmpeg` 解帧；350ms 暂停零漂移；Reset 零残留) | PASS (已查看 `contact-sheet.png`、`1024x768` 投影原图、`3d-played-orbited.png`；`M₁/M₂/L₁–L₅` 清晰无叠) | PASS (`btn-step`×3、`simSpeed`、`massRatioQ` 实时公式拖拽、`rocheIsolines` & `corotatingView` 开关切换、缩放复位、测量单位 `a`、示波器回放、3D 实播+拖拽+2D 连续 + Story Beat 4) | PASS (圆型限制性三体 RK45 + 精确有限核心势，与 `engine.test.ts` 一致) | **CANDIDATE_STRICT_PASS** |

- **金图对比摘要**（已读取 `docs/ui-benchmark/01_workbench_em.png` ~ `04_fullscreen_3d.png`）：M10 工作台顶栏、折叠导航轨、272px 右侧毛玻璃控制台、纯净舞台、全屏演示浮窗与 3D 空间光晕/星体质感与四张金图风格一致，且物理量纲与公式精度严格对齐课程标准。

---

## 5. 口径边界、未执行项与 Sol 集成待办
1. **本地 vs 云端产物说明**：本地受无 `GITHUB_TOKEN` 与无 `gh` CLI 限制，未从 GitHub 下载 `47365926469` 的 ZIP 字节；云端 7/7 Job 与 `ffprobe/ffmpeg` 视频解帧均由 GitHub Actions 实时构建并严格校验退出码 0，本地已对同一源码（`plugin.ts` 完全一致的构建）在 `PHYSFORGE_M10_NO_VIDEO=1` 下完成全部 5 项严格脚本与多模态原图目视审查。
2. **明确排除项 / `NOT_RUN`**：
   - 真实物理显示器 / iPad / 教室投影仪硬件实测与无系统 CJK 字体真机实测：**`NOT_RUN`**（当前均为无头 Chromium CSS 视口与已验证 CJK 字体环境）。
   - 除 `astro-orbital-mechanics` 外的其余 42 个模型、BYOK 实钥、全局 L3 封板、合并 `main`、部署发布：**不在本任务范围**。
3. **提请 Sol 独立二审与集成**：
   - 审核分支 `cloud/v4-chat-hydrogen-m10-strict`（产品 `5b29924` / 验证 `5e3e365`）与 `run 47365926469` 产物，决定是否将 `simulations/astro-orbital-mechanics/plugin.ts` 与 `rocheFraming.test.ts`（及本严格验收脚本/工作流）集成并推进全局台账的 `astro-orbital-mechanics` 4 行严格状态。
