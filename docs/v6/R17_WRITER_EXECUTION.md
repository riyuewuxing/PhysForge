# PhysForge V6 第十七轮验收与下一批施工单

反重力在 local/v4-a07-final-acceptance 实际施工树执行。先读 AGENTS.md、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。保留 writer-r16-20261223-1208、codex-r17-20261223-1243 和未提交工作树，另建批次。继承[第十六轮](R16_WRITER_EXECUTION.md)有效约束。现场证据见[差异清单](../../artifacts/v6/codex-r17-20261223-1243/control-delta.json)。

**接收 10 件新增切片的离线功能、普通折返、二碰停驻、教材拖动、核能口径与磁镜参数同步。** 单文件 72/93，覆盖 325/457 个预设。A 与 B 收尾，C 同轮推进至 83 件、399 个预设，D 合流。已通过的同源结果保留。

## A · 处理可复现的物理边界

1. 三段场普通折返[18 组检查](../../artifacts/v6/codex-r17-20261223-1243/return16.json)消除了无根跳板。另有[滑块可达端点](../../artifacts/v6/codex-r17-20261223-1243/edge17.json)和[离线对照](../../artifacts/ui-audit/v6/codex-r17-20261223-1243/edge17view.png)。取单粒子、m=0.5 kg、磁区宽 2.8 m。正电荷、正磁场向里，确已从磁区左侧返回时，回穿纵坐标为入磁高度加 2mvₓ/(qB)。按有限板规格，正好碰到端点应唯一停驻。

| q、U₁、U₂ | B 与实测 | 必须保留的对照 |
|---|---|---|
| 2 C、8 V、−1 V | 3.25 T，解析 y=1.3 m，t≈0.9327951 s。[成品](../../artifacts/v6/codex-r17-20261223-1243/edgeDOM17.json)却走到 1.62 s | 3.24 T 从板外掠过，3.26 T 先入板间再撞板 |
| 1 C、16 V、18 V | 4.16 T，240/480 Hz 先报绕行再撞板，960 Hz 重入后穿过 | 4.15 T 先绕行再撞板，4.17 T 从开口返回 |

先修规格和测试，再处理 engine.ts 的 crossesLeftReturn。当前二分后的 y 偏差达数纳米，直接与 1e−12 m 比较会换支。以独立几何和收敛误差界判别同一时刻的事件，保留 bisectEvent 定时、最早事件、部分步耗时和停后幂等。禁扩大吸附区、按预设特判或吞掉相邻根。覆盖表内两侧、反向镜像、三个步长及先出右界的控制组。两端实跑到终态，断言时间、位置、停驻与事件序列。verify-r16-targeted 的 threeStage.ok 目前只核输入与临界标记，须增加终态反例拦截。

2. 正交场 crossed-eb-cycloid 的[独立解析对照](../../artifacts/v6/codex-r17-20261223-1243/cycloid17.json)表明轨迹正确。240 Hz 第 754 步功与动能差仅 1.97×10⁻¹³ J，近零归一化后报 7.996×10⁻⁶。对 simulations/em-bounded-magnetic-field 的功与动能审计，先论证量纲、特征能量和浮点累积误差界，保留常规相对阈值 1e−8。验证 240/480/960 Hz 各 10 s、整周期、零场退化和人为扰动负例。不能跳过近零点或仅放宽阈值。

## B · 同批完成可读性修整

- [六处局部实图](../../artifacts/ui-audit/v6/codex-r17-20261223-1243/details17.png)。子弹木块按真实内框与 innerT 排标题、能量柱、横幅、木板文字和列标。斜面滑轮移开压轨道的标注。冲量底注、机械波波前与标题、开普勒近地点与引力标记、缩放胶囊与注脚避让。用文本边界和控件占位检查长值、极值与双主题，保留有效字号。
- 磁镜全屏 1440×900，mirror-trapped-bounce 四个公式字段右拖 40 px，[数值一致](../../artifacts/v6/codex-r17-20261223-1243/hud17.json)。磁喉半跨距、特征长度、投射角预览框右边缘分别约 1460、1460、1456 px。检查 LiveFormulaCard.tsx 的单行及双行定位，按实际宽高约束到可视区，冻结 index.css。保留总控对 verify-r16-targeted.mjs 的小修，增加四项实拖与边界断言，去掉按下动作应失败。
- 对[实图](../../artifacts/ui-audit/v6/codex-r17-20261223-1243/review172.png)涉及场景按三视口、双主题与适用演说状态实测。保留核能两种口径、空轴提示以及拖动期间画布稳定，结束、取消和丢捕获后正常释放。

## C · 新增 11 件电磁切片

[网页预检 74 预设](../../artifacts/v6/codex-r17-20261223-1243/next-scope.json)、[无头长步进](../../artifacts/v6/codex-r17-20261223-1243/next-physics.json)、[内存试打包](../../artifacts/v6/codex-r17-20261223-1243/trial17.jsonl)。试打包仅供评估，须正式导出、断网实测并留证。

| 模型 | 课堂验收重点 |
|---|---|
| builder-composite-em-field、em-electrostatic-field | 正交场漂移、摆线尖点、聚焦与边界，电势参考、场方向和中性粒子 |
| em-capacitor-millikan、em-ac-field-oscilloscope | 开关断开与闭合的约束、油滴平衡与触板停驻、极性、相位与扫描同步 |
| em-wireframe-rotation、em-eddy-vortex-field、em-ac-generator-rms | 磁通变化、感应方向、耗散、峰值与有效值及零转速 |
| em-3d-magnetic-fields | 网页保留空间交互，单文件按规程用二维投影并说明能力差异，验证方向、粒子轨迹和无 Three.js |
| stse-em-devices-suite、stse-em-launch-regen-brake | 霍尔符号、速度选择、流量计、负载功率、发射与制动能量账 |
| gk-em-dynamic-circuit-bridge | 四预设是稳态代数解，核对平衡、反极性、内阻和电荷。按静态语义处理播放、单步与示波器，禁仅递增 t 冒充 RC 暂态 |

按预设核实时间语义。平衡态、匀速运动或稳定读数仍需看状态和轨迹，不能按观测值是否变化批量锁定。切换预设后检查直接编辑、公式代入、临界恢复、复位及演示能力。

## D · 合流与交付

1. 本批[19 件模块清单](../../artifacts/v6/codex-r17-20261223-1243/graphs17.jsonl)可逐字节复现。SingleFileApp 无条件引入另两模型的 scopeStyle 与 classroomCompression 辅助函数。核实必要依赖与隔离，保留模块图、原始字节、来源、SHA-256、独立断网和负测。区分新增、重导与沿用。共享代码改动按影响闭包重导，禁止把沿用写成同源新包。
2. 核查差异清单 nextRefs 的 16 条电磁与电路参考，记录来源、许可、对应预设和缺口。更正最速降线的映射说明，M04 只计算抛体与曲面相交，未实现沿曲面受约束下滑。无对应能力则保留候选。补齐 [R5 F 表](R5_WRITER_EXECUTION.md) C02/C09 操作、定量和导出对照，单文件冒烟不能替代。
3. 依 AGENTS §8、[R9 自测](R9_WRITER_SELFTEST.md)和验收规程，在末次相关修改后跑适用类型、全测、构建、内容验证、无头、全模型浏览器、预检、专项正反例、严格矩阵及实图检查。全测与高负载浏览器错峰。保留原失败和重测结果。写手日志和进度账本列明实际入口、命令、退出码、复用范围及 NOT_RUN。下批余 10 件，持续补教学、导出和发布证据。禁止自行封板、提交、推送、合并或部署。
