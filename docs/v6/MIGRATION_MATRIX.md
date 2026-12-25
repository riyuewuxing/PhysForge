# V6.0 逐模型迁移矩阵与教学实验任务

返回 [施工主方案](../V6_UNIFIED_ARCHITECTURE_AND_NATIVE_PLAN.md) · [验收与交接](ACCEPTANCE_AND_HANDOFF.md) · [机器可读历史清单](BASELINE_99786679d.json)

本表按基线 `99786679d` 分配任务。A01–A08 是 S3 样板，M1–M8 是 S4 的**唯一存量归属**。S5-J 与 S5-C 表示教学实验任务，不能据此重命名历史 C01 等模型或更改外部 ID。各行均为计划，执行状态由写手另记在 `docs/v6/PROGRESS.md`。

## 1. S3 八样板

先建立录制命令和无头对照，再用浏览器重复同一操作。每项交付一份对照表，记录参数、事件时刻、快照序号、画面锚点、公式读数和切片结果。物理特例与断言在规格中先确定容差。强制保留共同测试，以下是额外的样板判据。

| 样板 | 操作与状态 | 独立核验与要复用的能力 |
|---|---|---|
| A01 传送带 | 同一初态跑水平、倾斜、有限边界和木板模式，拖速度手柄、改摩擦、回放至共速前后 | 水平带速恒定且未出界时，共速时间为初始相对速率除以 μg，滑动热为摩擦力大小乘相对路程。μ=0 单测。旧 Canvas、SVG、切片对齐物块边界、事件和全部 8 个通道，提取轨道、块体、向量、坐标与图表 |
| A02 瞬时剪断 | 预设从未剪断开始，先走 0.5 s 再剪断，再回放及复位。另测已剪断初态 | 上弹簧下轻绳，取向上为正。下绳剪断后 A 加速度为 mB·g/mA，B 为 −g。事件只记一次，绝对时间不归零，弹簧形变连续。提取动作、瞬时对照、绳与弹簧 |
| A03 弹簧碰撞 | 四个预设各跑 480 个量子，复查接触、共速、离墙、锁扣与分离 | 自由无耗散时最大势能为约化质量乘初始相对速率平方的一半。检查动量适用区间、事件剩余步、位置与时钟。提取能量分账、双物体取景 |
| A04 双摆组合 | 切换双摆、简正模、旋转圆盘，双初值重复运行，切换参考系 | 比较短时收敛与能量漂移，长时混沌不使用像素逐点相等。简正频率对解析解，圆盘轨迹逆变换回地面系。提取双视口、尾迹、相图 |
| A05 B2 电路 | 切负载、滑片、开关、RC 暂态、电桥与非线性元件，测试退化电路 | 独立核对 KCL/KVL 残差、极性和一阶时间常数。失败拓扑有解释，不沿用上一次成功读数。提取元件端口、连线、电表、条件参数 |
| A06 B3 光学 | 拖入射角跨临界、改变折射率、调物距过焦点，静态转自动扫描再切回 | 斯涅尔定律、临界角、薄透镜公式及焦点极限。检查比例、虚实线、测角与手柄反算。静态无虚假时间，扫描受公共时钟控制 |
| A07 二维波池 | 改波源、介质和狭缝，比较相同物理时刻的不同刷新率，切换视口和重置 | 记录网格间距、内部步长及稳定条件。均匀域波前速度和反射方向有独立核验，换 DPR 不得改网格解。提取像素场与矢量标注共用坐标 |
| A08 E10 三维磁场 | 切几何、反向电流、旋转、拾取、展平、全屏退出、上下文丢失后恢复 | 场方向、对称性与解析特例，物理时刻连续。确保一个会话、正确遮挡和真实渲染帧。导出二维等价教学图，不混入 Three.js |

共享视觉基准另含 E04 电磁感应。单杆恒速、垂直匀强磁场、纯电阻回路时核对电动势量值 Bℓv 与焦耳热，切双杆与负载后保持量纲与受力方向。金图对照见 [验收规程](ACCEPTANCE_AND_HANDOFF.md)。

## 2. S4 存量清单

列“规格”按各实际插件目录是否有 `PHYSICS_SPEC.md` 生成。复核只代表文件存在。补写的 38 项须先完成规格。旧外部映射只用于回溯和检验，恢复原生时不得弃用对应参考 ID。每行的“重点验收”是对通用矩阵的增量要求，遇到需要扩展的物理能力，先写明适用边界与定量目标。M1、M2 可按相关子系统分工包，最终仍按表逐项核对。

### M1 · 力学、运动与约束（28 个模型，128 个预设）

| 规范模型 ID | 预设 | 规格 | 旧外部映射 | 重点验收 |
|---|---:|---|---|---|
| [`mech-block-conveyor`](../../simulations/mech-block-conveyor/plugin.ts) · A01 | 4 | 复核 | — | 共速后摩擦方向、划痕、生热及有限板边界 |
| [`builder-mechanics-lab`](../../simulations/mech-free-sandbox/plugin.ts) | 6 | 复核 | `ext:myphysicslab:engine2D-collision` | 约束与碰撞，重置销毁旧世界，WASM 只在目标加载 |
| [`mech-kinematics-chase`](../../simulations/mech-kinematics-chase/plugin.ts) | 3 | 复核 | — | 追及根的个数，分段速度图面积与位移 |
| [`mech-dynamic-equilibrium`](../../simulations/mech-dynamic-equilibrium/plugin.ts) | 6 | 复核 | — | 活结与死结的绳张力，矢量闭合和退化角 |
| [`mech-constrained-velocity`](../../simulations/mech-constrained-velocity/plugin.ts) | 4 | 复核 | — | 速度沿约束方向投影，接近奇异位置停止 |
| [`mech-projectile-coupling`](../../simulations/mech-projectile-coupling/plugin.ts) | 4 | 复核 | — | 落地和曲面先后事件，真空解析与阻力极限 |
| [`mech-vertical-circular`](../../simulations/mech-vertical-circular/plugin.ts) | 6 | 复核 | — | 单边约束力到零，脱轨前后速度连续 |
| [`mech-conical-turntable`](../../simulations/mech-conical-turntable/plugin.ts) | 6 | 复核 | — | 临界静摩擦、圆锥摆角和转盘参考系 |
| [`mech-spring-separation`](../../simulations/mech-spring-separation/plugin.ts) | 6 | 复核 | — | 压力归零与分离时刻，原长事件与斜面分量 |
| [`mech-collision-recoil`](../../simulations/mech-collision-recoil/plugin.ts) | 9 | 复核 | `ext:phet:collision-lab` | 斜碰法向与切向分解，反冲动量和损耗 |
| [`tb-b1-apparent-weight`](../../simulations/tb-b1-apparent-weight/plugin.ts) | 5 | 补写 | — | 秤示数与支持力、失重边界、侧孔水流 |
| [`tb-b1-kinematics-graphs`](../../simulations/tb-b1-kinematics-graphs/plugin.ts) | 4 | 补写 | — | 图像斜率与面积、纸带间距和时间单位 |
| [`tb-b1-free-fall`](../../simulations/tb-b1-free-fall/plugin.ts) | 4 | 补写 | — | 真空同加速度、竖直上抛最高点 |
| [`tb-b1-hooke-spring`](../../simulations/tb-b1-hooke-spring/plugin.ts) | 4 | 补写 | `ext:phet:hookes-law` | 串并联等效刚度、载荷与伸长线性区 |
| [`tb-b1-friction-transition`](../../simulations/tb-b1-friction-transition/plugin.ts) | 5 | 补写 | `ext:phet:forces-and-motion-basics` | 静摩擦上限与滑动方向，零相对速度 |
| [`tb-b1-force-composition`](../../simulations/tb-b1-force-composition/plugin.ts) | 4 | 补写 | `ext:phet:vector-addition` | 平行四边形闭合，反向共线合力为零 |
| [`tb-b1-galileo-incline`](../../simulations/tb-b1-galileo-incline/plugin.ts) | 4 | 补写 | `ext:myphysicslab:roller-roller-single` | 无摩擦极限、牛顿第三定律作用对象 |
| [`tb-b2-motion-composition`](../../simulations/tb-b2-motion-composition/plugin.ts) | 4 | 补写 | — | 分运动时间一致与合速度方向 |
| [`tb-b2-projectile-basic`](../../simulations/tb-b2-projectile-basic/plugin.ts) | 4 | 补写 | `ext:phet:projectile-motion` | 平抛和自由落体同高度同时落地的适用条件 |
| [`tb-b2-circular-transmission`](../../simulations/tb-b2-circular-transmission/plugin.ts) | 4 | 补写 | — | 共轴与皮带传动的角速度和线速度 |
| [`tb-b2-centripetal-banking`](../../simulations/tb-b2-centripetal-banking/plugin.ts) | 4 | 补写 | — | 弯道无侧滑条件与向心力来源 |
| [`tb-b2-work-power-vehicle`](../../simulations/tb-b2-work-power-vehicle/plugin.ts) | 4 | 补写 | — | 恒功率和恒加速度启动的切换条件 |
| [`tb-b2-energy-conservation`](../../simulations/tb-b2-energy-conservation/plugin.ts) | 4 | 补写 | `ext:phet:energy-skate-park` | 重力势能基准与动能增量，耗散分账 |
| [`gk-mech-incline-pulley-system`](../../simulations/gk-mech-incline-pulley-system/plugin.ts) | 4 | 补写 | — | 绳长约束、张力和整体/隔离法一致 |
| [`gk-mech-bullet-block-momentum`](../../simulations/gk-mech-bullet-block-momentum/plugin.ts) | 4 | 补写 | — | 嵌入或穿透边界、系统动量与内能 |
| [`gk-mech-instant-cut-acceleration`](../../simulations/gk-mech-instant-cut-acceleration/plugin.ts) · A02 | 4 | 复核 | — | 剪断前后受力跳变、弹簧形变和速度连续 |
| [`gk-mech-collision-spring-energy`](../../simulations/gk-mech-collision-spring-energy/plugin.ts) · A03 | 4 | 复核 | — | 锁扣、离墙、分离剩余时间和最大势能 |
| [`tb-x1-impulse-momentum`](../../simulations/tb-x1-impulse-momentum/plugin.ts) | 4 | 补写 | — | 冲量面积与动量变化、缓冲时间 |

### M2 · 电场、磁场与电磁感应（19 个模型，107 个预设）

| 规范模型 ID | 预设 | 规格 | 旧外部映射 | 重点验收 |
|---|---:|---|---|---|
| [`builder-composite-em-field`](../../simulations/em-bounded-magnetic-field/plugin.ts) | 5 | 复核 | — | 纯磁场速率与半径，动态圆相切，旧别名和二维投影 |
| [`em-induction-double-rod`](../../simulations/em-induction-double-rod/plugin.ts) | 6 | 复核 | — | 电池/电容与双杆切换，动量和焦耳热收支 |
| [`em-electrostatic-field`](../../simulations/em-electrostatic-field/plugin.ts) | 9 | 复核 | `ext:phet:charges-and-fields` | 等势线与场方向，电荷符号反转，撞屏停止 |
| [`em-capacitor-millikan`](../../simulations/em-capacitor-millikan/plugin.ts) | 8 | 复核 | — | 定压与定荷、油滴平衡及观察编辑不重置 |
| [`em-ac-field-oscilloscope`](../../simulations/em-ac-field-oscilloscope/plugin.ts) | 9 | 复核 | — | 交变场过零、飞行时间、示波管相位 |
| [`em-wireframe-rotation`](../../simulations/em-wireframe-rotation/plugin.ts) | 8 | 复核 | — | 分段磁通量与感应电动势符号，进出边界 |
| [`em-eddy-vortex-field`](../../simulations/em-eddy-vortex-field/plugin.ts) | 7 | 复核 | — | 楞次方向、耗散与外力做功 |
| [`em-ac-generator-rms`](../../simulations/em-ac-generator-rms/plugin.ts) | 6 | 复核 | — | 峰值与有效值，波形改变后的周期积分 |
| [`em-3d-magnetic-fields`](../../simulations/em-3d-magnetic-fields/plugin.ts) · A08 | 9 | 复核 | — | 左右手定则、3D 拾取、投影与上下文恢复 |
| [`stse-tokamak-magnetic-mirror`](../../simulations/stse-tokamak-magnetic-mirror/plugin.ts) | 3 | 复核 | — | 磁镜反射与逃逸，轨迹和投影一致 |
| [`stse-em-devices-suite`](../../simulations/stse-em-devices-suite/plugin.ts) | 6 | 复核 | — | 器件切换时域、量纲与空间投影 |
| [`stse-em-launch-regen-brake`](../../simulations/stse-em-launch-regen-brake/plugin.ts) | 3 | 复核 | — | 驱动与回收功率符号、损耗和效率边界 |
| [`tb-b3-electrostatic-induction`](../../simulations/tb-b3-electrostatic-induction/plugin.ts) | 4 | 补写 | `ext:phet:balloons-and-static-electricity` | 感应电荷符号与屏蔽边界 |
| [`tb-b3-potential-work`](../../simulations/tb-b3-potential-work/plugin.ts) | 4 | 补写 | `ext:phet:coulombs-law` | 电势差与电场力做功，负电荷方向 |
| [`tb-b3-oersted-flux`](../../simulations/tb-b3-oersted-flux/plugin.ts) | 4 | 补写 | `ext:phet:magnets-and-electromagnets` | 电流反向与磁通量正负约定 |
| [`tb-x2-ampere-force`](../../simulations/tb-x2-ampere-force/plugin.ts) | 4 | 补写 | — | 安培力方向、平行场零力与表针偏向 |
| [`tb-x2-lenz-law`](../../simulations/tb-x2-lenz-law/plugin.ts) | 4 | 补写 | `ext:phet:faradays-electromagnetic-lab` | 磁通变化正负和感应方向，零变化 |
| [`gk-em-particle-magnetic-boundary`](../../simulations/gk-em-particle-magnetic-boundary/plugin.ts) | 4 | 补写 | — | 临界相切、穿出、旋转与聚焦 |
| [`gk-em-three-stage-combo-field`](../../simulations/gk-em-three-stage-combo-field/plugin.ts) | 4 | 复核 | — | 跨区域事件顺序、撞板终止与临界磁场 |

### M3 · 电路、仪表与传感（9 个模型，49 个预设）

| 规范模型 ID | 预设 | 规格 | 旧外部映射 | 重点验收 |
|---|---:|---|---|---|
| [`builder-circuit-mna`](../../simulations/circuit-dc-capacitor-mna/plugin.ts) · A05 | 9 | 复核 | `ext:falstad:circuit-workbench` | 开关、极性、非线性收敛、悬空与无解拓扑 |
| [`em-transformer-grid`](../../simulations/em-transformer-grid/plugin.ts) | 7 | 复核 | — | 匝比和功率，线路损耗与静态时钟 |
| [`em-lc-rlc-oscillation`](../../simulations/em-lc-rlc-oscillation/plugin.ts) | 9 | 复核 | `ext:falstad:circuit-rlc` | LC 周期、RLC 谐振与阻尼，初始能量 |
| [`tb-b3-meter-conversion`](../../simulations/tb-b3-meter-conversion/plugin.ts) | 4 | 补写 | — | 分流与分压电阻、欧姆表刻度及极性 |
| [`tb-b3-closed-circuit-ui`](../../simulations/tb-b3-closed-circuit-ui/plugin.ts) | 4 | 补写 | `ext:phet:circuit-construction-kit-dc` | 路端电压与电流直线截距、内阻和功率峰 |
| [`tb-x2-self-inductance`](../../simulations/tb-x2-self-inductance/plugin.ts) | 4 | 补写 | `ext:falstad:circuit-inductor-kick` | 开断前后电流连续条件和电压极性 |
| [`tb-x2-inductor-capacitor-ac`](../../simulations/tb-x2-inductor-capacitor-ac/plugin.ts) | 4 | 补写 | `ext:phet:circuit-construction-kit-ac-virtual-lab` | 感抗与容抗随频率反向变化 |
| [`tb-x2-sensors-lab`](../../simulations/tb-x2-sensors-lab/plugin.ts) | 4 | 补写 | — | 阈值两侧开关、传感标度与单位 |
| [`gk-em-dynamic-circuit-bridge`](../../simulations/gk-em-dynamic-circuit-bridge/plugin.ts) | 4 | 补写 | `ext:falstad:circuit-bridge` | 桥路平衡、电容极性与充电瞬态 |

### M4 · 几何光学与物理光学（4 个模型，25 个预设）

| 规范模型 ID | 预设 | 规格 | 旧外部映射 | 重点验收 |
|---|---:|---|---|---|
| [`builder-optics-ray`](../../simulations/optics-ray-studio/plugin.ts) · A06 | 6 | 复核 | `ext:ray-optics:sandbox` | 折反射、色散、薄透镜、双缝，静态与扫描切换 |
| [`optics-wave-interference`](../../simulations/optics-wave-interference/plugin.ts) | 11 | 复核 | — | 光程差、明暗级次、光栅缺级和近零厚度 |
| [`gk-optics-thin-lens-mirror-combo`](../../simulations/gk-optics-thin-lens-mirror-combo/plugin.ts) | 4 | 补写 | `ext:ray-optics:thin-lens-combo` | 透光圆、视深、焦点与实虚像切换 |
| [`tb-x1-polarization-fiber`](../../simulations/tb-x1-polarization-fiber/plugin.ts) | 4 | 补写 | — | 马吕斯定律、全反射和临界角 |

### M5 · 机械振动与波动（5 个模型，33 个预设）

| 规范模型 ID | 预设 | 规格 | 旧外部映射 | 重点验收 |
|---|---:|---|---|---|
| [`wave-vibration-coupling`](../../simulations/wave-vibration-coupling/plugin.ts) | 13 | 复核 | — | 双图相位、传播迟延、干涉与多普勒符号 |
| [`mech-shm-resonance`](../../simulations/mech-shm-resonance/plugin.ts) | 6 | 复核 | `ext:phet:pendulum-lab` | 小角极限、受迫共振、阻尼下能量收支 |
| [`wave-2d-ripple-fdtd`](../../simulations/wave-2d-ripple-fdtd/plugin.ts) · A07 | 6 | 复核 | `ext:falstad:ripple` | 稳定步长、波速、边界反射与狭缝几何 |
| [`tb-x1-spring-oscillator`](../../simulations/tb-x1-spring-oscillator/plugin.ts) | 4 | 补写 | `ext:phet:masses-and-springs` | 振子周期、相位和动势能交换 |
| [`tb-x1-wave-formation`](../../simulations/tb-x1-wave-formation/plugin.ts) | 4 | 补写 | `ext:phet:wave-on-a-string` | 介质质点与波形传播方向，因果波前 |

### M6 · 热学与微观统计（5 个模型，27 个预设）

| 规范模型 ID | 预设 | 规格 | 旧外部映射 | 重点验收 |
|---|---:|---|---|---|
| [`thermo-piston-gas-laws`](../../simulations/thermo-piston-gas-laws/plugin.ts) | 8 | 复核 | — | 压强平衡与活塞限位，变质量系统收支 |
| [`thermo-cycles-kinetic-md`](../../simulations/thermo-cycles-kinetic-md/plugin.ts) | 7 | 复核 | `ext:phet:gas-properties` | 热机循环方向与净功，粒子碰撞守恒和种子 |
| [`gk-thermo-pv-cycle-work`](../../simulations/gk-thermo-pv-cycle-work/plugin.ts) | 4 | 补写 | — | 循环功与有向面积、温标和热量符号 |
| [`tb-x3-oil-film-molecular-force`](../../simulations/tb-x3-oil-film-molecular-force/plugin.ts) | 4 | 补写 | `ext:phet:atomic-interactions` | 油膜体积面积换算与分子力势能曲线分开可达 |
| [`tb-x3-boyle-gas-basic`](../../simulations/tb-x3-boyle-gas-basic/plugin.ts) | 4 | 补写 | `ext:phet:gases-intro` | 等温乘积与压强对体积倒数的线性关系 |

### M7 · 天体与近代物理（8 个模型，35 个预设）

| 规范模型 ID | 预设 | 规格 | 旧外部映射 | 重点验收 |
|---|---:|---|---|---|
| [`astro-orbital-mechanics`](../../simulations/astro-orbital-mechanics/plugin.ts) | 4 | 复核 | — | 尺度换算、圆轨道周期与转移轨道近远点 |
| [`modern-photoelectric-compton`](../../simulations/modern-photoelectric-compton/plugin.ts) | 9 | 复核 | — | 截止频率、遏止电压与康普顿散射角极限 |
| [`modern-rutherford-bohr`](../../simulations/modern-rutherford-bohr/plugin.ts) | 3 | 复核 | `ext:phet:rutherford-scattering` | 散射偏角和能级跃迁两个模式都可达 |
| [`modern-nuclear-recoil-decay`](../../simulations/modern-nuclear-recoil-decay/plugin.ts) | 4 | 复核 | — | 衰变反冲动量、半衰期统计区间与固定种子 |
| [`stse-gravity-assist-rendezvous`](../../simulations/stse-gravity-assist-rendezvous/plugin.ts) | 3 | 复核 | — | 相对速度与轨道参考系变换，能量核算范围 |
| [`tb-b2-kepler-satellites`](../../simulations/tb-b2-kepler-satellites/plugin.ts) | 4 | 补写 | `ext:phet:keplers-laws` | 同一中心天体的周期平方与轨道半长轴立方比 |
| [`tb-x3-blackbody-debroglie`](../../simulations/tb-x3-blackbody-debroglie/plugin.ts) | 4 | 补写 | `ext:phet:blackbody-spectrum` | 维恩位移与德布罗意波长，量级换算 |
| [`tb-x3-nuclear-fission-fusion`](../../simulations/tb-x3-nuclear-fission-fusion/plugin.ts) | 4 | 补写 | — | 质量亏损、核子数与电荷守恒 |

### M8 · 实验误差、综合建模与竞赛（6 个模型，21 个预设）

| 规范模型 ID | 预设 | 规格 | 旧外部映射 | 重点验收 |
|---|---:|---|---|---|
| [`builder-custom-ode-lab`](../../simulations/builder-custom-ode-lab/plugin.ts) | 4 | 复核 | — | 白名单 AST、输入边界、步数预算和失败回退 |
| [`exp-mechanics-error-lab`](../../simulations/exp-mechanics-error-lab/plugin.ts) | 4 | 复核 | — | 纸带单位、逐差法、合成数据与测量区分 |
| [`exp-electrical-error-lab`](../../simulations/exp-electrical-error-lab/plugin.ts) | 4 | 复核 | — | 电表读数精度、内外接法与系统偏差 |
| [`comp-rigid-rolling-slip`](../../simulations/comp-rigid-rolling-slip/plugin.ts) | 3 | 复核 | `ext:myphysicslab:roller-rigid-body-roller` | 滑滚切换、无滑动约束和摩擦耗散 |
| [`comp-chaos-normal-coriolis`](../../simulations/comp-chaos-normal-coriolis/plugin.ts) · A04 | 3 | 复核 | `ext:myphysicslab:pendulum-double-pendulum` | 双摆初值、简正模与旋转圆盘三种模式各验 |
| [`comp-relativity-quantum-tunneling`](../../simulations/comp-relativity-quantum-tunneling/plugin.ts) | 3 | 复核 | — | 时空间隔与隧穿归一性，静态和动态区分 |

## 3. S5 新增教学实验

下表中的数量按独立实验任务计。登记实验 ID、规范模型、场景、默认预设、对照预设、教学步骤、定量基准、适用边界和离线产物。实验在会话中必须可直接操作。已有求解能力能覆盖时只增实验与教学场景，确需新引擎时按仓库四步建模，并追加到所有验收分母。

### 初中 J01–J10

建议先做 J01、J05、J07、J10，验证杠杆、标定、基础电路与几何成像四种交互，然后完成余项。对学生默认展示实物、读数、单位、问题与操作，教师可展开方程。表中的标准工况仅用于核验，需要同时覆盖不同于标准值的参数。

| 任务 | 场景与操作要求 | 可独立核对的结果及边界 |
|---|---|---|
| J01 杠杆平衡 | 拖支点、挂砝码、改施力方向，标出垂直力臂。优先复用受力矢量和力矩计算 | 忽略杆重，支点两侧垂直向下的 2 N×0.30 m 与 3 N×0.20 m 平衡。沿杆施力的转矩为零。移动支点后倾向正确 |
| J02 滑轮组 | 改绳路和承重股数，拖绳端，比较定滑轮与动滑轮。完整绘制固定端 | 理想静态提升 100 N 重物，两股承重需 50 N，提升 0.2 m 拉绳 0.4 m。加入动滑轮自重需重新列式，绳长约束不变 |
| J03 浮力与排水 | 调物体密度、液体密度和浸入深度，显示排液体积、测力计与浮沉 | ρ液=1000 kg/m³、排液 100 cm³、g=9.8 m/s²，浮力 0.98 N。完全浸没后均匀液体内浮力不随深度改变，自由漂浮时平衡 |
| J04 液体压强 | 改深度、容器形状与液体密度，比较等深点和连通器液位 | 同种静止液体同深度表压相同，水深 0.20 m 时表压 1960 Pa（g=9.8）。自由液面表压为零，明确开口条件 |
| J05 弹簧测力计 | 从 `tb-b1-hooke-spring` 复用弹簧与读数，挂载、调零、读刻度、判断超量程 | 线性区 k=40 N/m、伸长 0.05 m 时示数 2 N。卸载归零，超量程明确报警，不外推为真实读数 |
| J06 摩擦力探究 | 复用 `tb-b1-friction-transition`，调拉力和压力，区分静止、起滑和匀速拉动 | 水平拉动且法向力 10 N、μs=0.4、μk=0.3，2 N 拉力下静摩擦 2 N，起滑阈值 4 N，滑动时 3 N。验证方向改变 |
| J07 串并联 | 基于 B2 提供两电阻接线、开关、电流表和电压表，隐藏高级拓扑 | 理想 6 V 电源，两只 6 Ω 电阻串联总电流 0.5 A，并联 2 A。支路电流求和、开路零电流与短路提示分别核验 |
| J08 欧姆定律 | 改 U 或 R，选择控制变量，记录多组数据并作 I–U 图 | 10 Ω 定值电阻、3 V 对应 0.3 A，斜率 0.1 A/V。改变电阻后不混用旧拟合，零阻值按物理模型限制 |
| J09 平面镜成像 | 复用 B3 几何，移动物体、旋转镜面、虚线反向延长，显示垂足 | 物距 0.30 m 时虚像距镜面 0.30 m、物像相距 0.60 m。斜镜仍关于镜面对称，有限镜面区分存在的像与可见范围 |
| J10 凸透镜成像 | 复用 B3 或高考透镜模型，拖物体与光屏，展示三条特殊光线和成像判定 | 取 f=10 cm、u=30 cm 得 v=15 cm，倒立缩小。u=f 无有限像，u<f 为虚像，光屏不能承接虚像 |

### 竞赛 C01–C10

首个新组合系统采用弹簧悬挂刚性细棒。其余优先恢复和增强已有原生能力。以下为 V6 设计工况，不能标成既有功能已通过。

| 任务 | 场景与操作要求 | 独立基准与边界 |
|---|---|---|
| C01 弹簧悬挂刚性细棒 | 固定悬点、无质量弹簧、均匀刚杆一端相连。拖杆端和质心、释放、显示合力矩、能量和相轨迹 | 采用下方定义，平衡、纯竖直振动、偏心摆动、改变转动惯量的对照。核验能量、杆长与零力矩极限 |
| C02 混沌双摆 | 复用 `comp-chaos-normal-coriolis`，叠加微小初值扰动，观察双轨迹、相图和能量漂移 | 相同初值重复可复现，近邻扰动允许长时分离。短时与独立细步参考解比较，保留既有长时能量阈值 |
| C03 刚体滑滚 | 从 `comp-rigid-rolling-slip` 起步，比较圆环、圆盘或球的惯量，调摩擦跨滑滚边界，扩展曲面时列清曲率假设 | 均匀斜面、静摩擦足够时 a=g sinθ/(1+I/(mR²))。纯滚瞬间 v=ωR，滑移前后耗散与接触条件正确 |
| C04 简正模与拍频 | 复用耦合双振子，分离同相、反相、单端激励和能量交换 | 两端弹簧各 k、中间 kc、等质量 m，同相与反相角频率分别为 √(k/m)、√((k+2kc)/m)。kc=0 无能量传递 |
| C05 科里奥利力 | 同屏显示地面与匀速旋转圆盘，切换初速度和转向，标出惯性力 | 用坐标变换独立还原惯性系匀速直线。Ω=0 两图一致，反向旋转时同一相对速度对应科里奥利力反向 |
| C06 非线性振动 | 复用 `mech-shm-resonance`，比较大幅单摆、线性近似和阻尼/驱动，展示相图 | 小角极限趋于 2π√(ℓ/g)，大角无驱动周期与独立积分对照，阻尼无驱动时机械能不应增加 |
| C07 复合电磁场 | 复用 B1、三段复合场等，调电磁场与速度，比较偏转、穿出和撞板 | 正交匀强场速度选择满足向量 E+v×B=0。独立验证纯磁场半径、零电荷直线和 B=0 分支。临界事件只触发一次 |
| C08 RLC 振荡 | 复用 E09/B2，比较自由衰减、受迫扫频、品质因数和相位。非线性元件要有单独元件方程 | 理想 LC 周期 2π√(LC)，串联线性 RLC 电流谐振角频率 1/√(LC)，验证衰减和电阻耗散。不得将线性响应标成非线性 |
| C09 引力三体 | 复用天体尺度与积分工具，构建互相施力的真实三体，比较质心、扰动和近遇，明确碰撞半径 | 质心惯性、总动量、角动量与能量误差，第三体质量趋零时检查主双体轨道。近遇采用步长收敛与事件处理，不让奇点产生非有限状态 |
| C10 量子隧穿 | 复用 `comp-relativity-quantum-tunneling`，改变势垒高度、宽度、波包能量，显示概率收支 | 以矩形势垒的解析透射或独立网格收敛验证。区分定态通量与波包概率，吸收边界把流出量计入预算，零势垒极限和反射端均需检查 |

#### C01 最小数学规格

世界坐标 x 向右、y 向上，杆质心 r、角度 θ、质心速度 v、角速度 ω 为状态。设杆长 L、质量 m，杆上连接点 a=r+(L/2)(cosθ,sinθ)，固定悬点 b。伸长量为 |b−a|−ℓ₀。采用可受压/拉的理想线性弹簧时，F=k(|b−a|−ℓ₀)(b−a)/|b−a|，质心加速度为 F/m+(0,−g)，角加速度为二维叉积 (a−r)×F 除以 I，均匀杆 I=mL²/12。若另设只受拉模式，须单列松弛条件和精确切换事件。

保守情形以平动能、转动能、重力势能和弹性势能总和审计。杆竖直、连接点在上、悬点居中时，静平衡伸长 mg/k，小扰动纯竖直周期 2π√(m/k)。给出误差预算与不同步长对照。|b−a| 趋零时方向不可定义，采用明确的可达域和停止条件，不允许随意指定方向。拖动器材所做外功或释放后重新建立的能量基准要可辨认。若允许修改惯量，明确质量分布，并与均匀杆预设区分。

## 4. 资源去向与对账要求

1. 遍历历史 JSON 中 `external` 数组，全量保留 146 个 ID。每个 ID 在写手账本对应一项处置记录，含来源、旧覆盖、主题、新原生实验或尚缺主题、替代范围（完全/部分/无）、可用条件、许可核实与回退。原先 113 条无旧映射的记录同样要有去向。目录不自动访问上游。
2. 至少核对“科里奥利、简正模、受迫共振、油膜法、玻尔能级、德布罗意、电势能”七个主题。结果能打开具备相应行为与公式的原生模式。针对原生多模式与第三方单主题的关联，按具体子主题做对照，不恢复整模型替换。
3. 外部参考的微观扩散、声波、电磁铁、小孔、潜望镜、耦合链等剩余覆盖可形成后续候选清单。存在原生近似项时写清差异，不要求 V6 做完所有外部专题。保留“弹簧悬挂刚性细棒摆动”旧参考 `ext:myphysicslab:springs-dangle-stick` 与独立原生实验两个稳定入口。
4. 迁移结果对旧规范 ID、别名、预设对和参考 ID 分别做双向差集。新增项附验证结果，缺失项必须恢复。每个教学任务映射到真实入口，列出共用引擎、实际增量和对应证据，避免同一实现反复计为新模型。
