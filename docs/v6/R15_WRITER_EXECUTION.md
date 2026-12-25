# PhysForge V6 第十五轮验收与下一批施工单

反重力在 local/v4-a07-final-acceptance 实际工作树执行，先读 AGENTS.md、[总控交接](CODEX_CONTROL_HANDOFF.md)和[验收规程](ACCEPTANCE_AND_HANDOFF.md)。候选 writer-r14-20261222-2337，独立复验 codex-r15-20261222-2349。沿用未提交工作树和[第十四轮](R14_WRITER_EXECUTION.md)有效标准。另建批次，不覆盖原件。

**接收新增 10 件 40 预设、圆轨道跟踪、旧 8 模型 12 字段和竖直圆周精确恢复。** 52 件离线冷开通过，完整课堂操作仍有缺口。按[差异清单](../../artifacts/v6/codex-r15-20261222-2349/control-delta.json)并行推进 A、B、C，合流后做 D。优先修会改变物理结论的路径，独立模块无需等候。

## A · 临界事件与参数往返

1. 优先修 gk-em-three-stage-combo-field 的 critical-tangent-bmin。[两端对照](../../artifacts/ui-audit/v6/codex-r15-20261222-2349/tangent-review.png)初始场区 2.91 T、控件 2.9 T，右左各一次后穿出。此预设 vₓ=6、vᵧ=−12×2.4/(2.6×6)，正电荷、向里磁场、m/q=1，B临=(hypot(vₓ,vᵧ)−vᵧ)/2.8≈2.90134129265 T。[三步长实测](../../artifacts/v6/codex-r15-20261222-2349/tangent.json)中 2.91 提前 8.33 mm 转折，2.90 超界约 1.30 mm，解析临界输入也误报 exit-bfield。engine.ts 的 0.08 m 判据把三者都标为相切。
2. 先定 PHYSICS_SPEC。精确临界用全精度计算、显式恢复及偏离提示，展示近似与求解分离。按分区恒场推进，切分入场与余步，分别定位法向速度过零和有向越界，切触不算穿出。按 AGENTS 用 bisectEvent 达到 1e−7 s。测 B临、±0.001 T、2.90、2.91、反向与零场，1/240、1/480、1/960 验证事件唯一、时间、位置、守恒和后续轨迹。不能靠扩大容差或换掉预设绕过。
3. [往返记录](../../artifacts/v6/codex-r15-20261222-2349/round15.json)与差异清单 sliders 列出 12 模型 15 字段。新增离线中 pathDetourM、loadROhm、motionSpeedMps、inductanceH、freqHz、stimulus 两端均失配。短路预设 R 从 0.1 变为 0.2 Ω，输出功率 0.82 变成 1.49 W。沉淀全目录可见参数的预设、网格、键盘、指针和复位契约，动态字段展开后检查，精确常量保留独立恢复。禁止舍入初态、全局 step=any、只改文案。保留已通过 12 字段双端及竖直圆周回归。

## B · 教材切片共用画布交互和仪表

- [24 件教材入口](../../artifacts/v6/codex-r15-20261222-2349/canvasGate.json)均缺少 SingleFileApp.tsx 的直接拖动标记，电路与光学对照正常。[卫星两手柄](../../artifacts/v6/codex-r15-20261222-2349/drag15.json)和[带电棒、频率、传感器](../../artifacts/v6/codex-r15-20261222-2349/handles15.json)实际拖动均为网页变化、离线不动。按插件能力复用公共手柄拾取、坐标反算、图层与初态编辑约束，核查 directCanvasSlice、classroomCanvasModeAllowed 和事件入口。保留已有专用路径、运行中动作、暂停回看、遮罩与空白平移边界。不要逐个堆模型 ID 或引入全量注册表。
- 测 24 件及 C 新增件。逐模式记录手柄 ID、画布坐标、目标参数、可见读数、物理响应与复位。先过上述五个真实指针动作，再扩展全部适用手柄。屏蔽指针必须失败。仅 class、滑块变化或点击预设不能替代画布拖动证据。
- [40 个网页预设](../../artifacts/v6/codex-r15-20261222-2349/web40.json)中 16 个静态预设已锁播放与单步，但仍显示 [0–100 s 空图](../../artifacts/ui-audit/v6/codex-r15-20261222-2349/web40-check.png)。静态默认收起，动态未采样显示空态，切换后恢复正确通道。保留平行零安培力这一真实零响应。交流慢放明确演示相位，示波器标明有效值，勿用慢放波形作物理秒制瞬时量。
- [开普勒切换](../../artifacts/ui-audit/v6/codex-r15-20261222-2349/switch.png)曲线正确，两端顶栏仍把 t* 写成秒，仪表文字越出底板。统一顶栏、回看和图表，给小视口留出长文本空间。[导出 IR](../../artifacts/v6/codex-r15-20261222-2349/physics15.json)第二定律仅两圆和文字，补真实椭圆及等时扇区，第三定律按模式标注，导出实图与同帧对照。

## C · 单文件 52 → 60，补齐选必一、选必三

[预检](../../artifacts/v6/codex-r15-20261222-2349/next-scope.json)共 8 模型 32 预设。[无头 1440 步或自然停止](../../artifacts/v6/codex-r15-20261222-2349/next-physics.json)中 18 组仅时间变化，[网页三帧](../../artifacts/v6/codex-r15-20261222-2349/clock.json)中 10 组主画面未变。按模式决定静态、演示或真实时序，保留有意义动画。

| 完整 ID 前缀 | 后缀 | 教学与物理对照 |
|---|---|---|
| tb-x1- | impulse-momentum、spring-oscillator、wave-formation、polarization-fiber | 冲量面积与动量差、周期与能量、传播时延、马吕斯定律和全反射阈值 |
| tb-x3- | oil-film-molecular-force、boyle-gas-basic、blackbody-debroglie、nuclear-fission-fusion | 单层膜量纲和力零点、等温 pV 与采样、峰值波长和物质波、质量亏损与能量符号 |

冲量模型先修再导。[独立中心差分](../../artifacts/v6/codex-r15-20261222-2349/physics15.json)显示四预设缓冲中点 dyM/dt 均为 0，硬地预设 vMs≈−3.1305 m/s。当前用示意压缩正弦直接写物理高度。明确接触和离垫几何，保证 y、v、合力与冲量自洽，示意形变仅供绘制。补碰撞起止及两侧连续性、恢复系数边界、分步收敛和事件实测。

## D · 合流交付

1. 保留总控加严的 verify-r14-new10-offline.mjs。新增检查从实际状态验证目标参数、单步后复位和主题切换，补独立负例。按[规程](ACCEPTANCE_AND_HANDOFF.md)与 [R9 自测](R9_WRITER_SELFTEST.md)核对所有受影响切片的同源重导、摘要、体积、模块图、file:// 零外联和真实动作。补旧宿主可见控件与公式，继续 [R5 F 表](R5_WRITER_EXECUTION.md) C02/C09 教学和导出。
2. 对照差异清单 nextRefs 的 16 条波动、弹簧和近代物理相关参考记录原生重合、缺口、来源、授权和处置。只核对台账，不复制外部源码。
3. 按 AGENTS §8 运行共享宿主影响域回归，双主题三视口、演说与人工看图。冻结 index.css。最终源码跑全仓类型、测试、构建、目录无头、浏览器全模型、预检、专项正负例及严格矩阵。报告合并操作反证，缺测标 NOT_RUN。更新写手日志与进度账本。禁止自行封板、提交、推送、合并或部署。
