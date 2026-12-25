# PhysForge V6 第十六轮验收与下一批施工单

反重力在 local/v4-a07-final-acceptance 实际施工树执行，先读 AGENTS.md、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。基线 writer-r15-20261223-0019，独立复验 codex-r16-20261223-0035。保留未提交工作树及旧证据，另建批次。继承[第十五轮](R15_WRITER_EXECUTION.md)有效约束。

**接收新增 10 件、参数往返、相切首次判定、首次缓冲积分与教材手柄接入。** 单文件达到 62/93，覆盖 278 个预设。已关闭项按依赖闭包保留。A、B 修复已知课堂路径，C 同轮扩至 72 件，合流后按 D 交付。现场证据见[差异清单](../../artifacts/v6/codex-r16-20261223-0035/control-delta.json)。

## A · 两个物理事件的后续演化

### 三段场越过极板端点

- gk-em-three-stage-combo-field 的 [2.90、2.91、精确临界与临界两侧](../../artifacts/v6/codex-r16-20261223-0035/tangent.json)首次分类已正确。保留解析临界恢复、分区精确推进、bisectEvent 和三个步长的回归。
- [折返反例](../../artifacts/v6/codex-r16-20261223-0035/return16.json)与[两端截图](../../artifacts/ui-audit/v6/codex-r16-20261223-0035/return-review.png)。精确临界在 t≈2.2219065 s 回到 x=2.4 m 时 y≈3.7668 m，已在上极板以外。随即误触发 plate-hit，y 跳至 1.3 m。1/240 s 单步位移 2.469 m，按速率和加速度保守上界仅 0.027 m。2.91、−2.91 和另一预设 4.8 T 同类失败，三种步长均复现。
- 先在规格中界定有限极板、板外无场区域、端点和再次入场条件。engine.ts 的 crossesLeftReturn 不可仅凭 x 切回板间场。区分从开口进入、绕过端点、真实横穿板面。禁止无根时强制投影到板面。分割步内最早事件并消费余步，板外漂移仍需检测可能的后续交点。测试正负场、零场、切触、刚好掠过端点两侧、真实撞板与停驻，三步长检查轨迹连续、事件时序及部分步时间。两端跟踪到自然停止，统一场区数值和精确标识。

### 冲量模型再次落垫

tb-x1-impulse-momentum 四预设首次接触已通过[独立积分和微分对照](../../artifacts/v6/codex-r16-20261223-0035/impact16.json)。elastic-rebound-compare 约 1.701079069 s 再次触垫时，速度从 −5.00879 m/s 跳至 0，没有第二次接触记录。按本课单次冲量目标，建议精确定位再次接触并停在接触前极限态，说明后续碰撞未模拟。若继续计算则完整处理第二次冲量，单独记账。补三步长、零恢复系数、事件前后单步、复位和图表验证。保留首次缓冲位移、速度、冲量精度。

## B · 拖动期间坐标稳定与读数一致

1. [32 件教材 130 预设、207 次真实离线拖动](../../artifacts/v6/codex-r16-20261223-0035/handleAudit.json)全部有参数响应，203 次与按下时坐标反算一致。其余为 tb-b3-oersted-flux 的 flux-rotation 两手柄及 tb-x3-nuclear-fission-fusion 的两个反应进度手柄。[首个移动后画布高度从 402 变到 639](../../artifacts/v6/codex-r16-20261223-0035/layout16.json)，[前后对照](../../artifacts/ui-audit/v6/codex-r16-20261223-0035/offset16.png)显示示波器在松手前收起。目标 15°、20° 变为 45°、15°，反应目标 74% 变为 66%。保留切到手动模式的物理动作，把影响画布尺寸的布局调整延至结束或取消。处理 pointerup、pointercancel、lostpointercapture、切预设和卸载，确保同一路径快慢拖动结果一致。整批回归依据插件反算与实际最终值，禁止只检查值变化或 CSS 类。
2. [核能读数和重叠](../../artifacts/ui-audit/v6/codex-r16-20261223-0035/review8b.png)。A=56 公式为 8.89 MeV，图注标 8.79 MeV 且与聚变释能标注相压。区分半经验稳定谷近似与特定核素参考值，若保留两者则明确标注定义和依据。探针、曲线、代入式、总结合能及导出同源，禁硬改一处数字。同步处理[教材标题与胶囊边距](../../artifacts/ui-audit/v6/codex-r16-20261223-0035/review8a.png)、[开普勒注脚、力标签和未采样空轴](../../artifacts/ui-audit/v6/codex-r16-20261223-0035/targeted16.png)。按实际文本边界避让。
3. 磁镜全屏公式在交付网页仍用旧步长。1440×900 的 mirror-trapped-bounce 拖动 speed0 公式向右 40 px，[原包 2.50，隔离重建 2.60 m/s](../../artifacts/ui-audit/v6/codex-r16-20261223-0035/compare-speed.png)。当前源码和离线文件步长已为 0.1。最终构建后复核四个 liveFormulas 字段与滑块、HUD 和提交结果，使用正式产物留证。

## C · 单文件 62 → 72，补力学与轨道

[预检 10 模型 47 预设](../../artifacts/v6/codex-r16-20261223-0035/next-scope.json)。按下表完整 ID 导出。保留每个实验的时间、静态求解和直接编辑语义。

| 模型 | 重点实测 |
|---|---|
| mech-kinematics-chase、mech-projectile-coupling | 追及交点、相对速度、同刻落点与轨迹 |
| mech-dynamic-equilibrium、mech-constrained-velocity | 有解域、力矩和矢量闭合、绳长约束、自动扫角与手动解切换 |
| mech-vertical-circular、mech-conical-turntable、mech-spring-separation | 精确临界与两侧、摩擦方向、分离时刻、能量与动量 |
| astro-orbital-mechanics | 尺度、逃逸比 √2 恢复、能量符号和回看 |
| gk-mech-incline-pulley-system、gk-mech-bullet-block-momentum | 静摩擦分支、绳张力、穿透与共速、热量分账 |

[无头预检](../../artifacts/v6/codex-r16-20261223-0035/next-physics.json)中铰杆扫角靠近共线时进入 ill-conditioned。[第 417 步附近](../../artifacts/v6/codex-r16-20261223-0035/hinge16.json)的 19.6 N 是撤去不可用解后的重力残量。核对状态、教学提示和曲线断点，不把它展示为平衡解，也不放宽 1e−10 门槛。另核对平衡与关联速度的 10 个预设，区分目录静态属性和运行中的自动演示，避免机械禁用播放。

## D · 交付与证据

- 保留总控对 verify-r4-singlefile-offline.mjs 三项默认静态分类的小修。后续按预设分别验证，混合模型切换后检查播放、单步与示波器。负测保持拦截。按[规程](ACCEPTANCE_AND_HANDOFF.md)和 [R9 自测](R9_WRITER_SELFTEST.md)核对模块图、字节、哈希、file:// 冷开零外联、逐预设、主题和复位，补 [R5 F 表](R5_WRITER_EXECUTION.md) C02/C09 教学与导出对照。
- 结合本批核查差异清单 nextRefs 中 16 条力学参考，记录重合、缺口、许可和来源，不复制外部源码。
- 按 AGENTS §8 对共享宿主及相关模型回归，冻结 index.css。最后一次源码修改后完成全仓类型、测试、构建、受影响切片重导、无头、全模型浏览器、预检、专项正反例、三视口双主题和演说看图、严格矩阵。台账分列实测、复用和 NOT_RUN，专项反证优先。写手日志及进度账本写清最终入口、命令、退出码与缺口。禁止自行封板、提交、推送、合并或部署。
