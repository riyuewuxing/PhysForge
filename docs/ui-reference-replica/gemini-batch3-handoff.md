# PhysForge V4 — Gemini 第三批 19 模型取景与可读性专项交接单

- **运行状态**：`RUNNING`（工作包 A 全部 8 个模型已完成修复、测试、多分辨率实机浏览器验收并持久化；即将连续推进工作包 B 6 模型与工作包 C 5 模型）
- **目标仓库**：`riyuewuxing/PhysForge`（`visibility=public`，公开仓标准构建链路）
- **独立施工分支**：`assist/v4-reference-model-framing-gemini-batch3`
- **隔离工作树**：`scratch/wt-gemini-v4-batch3`
- **任务书基线提交**：`ebac22fca1f45243e3d36419847b53fb038c6013`（代码基线 `ab29326a79bde963e4ccf1adb634176d4ad5aaf8`）
- **当前产品提交 SHA**：`PENDING_COMMIT_PKGA`（本交接单随工作包 A 代码一并提交推送）
- **合并与部署状态**：未合并 `main`，未触碰 Sol 分支与公共文件，未执行部署或发布。

---

## 一、总体分包进度（19 / 19 模型规划）

- [x] **工作包 A（8 模型）**：`M01`、`M10`、`M11`、`E02`、`E09`、`S02`、`S04`、`N03` — **已完成修复与多分辨率实机浏览器验收**
- [ ] **工作包 B（6 模型）**：`N01`、`N02`、`O01`、`S01`、`W01`、`W02`（含 `W02` `fdtd-overlap-invalid` 坐标对齐定向复现与修复） — **待施工**
- [ ] **工作包 C（5 模型）**：`M02`、`M03`、`M07`、`E07`、`E08` — **待施工**

---

## 二、工作包 A（8 模型）逐模型诊断与实际修复明细

严格遵守独占目录边界，零修改 `App.tsx`、`SimulationStage.tsx`、公共相机/CSS/求解器、旗舰模型及 Sol 负责模型：

| 模型代号 | 模型 ID | 处置结论 | 修改源文件 | 诊断依据与实际工程修复摘要 |
|---|---|---|---|---|
| **M01** | `mech-kinematics-chase` | `NO_CHANGE` | 无 | 已具备 `chaseMarkScale` 与 `chaseFitViewport`，3 个预设 × 5 视口实机截图（含 `1024×571`、`3840×2160`、`390×844 DPR=2`、白底投影）显示双车、标尺与事件标签无遮挡、字号清晰，按规则不凑改动。 |
| **M10** | `astro-orbital-mechanics` | `NO_CHANGE` | 无 | 已具备 `classroomMarkScale`、`presentationReadoutArea` 自适应换行与 `resolveAndDrawLabels(..., obstacles)`，4 个预设 × 5 视口实机核验均完整居中无重叠。 |
| **M11** | `mech-shm-resonance` | `NO_CHANGE` | 无 | 已具备 `classroomMarkScale`、归一化参考圆卡片与 `bobStudioFit` 安全车道适配，6 个预设 × 5 视口实机核验无遮挡或小字退化。 |
| **E02** | `em-capacitor-millikan` | **已修并实机验毕** | `simulations/em-capacitor-millikan/layout.ts` | 扩展 4K 响应式字号增益 `boost` 至密立根油滴与上极板接地预设（`p.oilDropEnabled \|\| p.groundMode === 'top'`），使 4K 分辨率下极板电势、场强与油滴标签提升至 `21–22px`，同时完整保留既有单元回归测试对 `capacitor-reversed-polarity` 与 `capacitor-reference-double-gap` 的 `13px` 断言。 |
| **E09** | `em-lc-rlc-oscillation` | `NO_CHANGE` | 无 | 已具备 `classroomMarkScale` 增强与 `drawAnchoredDiagramText` 槽位约束，9 个预设 × 5 视口实机核验通过且既有 7 套课堂回归测试全绿。 |
| **S02** | `stse-em-devices-suite` | **已修并实机验毕** | `simulations/stse-em-devices-suite/plugin.ts` | 补充纯视口比例对称 `computeS02DefaultView`（不猜测宽高或硬编码 `296px`），全器件接入 `classroomMarkScale` 缩放标题/终端/cue 文字、磁感线点半径、矢量箭头与线宽（1080p 摘要提升至 `17px`、4K 提升至 `22px`）。 |
| **S04** | `stse-gravity-assist-rendezvous` | **已修并实机验毕** | `simulations/stse-gravity-assist-rendezvous/plugin.ts` | 新增纯视口比例对称 `computeS04DefaultView`（不假设固定面板像素）确保独立与重置初始视口居中；交会模式下“中心体（符号）”圆点与字号随 `entityMark` 缩放，并在 `obstacles` 中合并 `viewport.hostLabelObstacles ?? []`。 |
| **N03** | `modern-nuclear-recoil-decay` | **已修并实机验毕** | `simulations/modern-nuclear-recoil-decay/plugin.ts` | 新增 `computeN03DefaultView`，修复 `1024×571` 工作台下磁云室底部图例（`实线：出射粒子；虚线：反冲子核`）被示波器遮挡问题；磁云室、半衰期蒙特卡洛与链式倍增三模式全部接入 `classroomMarkScale` 缩放字号与轨迹线宽，并传入 `viewport.hostLabelObstacles ?? []`。 |

---

## 三、工作包 A 质量门禁与实机浏览器验收证据

1. **定向 Vitest 单元测试**：
   - 关联 33 个测试文件 / 262 项用例全部通过（`exit_code=0`）。
   - `simulations/coordinate-alignment.test.ts` 中工作包 A 全部 8 个模型平移与 2 倍缩放映射全部通过（`exit_code=0`）。
2. **TypeScript 类型与生产构建**：
   - `pnpm --filter @physforge/web typecheck`（`tsc --noEmit`）退出码 `0`。
   - `pnpm --filter @physforge/web build` 成功，首屏主包 gzip `328.97 kB`（`< 350 KB` 预算）。
3. **真实无头 Chromium 多分辨率动态验收**：
   - 独立审计脚本：`scripts/ui-reference-gemini-batch3-audit.mjs`、汇总脚本：`scripts/ui-reference-gemini-batch3-summarize.mjs`。
   - 完整脱敏指标账本（含视口 CSS 尺寸、DPR、前景 bbox、占空比、截图相对路径与 SHA256）：`docs/ui-reference-replica/gemini-batch3-audit.json`（`pkgA-baseline` 129 组、`pkgA-final` 215 组全 presets × 5 视口矩阵，`errorCount: 0`，零 `pageerror`、零外部网络请求，含 `1920×1080` 人工拖拽与滚轮缩放不抢镜头校验及多模态看图核验）。
