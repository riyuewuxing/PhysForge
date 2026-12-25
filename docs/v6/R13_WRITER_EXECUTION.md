# PhysForge V6 第十三轮验收与下一批施工单

2026-12-22 · 反重力执行 · 写手候选 `writer-r12-final-20261222-2209` · 总控复验 `codex-r13-20261222-2224`

**接收上一批 7 个新增离线模型及已验证的专项整改。继续 S4/S5。** 下一批由 A 统一恢复示波器读图和回放，B 并行补齐必修一、二的单文件与教学操作。C 随这两项一起交付。遇到个别模型阻塞，记录真实原因并继续可独立完成的工作。无需等每个小修单独签字。

## 可以继承的成果

- [三体、力合成与混联实测](../../artifacts/v6/codex-r13-20261222-2224-recheck/r12-targeted.json)通过。等质量 0.04 近遇顶栏 t* = 0.875、50.85 d，停驻后实际单步不变。3/3/2 为 0.789、45.87 d。零合力方向无定义，拖动得到 13/12 N、90°，原标签与演说公式整改接收。混联五种进入顺序均收起空示波器，面积 88.63%。保留 RC 暂态。
- 离线 31 件共 [149 个预设](../../artifacts/v6/codex-r13-20261222-2224/coverage.json)，逐个实点均匹配。129 项可核对运行时参数且与[源码解析值](../../artifacts/v6/codex-r13-20261222-2224/expected.json)一致，另 20 项旧宿主只能确认选中 ID。新增 7 个模型 45 个预设通过基础操作。每个新增模型另取一个调参实例，网页和离线共 14 个定量抽查通过，见[跨端报告](../../artifacts/v6/codex-r13-20261222-2224/cross.json)、[下拉预设补测](../../artifacts/v6/codex-r13-20261222-2224/cross-select.json)和[汇总](../../artifacts/v6/codex-r13-20261222-2224/control-delta.json)。未全验手柄、每项定量内容、模块图、导出与回放。
- 同源且不受本轮修改影响的证据继续使用。总控只改了 `scripts/verify-r12-targeted.mjs`，保留该改动。写手原产物和所有总控目录禁止覆盖。

## A · 优先修复共享示波器的绘图高度和回放单位

### 可复现输入

1. 启动 /PhysForge/ 生产包，1280×720 黑板主题打开 `tb-b1-free-fall` 或 `comp-three-body-gravity`，运行约 0.6 秒暂停。在 `[data-testid=uplot-container] .u-over` 读取实际边界，再移动鼠标到时间轴的 28% 与 71%。[自由落体](../../artifacts/ui-audit/v6/codex-r13-20261222-2224/live/tb-b1-free-fall.png)和[三体](../../artifacts/ui-audit/v6/codex-r13-20261222-2224/live/comp-three-body-gravity.png)有时间刻度，绘图区高度为 0，曲线和拖看失效。
2. [93 个默认入口](../../artifacts/v6/codex-r13-20261222-2224/dock.json)中 71 个有此绘图区。1280×720 下 41 个高度 0，另 1 个仅 2 px。[运行后复核](../../artifacts/v6/codex-r13-20261222-2224/live.json)结果相同。上述 42 个在 1440×900 复测均为 0。完整 ID 见[issues](../../artifacts/v6/codex-r13-20261222-2224/control-delta.json)，按公共根因处理一次。教学静态锁定、SVG 宿主和正常折叠的场景单独判定。
3. 打开 `comp-relativity-quantum-tunneling / tdse-sub-barrier-tunneling`，暂停后移动图表游标。[原始 Canvas 绘字记录](../../artifacts/v6/codex-r13-20261222-2224/replay-before.json)中按钮写 t*=0.167，画布绘字仍写 0.167 s。核对顶栏、画布、游标、公式、导出与回放的同一采样时刻及单位。C09 须实测回放，原候选绘图区为零，无法据此签收。

### 施工决策

- 从 `apps/web/src/components/SimulationStage.tsx` 的 createPlot、measureHeight、xAxisSize、replayText 与 `v6-workbench-layout.css` 的 60 px 框架查起。按实际高度、字体、坐标轴、标题和内边距分配可读绘图区。保留完整刻度、单位、双通道、演示时间警告、投影字号和舞台面积。不要添加模型白名单或只压低字号，冻结 index.css。
- 总控[隔离对照](../../artifacts/v6/codex-r13-20261222-2224/dock-trial.json)仅将默认横轴占位换成已有紧凑轴策略，回放分支复用 reducedTimeScope。[39 个入口恢复绘图区](../../artifacts/ui-audit/v6/codex-r13-20261222-2224/scope-vs.png)，C09 游标能回看且换算一致。部分横轴刻度贴边，astro-orbital-mechanics、modern-rutherford-bohr、stse-em-devices-suite 的演示时间标题仍挤占绘图区。此对照仅供定位，未写入产品，不得拿试验包交付。
- 统一时间语义。热循环、引力辅助、量子和三体使用各自约化时间，秒制、演示时间按原模型定义。检查回放文字与控制台的实际遮挡关系。按光标所选的离散物理帧读取，回到最新、恢复播放不丢帧、不重置，不引入新积分循环。
- 先把原失败输入纳入浏览器回归。覆盖 93 默认入口的实际仪器类型、42 个受影响入口和切换后动态打开的 RC 等模式。双主题三视口检查绘图高度、轨迹、刻度和游标，实测运行、暂停、回看两处、返回最新、复位。用自由落体解析速度、C09 守恒量和最小距离、J06 切力前后量、C10 概率收支核对同帧数据。不能只测高度大于零。记录手工看图、数值判据与签收范围。

## B · 单文件 31 → 42，补齐必修一、二

[总控网页预检](../../artifacts/v6/codex-r13-20261222-2224/next-scope.json)列出以下 11 个模型全部 45 个预设。1280×720 入口布局自动检查通过，45 个绘图区高度均为零。先做与 A 无依赖的单文件、物理和教学对照，合流后验证网页和单文件。

| 批次 | 规范 ID，按前缀展开 | 课堂实测重点 |
|---|---|---|
| 必修一，17 预设 | tb-b1-apparent-weight、tb-b1-kinematics-graphs、tb-b1-free-fall、tb-b1-galileo-incline | 支持力和失重、速度图斜率与面积、自由落体解析对照、斜面角度与加速度 |
| 必修二，28 预设 | tb-b2-motion-composition、tb-b2-projectile-basic、tb-b2-circular-transmission、tb-b2-centripetal-banking、tb-b2-kepler-satellites、tb-b2-work-power-vehicle、tb-b2-energy-conservation | 分运动与落点、同轴和皮带约束、临界速度、轨道周期、功率和能量收支 |

按[规程 §6–7](ACCEPTANCE_AND_HANDOFF.md)逐件核对原件摘要、字节、模块图、冷开 file:// 零 HTTP(S)、全预设与参数、真实手柄或动作、数值、复位和主题。与已有胡克定律、摩擦、力合成三件合计 14 个教材模型、58 个预设。不同实验和宿主独立记录。未通过项留证继续下一项。

## C · 同批补齐证据和台账

1. 总控修正单步按钮选择器、停驻前后读数和拖动结果断言。屏蔽指针后，读数仍为 10/10 N、60°，[修前误过](../../artifacts/v6/codex-r13-20261222-2224-red-negative/r12-targeted.json)，[修后拒绝](../../artifacts/v6/codex-r13-20261222-2224-green-negative/r12-targeted.json)。保留反例。当前专项演说脚本仅循环三个视口，补真实主题切换和绘制完成确认。离线校验应读取实际选中项、运行时参数及变化量。旧宿主无快照时核对可见读数和状态，不能以空数组标通过。
2. 汇总按同批源码与产物绑定专项、几何和人工结论。覆盖失败优先，缺证据 NOT_RUN，隔离试验不得混入。C02/C09 的 [R5 F 表](R5_WRITER_EXECUTION.md)教学任务、手柄、图表和导出对照继续随 A 完成。
3. [参考库](EXTERNAL_146_DISPOSITION.md)已实测 146 个 ID 可查。与开普勒模型一并核查[astroRefs](../../artifacts/v6/codex-r13-20261222-2224/control-delta.json)的 7 条天体候选，逐条记录原生重合、尚缺内容、保留依据和来源核验状态。双星、三体、卫星轨道与任意多体、刚体碰撞分开评价。只据实更新台账，不据此增加七个模型，授权未核实不复制资产。
4. 按 AGENTS §8 和 [R9 自测](R9_WRITER_SELFTEST.md)执行影响域回归。共享绘制变更扩大到所有相关宿主，保留目录、预设、离线和负例检查。写手日志与进度账本分列新增能力、未完成项、命令、退出码和新证据。未经授权不提交、推送、合并或部署，不自行封板。
