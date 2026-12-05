# PhysForge V4 — 第二批六模型取景与可读性专项实证报告

- **施工分支**：`assist/v4-reference-model-framing-gemini`
- **任务书基线**：`eee1da0aa1ca1e0a50e994c8284d8d588637f6fa`
- **审计覆盖**：6 个独占模型 × 20 预设 × 5 视口（`1024×571`、`1920×1080`、`3840×2160`、`390×844 DPR=2`、`1920×1080 投影白底`）= **100 组运行矩阵 / 171 张实机截图**，`issues = 0`。
- **环境说明**：GitHub CLI (gh) is unavailable in the local Windows environment, so historical CI artifact ZIPs (run 47496481859 / 47497612178) could not be fetched directly. Fresh multi-resolution real-browser baseline and post-fix captures were recorded exclusively for the 6 assigned models.

## 一、六模型逐项诊断与工程修复摘要

### B5 · `builder-custom-ode-lab`
- **修改文件**：`simulations/builder-custom-ode-lab/plugin.ts`
- **视觉诊断**：1024x571 工作台有效舞台占空比仅 6.29%（1920x1080 仅 9.29%），defaultView 缩放被硬上限 0.9 截断；开普勒椭圆远地点 r2≈2.91m 超出原 phaseExtent=2.8；4K 下轴标签锁死 12px 且无网格刻度与障碍避让。
- **工程修复**：重写 phaseBounds 与 computeB5DefaultView 按真实相空间/轨道包络及安全车道自适应计算缩放与居中偏移；接入 classroomMarkScale、参考网格、坐标轴箭头与刻度、实时相点/轨道读数及 resolveAndDrawLabels(..., hostLabelObstacles)。
- **实测占空比变化（默认预设 `1024×571` 工作台）**：面积占空比 `6.29%` → `7.50%`；`1920×1080` 人工拖拽+滚轮缩放验证 `112%`。
- **4K 实机证据（`3840×2160`）**：`B5_harmonic-undamped_3840x2160__studio.png`（SHA256: `230d3549f1afc664…`）

### T01 · `thermo-piston-gas-laws`
- **修改文件**：`simulations/thermo-piston-gas-laws/plugin.ts`
- **视觉诊断**：1024x571 工作台下 defaultView 仅固定 scale=1.12，底部标签 V0=5.0 L · T=260.0 K 与横轴 V / L 落入 y≈470px，直接被底部示波器上沿（y=431px）遮挡。
- **工程修复**：新增 computeT01DefaultView 区分工作台示波器占用车道与全屏/无示波器模式；接入 classroomMarkScale 与 viewport.hostLabelObstacles 避让，恢复完整底部读数与高分屏清晰度。
- **实测占空比变化（默认预设 `1024×571` 工作台）**：面积占空比 `20.91%` → `20.91%`；`1920×1080` 人工拖拽+滚轮缩放验证 `112%`。
- **4K 实机证据（`3840×2160`）**：`T01_cylinder-pin-detach_3840x2160__studio.png`（SHA256: `4385c61ae2d2b14b…`）

### C02 · `comp-chaos-normal-coriolis`
- **修改文件**：`simulations/comp-chaos-normal-coriolis/geometry.ts`、`simulations/comp-chaos-normal-coriolis/plugin.ts`
- **视觉诊断**：1024x571 工作台下双摆底部状态行紧贴示波器上沿；3840x2160 4K 下庞加莱截面与坐标轴标签被硬上限锁死在 14px。
- **工程修复**：扩充 advancedBounds 上下安全边距避免贴边；引入 classroomMarkScale 解除 4K 字号 14px 上限并等比缩放线宽与圆点尺寸。
- **实测占空比变化（默认预设 `1024×571` 工作台）**：面积占空比 `19.36%` → `18.80%`；`1920×1080` 人工拖拽+滚轮缩放验证 `112%`。
- **4K 实机证据（`3840×2160`）**：`C02_chaos-double-pendulum_3840x2160__studio.png`（SHA256: `d23d4abf7c1bff5d…`）

### X02 · `exp-electrical-error-lab`
- **修改文件**：`simulations/exp-electrical-error-lab/plugin.ts`
- **视觉诊断**：1024x571 与宽屏工作台下固定 scale=0.83 导致水平留白过多（占空比 28.4%~29.9%）；元件标注与刻度字号被钳位在 9~12px，在 1024 与 4K 下可读性不足。
- **工程修复**：重写 defaultView 按可用工作台安全车道自适应缩放并水平居中；引入 classroomMarkScale 解除 9~12px 极小字号钳位。
- **实测占空比变化（默认预设 `1024×571` 工作台）**：面积占空比 `29.88%` → `32.67%`；`1920×1080` 人工拖拽+滚轮缩放验证 `112%`。
- **4K 实机证据（`3840×2160`）**：`X02_emf-voltmeter-across-source_3840x2160__studio.png`（SHA256: `d2676c49caf173cb…`）

### T02 · `thermo-cycles-kinetic-md`
- **修改文件**：`simulations/thermo-cycles-kinetic-md/plugin.ts`
- **视觉诊断**：3840x2160 4K 分辨率下 anchoredDiagramTextLayout 未传入响应式 fontPx，所有表头、热功账本数字与坐标轴刻度均锁死在 12px。
- **工程修复**：在 renderCanvas 中基于 mapper.ppm 与 textSlot.widthWorld 动态计算响应式 fontPx（严格受单元格世界宽度约束，保持 classroomLabels.test.ts 全绿）。
- **实测占空比变化（默认预设 `1024×571` 工作台）**：面积占空比 `16.47%` → `16.47%`；`1920×1080` 人工拖拽+滚轮缩放验证 `112%`。
- **4K 实机证据（`3840×2160`）**：`T02_kinetic-md-300-maxwell_3840x2160__studio.png`（SHA256: `45bc5549b979c7a8…`）

### C03 · `comp-relativity-quantum-tunneling`
- **修改文件**：`simulations/comp-relativity-quantum-tunneling/plugin.ts`
- **视觉诊断**：3840x2160 4K 分辨率下所有波包与时空光锥标签被硬上限锁死在 14px，高分屏线条与标尺偏细。
- **工程修复**：引入 classroomMarkScale 解除 4K 字号 14px 硬上限并按视口密度强化波包与光锥线宽。
- **实测占空比变化（默认预设 `1024×571` 工作台）**：面积占空比 `24.94%` → `24.94%`；`1920×1080` 人工拖拽+滚轮缩放验证 `112%`。
- **4K 实机证据（`3840×2160`）**：`C03_tdse-sub-barrier-tunneling_3840x2160__studio.png`（SHA256: `9b1259296c149962…`）

## 二、限制与说明
- 本批六个模型均属于综合/计算/实验/热学扩展模块，在 `docs/ui-benchmark/` 四张概念图中无一对一直接原图，严格遵循原图统一设计语言（中性深灰背景、青绿/亮蓝/琥珀色阶、清晰等宽数值与白底投影模式）进行取景与可读性增强，不宣称逐像素对应概念图。
- 全部物理方程、积分步进器、参数范围、实验数据、坐标映射及公共 UI/相机/求解器均保持零修改；`1920×1080` 下验证用户手动拖拽平移与滚轮缩放后镜头不会被自动适配抢回。
