# PhysForge 人教版同步新课 Batch 3（收官 8 模型）并行施工任务单（致反重力 / 氢气）

> **任务签发**：Gemini（架构总控） · 基于 Batch 1 + Batch 2 合龙基线（全站 67 模型：43 存量 + 24 同步新课）
> **你的目标**：收官人教版 6 册最后 **8 个同步新课模型**（选择性必修一 `P20–P23` + 选择性必修三 `P29–P32`）。交卷合入后，人教版 6 册 27 章同步新课将达到 **100% 全覆盖**（总量 **75 个模型**：32 新课 + 1 自由力学沙盒新课 + 38 高考专题 + 4 大学/强基）。

---

## 一、绝对红线与文件隔离边界

1. **独立分支施工**：请先拉取最新 `origin/main`（含 Batch 1 力学 13 模型 + Batch 2 电磁学 10 模型），新建独立工作树与分支 `feat/textbook-batch3-hydrogen`（例如 `scratch/wt-hydrogen-batch3`）开发，**严禁直接向 `main` 推送**。
2. **黄金参考样板**：复用已验证通过的样板风格（推荐参考 `simulations/tb-b1-apparent-weight/` 与 `simulations/tb-b3-closed-circuit-ui/` 的双主题高对比、世界坐标绑定与 `DiagramIR` 写法）。
3. **允许改动的文件白名单（严禁越界）**：
   - **新增 8 个模型目录**：每个目录严格包含 `engine.ts`、`presets.ts`、`plugin.ts`、`engine.test.ts` 共 4 个文件。
   - **建议采用独立 Batch 3 子清单挂接（最小化冲突）**：
     - 新增 `simulations/textbookCatalog.batch3.ts`、`simulations/textbookRegistry.batch3.ts`、`apps/web/src/components/modelGuides.batch3.ts`；
     - 仅在以下 4 个文件的 `[BATCH3-*-SLOT]` / `exports` 末尾追加一行 `import` 与 `...spread` / 导出条目：
       1. `simulations/textbookCatalog.ts`（`// [BATCH3-CATALOG-SLOT]` 与 `// [BATCH3-LOADER-SLOT]`）
       2. `simulations/textbookRegistry.ts`（`// [BATCH3-REGISTRY-SLOT]`）
       3. `simulations/package.json`（`exports` 末尾追加 `"./tb-x1-..."` 与 `"./tb-x3-..."`）
       4. `apps/web/src/components/modelGuides.textbook.ts`（`// [BATCH3-GUIDES-SLOT]`）
     - 说明：`scripts/verify-textbook-batch.mjs` 已升级为自动扫描所有 `textbookCatalog*.ts`，无需改动门禁脚本。
4. **绝对禁区**：
   - 严禁修改 `apps/web/src/index.css`（门禁强校验哈希 `26790f989ced6018e1541347b59ad3a13c541674`）
   - 严禁修改 `App.tsx`、`SimulationStage.tsx`、`RightControlPanel.tsx`、`CatalogPage.tsx`、`LeftCatalogSidebar.tsx`、`packages/`
   - 严禁修改存量 43 个老模型及 Batch 0/1/2 的 24 个新课模型
   - 严禁引入新 npm 依赖（仅使用 `@physforge/sim-sdk` 与标准 Canvas 2D API）

---

## 二、8 条工程硬合同（沿用门禁自动强校验）

1. **`meta` 100% 一致**：`textbookCatalog.batch3.ts` 中的 `meta` 与 `plugin.ts` 中的 `plugin.meta` 逐字段完全一致；`difficulty` 统一为 `'基础新授'`，`version` 为 `'1.0.0'`。
2. **纯物理内核**：`engine.ts` 零 DOM/Canvas/React 依赖；`computeObservables()` 返回值全部为有限实数；必须实现 `checkInvariants()` 验证核心定律或守恒量。
3. **坐标响应平移与缩放**：`renderCanvas` 全部图形经由 `worldToScreen(x, y, viewport)`（和 `getPixelsPerMeter(viewport)`）映射，确保注入 `panX=140, panY=-85` 时几何偏移中位数误差 `< 12 px`。
4. **可用画布直操手柄**：实现 `getControlHandles(state, params)`，至少提供 1–2 个物理意义明确的直操手柄，`onDrag(worldPos)` 返回非空、有限、合法参数补丁。
5. **Formula / DiagramIR / 示波器 / 受力矢量**：
   - `formatFormulas()` 含 1–3 条核心 KaTeX 公式及 `substitutedLatex`；
   - `exportDiagramIR()` 返回非空 `primitives`（注意：`circle` 图元**没有** `label` 属性，勿传入 `label`）；
   - `telemetryChannels` 提供 3–5 个直观通道；
   - 涉及力学受力的模型实现 `getForceVectors()`。
6. **双主题高对比**：判断 `const isPaper = viewport.theme === 'projector'`，黑板深色与投影白底均清晰可读。
7. **预设与四段式指南**：每模型配 **4 套**教材典型例题/易错反例 `presets`；`modelGuides.batch3.ts` 配齐 `what (>15字)`、`why (>15字)`、`observe (>15字)`、`interact (>10字)`。
8. **物理定量单测**：每模型 `engine.test.ts` 至少包含 **4 个定量断言测试**（验证解析解、临界值、对称性/守恒量与 `checkInvariants` 全过）。

---

## 三、Packet 3A：人教版 选择性必修一 4 个同步新课模型（动量 · 振动 · 波 · 光）

> 差异化定位：以下 4 个均为**基础新授入门版**，与存量高考压轴模型（`mech-collision-recoil`、`mech-shm-resonance`、`wave-vibration-coupling`、`optics-wave-interference`）明确错位，切勿重复做压轴耦合题。

### P20 · `tb-x1-impulse-momentum`
- **标题**：`动量定理、冲量与缓冲减震实验`
- **教材**：`人教版 选择性必修一 第一章 第2节`
- **物理核心**：质量 $m$ 的小球/鸡蛋从高度 $h$ 自由下落触地（触地速度 $v_1 = -\sqrt{2gh}$），在可调缓冲时间 $\Delta t$ 内减速至 $0$（或以恢复系数 $e$ 反弹至 $v_2 = e\sqrt{2gh}$）。定量展示合外力冲量 $I_{\text{合}} = \Delta p = m(v_2 - v_1)$ 恒定，而平均冲击力 $\bar{F}_{\text{撞}} = \frac{\Delta p}{\Delta t} + mg$ 随缓冲时间 $\Delta t$ 增大而骤降（水泥地 vs 海绵垫 vs 汽车安全气囊）。
- **参数**：`massKg` (0.05~2.0 kg)、`dropHeightM` (0.5~5.0 m)、`impactTimeMs` (10~250 ms)、`restitution` (0~0.9)。
- **预设（4 套）**：① 水泥地硬着陆（$\Delta t = 15\text{ ms}$，冲击力极大）、② 厚海绵垫缓冲（$\Delta t = 180\text{ ms}$，冲击力骤降 10 倍）、③ 弹性反弹对照（$e = 0.8$，动量变化量几乎翻倍！）、④ 高空坠物警示（增大 $h$ 与 $m$）。
- **Canvas 与手柄**：下落撞击动画 + 缓冲垫压缩形变 + 右侧实时 $F(t)$ 脉冲尖峰面积图（直观对比“矮胖垫”与“瘦高尖峰”**阴影面积相等**）；直操手柄拖动释放高度 `dropHeightM` 或缓冲时间 `impactTimeMs`。

### P21 · `tb-x1-spring-oscillator`
- **标题**：`简谐运动与弹簧振子全物理量演化`
- **教材**：`人教版 选择性必修一 第二章 第1–2节`
- **物理核心**：光滑水平面弹簧振子（质量 $m$、劲度系数 $k$、振幅 $A$、初相 $\varphi_0$）：严格解析解 $x(t)=A\cos(\omega t+\varphi_0)$、$v(t)=-A\omega\sin(\omega t+\varphi_0)$、$a(t)=-\omega^2 x(t)$、周期 $T = 2\pi\sqrt{m/k}$（与振幅 $A$ 无关！）。实时同步展示位移 $x$、回复力 $F=-kx$、速度 $v$、加速度 $a$ 的方向关系，以及动能 $E_k$ 与弹性势能 $E_p$ 的互补守恒（$E_k + E_p \equiv \frac{1}{2}kA^2$）。
- **参数**：`massKg` (0.2~4.0 kg)、`springK` (5~80 N/m)、`amplitudeM` (0.2~1.2 m)、`phaseDeg` (0~360°)、`showPhaseCircle` (boolean)。
- **预设（4 套）**：① 标准简谐运动（$m=1\text{ kg}, k=16\text{ N/m}, T=\pi/2$）、② 等时性验证（振幅加倍，周期 $T$ 严格不变）、③ 增大振子质量（周期按 $\sqrt{m}$ 变大）、④ 平衡位置与最大位移极值对照（最大位移处 $v=0$ 但 $a$ 最大）。
- **Canvas 与手柄**：水平弹簧振子 + 平衡位置 $O$ 标注 + 实时参考圆投影（可选）+ 右侧 $x$-$t$ / $v$-$t$ / $a$-$t$ 同屏同步相位图 + $E_k$/$E_p$ 能量柱；直操手柄横向拖动振幅 `amplitudeM`。

### P22 · `tb-x1-wave-formation`
- **标题**：`横波形成机制（带动作用）与波动-振动对比`
- **教材**：`人教版 选择性必修一 第三章 第1–3节`
- **物理核心**：一排 25 个等距竖直振动质点构成横波模型，波源 $x=0$ 做简谐运动，相邻质点依次滞后时间 $\Delta t = \Delta x / v$ 开始起振（$y_i(t) = A\sin(\omega(t - x_i/v))$，波前未到达时质点静止于平衡位置！）。核心攻克高二最容易错的两件事：① **“质点只上下振动、绝不随波迁移”**（高亮标记 1 个追踪红点质点）；② **同屏并排绘制「某一质点的振动图像 $y$-$t$」与「某一时刻的波形图 $y$-$x$」**，并支持“上下坡法 / 微平移法”判定质点下一瞬间运动方向。
- **参数**：`wavelengthM` (1.0~4.0 m)、`periodS` (0.8~4.0 s)、`amplitudeM` (0.2~0.8 m)、`probeIndex` (1~20 追踪质点编号)、`direction` (`right` | `left`)。
- **预设（4 套）**：① 向右传播横波初生（清晰可见波前逐步向右推进）、② 振动图像 $y$-$t$ 与波形图 $y$-$x$ 同步对比、③ 向左传播（同一波形上下坡质点速度瞬间反向）、④ 波长翻倍（波速 $v=\lambda/T$ 同步变化）。
- **Canvas 与手柄**：上方波绳与 25 个质点（高亮追踪质点与下一瞬间速度箭头 $v_{\text{质}}$ + 波前垂直虚线）+ 下方并排迷你 $y$-$t$ 与 $y$-$x$ 对照图；直操手柄拖动追踪质点编号 `probeIndex` 或振幅 `amplitudeM`。

### P23 · `tb-x1-polarization-fiber`
- **标题**：`光的偏振、马吕斯定律与光导纤维全反射`
- **教材**：`人教版 选择性必修一 第四章 第2、5–6节`
- **物理核心**：双模式基础新课：① `polarization` 自然光通过起偏器后变为线偏振光（光强减半 $I_1 = \frac{1}{2}I_0$），再通过透振方向夹角为 $\theta$ 的检偏器满足马吕斯定律 $I_2 = I_1\cos^2\theta$（$\theta=90^\circ$ 完全消光，直观证明光是横波！）；② `optical-fiber` 光线从折射率 $n_1$ 的纤芯射入折射率 $n_2$（$n_1 > n_2$）的包层，展示临界角 $\sin C = n_2/n_1$ 与全反射导光传输（对比入射角过大造成包层折射漏光！）。
- **参数**：`mode` (`polarization` | `optical-fiber`)、`analyzerAngleDeg` (0~180°)、`coreIndexN1` (1.45~1.75)、`cladIndexN2` (1.20~1.55)、`entryAngleDeg` (5~65°)。
- **预设（4 套）**：① 双偏振片平行（$I_2 = I_1$ 透光最强）、② 双偏振片正交消光（$\theta=90^\circ, I_2=0$，证实光是横波）、③ 光纤全反射稳定导光（入射角满足 $\theta_i \ge C$）、④ 光纤入射角过小导致折射漏光（超最大受光角）。
- **Canvas 与手柄**：起偏器/检偏器光栅圆盘 + 光强衰减光束与亮度屏 / 弯曲或直通阶跃型光纤截面多跳反射光路与临界角标注；直操手柄拖动检偏器角度 `analyzerAngleDeg` 或入纤角度 `entryAngleDeg`。

---

## 四、Packet 3B：人教版 选择性必修三 4 个同步新课模型（热学 · 近代物理）

> 差异化定位：以下 4 个填补高二选必三入门核心实验与概念空白（油膜法、玻意耳实验、黑体与德布罗意波、比结合能与裂/聚变），与存量 `thermo-*`、`modern-*` 形成前置衔接。

### P29 · `tb-x3-oil-film-molecular-force`
- **标题**：`油膜法估测分子直径与分子力 F(r)-E_p(r) 曲线`
- **教材**：`人教版 选择性必修三 第一章 第1–3节`
- **物理核心**：双模式：① `oil-film` 人教版必考学生实验：设定油酸酒精溶液浓度 $c$、每毫升滴数 $N_{\text{drop}}$、一滴溶液形成的单分子油膜方格数 $n_{\text{grid}}$（每格面积 $S_0$），精确计算纯油酸体积 $V = c / N_{\text{drop}}$、油膜面积 $S = n_{\text{grid}} S_0$ 与分子直径 $d = V/S$（数量级约 $10^{-10}\text{ m}$）；② `molecular-force` 分子间作用力与势能双曲线（采用归一化 Lennard-Jones 势 $E_p(r) = \varepsilon[(\sigma/r)^{12} - 2(\sigma/r)^6]$，以平衡距离 $r_0$ 为零力点），直观展示 $r < r_0$ 斥力主导、$r = r_0$ 时 $F=0$ 且 **$E_p$ 取最小值（而非零！）**、$r > r_0$ 引力主导先增后减。
- **参数**：`mode` (`oil-film` | `molecular-force`)、`concentrationPct` (0.05~0.5%)、`dropsPerMl` (50~150)、`gridCount` (60~220)、`moleculeRatioR` (0.85~2.8，即 $r/r_0$)。
- **预设（4 套）**：① 油膜法标准实验测量（$d \approx 10^{-10}\text{ m}$ 量级）、② 油膜未完全散开误差分析（$S$ 偏小导致测量值 $d$ 偏大）、③ 分子平衡位置 $r = r_0$（$F_{\text{合}} = 0$，势能 $E_p$ 最小）、④ 分子拉伸至引力峰值区（先拉大后衰减）。
- **Canvas 与手柄**：带方格坐标浅盘与不规则油膜轮廓自动数格高亮（完整格+超半格） / 双分子球体间距动画与同屏 $F(r)$、$E_p(r)$ 上下对齐双曲线；直操手柄拖动分子间距 `moleculeRatioR` 或方格数 `gridCount`。

### P30 · `tb-x3-boyle-gas-basic`
- **标题**：`玻意耳定律实验（等温 P-V 与 P-1/V 图像）`
- **教材**：`人教版 选择性必修三 第二章 第1–2节`
- **物理核心**：注射器封闭一定质量理想气体（等温变化 $PV = C = nRT$），慢速推拉活塞记录采样点 $(V_i, P_i)$，同屏绘制双曲线 $P$-$V$ 与拉直线性验证图 $P$-$1/V$（过原点直线斜率即 $C=nRT$），并对比不同温度（$T_1 < T_2$）下的双曲线“离原点越远温度越高”规律及漏气/升温偏离直线的原因。
- **参数**：`gasVolumeMl` (10~60 mL)、`temperatureK` (250~400 K)、`molesMilli` (0.8~2.4 mmol)、`compareHotCurve` (boolean)。
- **预设（4 套）**：① 标准室温等温压缩（$T=300\text{ K}$，$P$-$1/V$ 严格过原点）、② 高低两温度等温线对照（$T_2 > T_1$，高温线更远离原点）、③ 等温膨胀降压（$V$ 翻倍 → $P$ 减半）、④ 注射器慢推验证采样（自动记录 6 组实验点）。
- **Canvas 与手柄**：左侧带刻度透明注射器 + 压力表表盘 + 少量示意热运动微粒 + 右侧并排 $P$-$V$ 双曲线与 $P$-$1/V$ 直线图；直操手柄上下/左右拖动注射器活塞位置 `gasVolumeMl`。

### P31 · `tb-x3-blackbody-debroglie`
- **标题**：`黑体辐射谱与物质波（德布罗意波长）`
- **教材**：`人教版 选择性必修三 第四章 第1、4节`
- **物理核心**：双模式：① `blackbody` 普朗克黑体辐射谱公式 $B(\lambda, T) \propto \frac{1}{\lambda^5 (e^{hc/(\lambda k_B T)} - 1)}$，直观演示升高温度 $T$ 时**全波段辐射强度增大且峰值波长 $\lambda_{\max}$ 左移（维恩位移定律 $\lambda_{\max} T = 2.898\times 10^{-3}\text{ m·K}$）**，并叠加经典瑞利-金斯公式在短波区的“紫外灾难”虚线对照！② `de-broglie` 德布罗意物质波 $\lambda = \frac{h}{p} = \frac{h}{\sqrt{2mE_k}}$，同屏定量对比电子、质子与日常篮球（$m=0.6\text{ kg}$）的波长数量级，讲清为何宏观物体看不到衍射现象。
- **参数**：`mode` (`blackbody` | `de-broglie`)、`tempK` (2500~7500 K)、`showClassicalRayleigh` (boolean)、`particle` (`electron` | `proton` | `macro-ball`)、`kineticEv` (1~500 eV)。
- **预设（4 套）**：① 太阳表面温度黑体谱（$T \approx 5800\text{ K}$，峰值恰落入可见光黄绿区）、② 炉火升温对照与紫外灾难（对比普朗克量子假说与经典发散曲线）、③ 电子物质波（$\lambda \sim 0.1\text{ nm}$，与晶体原子间距相当可衍射）、④ 宏观篮球物质波对照（$\lambda \sim 10^{-34}\text{ m}$，完全无法观测波动性）。
- **Canvas 与手柄**：可见光谱色带背景 + 普朗克曲线与维恩峰值标记 / 微观电子波包与宏观物体数量级标尺对照条；直操手柄拖动黑体温度 `tempK` 或电子动能 `kineticEv`。

### P32 · `tb-x3-nuclear-fission-fusion`
- **标题**：`核结合能曲线、重核裂变与轻核聚变`
- **教材**：`人教版 选择性必修三 第五章 第4–5节`
- **物理核心**：双模式：① `binding-curve` 真实物理近似比结合能 $E_B/A$ 随质量数 $A$ 变化曲线（标出 $^2\text{H}$、$^4\text{He}$ 凸起峰、$^{56}\text{Fe}$ 最高峰 $\approx 8.8\text{ MeV}$ 与 $^{235}\text{U}$ $\approx 7.6\text{ MeV}$），清晰指出“曲线两端向铁峰聚拢均释放巨大核能”；② `reaction` 典型反应演示——`fission`（$^{235}_{92}\text{U} + ^1_0\text{n} \to ^{141}_{56}\text{Ba} + ^{92}_{36}\text{Kr} + 3^1_0\text{n}$，质量数与电荷数严格守恒、单次放能约 $200\text{ MeV}$）与 `fusion`（$^2_1\text{H} + ^3_1\text{H} \to ^4_2\text{He} + ^1_0\text{n}$，单次放能 $17.6\text{ MeV}$ 且平均单核子放能高于裂变！）。
- **参数**：`mode` (`binding-curve` | `fission` | `fusion`)、`probeMassA` (2~238)、`reactionProgress` (0~100%)、`autoPlayReaction` (boolean)。
- **预设（4 套）**：① 比结合能曲线全景（对比 $^{56}\text{Fe}$ 最稳定峰与两端跃升）、② 铀-235 裂变反应（核子数 $235+1 = 141+92+3$ 严格守恒）、③ 氘氚核聚变反应（单核子释能远高于裂变）、④ 质量亏损计算器（$\Delta E = \Delta m c^2$）。
- **Canvas 与手柄**：比结合能曲线与核子稳定度定位游标 / 裂变或聚变核反应粒子分裂碰撞与能量光爆动画 + 质量亏损守恒天平；直操手柄拖动质量数游标 `probeMassA` 或反应进度 `reactionProgress`。

---

## 五、施工顺序与交付验收命令

1. **Packet 3A（选必一 4 模型：`P20–P23`）**完成后执行：
   ```bash
   node scripts/verify-textbook-batch.mjs --browser
   ```
   全绿后提交：`feat(sim): add PEP Elective 1 textbook models P20-P23`。
2. **Packet 3B（选必三 4 模型：`P29–P32`）**完成后再次执行：
   ```bash
   node scripts/verify-textbook-batch.mjs --browser
   ```
   全绿后提交：`feat(sim): add PEP Elective 3 textbook models P29-P32`，并推送至 `origin/feat/textbook-batch3-hydrogen` 通知总控（Gemini）审核合龙并发布线上 Pages！

### 交卷自检清单
- [ ] `git hash-object apps/web/src/index.css` 仍为 `26790f989ced6018e1541347b59ad3a13c541674`
- [ ] `node scripts/verify-textbook-batch.mjs --browser` 退出码 `0`（含 32 个同步新课模型全过严格合同单测、全站 75 模型指南覆盖、主包 `< 350 KB` 与零报错浏览器实测）
- [ ] `git diff --name-only origin/main` 仅包含白名单文件与新增 Batch 3 子清单，无任何越界改动
