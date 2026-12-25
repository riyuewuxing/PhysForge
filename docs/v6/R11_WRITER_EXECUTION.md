# PhysForge V6 第十一轮验收与下一批施工单

2026-12-22 · 反重力执行 · 总控复验批次 `codex-r11-20261222-1811` · **S6 HOLD**

验收对象为 `writer-r10-final-20261222-175629`。接收 [R10](R10_WRITER_EXECUTION.md) 的 J06 正常切力修复、O01 原有两处标注整改及旧公式负例的拦截。当前按 S4/S5 继续建设。A 优先处理，E 的独立实验立即推进，B–D 随对应工作包解决。反重力负责产品、回归、自验与排错。不得覆盖原件、降阈值、跳过失败或自行封板。

## 本批目标 · 让 20 个实验都有可操作的离线版本

20 个教学实验共用 18 个模型。上批 16 个离线切片已覆盖其中 11 个模型，尚缺以下 7 个。目标为 18/18 个模型有可用切片，20/20 个实验分别验证加载、调参或动作、定量结果、复位和断网运行。C02/C04/C05 共用文件，分别核对三种模式，不重复计件。已有切片也须核实对应实验操作。

| 工作内容 | 本批要新增的结果 | 依赖 |
|---|---|---|
| C02、C04、C05 | comp-chaos-normal-coriolis 一份切片，双摆、简正模和科里奥利三套课堂操作及对照 | 可立即做，C02 同步补齐定量验证 |
| C01、C03、C06 | comp-spring-dangle-stick、comp-rigid-rolling-slip、mech-shm-resonance 的释放、滑滚转换和周期对照 | 可立即做 |
| C08、C10 | em-lc-rlc-oscillation、comp-relativity-quantum-tunneling 的振荡和概率收支对照 | 可立即做 |
| C09 | comp-three-body-gravity 的质量、近遇和碰撞对照 | A 通过后签收本项 |

沿用 [R5 F 表](R5_WRITER_EXECUTION.md) 的逐项标准。某一项受阻时记录原因，继续下一项。无需等待每个小修的总控批复。涉及共享壳层时先完成共同修改，再集中验证受影响的切片。每批报告新增可用实验、独立通过项、剩余 ID 及风险。后续按迁移矩阵分领域补全其余模型，不能以 20 个实验覆盖代替全部 93 个模型。

总控[差异清单](../../artifacts/v6/codex-r11-20261222-1811/control-delta.json)逐格记录 8 个模型的 9 个失败。原矩阵没有读取这些反例。以下路径以实际工作树为根。总控数据目录为 `artifacts/v6/codex-r11-20261222-1811/`，原图在 `artifacts/ui-audit/v6/codex-r11-20261222-1811/`。数据目录的 `probe-*.txt` 留存本轮独立探针逻辑。重放时改成自己的新批次并准备相应输入，不直接对原目录运行。无本地证据时也可按下列输入复现。

## A · P0 引力三体近遇能量越界

1. 先更新 [C09 规格](../../simulations/comp-three-body-gravity/PHYSICS_SPEC.md)，区分无量纲轨道积分误差、给定数值轨道的接触定位误差与秒制换算。再向 `engine.test.ts` 加失败用例。用 `close-encounter`、三个质量均为 1、碰撞半径 0.04、外步 1/240，逐步检查到首次 halt。第 209 步能量相对误差 0.0017041943，第 210 步 1–3 接触时 0.0147290565，超过 `checkInvariants` 的 0.001。初始能量 −2.160010629812499，停止时 −2.1281957111574883。实测接触距离 0.03999999999998，距离准确仍需检查轨道。
2. [48 组扫描](../../artifacts/v6/codex-r11-20261222-1811/gravity-sweep.json)中 10 组越界。按三种 scenario × 质量组 (1,1,1)、(3,3,2)、(1,1,0.4)、(1,1,0) × 半径 0.04、0.08、0.14、0.30 重放，每组最多 480 步或首停。记录峰值和首次失败。m₃=0 检查主双体及无反作用极限。非等质量沿用相同初值时不得宣传仍为周期 8 字轨道。
3. 查 `engine.ts` 中用外步起点最小间距、0.2 下限与 64 子步上限的加密策略。近遇按当前位置、速度及局部误差控制子步，保持公共时钟与真实互作用，禁止仅收紧二分、回填能量、裁掉合法半径或修改通过阈值。用同一起点回溯、最早碰撞对、位置中点、实际 advancedTime 与停机幂等做回归。保留 `bisectEvent` 秒制容差和 2–3 先碰例。
4. [独立 RK4 对照](../../artifacts/v6/codex-r11-20261222-1811/gravity-reference.json)采用三个等质量、相同初值，步长 1/7680、1/15360、1/30720，在 1–3 首接触括区反复重积分。0.04 最细参考时刻约 0.874667999434，原 1/240 得 0.874673416027。0.14 旧值 0.6860972726930967 是旧离散算法回归值，细步参考约 0.686096395880。保留旧值的可追溯对照，若积分器改变，须先提交数值依据并用独立参考、收敛与原有严格误差预算验证，禁止把新输出贴成期望值。轨道全局误差与事件括区宽度分列。
5. 全部 48 组每步满足既有守恒阈值、无非有限量，另保留原有更严专项测试。网页、演说、单文件从近遇预设真实改半径，给出时钟、终止事件、读数、导出轨迹、第三体质量对照。C09 物理失败关闭前暂停同类积分策略推广。

## B · P1 静态舞台与 O01 数值态

以 [验收规程 §5](ACCEPTANCE_AND_HANDOFF.md) 的实际遮挡并集判定。下表是 1280×720 下符号 / 数值两态的可见百分比。两主题结果一致。五个默认入口有明确静态或稳态文字、运行禁用、预设匹配。旧全扫均用了 72%。[60 组复测](../../artifacts/v6/codex-r11-20261222-1811/locked.json)中 30 组不足 85%，还包括 1440×900 的部分工况。

| 模型 | 预设 | 符号 / 数值 | 失败行 / 12 |
|---|---|---|---|
| builder-circuit-mna | divider-lamp-measurement | 80.80 / 77.18 | 6 |
| em-transformer-grid | primary-resistor-parallel-users | 79.53 / 79.53 | 8 |
| modern-photoelectric-compton | photoelectric-sodium-violet | 79.53 / 79.53 | 8 |
| modern-nuclear-recoil-decay | cloud-chamber-alpha-external | 82.59 / 80.10 | 4 |
| exp-electrical-error-lab | emf-voltmeter-across-source | 84.66 / 82.18 | 4 |

- O01 的 `grating-missing-order-3` 和 `grating-rational-missing`，切“显示数值”后两主题均从 85.06% 降至 **83.81%**。画布 827904 px²，遮挡从 123717 增至 134019 px²。[符号图](../../artifacts/ui-audit/v6/codex-r11-20261222-1811/preflight/layout-12.png)与[数值图](../../artifacts/ui-audit/v6/codex-r11-20261222-1811/numeric/chalkboard-grating-missing-order-3.png)同尺寸。额外数值态[小视口](../../artifacts/v6/codex-r11-20261222-1811/numeric.json) 4/22 失败，[大视口](../../artifacts/v6/codex-r11-20261222-1811/numeric-large.json) 44/44 通过。
- 统一按模型、模式和当前参数声明静态、扫描、动态能力。区分课堂时钟、是否展示示波器和面积门槛。对齐 `clockPolicy.ts`、`useClassroomStore.ts`、单文件、无头和浏览器脚本。独立预期表检查实际能力，不能以示波器中存在 SVG、当前按钮是否禁用或白名单漏项自动降至 72%。保留真正的 RC 暂态、半衰期、光学扫描。五个入口是已证实的最小范围。
- 优先在独立样式和控制台内去掉重复留白与冗余信息，公式、读数、告警、核心滑块和投影字号必须保留，锁定 index.css 及 48/48/272。预检逐次确认宿主、选择器、显示按钮和绘制完成，再按未舍入面积判定。交 5×12 与 O01 11×12 行、失败前后同尺寸图、逐项看图结论及全部受影响静态模式复查。保护原有 J06、传送带、牛顿环和劈尖回归。

## C · P1 力的合成与分解

- 打开 `tb-b1-force-composition`。[60° 黑板](../../artifacts/ui-audit/v6/codex-r11-20261222-1811/model-tb-b1-force-composition-chalkboard.png)与[150° 投影](../../artifacts/ui-audit/v6/codex-r11-20261222-1811/force/1280-projector-obtuse-angle-150.png)中合力框盖住 F₂。按最终变换、实际字体与 `measureText` 实测，1280×720 下 60° 相交约 8.66×8 CSS px。两主题 1280 和 1920 共 8 行确认字形框相交。[24 行证据](../../artifacts/v6/codex-r11-20261222-1811/force.json)仅测此对字形，其他行仍须查背景框、角弧、箭杆和引线。
- 核对 `plugin.ts` 约 895–910 行与 `textbookVisualKit.ts` 的 `drawCrispVector`。同一画板内统一为标签选位并保留间距，禁止只改某一预设固定偏移。覆盖四预设、0°/90°/180°、合力接近零、测力计拖动、演说与离线。改共享绘制时扩展到所有调用方。
- 规格明确是静态解析模型，实点运行后 t 从 0 到 1.00 s，受力和公式不变，默认示波器占位，可见面积 84.97%。用静态课堂语义锁定播放、单步、倍速和快捷键，默认收起示波器，保留即时调参、拖动和解析对照。检查其他只推进显示时钟的教材模型，记录适用依据。

## D · P1 验收脚本与矩阵

**总控已直接修正三处判定，以下原始反例保留作回归。** J06 缺真实切力快照现已报错并传递矩阵诊断。O01 缺数值采集或多出旧公式 ID 现已拒绝。复测见[正常 O01](../../artifacts/ui-audit/v6/codex-r11-small-20261222-1919/all-models-report.json)、[缺数值](../../artifacts/ui-audit/v6/codex-r11-small-20261222-1919-no-toggle-negative/all-models-report.json)、[正常 J06](../../artifacts/v6/codex-r11-small-20261222-1919/singlefile-offline-check.json)、[缺快照](../../artifacts/v6/codex-r11-small-20261222-1919/no-hook-negative.json)和[矩阵 19 项自检](../../artifacts/v6/codex-r11-small-20261222-1919/negative.json)。写手保留修正，继续补齐下列其余场景，不需为这三项单独交批。

1. J06 在隔离上下文模拟运行时快照不可用。[实测](../../artifacts/v6/codex-r11-20261222-1811/no-hook-negative.json)出现 RUNTIME_HOOK_ABSENT、空断言、tSwitchExact=null，仍退出 0。正式验收必须取得新序号、pullForceN、reuse、5→3 N、有限 t/x/v 和力学前后态。缺失、陈旧、键不符、错力值、空断言各自拒绝。估计时刻仅作历史诊断。快照返回独立副本，避免 lastParamEdit 被引用修改。保留旧采样并行对照和 5→2 N 停驻。
2. O01 在独立页面仅移除数值切换按钮测试标识，[11 个预设](../../artifacts/ui-audit/v6/codex-r11-20261222-1811-no-toggle-negative/all-models-report.json)均为 numericAnnotations=null 仍报 PASS。补缺按钮、未切换、数值卡缺失、旧快照负例。分别采集两态的真实 ID 集、pid、显示状态和数值，恢复后复核。对照[函数级反例](../../artifacts/v6/codex-r11-20261222-1811/formula-controls.json)，当前 k_max=999、N=10 冒充 N=1、多余旧 ID 均被放过。须完整匹配、按参数独立算量与单位，容差按显示精度和物理规格给出。保留既有五个隔离负例，不能按注入开关直接判错。
3. `v6-matrix-728.mjs` 按批次、源码和产物摘要关联预检、两态实际布局、物理边界、公式内容、图内几何和人工结论。相同候选同一维度有真实失败优先 FAIL，缺必要证据 NOT_RUN。隔离注入只判断审计能力，禁止当作真实产品错误。负例应验证默认入口绿灯不能覆盖同候选扩展失败，旧候选不得污染新矩阵。按规程 §7 区分自动覆盖和完整签收。

## E · 交回与持续路线

先跑 `pnpm exec vitest run simulations/comp-three-body-gravity/engine.test.ts` 和影响域回归，再按 [R9 §2–3](R9_WRITER_SELFTEST.md) 用未占用批次跑最终自测。原 16 件加受影响切片，至少增 C09、力合成和 B 表五项，已包含的按 ID 去重。共享路径变更按 AGENTS §8 扩大范围。负例分目录记录非零退出和具体原因。交接同时更新写手日志及进度总表，纠正仍指向 writer-r6-01 的 S4/S6 快照，保留旧批次历史及未跑原因。

同步推进 [R5 F 表](R5_WRITER_EXECUTION.md)。C02 已有[总控独立数值对照](../../artifacts/v6/codex-r11-20261222-1811/chaos-reference.json)，写手仍需完成 C02/C09 的课堂操作、图表、手柄和导出对照。146 条参考按 [处置表](EXTERNAL_146_DISPOSITION.md) 对账，98 条候选逐项核查。最终按 [S6 规程](ACCEPTANCE_AND_HANDOFF.md) 同源冻结复核。未授权不提交、推送、合并或部署。
