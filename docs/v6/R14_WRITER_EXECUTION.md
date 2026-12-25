# PhysForge V6 第十四轮验收与下一批施工单

反重力在实际施工树 local/v4-a07-final-acceptance 执行。先读 [总控交接](CODEX_CONTROL_HANDOFF.md)、[规程](ACCEPTANCE_AND_HANDOFF.md) 与 AGENTS.md。基线 writer-r13-final-20261222-2302，独立复验 codex-r14-20261222-2311。沿用未提交工作树并保留原证据，新建批次。继续 S4/S5 集成。

**接收示波器修复和 11 个新增切片的交付。** [252 组回看](../../artifacts/v6/codex-r14-20261222-2311/all42.json)均恢复，最小绘图区高度 35 px。42 件共 194 个预设可选，离线还缺 51 件。[总控差异表](../../artifacts/v6/codex-r14-20261222-2311/control-delta.json)列出 13 个有反证的矩阵格。A、B 阻断对应课堂路径签收，C 同轮推进。通过项按依赖闭包复用，保留 [R13](R13_WRITER_EXECUTION.md) 其他有效要求。

## A · 卫星轨道的图、表、时间取自同一物理状态

1. 在 tb-b2-kepler-satellites 的 three-orbits-race 复现。[网页](../../artifacts/ui-audit/v6/codex-r14-20261222-2311/kepler/web0.8.png)和[离线](../../artifacts/ui-audit/v6/codex-r14-20261222-2311/kepler/offline0.8.png)主图自定义圆轨道为 3.5 R_E，速度约 4.23 km/s，周期约 9.21 h。[实际采样](../../artifacts/v6/codex-r14-20261222-2311/kepler.json)却跟随 a=2、e=0.4 的椭圆，t*=0.267 到 1.067 时半径从 1.21 变成 1.342，速度从 8.494 变成 7.873。同步排查 first-cosmic-leo。
2. 先更新 PHYSICS_SPEC，再统一 engine 的建态、推进、观测和插件绘制、取样、回看、导出。各模式明确跟踪对象，标清轨道名称、约化时间与物理单位。排除隐藏参数串入。消除近地周期固定 88 min 与地表基准约 84.4 min、1.05 R_E 约 90.8 min 的混用。第二定律预设 a=2、e=0.55 时近心距 0.9 R_E，明确点质量教学假设或调整预设与实体地球表现。
3. 四预设覆盖圆轨道常量与周期、椭圆近远点和等面积、守恒、边界、切换及复位。两端实测改半径、拖动可用手柄、运行暂停、同帧读数、回看及适用图示导出。独立解析值作判据。修复[三件遮挡](../../artifacts/ui-audit/v6/codex-r14-20261222-2311/paper.png)中的轨道标注、电梯 N/mg 和能量条 S1/S2。核查[初始轴](../../artifacts/ui-audit/v6/codex-r14-20261222-2311/early.png)，无测量时明确空态，避免把默认 0–100 s 当作实测历程。

## B · 让两端滑块保留真实预设与临界条件

- [离线实测](../../artifacts/v6/codex-r14-20261222-2311/range-audit.json)有 8 模型 19 预设 22 处差异。[两端往返](../../artifacts/v6/codex-r14-20261222-2311/round.json)中电梯初值 2.5 m/s²，原生控件落在 2.6，右、左各一次后支持力从 738 经 756 变为 744 N。[网页筛查](../../artifacts/v6/codex-r14-20261222-2311/range-web.json)的 22 模型 48 预设 54 处逐项区分普通格点、精确常量、变换控件和误报。未定位控件另列，禁止直接批量判错。
- [临界对照](../../artifacts/ui-audit/v6/codex-r14-20261222-2311/critical-comparison.png)中 mech-vertical-circular 的 inner-loop-critical，R=1.6 m，精确 √(5gR)≈8.85437744847 m/s 可过圈。调回 8.85 后[约 0.794 s 脱轨](../../artifacts/v6/codex-r14-20261222-2311/vertical.json)，两种条件却显示相同。保留真实事件结果和精确值，区分临界、近似及偏离状态，调离后取消等号提示，提供可验证的精确恢复。
- 从 RightControlPanel.tsx 和 SingleFileApp.tsx 共用参数定义与值映射，统一 min、step、显示、键盘与指针行为。普通值往返可逆，精确常量可用命名刻度或明确恢复入口。禁止统一舍入初态、全局 step=any、放宽临界容差。先加失败回归，再测两端初态、双向键、拖动、边界、复位、切换和临界上下侧。逐项核对运行值、控件、物理量、标签及事件。共享宿主变化后重导所有受影响切片。

## C · 同步扩至 52 件，必修三和选择性必修二

[入口预检](../../artifacts/v6/codex-r14-20261222-2311/next-scope.json)覆盖 10 件 40 预设。按表中前缀拼接完整 ID。

| 前缀 | 后缀 | 重点对照 |
|---|---|---|
| tb-b3- | electrostatic-induction、potential-work、meter-conversion、closed-circuit-ui、oersted-flux | 感应与电荷守恒、电势差与功的符号、分流分压、端电压与内阻、磁场方向与磁通量 |
| tb-x2- | ampere-force、lenz-law、self-inductance、inductor-capacitor-ac、sensors-lab | 安培力方向、磁通变化与阻碍、自感暂态、感抗容抗及相位、传感器标定与边界 |

[无头 1440 步](../../artifacts/v6/codex-r14-20261222-2311/next-physics.json)发现 21 个预设仅时钟变化，[网页三次取样](../../artifacts/v6/codex-r14-20261222-2311/clock.json)中 16 个画布像素未变。逐模式核查[控件与演示](../../artifacts/ui-audit/v6/codex-r14-20261222-2311/controls-review.png)。静态关系隐藏无意义播放与空示波器，保留参数联动。演示动画标注时间含义，真实暂态保留物理时序与暂停回看。不得仅凭像素或整模型 ID 锁定。

## D · 合流与交付

1. 按规程 §6–7 及 [R9 自测](R9_WRITER_SELFTEST.md)逐件记录哈希、体积、模块图、file:// 冷开零外联、实际选中项、参数、课堂动作、数值、主题与复位。补旧宿主缺快照的可见读数验证。执行受影响两端双主题三视口和演说实测，保留人工看图及反例。共享控件按全影响域回归，冻结 index.css。保留总控 C10 概率检查和 [R5 F 表](R5_WRITER_EXECUTION.md) C02/C09 教学、手柄、图表及导出欠项。
2. 结合 C 核对差异表 nextRefs 的 16 条电磁与电路参考，记录原生重合、缺口、来源、授权和处置。候选不等同新增模型，禁止复制未授权资产。
3. 最终源码执行 AGENTS §8 对应门禁，绑定实际构建及重导产物。补齐全模型浏览器报告、预检、负测和严格矩阵，专项反证优先，缺失记 NOT_RUN。更新写手日志和进度账本，列出命令、退出码、证据、未解决项及复用依据。不得自行封板、提交、推送、合并或部署。
