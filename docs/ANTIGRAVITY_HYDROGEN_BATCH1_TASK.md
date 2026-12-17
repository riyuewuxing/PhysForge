# PhysForge 人教版同步新课 Batch 1 并行施工任务单（致反重力 / 氢气）

> **任务签发**：Gemini（架构总控） · 基于 `Batch 0` 三轨底座与黄金样板 `P07: tb-b1-apparent-weight`
> **你的定位**：主力模型写手，按本任务单逐项高质高产实现 **Batch 1 剩余 13 个力学同步新课模型**（必修第一册 6 个 + 必修第二册 7 个），零破坏现有外壳、零冲突合入。

---

## 一、绝对红线与文件隔离边界（施工前必读）

1. **独立分支施工**：请基于最新 `origin/main`（含 Batch 0 底座）新建独立工作树与分支 `feat/textbook-batch1-hydrogen` 开发，**严禁直接向 `main` 强推**。
2. **黄金参考样板**：开工前先通读以下 4 个样板文件，**1:1 复刻其代码风格、坐标系写法、浅色/深色主题配色与测试规范**：
   - `simulations/tb-b1-apparent-weight/engine.ts`
   - `simulations/tb-b1-apparent-weight/presets.ts`
   - `simulations/tb-b1-apparent-weight/plugin.ts`
   - `simulations/tb-b1-apparent-weight/engine.test.ts`
3. **允许改动的文件白名单（仅限以下文件）**：
   - **新增目录**：`simulations/tb-b1-<name>/` 与 `simulations/tb-b2-<name>/`（每个模型严格包含 `engine.ts`、`presets.ts`、`plugin.ts`、`engine.test.ts` 共 4 个文件）。
   - **仅 4 个子清单槽位文件**（按槽位注释追加，严禁改原有条目）：
     1. `simulations/textbookCatalog.ts`（在 `// [HYDROGEN-BATCH1-CATALOG-SLOT]` 与 `// [HYDROGEN-BATCH1-LOADER-SLOT]` 处追加）
     2. `simulations/textbookRegistry.ts`（在 `// [HYDROGEN-BATCH1-REGISTRY-SLOT]` 处追加）
     3. `simulations/package.json`（在 `exports` 末尾追加 `"./tb-..."` 导出）
     4. `apps/web/src/components/modelGuides.textbook.ts`（在 `// [HYDROGEN-BATCH1-GUIDES-SLOT]` 处追加四段式指南：`what / why / observe / interact`）
4. **绝对禁止触碰的禁区**：
   - 严禁修改 `apps/web/src/index.css`（门禁会强校验哈希 `26790f98`）
   - 严禁修改 `apps/web/src/App.tsx`、`SimulationStage.tsx`、`RightControlPanel.tsx`、`CatalogPage.tsx`、`LeftCatalogSidebar.tsx`、`packages/`
   - 严禁修改原有的 43 个老模型与 `simulations/tb-b1-apparent-weight/`
   - 严禁引入新 npm 依赖（仅使用 `@physforge/sim-sdk` 与标准 Canvas 2D API）

---

## 二、每个模型必须满足的 8 条工程硬合同（门禁自动核验）

1. **`meta` 一致性**：`textbookCatalog.ts` 中的 `meta` 与 `plugin.ts` 中的 `plugin.meta` **逐字段 100% 相同**；`difficulty` 统一为 `'基础新授'`，`version` 为 `'1.0.0'`。
2. **纯物理内核**：`engine.ts` 零 DOM/Canvas/React 依赖；`computeObservables()` 返回的所有值必须为有限实数（绝不出 `NaN` / `Infinity`）；必须实现 `checkInvariants()` 验证核心物理定律/守恒量。
3. **坐标严格响应平移与缩放**：`renderCanvas` 中所有图形必须经由 `worldToScreen(x, y, viewport)` 和 `getPixelsPerMeter(viewport)` 映射，**严禁硬编码屏幕左上角死坐标画物理主体**（`coordinate-alignment.test.ts` 会注入 `panX=140, panY=-85` 与缩放校验）。
4. **必须有可用画布直操手柄**：每个模型必须实现 `getControlHandles(state, params)`，至少暴露 1–2 个物理意义明确的直操手柄，且 `onDrag(worldPos)` 返回非空、有限、合法的参数补丁（`wave-c-interaction.test.ts` 强校验）。
5. **受力矢量 / 示波器 / 公式 / DiagramIR 齐全**：
   - 力学涉及受力的模型必须实现 `getForceVectors()`（且不全为零）；
   - `telemetryChannels` 提供 3–5 个直观通道供底部 uPlot 示波器实时画图；
   - `formatFormulas()` 提供 2–3 条高一新课核心 KaTeX 公式（含实时数值代入 `substitutedLatex`）；
   - `exportDiagramIR()` 返回非空 `primitives`（满足 `catalog.test.ts`）。
6. **双主题高对比**：`renderCanvas` 必须判断 `const isPaper = viewport.theme === 'projector'`，在黑板深色与投影白底两种主题下文字与矢量均清晰可读。
7. **课堂预设与四段式指南**：每个模型配 **3–5 套**覆盖教材例题/实验/易错反例的 `presets`，并在 `modelGuides.textbook.ts` 配齐 `what (>15字)`、`why (>15字)`、`observe (>15字)`、`interact (>10字)`。
8. **物理单测**：每个模型 `engine.test.ts` 至少包含 **3–4 个定量断言测试**（验证解析解、临界点、守恒/误差精度）。

---

## 三、Packet 1A：人教版 必修第一册 剩余 6 个同步新课模型（优先交付）

### P01 · `tb-b1-kinematics-graphs`
- **标题**：`直线运动图像与打点纸带入门`
- **教材**：`人教版 必修第一册 第1–2章`
- **物理核心**：一维质点匀变速直线运动 $x(t)=x_0+v_0 t+\frac{1}{2}at^2$、$v(t)=v_0+at$，按打点计时器周期 $T_{\text{打点}}$（如 $0.02\text{ s}$ 或 $0.1\text{ s}$ 计数点）同步在下方纸带上记录点迹；支持单向减速刹车锁止（`brakeStop: boolean`）与自由折返对比。
- **参数**：`v0` (-10~10 m/s)、`accelA` (-6~6 m/s²)、`tickIntervalS` (0.05~0.2 s)、`brakeStop` (boolean)。
- **预设（4 套）**：① 匀速直线运动（等距点迹）、② 静止匀加速启动（点距逐差 $\Delta x=aT^2$）、③ 匀减速刹车停稳（零速锁止）、④ 匀减速至零后反向加速折返（斜率不变、位移面积正负抵消）。
- **Canvas 与手柄**：上方小车导轨 + 中部同步滚动纸带与计数点刻度 + 右侧嵌入迷你 $v$-$t$ 阴影面积预览；直操手柄拖动初速度矢量 `v0` 或加速度 `accelA`。

### P02 · `tb-b1-free-fall`
- **标题**：`自由落体、牛顿管与竖直上抛`
- **教材**：`人教版 必修第一册 第二章 第4节`
- **物理核心**：双体对照（铁球 vs 羽毛），当 `vacuumMode=true`（抽真空）两者均以 $a=g$ 同步自由落体；当 `vacuumMode=false`（含空气阻力 $f=k v$）羽毛很快达到较小收尾速度显著落后；支持 `vertical-throw` 竖直上抛模式（展示上升/下落时间与速度对称性，$H=v_0^2/(2g)$）。
- **参数**：`mode` (`newton-tube` | `vertical-throw`)、`vacuumMode` (boolean)、`dropHeightM` (5~45 m)、`v0` (0~25 m/s)、`gravityG` (1.6~12 m/s²，含月球 1.6)。
- **预设（4 套）**：① 牛顿管抽真空（羽毛与铁球同步落地）、② 牛顿管充空气（阻力导致羽毛滞后）、③ 竖直上抛运动对称性（$v_0=20\text{ m/s}$）、④ 月球重力自由落体对照（$g=1.6\text{ m/s}^2$）。
- **Canvas 与手柄**：玻璃牛顿管 + 频闪刻度尺（标注每 $0.2\text{ s}$ 下落位置比 $1:3:5:7$）+ 铁球/羽毛实时下落；直操手柄拖动释放高度 `dropHeightM` 或上抛初速 `v0`。

### P03 · `tb-b1-hooke-spring`
- **标题**：`弹力、胡克定律与弹簧串并联`
- **教材**：`人教版 必修第一册 第三章 第1–2节`
- **物理核心**：弹簧竖直悬挂挂钩码，平衡伸长量 $\Delta x = mg / k_{\text{eff}}$；支持单弹簧、两弹簧串联（$k_{\text{串}} = \frac{k_1 k_2}{k_1+k_2}$）与两弹簧并联（$k_{\text{并}} = k_1 + k_2$），并带轻微阻尼自然落稳至平衡态（$m\ddot{x} + c\dot{x} + k_{\text{eff}} x = mg$），自动记录不同钩码质量对应的 $(x, F)$ 采样点拟合成直线。
- **参数**：`config` (`single` | `series` | `parallel`)、`k1` (10~100 N/m)、`k2` (10~100 N/m)、`hookCount` (0~6 个，每个 0.5 kg)、`damping` (boolean)。
- **预设（4 套）**：① 单弹簧探究胡克定律（逐个挂钩码）、② 高刚度弹簧对比（$F$-$x$ 斜率更大）、③ 两相同弹簧串联（等效 $k/2$，伸长翻倍）、④ 两相同弹簧并联（等效 $2k$，伸长减半）。
- **Canvas 与手柄**：左侧铁架台 + 锯齿形真实伸缩弹簧 + 刻度尺标注原长 $l_0$ 与伸长量 $\Delta x$ + 右侧实时 $F$-$\Delta x$ 描点直线图；直操手柄上下拖拽钩码位置改变外力或钩码数。

### P04 · `tb-b1-friction-transition`
- **标题**：`静摩擦力与滑动摩擦力突变实验`
- **教材**：`人教版 必修第一册 第三章 第2节`
- **物理核心**：木块置于水平长木板上，水平拉力 $F_{\text{pull}}$ 随时间线性递增（或手动设定）：当 $F_{\text{pull}} \le f_{\max} = \mu_s N$ 时木块静止，$f = F_{\text{pull}}$；一旦突破 $f_{\max}$，木块启动，摩擦力瞬间突降至滑动摩擦力 $f_k = \mu_k N$（$\mu_k < \mu_s$），加速度 $a = (F_{\text{pull}} - f_k)/m$。
- **参数**：`driveMode` (`ramp` 自动递增拉力 | `manual` 手动设定拉力)、`pullForceN` (0~40 N)、`rampRateNS` (1~8 N/s)、`massKg` (1~10 kg)、`muStatic` (0.2~0.8)、`muKinetic` (0.1~0.7，引擎强制 $\mu_k \le \mu_s$)。
- **预设（4 套）**：① 拉力传感器自动拉动（见证 $f_{\max} \to \mu_k N$ 经典突降峰）、② 静摩擦平衡态（$F < f_{\max}$，静止且 $f=F$）、③ 增大正压力（加砝码，$f_{\max}$ 与 $f_k$ 同步增大）、④ 粗糙面 vs 光滑面对比。
- **Canvas 与手柄**：木板 + 木块 + 拉力传感器弹簧测力计 + 受力矢量（$F_{\text{拉}}$ 与 $f$ 实时等长/失衡对比）+ 右侧微型 $f$-$F_{\text{拉}}$ 特征曲线；直操手柄向右拖拽测力计拉环调节 `pullForceN`。

### P05 · `tb-b1-force-composition`
- **标题**：`力的合成与分解（平行四边形定则）`
- **教材**：`人教版 必修第一册 第三章 第4节`
- **物理核心**：双模式教学台：① `composition` 互成角度两分力 $F_1, F_2$（夹角 $\theta$）按平行四边形定则求合力 $F = \sqrt{F_1^2 + F_2^2 + 2F_1 F_2 \cos\theta}$，展示 $|F_1-F_2| \le F \le F_1+F_2$ 且合力可小于分力；② `incline-decompose` 斜面上物体重力 $G$ 按作用效果分解为沿斜面向下 $G_1 = G\sin\theta$ 与垂直斜面 $G_2 = G\cos\theta$。
- **参数**：`mode` (`composition` | `incline-decompose`)、`f1N` (2~20 N)、`f2N` (2~20 N)、`angleDeg` (0~180°)、`inclineDeg` (5~60°)、`massKg` (1~10 kg)。
- **预设（4 套）**：① 两分力夹角 $60^\circ$ 平行四边形合成、② 等大分力 $120^\circ$（合力等于分力）、③ 夹角变化范围验证（$0^\circ \to 180^\circ$ 合力单调减小）、④ 斜面重力按效果正交分解（$30^\circ$）。
- **Canvas 与手柄**：节点 O + 两分力彩色矢量 + 虚线平行四边形 + 合力矢量 $F$（或斜面木块 + 效果分解矩形）；画布上可**直接拖拽 $F_1$、$F_2$ 箭头端点**（或斜面倾角手柄）实时重绘平行四边形。

### P06 · `tb-b1-galileo-incline`
- **标题**：`伽利略理想斜面与牛顿第一/三定律`
- **教材**：`人教版 必修第一册 第四章 第1、3节`
- **物理核心**：双模式：① `galileo-incline` 小球从左斜面高度 $h_0$ 静止滚下经圆滑过渡冲上倾角为 $\beta$ 的右斜面（摩擦因数 $\mu$ 可调）：$\mu=0$ 时无论 $\beta$ 多小都能严格回到等高 $h_0$，$\beta \to 0^\circ$（水平面）时永远匀速直线运动；② `action-reaction` 两小车装力传感器对拉/碰撞，实时曲线严格满足 $F_{AB}(t) \equiv -F_{BA}(t)$（等大反向共线同时变化）。
- **参数**：`mode` (`galileo-incline` | `action-reaction`)、`rightAngleDeg` (0~45°)、`frictionMu` (0~0.25)、`releaseHeightM` (1~4 m)、`massRatio` (0.5~4，证明牛三与质量无关)。
- **预设（4 套）**：① 无摩擦理想双斜面（等高回归）、② 放平右斜面外推（$\beta=0^\circ$ 匀速直线运动）、③ 真实有摩擦阻力（高度逐次衰减）、④ 牛顿第三定律大小车对拉（质量不等但 $F_{AB}=-F_{BA}$ 严格对称）。
- **Canvas 与手柄**：双对接斜面与小球轨迹（标出初始高度虚线 $h_0$ 与实际到达高度）或双小车力传感器对拉；直操手柄拖动右斜面倾角 `rightAngleDeg` 或释放高度 `releaseHeightM`。

---

## 四、Packet 1B：人教版 必修第二册 7 个同步新课模型（填平第 8 章空白）

### P08 · `tb-b2-motion-composition`
- **标题**：`曲线运动条件与蜡块运动合成`
- **教材**：`人教版 必修第二册 第五章 第1–2节`
- **物理核心**：双模式：① `wax-block` 玻璃管向右匀速/匀加速移动（$v_x, a_x$）同时红蜡块沿管向上匀速上升（$v_y$），合成直线或抛物线轨迹并标出任意时刻速度切线方向与合力方向；② `river-boat` 经典小船渡河（船静水速 $v_b$、水流速 $v_w$、航向角 $\theta$、河宽 $d$），实时对比「最短时间 $t_{\min}=d/v_b$」与「最短位移垂直渡河 $\cos\theta=v_w/v_b$」。
- **参数**：`mode` (`wax-block` | `river-boat`)、`vx` (0.5~6 m/s)、`ax` (0~3 m/s²)、`vy` (0.5~6 m/s)、`boatHeadingDeg` (30~150°)、`riverWidthM` (20~80 m)。
- **预设（4 套）**：① 蜡块双匀速合成（斜直线轨迹）、② 玻璃管匀加速 + 蜡块匀速（合外力与初速不共线→抛物线）、③ 小船最短时间渡河（船头垂直河岸）、④ 小船最短位移垂直渡河（船头偏上游抵消水速）。
- **Canvas 与手柄**：玻璃管与红蜡块双轴投影点（实时留痕）或河流两岸与小船航迹速度矢量三角形；直操手柄拖动船头方向角 `boatHeadingDeg` 或玻璃管水平加速度。

### P09 · `tb-b2-projectile-basic`
- **标题**：`平抛运动规律与双球对比实验`
- **教材**：`人教版 必修第二册 第五章 第3–4节`
- **物理核心**：教材“小锤敲击弹性片”经典对比实验——A 球以 $v_0$ 水平抛出，B 球同时自由落体，C 球在下方光滑轨道以 $v_0$ 匀速运动；任意时刻严格满足 $y_A(t) \equiv y_B(t)$（竖直自由落体）且 $x_A(t) \equiv x_C(t)$（水平匀速），并同步频闪网格标注等时间间隔水平等距 $\Delta x$ 与竖直位移比 $1:3:5$。
- **参数**：`v0` (2~16 m/s)、`heightM` (5~40 m)、`gravityG` (1.6~12 m/s²)、`strobeDtS` (0.1~0.5 s)、`showReferenceBalls` (boolean)。
- **预设（4 套）**：① 三球同步对比（落地瞬间 A/B/C 三球严格交汇）、② 增大初速 $v_0$（落地时间仅由高度 $h$ 决定，水平射程成正比增大）、③ 增高抛出点 $h$（频闪 $1:3:5$ 验证）、④ 速度偏角与位移偏角关系（$\tan\alpha = 2\tan\theta$）。
- **Canvas 与手柄**：高台发射架 + A/B/C 三球同步轨迹与水平/竖直虚线投影对齐线 + 频闪点；直操手柄拖动初速度矢量 `v0` 或发射高度 `heightM`。

### P10 · `tb-b2-circular-transmission`
- **标题**：`圆周运动描述与三大传动装置`
- **教材**：`人教版 必修第二册 第六章 第1节`
- **物理核心**：同屏演示并定量对比三大机械传动模型：① `belt` 皮带不打滑传动（两轮边缘 $v_A = v_B$，$\omega \propto 1/r$，$a_n = v^2/r \propto 1/r$）；② `gear` 齿轮啮合传动（反向转动且边缘 $v_A = v_B$，齿数比等于半径比）；③ `coaxial` 同轴双轮（$\omega_A = \omega_B$，$v \propto r$，$a_n = \omega^2 r \propto r$）。
- **参数**：`mode` (`belt` | `gear` | `coaxial`)、`radiusA` (0.4~1.8 m)、`radiusB` (0.4~1.8 m)、`omegaA` (0.5~6 rad/s)。
- **预设（4 套）**：① 皮带传动（$r_A : r_B = 2 : 1$，小轮角速度翻倍）、② 齿轮啮合（转向相反、边缘线速度严格相等）、③ 同轴双轮（角速度相等、外缘线速度与向心加速度成正比）、④ 自行车链条+后轮复合传动原型。
- **Canvas 与手柄**：双转轮 + 皮带/齿轮齿形 + 边缘高亮标记点 A/B 及各自线速度切向矢量 $v$、向心加速度指向圆心矢量 $a_n$ + 比例对比卡；直操手柄拖动轮半径 `radiusB` 或转速 `omegaA`。

### P11 · `tb-b2-centripetal-banking`
- **标题**：`向心力演示器与生活中的圆周运动`
- **教材**：`人教版 必修第二册 第六章 第2–4节`
- **物理核心**：三合一基础新课模型：① `demonstrator` 教材双塔轮向心力演示器，控制变量对比左右两球 $F_n = m\omega^2 r$（标尺格数直接正比于向心力）；② `train-bank` 火车弯道内外轨倾角 $\theta$，展示设计车速 $v_0 = \sqrt{gR\tan\theta}$ 时轮缘无侧向挤压，超速挤外轨、低速挤内轨；③ `bridge` 汽车过凸形拱桥（$N = mg - mv^2/R$ 失重，临界腾空 $v=\sqrt{gR}$）与凹形桥（$N = mg + mv^2/R$ 超重）。
- **参数**：`mode` (`demonstrator` | `train-bank` | `bridge`)、`massKg` (1~5 kg)、`radiusM` (10~80 m)、`omegaRatio` (0.5~3，塔轮转速比)、`speedMps` (2~35 m/s)、`bankDeg` (2~20°)、`bridgeType` (`convex` | `concave`)。
- **预设（4 套）**：① 向心力演示器：验证 $F \propto \omega^2$（转速 2:1 → 标尺 4:1）、② 火车按设计速度平稳过弯（无侧压力）、③ 火车超速过弯（外轨提供侧向挤压）、④ 汽车过凸形拱桥临界飞离（$v=\sqrt{gR}$ 时 $N=0$）。
- **Canvas 与手柄**：按模式绘制双塔轮与竖直标尺 / 倾斜铁轨断面与轮缘侧压力箭头 / 拱桥小车受力分析；直操手柄拖动车速 `speedMps` 或塔轮角速度比。

### P12 · `tb-b2-kepler-satellites`
- **标题**：`开普勒三定律与多卫星轨道对比`
- **教材**：`人教版 必修第二册 第七章 第1–4节`
- **物理核心**：双模式入门版天体运动（区别于压轴的 M10 霍曼/拉格朗日）：① `kepler-area` 单个椭圆轨道实时周期性着色两块等时间间隔 $\Delta t$ 扫过的扇形面积，定量显示 $S_1 \equiv S_2$（开普勒第二定律）及 $a^3/T^2$ 常量；② `multi-satellite` 地球同屏运行 3 颗圆轨道卫星（近地卫星 $r_1$、中轨卫星 $r_2$、地球同步卫星 $r_3$），直观印证「高轨、低速、大周期、小向心加速度」口诀，并标注第一宇宙速度 $7.9\text{ km/s}$。
- **参数**：`mode` (`kepler-area` | `multi-satellite`)、`eccentricity` (0~0.65)、`semiMajorA` (1.2~3.0 $R_E$)、`customOrbitR` (1.1~6.6 $R_E$)。
- **预设（4 套）**：① 开普勒第二定律（近日点快 vs 远日点慢，等时扇形面积严格相等）、② 三轨卫星同屏竞速（近地 vs 中轨 vs 同步卫星）、③ 第一宇宙速度临界近地环绕、④ 调节自定义卫星轨道半径观察 $v, \omega, T, a_n$ 变化。
- **Canvas 与手柄**：中心恒星/地球 + 椭圆扇形面积填充 / 三层同心圆轨道 + 卫星实时速度矢量；直操手柄拖动卫星轨道半径 `customOrbitR` 或偏心率 `eccentricity`。

### P13 · `tb-b2-work-power-vehicle`
- **标题**：`功、功率与机车两种启动方式`
- **教材**：`人教版 必修第二册 第八章 第1–2节`
- **物理核心**：填补必修二第 8 章最核心重难点！双模式严格积分机车启动动力学：
  - `const-power` **恒定功率启动**：$P = P_{\text{额}}$，$F = \min(F_{\max}, P/v)$，$a = (F - f)/m$，速度单调递增、加速度单调减小直至 $F=f$ 达到最大速度 $v_m = P_{\text{额}}/f$；
  - `const-accel` **恒定加速度启动**：第一阶段 $F = f + ma_0$ 恒定，功率 $P = Fv$ 线性增至 $P_{\text{额}}$（此时 $v_1 = P_{\text{额}} / (f + ma_0) < v_m$，并非最大速度！）；第二阶段转入恒定功率变加速直至 $v_m = P_{\text{额}}/f$。精准捕获第一阶段转折时刻 $t_1$！
- **参数**：`mode` (`const-power` | `const-accel`)、`ratedPowerKw` (40~160 kW)、`massKg` (1000~3000 kg)、`dragForceN` (1000~5000 N)、`initAccel` (0.5~3.0 m/s²)。
- **预设（4 套）**：① 恒定功率启动（加速度不断减小的变加速至 $v_m$）、② 恒定加速度启动（先匀加速至 $v_1$ 达额功，再变加速至 $v_m$）、③ 增大阻力 $f$（最大速度 $v_m=P/f$ 明显下降）、④ 增大额定功率（高功率快速加速对比）。
- **Canvas 与手柄**：公路机车 + 牵引力 $F$ 与阻力 $f$ 动态矢量对比 + 仪表盘（瞬时速度 $v$、瞬时功率 $P/P_{\text{额}}$ 进度条、$v_1$ 与 $v_m$ 刻度线）；直操手柄拖动牵引功率或阻力大小。

### P14 · `tb-b2-energy-conservation`
- **标题**：`动能定理与验证机械能守恒定律`
- **教材**：`人教版 必修第二册 第八章 第3–5节`
- **物理核心**：填补必修二第 8 章收官核心！双模式：① `roller-track` 小球在光滑/粗糙抛物线或斜坡轨道滑行，实时动态柱状图对账动能 $E_k$、重力势能 $E_p$、摩擦生热 $Q$ 与总能量 $E_{\text{总}} = E_k + E_p + Q$（严格能量守恒，光滑时 $E_k + E_p \equiv \text{const}$）；② `drop-verify` 教材“重锤自由下落打点验证机械能守恒”实验台，按时间间隔打点并自动给出 $\Delta E_p = mg\Delta h$ 与 $\Delta E_k = \frac{1}{2}m(v_2^2 - v_1^2)$ 的逐点对照（含微小空气阻力时 $\Delta E_p$ 略大于 $\Delta E_k$ 的真实实验规律）。
- **参数**：`mode` (`roller-track` | `drop-verify`)、`releaseHeightM` (1.0~5.0 m)、`massKg` (0.5~5.0 kg)、`frictionMu` (0~0.25)、`airDrag` (0~0.08)。
- **预设（4 套）**：① 光滑曲面滑行（$E_k$ 与 $E_p$ 严格互补，机械能守恒）、② 粗糙轨道滑行（机械能减少量严格等于摩擦生热 $Q$）、③ 重锤下落打点验证机械能守恒（理想无阻）、④ 重锤下落真实阻力误差（实证 $\Delta E_p$ 略大于 $\Delta E_k$）。
- **Canvas 与手柄**：左侧平滑曲面轨道（或铁架台重锤打点纸带）+ 右侧 4 根实时动态能量柱（$E_k$ 蓝 / $E_p$ 橙 / $Q$ 红 / $E_{\text{总}}$ 绿）；直操手柄上下拖动释放高度 `releaseHeightM`。

---

## 五、施工顺序与一键验收命令

请按以下两小步推进，每步完成后执行一次门禁确保全绿：

1. **先完成 Packet 1A（必修第一册 6 个：`P01–P06`）**，然后运行：
   ```bash
   node scripts/verify-textbook-batch.mjs --browser
   ```
   全绿后提交 1 个干净 commit：`feat(sim): add PEP Book 1 textbook models P01-P06`。
2. **再完成 Packet 1B（必修第二册 7 个：`P08–P14`）**，再次运行：
   ```bash
   node scripts/verify-textbook-batch.mjs --browser
   ```
   全绿后提交 1 个干净 commit：`feat(sim): add PEP Book 2 textbook models P08-P14`，并推送至 `origin/feat/textbook-batch1-hydrogen` 通知总控（Gemini）做最终审核合入与 Pages 发布。

### 交付前自检清单（全部满足即可交卷）
- [ ] `git hash-object apps/web/src/index.css` 仍为 `26790f989ced6018e1541347b59ad3a13c541674`
- [ ] `node scripts/verify-textbook-batch.mjs --browser` 退出码 `0`（含双包 `tsc` + `textbook-contract.test.ts` 全项物理/坐标/直操手柄/DiagramIR 合同单测 + `modelGuides.test.ts` + 全部 `tb-*` 引擎单测 + 主包 `< 350 KB` + 14 个新课模型浏览器零报错实测 + 三轨目录可见）
- [ ] `git diff --name-only origin/main` 中仅包含白名单文件，无任何老模型或外壳文件污染
