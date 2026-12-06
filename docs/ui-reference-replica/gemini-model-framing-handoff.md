# PhysForge V4 — Gemini 第二批六模型取景与可读性专项交接单

- **运行状态**：`STOPPED`
- **目标仓库**：`riyuewuxing/PhysForge`
- **独立施工分支**：`assist/v4-reference-model-framing-gemini`
- **隔离工作树**：`D:\project code\44-PhysForge\scratch\wt-gemini-v4-model-framing`
- **任务书提交基线**：`eee1da0aa1ca1e0a50e994c8284d8d588637f6fa`（基线 `3ba3fe374433816424d27cb4d5a805cd1a17bdaf`）
- **实际产品交付 SHA**：`24e130c870131366f3ce66c8773ccb4a91020187`
- **交接文档提交 SHA**：见 `origin/assist/v4-reference-model-framing-gemini` 分支最新提交（紧随 `24e130c870131366f3ce66c8773ccb4a91020187`）
- **合并与部署状态**：未合并 `main`，未触碰 Sol 分支，未执行部署或发布；全部成果已推送至 `origin/assist/v4-reference-model-framing-gemini` 待 Sol 验收。

---

## 一、六模型工程状态与修改源文件清单

严格遵守独占目录边界，仅修改以下 6 个目标仿真目录下的 7 个源文件，零修改公共 UI、公共相机、`SimulationStage.tsx`、`presentationCamera.ts`、物理引擎求解器及未分配模型：

| 模型代号 | 模型 ID | 状态 | 具体修改源文件 | 诊断与实际工程修复摘要 |
|---|---|---|---|---|
| **B5** | `builder-custom-ode-lab` | **已修并实机验毕** | `simulations/builder-custom-ode-lab/plugin.ts` | 重写 `phaseBounds` 与 `computeB5DefaultView`，基于简谐/受驱振幅速度包络、开普勒椭圆远地点 $r_2=2a-r_0$ 与非线性单摆能量上界自适应填满安全车道，解除原 `.9` 缩放硬上限（用户拖拽与滚轮缩放后镜头不被抢回）；引入 `classroomMarkScale` 增强 4K 字号与标记光晕，补充参考网格、坐标轴箭头与刻度、实时相点/轨道坐标气泡，接入 `resolveAndDrawLabels(..., viewport.hostLabelObstacles ?? [])`。 |
| **T01** | `thermo-piston-gas-laws` | **已修并实机验毕** | `simulations/thermo-piston-gas-laws/plugin.ts` | 新增 `computeT01DefaultView` 区分工作台示波器占用车道与全屏/无示波器模式，修复 `1024×571` 下底部 `V₀=5.0 L · T=260.0 K` 与 `V / L` 被示波器遮挡；接入 `classroomMarkScale` 与 `hostLabelObstacles` 避让，保持清爽无黑底框的文字排版。 |
| **C02** | `comp-chaos-normal-coriolis` | **已修并实机验毕** | `simulations/comp-chaos-normal-coriolis/geometry.ts`<br>`simulations/comp-chaos-normal-coriolis/plugin.ts` | 扩充 `advancedBounds` 上下安全边距避免双摆底部主值角距行贴近示波器上沿；引入 `classroomMarkScale` 解除 4K `14px` 字号硬上限并按视口密度缩放线宽与圆点尺寸。 |
| **X02** | `exp-electrical-error-lab` | **已修并实机验毕** | `simulations/exp-electrical-error-lab/plugin.ts` | 重写 `defaultView` 按可用工作台安全车道自适应缩放并水平居中（`1920×1080` 面积占空比 `28.98% → 37.39%`，`3840×2160` `28.36% → 39.73%`）；引入 `classroomMarkScale` 解除 `9–12px` 极小字号钳位，提升电路元件与游标卡尺/螺旋测微器刻度可读性。 |
| **T02** | `thermo-cycles-kinetic-md` | **已修并实机验毕** | `simulations/thermo-cycles-kinetic-md/plugin.ts` | 在 `renderCanvas` 中根据 `mapper.ppm` 与 `textSlot.widthWorld` 动态计算响应式 `fontPx`（严格受单元格世界宽度约束，保持 `classroomLabels.test.ts` 全绿），解决 `3840×2160` 4K 分辨率下所有表头与热功账本数字锁死 `12px` 的问题。 |
| **C03** | `comp-relativity-quantum-tunneling` | **已修并实机验毕** | `simulations/comp-relativity-quantum-tunneling/plugin.ts` | 引入 `classroomMarkScale` 解除 4K `14px` 字号硬上限并按视口密度强化波包与时空光锥线宽。 |

- **新增独立审计与汇总工具**：
  - `scripts/ui-reference-gemini-model-audit.mjs`（多分辨率真实浏览器采图、前景占空比测算、动态演进与人工拖拽/滚轮缩放交互验证脚本）
  - `scripts/ui-reference-gemini-model-summarize.mjs`（实机审计指标汇总与报告生成器）
- **新增证据文档**：
  - `docs/ui-reference-replica/gemini-model-framing-audit.json`（100 组终版运行矩阵与 171 张实机截图完整指标、SHA256 与 DPR 记录）
  - `docs/ui-reference-replica/gemini-model-framing-report.md`（六模型前后对比与工程说明报告）

---

## 二、质量门禁与多分辨率实机证据位置

1. **定向 Vitest 单元测试**：
   - `simulations/builder-custom-ode-lab/engine.test.ts`（13/13）
   - `simulations/comp-chaos-normal-coriolis/engine.test.ts`（22/22）
   - `simulations/comp-relativity-quantum-tunneling/engine.test.ts`（15/15）
   - `simulations/exp-electrical-error-lab/engine.test.ts`（19/19）+ `parallel-luna-reference.test.ts`（2/2）
   - `simulations/thermo-piston-gas-laws/engine.test.ts`（17/17）
   - `simulations/thermo-cycles-kinetic-md/engine.test.ts`（18/18）+ `classroomLabels.test.ts`（8/8）
   - `simulations/catalog.test.ts`（44/44）+ `simulations/wave-c-interaction.test.ts`（2/2）
   - `simulations/coordinate-alignment.test.ts` 中全部 6 个目标模型拖拽/缩放零漂移通过（注：全仓测试中另 2 个非分配模型 `mech-projectile-coupling` 与 `wave-2d-ripple-fdtd` 的既有基线断言失败与本批修改无关，未触碰其文件）。
2. **TypeScript 类型检查与生产构建**：
   - `pnpm --filter @physforge/web typecheck`（`tsc --noEmit`）退出码 `0`。
   - `pnpm --filter @physforge/web build` 成功，首屏主包 gzip `328.98 kB`（`< 350 KB` 预算）。
3. **真实浏览器多分辨率截图证据（本地工作树保留）**：
   - 基线截图：`artifacts/ui-reference-gemini-model-audit/baseline/`、`artifacts/ui-reference-gemini-model-audit/baseline-part2/`
   - 终版全预设截图：`artifacts/ui-reference-gemini-model-audit/final-b5/`、`final-c02/`、`final-c03/`、`final-x02/`、`final-t01/`、`final-t02/`（覆盖 `1024×571`、`1920×1080`、`3840×2160`、`390×844 DPR=2`、`1920×1080` 投影白底，含工作台、全屏演说、动态演进及 `1920×1080` 人工拖拽+滚轮缩放验证，共 171 张截图、`0` 页错、`0` 外网请求）。

---

## 三、每项限制与说明

1. **历史 CI Artifact 获取限制**：本地 Windows 环境未安装 GitHub CLI（`gh`），无法直接拉取云端 run `47496481859` 与 `47497612178` 的历史 ZIP 附件；已按任务书要求如实记录该缺口，并针对负责的 6 个模块重新采集了多分辨率实机基线与修复后截图。
2. **非原图直接对应声明**：`B5`、`C02`、`C03`、`X02`、`T01`、`T02` 在 `docs/ui-benchmark/` 四张概念图中没有直接对应的原图画面，本批修复严格遵循原图统一设计语言（中性深灰背景、青绿/亮蓝/琥珀色阶、清晰等宽数值与白底投影对比度）进行取景与可读性优化，不宣称逐像素对应概念图。
3. **物理与交互零篡改声明**：未修改任何物理微分方程、积分步进器、参数范围、实验数据、坐标映射函数，未使用全局 CSS transform 或假造轨迹；验证用户手动拖拽平移与滚轮缩放后镜头锁定不被自动取景抢回。
