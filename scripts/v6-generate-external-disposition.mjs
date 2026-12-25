import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(repoRoot, 'apps/web/package.json'));
const vitePath = require.resolve('vite');
const { createServer } = await import(pathToFileURL(vitePath).href);

// Verified direct V6 native counterparts beyond the 33 legacy override records.
// Every nativeId and experimentCode is validated against live catalogs before emission.
const V6_EXTRA_TOPIC_MAP = {
  'ext:phet:balancing-act': { nativeIds: ['junior-lever-balance'], experiments: ['J01'], scope: 'partial', note: 'V6 原生 J01 覆盖杠杆平衡与力臂力矩；外部自由堆叠多物品仍保留于参考库' },
  'ext:phet:ohms-law': { nativeIds: ['junior-ohms-law'], experiments: ['J08'], scope: 'partial', note: 'V6 原生 J08 覆盖定值电阻 I–U 多点采集与拟合' },
  'ext:falstad:circuit-ohms': { nativeIds: ['junior-ohms-law'], experiments: ['J08'], scope: 'partial', note: 'V6 原生 J08 覆盖基础欧姆定律，Falstad 保留作隔离参考' },
  'ext:phet:under-pressure': { nativeIds: ['junior-liquid-pressure'], experiments: ['J04'], scope: 'partial', note: 'V6 原生 J04 覆盖等深表压与连通器' },
  'ext:phet:friction': { nativeIds: ['tb-b1-friction-transition'], experiments: ['J06'], scope: 'partial', note: 'V6 原生 J06 覆盖静/动摩擦突变；外部微观摩擦热分子演示保留参考' },
  'ext:phet:masses-and-springs-basics': { nativeIds: ['tb-b1-hooke-spring'], experiments: ['J05'], scope: 'partial', note: 'V6 原生 J05 覆盖胡克定律与串并联刚度' },
  'ext:phet:energy-skate-park-basics': { nativeIds: ['tb-b2-energy-conservation'], experiments: [], scope: 'partial', note: 'V6 原生必修二能量守恒模型覆盖基本动能/势能转换' },
  'ext:phet:faradays-law': { nativeIds: ['tb-x2-lenz-law'], experiments: [], scope: 'partial', note: 'V6 原生楞次定律模型覆盖磁通变化与感应方向' },
  'ext:phet:generator': { nativeIds: ['em-ac-generator-rms'], experiments: [], scope: 'partial', note: 'V6 原生交流发电机与有效值模型覆盖主原理' },
  'ext:phet:magnet-and-compass': { nativeIds: ['tb-b3-oersted-flux'], experiments: [], scope: 'partial', note: 'V6 原生奥斯特与磁通模型覆盖电流磁效应与磁感线' },
  'ext:ray-optics:convex-lens': { nativeIds: ['gk-optics-thin-lens-mirror-combo'], experiments: ['J10'], scope: 'partial', note: 'V6 原生 J10 覆盖薄凸透镜五工况与光屏判定' },
  'ext:ray-optics:concave-lens': { nativeIds: ['gk-optics-thin-lens-mirror-combo'], experiments: ['J10'], scope: 'partial', note: 'V6 原生透镜/镜面组合与光路建模器覆盖相关几何光学' },
  'ext:ray-optics:lens-images': { nativeIds: ['gk-optics-thin-lens-mirror-combo'], experiments: ['J10'], scope: 'partial', note: 'V6 原生 J10 覆盖实像/虚像/焦点极限成像' },
  'ext:ray-optics:geometric-optics-basics': { nativeIds: ['gk-optics-thin-lens-mirror-combo', 'junior-plane-mirror'], experiments: ['J09', 'J10'], scope: 'partial', note: 'V6 原生 J09/J10 覆盖平面镜与凸透镜基础几何光学' },
  'ext:phet:geometric-optics-basics': { nativeIds: ['gk-optics-thin-lens-mirror-combo', 'junior-plane-mirror'], experiments: ['J09', 'J10'], scope: 'partial', note: 'V6 原生 J09/J10 覆盖基础成像实验' },
  'ext:myphysicslab:springs-dangle-stick': { nativeIds: ['comp-spring-dangle-stick'], experiments: ['C01'], scope: 'partial', note: 'V6 原生 C01 独立实现弹簧悬挂刚性细棒并保留原参考入口' },
  // R13 astroRefs 7 条逐项核查（区分双星/三体/卫星轨道与任意多体、刚体碰撞；不据此新增模型，未复制资产）
  'ext:phet:gravity-and-orbits': { nativeIds: ['tb-b2-kepler-satellites', 'astro-orbital-mechanics'], experiments: [], scope: 'partial', note: '重合：中心体开普勒椭圆/圆轨、等时面积与多轨道周期对比。尚缺：无固定日-地-月嵌套三体预设及开关引力动画。保留参考；来源登记 CC-BY 4.0（在线未镜像，未复制资产）。' },
  'ext:phet:gravity-force-lab': { nativeIds: [], experiments: [], scope: 'none', note: '尚缺：无双球直线调距并直读 1e-10 N 静测力标尺的独立万有引力测力实验（现有天体模型均围绕轨道演化）。保留参考；来源登记 CC-BY 4.0（在线未镜像，未复制资产）。' },
  'ext:phet:gravity-force-lab-basics': { nativeIds: [], experiments: [], scope: 'none', note: '尚缺：同 gravity-force-lab，无面向入门的简化双球直测引力实验。保留参考；来源登记 CC-BY 4.0（在线未镜像，未复制资产）。' },
  'ext:phet:my-solar-system': { nativeIds: ['astro-orbital-mechanics', 'comp-three-body-gravity'], experiments: ['C09'], scope: 'partial', note: '重合：限制性双星拉格朗日（astro-orbital-mechanics）与互相施力三体（comp-three-body-gravity）。尚缺：不支持任意 N>=4 多体自由增删编辑。保留参考；来源登记 CC-BY 4.0（在线未镜像，未复制资产）。' },
  'ext:myphysicslab:engine2D-mars-moon': { nativeIds: [], experiments: [], scope: 'none', note: '尚缺：不规则多边形刚体引力场与刚体自转表面碰撞耦合，现有质点轨道与三体均不覆盖。保留参考；来源登记 Apache-2.0（在线未镜像，未复制资产）。' },
  'ext:myphysicslab:engine2D-pile-attract': { nativeIds: [], experiments: [], scope: 'none', note: '尚缺：任意多刚体自引力聚集与接触堆叠摩擦，现有质点三体不覆盖。保留参考；来源登记 Apache-2.0（在线未镜像，未复制资产）。' },
  'ext:myphysicslab:engine2D-mutual-attract': { nativeIds: ['comp-three-body-gravity'], experiments: ['C09'], scope: 'partial', note: '重合：N=3 互相施力引力及动量/角动量/能量守恒。尚缺：仅限质点 N=3，不支持 N>3 星团多体或刚体碰撞接触响应。保留参考；来源登记 Apache-2.0（在线未镜像，未复制资产）。' },
  // R16 nextRefs 16 条力学参考逐项核查（Apache-2.0，仅参考台账，未复制外部源码）
  'ext:myphysicslab:pendulum-pendulum': { nativeIds: ['mech-shm-resonance'], experiments: ['C06'], scope: 'partial', note: 'R16核查：重合：非线性单摆、阻尼与受迫共振扫频（mech-shm-resonance / C06）。尚缺：自由拖摆锤时连续参数微调面板整合。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pendulum-direction-field': { nativeIds: [], experiments: [], scope: 'none', note: 'R16核查：尚缺：单摆 (θ,ω) 相空间全局矢量方向场与多初值等能流线图。来源 Apache-2.0，仅参考链接，未复制源码。' },
  'ext:myphysicslab:pendulum-chaotic-pendulum': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: ['C04', 'C05'], scope: 'partial', note: 'R16核查：重合：混沌与初值敏感性演示（comp-chaos-normal-coriolis）。尚缺：受驱阻尼单摆奇异吸引子庞加莱截面绘制。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pendulum-compare-pendulum': { nativeIds: ['comp-chaos-normal-coriolis', 'mech-shm-resonance'], experiments: ['C06'], scope: 'partial', note: 'R16核查：重合：双摆初值敏感性对照（comp-chaos-normal-coriolis）与线性/非线性摆对比（mech-shm-resonance）。尚缺：双混沌受驱阻尼单摆并排专用对比。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pendulum-moveable-pendulum': { nativeIds: [], experiments: [], scope: 'none', note: 'R16核查：尚缺：可实时拖拽移动支点的交互单摆与参量共振演示。来源 Apache-2.0，仅参考链接，未复制源码。' },
  'ext:myphysicslab:pendulum-moveable-double-pendulum': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: [], scope: 'partial', note: 'R16核查：重合：双摆混沌演化（comp-chaos-normal-coriolis）。尚缺：运行中实时拖动悬挂支点注入外部激励。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pendulum-inverted-pendulum': { nativeIds: [], experiments: [], scope: 'none', note: 'R16核查：尚缺：卡皮查高频振动驱动倒立摆动态稳定演示。来源 Apache-2.0，仅参考链接，未复制源码。' },
  'ext:myphysicslab:pendulum-inverted-double-pendulum': { nativeIds: [], experiments: [], scope: 'none', note: 'R16核查：尚缺：高频振动驱动倒立双摆动态稳定演示。来源 Apache-2.0，仅参考链接，未复制源码。' },
  'ext:myphysicslab:springs-2d-spring': { nativeIds: ['tb-x1-spring-oscillator', 'comp-spring-dangle-stick'], experiments: ['C01'], scope: 'partial', note: 'R16核查：重合：1D 弹簧振子（tb-x1-spring-oscillator）与弹簧-刚性细棒耦合（comp-spring-dangle-stick / C01）。尚缺：质点 2D 弹性摆玫瑰轨迹专用视图。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-double-2d-spring': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: ['C04'], scope: 'partial', note: 'R16核查：重合：耦合简正模与能量转移。尚缺：2D 平面双弹性串联摆自由拖拽。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pendulum-cart-pendulum': { nativeIds: ['mech-collision-recoil'], experiments: [], scope: 'partial', note: 'R16核查：重合：水平动量守恒反冲模型（mech-collision-recoil）。尚缺：小车-单摆连续拉格朗日耦合摆动专用预设。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-contact': { nativeIds: ['mech-dynamic-equilibrium', 'builder-mechanics-lab'], experiments: [], scope: 'partial', note: 'R16核查：重合：静态力平衡与支反力（mech-dynamic-equilibrium）、刚体自由沙盒（builder-mechanics-lab / Rapier2D）。尚缺：多边形任意叠放接触力互补求解器。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:roller-roller-spring': { nativeIds: ['mech-spring-separation', 'gk-mech-collision-spring-energy'], experiments: [], scope: 'partial', note: 'R16核查：重合：斜面/水平弹簧分离与弹性碰撞能量。尚缺：任意参数化曲面轨道与弹簧耦合。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:roller-roller-double': { nativeIds: ['mech-constrained-velocity', 'mech-vertical-circular'], experiments: [], scope: 'partial', note: 'R16核查：重合：绳/杆约束关联速度与竖直圆周。尚缺：任意参数化曲面轨道双球连杆滚动。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:roller-roller-flight': { nativeIds: ['mech-vertical-circular', 'mech-projectile-coupling'], experiments: [], scope: 'partial', note: 'R16核查：重合：竖直圆周/拱面脱轨与抛体衔接（mech-vertical-circular / mech-projectile-coupling）。尚缺：用户手绘自由曲面脱轨飞行。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:roller-brachistochrone': { nativeIds: [], experiments: [], scope: 'none', note: 'R17更正：原误映射到 mech-projectile-coupling；M04 仅计算抛体与曲面相交，未实现沿曲面受约束下滑。尚缺：摆线 vs 直线 vs 抛物线多轨同步竞速专用预设。保留候选；来源 Apache-2.0，未复制源码。' },
  // R17 nextRefs 16 条电磁与电路参考逐项核查（仅登记来源/许可/映射/缺口，严禁复制外部源码，尤其 GPL-2.0 Falstad）
  'ext:phet:capacitor-lab-basics': { nativeIds: ['em-capacitor-millikan'], experiments: [], scope: 'partial', note: 'R17核查：重合：平行板电容、间距/面积/介电常数与 Q=CU 动态比较（em-capacitor-millikan）。尚缺：双电容串并联网络拖拽搭建及灯泡放电动画。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:circuit-construction-kit-ac': { nativeIds: ['em-lc-rlc-oscillation', 'em-ac-generator-rms'], experiments: ['C08'], scope: 'partial', note: 'R17核查：重合：RLC 交流谐振扫频、相位与有效值波形（em-lc-rlc-oscillation / em-ac-generator-rms）。尚缺：自由拖拽接线任意交流拓扑实时电流动画。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:circuit-construction-kit-dc-virtual-lab': { nativeIds: ['builder-circuit-mna', 'junior-series-parallel', 'junior-ohms-law'], experiments: ['J07', 'J08'], scope: 'partial', note: 'R17核查：重合：MNA 直流电路、串并联、短路告警与欧姆定律采点（builder-circuit-mna / J07 / J08）。尚缺：自由拖导线构建任意电池/开关/灯泡回路。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:john-travoltage': { nativeIds: ['tb-b3-electrostatic-induction'], experiments: [], scope: 'partial', note: 'R17核查：重合：摩擦/感应起电与电荷分布示意（tb-b3-electrostatic-induction）。尚缺：卡通人物脚毯积电与门把手击穿放电演示。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:resistance-in-a-wire': { nativeIds: ['junior-ohms-law'], experiments: ['J08'], scope: 'partial', note: 'R17核查：重合：欧姆定律与定值电阻 U–I 特性（junior-ohms-law）。尚缺：独立滑块调节电阻率 ρ、导线长度 L 与横截面积 A 的微观颗粒散射视图。来源 CC-BY 4.0，未复制源码。' },
  'ext:falstad:circuit-voltdivide': { nativeIds: ['builder-circuit-mna', 'gk-em-dynamic-circuit-bridge'], experiments: [], scope: 'partial', note: 'R17核查：重合：分压/电桥稳态节点电势求解（builder-circuit-mna / gk-em-dynamic-circuit-bridge）。尚缺：通用节点可编辑网表。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:circuit-cap-transient': { nativeIds: ['builder-circuit-mna'], experiments: [], scope: 'partial', note: 'R17核查：重合：RC 充放电暂态响应（builder-circuit-mna）。注意 gk-em-dynamic-circuit-bridge 四预设仅稳态代数解，不冒充 RC 暂态。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:circuit-series-resonance': { nativeIds: ['em-lc-rlc-oscillation'], experiments: ['C08'], scope: 'partial', note: 'R17核查：重合：串联 RLC 谐振角频率与扫频曲线（em-lc-rlc-oscillation / C08）。尚缺：自由增删元件交互网表。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:circuit-parallel-resonance': { nativeIds: ['em-lc-rlc-oscillation'], experiments: ['C08'], scope: 'partial', note: 'R17核查：重合：LC/RLC 谐振对比基础（em-lc-rlc-oscillation）。尚缺：并联 RLC 导纳谐振独立预设与支路相量图。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:circuit-transformer': { nativeIds: ['em-transformer-grid'], experiments: [], scope: 'partial', note: 'R17核查：重合：理想/损耗变压器与匝比功率匹配（em-transformer-grid）。尚缺：磁滞回线与铁芯饱和波形失真模拟。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:circuit-longdist': { nativeIds: ['em-transformer-grid'], experiments: [], scope: 'partial', note: 'R17核查：重合：高压远距离输电损耗与升/降压模型（em-transformer-grid）。尚缺：多级配电故障切换开关。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:circuit-rectifier': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺半导体二极管半波/全波桥式整流与滤波电路仿真。来源 GPL-2.0（仅隔离 iframe 沙箱参考，未复制源码）。' },
  'ext:falstad:circuit-diode-iv': { nativeIds: ['builder-circuit-mna'], experiments: [], scope: 'partial', note: 'R19核查纠偏：重合：builder-circuit-mna 含 nonlinear-diode-iv 预设覆盖非线性二极管伏安特性曲线。尚缺：通用 SPICE 级多器件非线性自由网表。来源 GPL-2.0（仅隔离 iframe 沙箱参考，未复制源码）。' },
  'ext:falstad:vector3dm': { nativeIds: ['em-3d-magnetic-fields'], experiments: [], scope: 'partial', note: 'R17核查：重合：三维载流导线/线圈/螺线管毕奥-萨伐尔磁感线与带电粒子螺旋（em-3d-magnetic-fields）。尚缺：任意三维矢量体场切片与旋度散度算子显示。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:emstatic': { nativeIds: ['em-electrostatic-field'], experiments: [], scope: 'partial', note: 'R17核查：重合：点电荷偶极/同号静电场线、等势线与电势分布（em-electrostatic-field）。尚缺：任意形状金属导体静电平衡感应电荷重分布求解器。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:emwave1': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺 1D/2D 时域有限差分正交 E/B 电磁波 TE 模传播演示。来源 GPL-2.0（仅隔离 iframe 沙箱参考，未复制源码）。' },
  // R18 nextRefs 22 条波动与热学参考逐项核查（仅登记来源/许可/映射/缺口，严禁复制外部源码，尤其 GPL-2.0 Falstad）
  'ext:phet:diffusion': { nativeIds: ['thermo-cycles-kinetic-md'], experiments: [], scope: 'partial', note: 'R18核查：重合：二维硬球分子碰撞与统计分布（thermo-cycles-kinetic-md / kinetic-md-300-maxwell）。尚缺：双室可抽挡板多组分质量扩散与质心漂移实时统计。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:energy-forms-and-changes': { nativeIds: ['thermo-cycles-kinetic-md', 'gk-thermo-pv-cycle-work'], experiments: [], scope: 'partial', note: 'R18核查：重合：宏观热功转化与能量守恒（thermo-cycles-kinetic-md / gk-thermo-pv-cycle-work）。尚缺：水轮/太阳能/加热块串联能量链卡通演示。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:plinko-probability': { nativeIds: [], experiments: [], scope: 'none', note: 'R18核查：尚缺：高尔顿钉板二项分布与正态极限演示。保留候选；来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:states-of-matter': { nativeIds: ['thermo-cycles-kinetic-md', 'thermo-piston-gas-laws'], experiments: [], scope: 'partial', note: 'R18核查：重合：气态硬球分子速率统计与活塞等温/等压气体定律（thermo-cycles-kinetic-md / thermo-piston-gas-laws）。尚缺：Lennard-Jones 分子间势能驱动的固-液-气三相变与三相点相图。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:states-of-matter-basics': { nativeIds: ['thermo-cycles-kinetic-md', 'thermo-piston-gas-laws'], experiments: [], scope: 'partial', note: 'R18核查：重合：基础气态分子热运动与宏观压强/温度关联（thermo-cycles-kinetic-md / thermo-piston-gas-laws）。尚缺：固液气三态容器加热/制冷相变演示。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:wave-interference': { nativeIds: ['wave-2d-ripple-fdtd', 'wave-vibration-coupling'], experiments: [], scope: 'partial', note: 'R18核查：重合：二维 FDTD 水波双缝干涉、单缝衍射与折射（wave-2d-ripple-fdtd）及双源叠加（wave-vibration-coupling）。尚缺：水波/声波/激光三介质并排一键切换与虚拟示波探针拖放。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:waves-intro': { nativeIds: ['wave-vibration-coupling', 'wave-2d-ripple-fdtd'], experiments: [], scope: 'partial', note: 'R18核查：重合：波动起振、波形传播、质点振动与二维水波基础（wave-vibration-coupling / wave-2d-ripple-fdtd）。尚缺：入门级三介质并列滴水/扬声器/激光直观切换。来源 CC-BY 4.0，未复制源码。' },
  'ext:falstad:fourier': { nativeIds: [], experiments: [], scope: 'none', note: 'R18核查：尚缺：交互式傅里叶级数谐波权重拖动合成与声音播放。保留候选；来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:interference': { nativeIds: ['wave-vibration-coupling', 'wave-2d-ripple-fdtd'], experiments: [], scope: 'partial', note: 'R18核查：重合：同相/反相双源干涉、波程差与 2D FDTD 双缝条纹（wave-vibration-coupling / wave-2d-ripple-fdtd）。尚缺：实时双频拍频听觉声波输出。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:loadedstring': { nativeIds: ['wave-vibration-coupling'], experiments: [], scope: 'partial', note: 'R18核查：重合：驻波波节/波腹包络演示（wave-vibration-coupling / standing-wave-nodes）。尚缺：多离散质点弦任意初形拉动与简正模正交分解。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:falstad:coupled': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: ['C04'], scope: 'partial', note: 'R18核查：重合：双振子耦合简正模与拍振能量转移（comp-chaos-normal-coriolis / C04）。尚缺：N≥3 振子链色散关系 ω(k) 曲线交互演示。来源 GPL-2.0（隔离参考，未复制源码）。' },
  'ext:myphysicslab:springs-single-spring': { nativeIds: ['tb-x1-spring-oscillator', 'builder-custom-ode-lab'], experiments: [], scope: 'partial', note: 'R18核查：重合：简谐弹簧振子与 x-v-a 相位/参考圆（tb-x1-spring-oscillator）及自定义阻尼振子 ODE（builder-custom-ode-lab）。尚缺：专有实时 (x,v) 相图拖拽初值面板。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-double-spring': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: ['C04'], scope: 'partial', note: 'R18核查：重合：双体耦合简正模与拍振（comp-chaos-normal-coriolis / C04）。尚缺：自由拖拽两质点实时改变串联弹簧初始伸长。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-car-suspension': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺双轮多刚体车身悬架弹簧-阻尼减震与路面凸起动态响应。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pde-string': { nativeIds: ['wave-vibration-coupling'], experiments: [], scope: 'partial', note: 'R18核查：重合：连续行波起振与驻波空间包络（wave-vibration-coupling）。尚缺：可手绘初始拨弦形状的一维 PDE 弦振动数值求解。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-molecule2': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: ['C04'], scope: 'partial', note: 'R18核查：重合：两体弹簧耦合振动本征模式（comp-chaos-normal-coriolis / C04）。尚缺：分子键三维/平面化学构型与质心自由平动视图。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-molecule3': { nativeIds: [], experiments: [], scope: 'none', note: 'R18核查：尚缺：三原子弹簧键多自由度耦合振动专用视图。保留候选；来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-molecule4': { nativeIds: [], experiments: [], scope: 'none', note: 'R18核查：尚缺：四原子分子弹簧网格振动专用视图。保留候选；来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-molecule5': { nativeIds: [], experiments: [], scope: 'none', note: 'R18核查：尚缺：五原子分子弹簧团簇振动专用视图。保留候选；来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-molecule6': { nativeIds: [], experiments: [], scope: 'none', note: 'R18核查：尚缺：六原子晶体晶格热振动专用视图。保留候选；来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-chain-of-springs': { nativeIds: ['wave-vibration-coupling'], experiments: [], scope: 'partial', note: 'R18核查：重合：行波传播与质点振动联动概念（wave-vibration-coupling）。尚缺：离散 N 滑块弹簧链纵波/横波色散传播动画。来源 Apache-2.0，未复制源码。' },
  // R19 最终清零：完成全部剩余外部参考定案（146/146，candidate=0；严格零外部源码拷贝）
  // PhET（CC-BY 4.0）
  'ext:phet:bending-light': { nativeIds: ['builder-optics-ray'], experiments: [], scope: 'partial', note: 'R19定案：重合：斯涅尔定律、全反射临界角、平行玻璃砖与棱镜色散（builder-optics-ray）。尚缺：波前/激光器与量角器自由拖放测量工具。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:build-an-atom': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺交互式拖拽质子/中子/电子构建核素与元素周期表联动教学模型。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:color-vision': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺 RGB 三原色光束混合与滤色片视觉感知模型。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:curve-fitting': { nativeIds: ['exp-mechanics-error-lab', 'exp-electrical-error-lab'], experiments: [], scope: 'partial', note: 'R19定案：重合：实验线性回归拟合与斜率/截距系统误差分析。尚缺：通用任意阶多项式散点拖拽与卡方检验画板。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:density': { nativeIds: ['junior-buoyancy-archimedes'], experiments: ['J03'], scope: 'partial', note: 'R19定案：重合：阿基米德浮力、悬浮/漂浮/沉底条件（junior-buoyancy-archimedes / J03）。尚缺：多材质方块自由投入溢水杯测密度实验台。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:geometric-optics': { nativeIds: ['builder-optics-ray', 'gk-optics-thin-lens-mirror-combo', 'junior-plane-mirror'], experiments: ['J09', 'J10'], scope: 'partial', note: 'R19定案：重合：薄透镜成像、平面镜对称与光路演示。尚缺：球面凹/凸面镜及多点光源自由拖动标尺台。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:models-of-the-hydrogen-atom': { nativeIds: ['modern-rutherford-bohr'], experiments: [], scope: 'partial', note: 'R19定案：重合：玻尔氢原子能级跃迁光谱与光子/电子激发对比（modern-rutherford-bohr）。尚缺：台球/布丁/德布罗意/薛定谔历史模型动画对比。来源 CC-BY 4.0，未复制源码。' },
  'ext:phet:molecules-and-light': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺分子转动/振动/解离与微波/红外/紫外辐射吸收交互演示。来源 CC-BY 4.0，未复制源码。' },
  // Ray Optics（Apache-2.0）
  'ext:ray-optics:internal-reflection': { nativeIds: ['builder-optics-ray', 'tb-x1-polarization-fiber', 'gk-optics-thin-lens-mirror-combo'], experiments: [], scope: 'partial', note: 'R19定案：重合：全反射临界角、光纤导光与水下全反射光斑。尚缺：任意多介质界面自由拼搭光路画布。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:prisms': { nativeIds: ['builder-optics-ray'], experiments: [], scope: 'partial', note: 'R19定案：重合：三棱镜顶角折射与偏向角光路（prism-dispersion）。尚缺：等腰直角/五棱镜全反射棱镜组件自由旋转拼装。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:chromatic-dispersion': { nativeIds: ['builder-optics-ray'], experiments: [], scope: 'partial', note: 'R19定案：重合：白光三棱镜色散光路（prism-dispersion）。尚缺：柯西色散曲线 n(λ) 图表联动编辑。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:minimum-deviation': { nativeIds: ['builder-optics-ray'], experiments: [], scope: 'partial', note: 'R19定案：重合：可调入射角与顶角的三棱镜折射光路。尚缺：自动扫角绘制最小偏向角极值曲线。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:apparent-depth': { nativeIds: ['gk-optics-thin-lens-mirror-combo'], experiments: [], scope: 'partial', note: 'R19定案：重合：水中折射光路与全反射光斑边界（water-spot-tir）。尚缺：独立池底物点视深反向延长线虚像标尺预设。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:parabolic-mirror': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺抛物面反射镜无球差平行会聚专用光路组件。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:periscope': { nativeIds: ['junior-plane-mirror'], experiments: ['J09'], scope: 'partial', note: 'R19定案：重合：单平面镜反射对称与镜面旋转（J09）。尚缺：双 45° 平面镜潜望镜折叠光路专用预设。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:newtonian-telescope': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺抛物主镜+45° 副镜+目镜牛顿反射式望远镜组合光路。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:rainbows': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺球形水滴二次折射反射色散主虹/霓虹成因光路。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:camera-obscura': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺针孔小孔成像与光斑弥散暗箱模型。来源 Apache-2.0，未复制源码。' },
  'ext:ray-optics:retroreflectors': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺直角双/三面角反射器逆反射光路。来源 Apache-2.0，未复制源码。' },
  // Falstad 光学与量子（GPL-2.0 隔离参考）
  'ext:falstad:diffraction': { nativeIds: ['optics-wave-interference', 'wave-2d-ripple-fdtd'], experiments: [], scope: 'partial', note: 'R19定案：重合：夫琅禾费单缝/光栅缺级与 2D FDTD 单缝衍射。尚缺：任意 2D 孔径菲涅尔近场衍射花样。来源 GPL-2.0（仅隔离 iframe 沙箱参考，未复制源码）。' },
  'ext:falstad:qm1d': { nativeIds: ['comp-relativity-quantum-tunneling'], experiments: [], scope: 'partial', note: 'R19定案：重合：一维含时薛定谔方程单/双势垒隧穿共振（tdse-sub-barrier-tunneling / tdse-double-barrier-resonance）。尚缺：多本征态自由叠加权重拖动与无限深势阱预设。来源 GPL-2.0（仅隔离 iframe 沙箱参考，未复制源码）。' },
  'ext:falstad:qmatom': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺 3D 氢原子球谐电子云概率密度渲染（原生 N02 仅玻尔 n-only 能级）。来源 GPL-2.0（仅隔离 iframe 沙箱参考，未复制源码）。' },
  // MyPhysicsLab 剩余力学与多原子分子（Apache-2.0）
  'ext:myphysicslab:springs-collide-blocks': { nativeIds: ['gk-mech-collision-spring-energy', 'mech-spring-separation'], experiments: [], scope: 'partial', note: 'R19定案：重合：弹簧滑块碰撞与回溯精确事件检测（gk-mech-collision-spring-energy / mech-spring-separation）。尚缺：任意数量滑块自由串接弹簧碰撞链。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-rigid-body': { nativeIds: ['builder-mechanics-lab', 'comp-rigid-rolling-slip'], experiments: [], scope: 'partial', note: 'R19定案：重合：Rapier2D 刚体受力碰撞与刚体滚动打滑角加速度演示。尚缺：任意多边形表面自由拖拽力作用点编辑器。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-billiards': { nativeIds: ['mech-collision-recoil', 'builder-mechanics-lab'], experiments: [], scope: 'partial', note: 'R19定案：重合：二维斜碰动量传递（collision-2d-oblique）与 Rapier2D 弹性碰撞。尚缺：15 球完整台球桌多球连碰预设。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-chain': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺多节刚体铰链悬链线静平衡与摆动专用模型。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-newtons-cradle': { nativeIds: ['builder-mechanics-lab'], experiments: [], scope: 'partial', note: 'R19定案：重合：newtons-cradle-chain 有限水平导轨等质量连锁弹性碰撞。尚缺：带摆绳圆弧轨迹牛顿摆专用约束预设。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-do-nothing': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺椭圆规连杆滑槽机构运动学演示。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-pendulum-clock': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺机械摆钟擒纵轮间歇冲量计时机构模型。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-double-pendulum2': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: ['C02'], scope: 'partial', note: 'R19定案：重合：拉格朗日混沌双摆（comp-chaos-normal-coriolis / C02）。尚缺：多边形铰接刚体物理引擎版双摆。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-cart-pendulum': { nativeIds: ['mech-collision-recoil'], experiments: [], scope: 'partial', note: 'R19定案：重合：水平动量守恒反冲系统。尚缺：小车-摆杆拉格朗日耦合摇摆专用预设。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-curved-objects': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺任意曲面刚体几何轮廓接触与弹跳求解器。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-pile': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺多刚体自由堆积与摩擦静平衡沙盒预设。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:engine2D-shapes': { nativeIds: ['builder-mechanics-lab'], experiments: [], scope: 'partial', note: 'R19定案：重合：球体与矩形刚体碰撞沙盒（builder-mechanics-lab）。尚缺：任意凸/凹多边形自由绘制形状碰撞库。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pendulum-rigid-double-pendulum': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: ['C02'], scope: 'partial', note: 'R19定案：重合：混沌双摆演化（comp-chaos-normal-coriolis / C02）。尚缺：均质刚性杆转动惯量双摆专用模式。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pendulum-compare-double-pendulum': { nativeIds: ['comp-chaos-normal-coriolis'], experiments: ['C02'], scope: 'partial', note: 'R19定案：重合：双摆初值微扰分离对比（comp-chaos-normal-coriolis / C02）。尚缺：两套独立质量/杆长双摆并排独立调节。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:springs-collide-spring': { nativeIds: ['gk-mech-collision-spring-energy'], experiments: [], scope: 'partial', note: 'R19定案：重合：弹簧滑块碰撞缓冲与弹性储能极值（gk-mech-collision-spring-energy）。尚缺：双滑块各自独立弹簧对撞专用预设。来源 Apache-2.0，未复制源码。' },
  'ext:myphysicslab:pendulum-reaction-pendulum': { nativeIds: [], experiments: [], scope: 'none', note: 'R19定案（仅参考隔离）：尚缺牛顿第三定律反作用力铰接双摆专用模型。来源 Apache-2.0，未复制源码。' },
};

const SOURCE_LICENSE_NOTE = {
  phet: 'CC-BY 4.0（保留署名与原链接，默认零外网请求）',
  myphysicslab: 'Apache-2.0（保留署名与原链接，默认零外网请求）',
  'ray-optics': 'Apache-2.0（保留署名与原链接，默认零外网请求）',
  falstad: 'GPL-2.0（严禁复制源码或静态链接，仅独立 iframe 沙箱隔离并标注署名）',
  geogebra: 'CC-BY-SA / 教育非商用（默认零外网请求，仅参考库入口）',
};

function sanitizeCell(text) {
  return String(text ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

async function main() {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'physforge-ext-disp-'));
  let server;
  try {
    server = await createServer({
      root: repoRoot,
      configFile: false,
      cacheDir,
      server: { middlewareMode: true, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true, include: [] },
      ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
      appType: 'custom',
      logLevel: 'warn',
    });

    const extMod = await server.ssrLoadModule('/apps/web/src/external/externalSimsCatalog.ts');
    const simCatMod = await server.ssrLoadModule('/simulations/catalog.ts');
    const expMod = await server.ssrLoadModule('/apps/web/src/experiments/experimentCatalog.ts');

    const baselinePath = path.join(repoRoot, 'docs/v6/BASELINE_99786679d.json');
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    const nativeIds = new Set(simCatMod.simulationCatalog.map((e) => e.meta.id));
    const expCodes = new Set(expMod.EXPERIMENT_CATALOG.map((e) => e.code));
    const extById = new Map(extMod.EXTERNAL_SIMS_CATALOG.map((e) => [e.id, e]));

    const records = [];
    const missingFromCatalog = [];
    const invalidMappings = [];

    for (const baseExt of baseline.external) {
      const live = extById.get(baseExt.id);
      if (!live) {
        missingFromCatalog.push(baseExt.id);
        continue;
      }
      const legacyReplaces = Array.isArray(baseExt.replacesNativeIds) ? baseExt.replacesNativeIds : [];
      const extra = V6_EXTRA_TOPIC_MAP[baseExt.id] ?? null;

      for (const nid of [...legacyReplaces, ...(extra?.nativeIds ?? [])]) {
        if (!nativeIds.has(nid)) invalidMappings.push({ externalId: baseExt.id, invalidNativeId: nid });
      }
      for (const ec of extra?.experiments ?? []) {
        if (!expCodes.has(ec)) invalidMappings.push({ externalId: baseExt.id, invalidExpCode: ec });
      }

      const v6NativeIds = [...new Set([...legacyReplaces, ...(extra?.nativeIds ?? [])])];
      const v6Experiments = extra?.experiments ?? [];
      const coverageScope = v6NativeIds.length > 0 ? (extra?.scope ?? 'partial') : 'none';
      const missingTopic =
        coverageScope === 'none'
          ? `${live.titleZh}（待后续评估原生化候选）`
          : legacyReplaces.length > 0
            ? 'V6 已恢复原生主入口，外部交互细项保留作对照参考'
            : (extra?.note ?? '部分覆盖');

      records.push({
        id: live.id,
        source: live.source,
        language: live.language,
        stage: live.stage,
        domain: live.domain,
        titleZh: live.titleZh,
        legacyReplacedNativeIds: legacyReplaces,
        v6NativeCounterparts: v6NativeIds,
        v6Experiments,
        coverageScope,
        disposition: legacyReplaces.length > 0
          ? 'restore-native-keep-ref'
          : v6NativeIds.length > 0
            ? 'mapped-native-keep-ref'
            : extra !== null
              ? 'ref-only-isolated'
              : 'keep-ref-candidate-backlog',
        missingOrNote: missingTopic,
        availability: live.localPath ? 'local-mirror-configured' : 'online-only-reference',
        license: live.license,
        licenseVerification: SOURCE_LICENSE_NOTE[live.source] ?? '待核实',
        fallbackPath: v6NativeIds.length > 0 ? `?model=${v6NativeIds[0]}` : 'reference-library-only',
        attributionUrl: live.attributionUrl,
      });
    }

    if (missingFromCatalog.length > 0 || invalidMappings.length > 0) {
      console.error(JSON.stringify({ missingFromCatalog, invalidMappings }, null, 2));
      process.exitCode = 1;
      return;
    }

    const extraLiveIds = extMod.EXTERNAL_SIMS_CATALOG.map((e) => e.id).filter(
      (id) => !baseline.external.some((b) => b.id === id)
    );

    const counts = {
      baselineTotal: baseline.external.length,
      recordedTotal: records.length,
      extraLiveIds: extraLiveIds.length,
      restoreNativeKeepRef: records.filter((r) => r.disposition === 'restore-native-keep-ref').length,
      mappedNativeKeepRef: records.filter((r) => r.disposition === 'mapped-native-keep-ref').length,
      refOnlyIsolated: records.filter((r) => r.disposition === 'ref-only-isolated').length,
      candidateBacklog: records.filter((r) => r.disposition === 'keep-ref-candidate-backlog').length,
      bySource: {},
      byStage: {},
    };
    for (const r of records) {
      counts.bySource[r.source] = (counts.bySource[r.source] ?? 0) + 1;
      counts.byStage[r.stage] = (counts.byStage[r.stage] ?? 0) + 1;
    }

    const outJson = path.join(repoRoot, 'docs/v6/EXTERNAL_146_DISPOSITION.json');
    const outMd = path.join(repoRoot, 'docs/v6/EXTERNAL_146_DISPOSITION.md');
    const payload = {
      schemaVersion: 1,
      generatedAtUtc: new Date().toISOString(),
      baselineCommit: baseline.commit,
      counts,
      extraLiveIds,
      records,
    };
    fs.writeFileSync(outJson, JSON.stringify(payload, null, 2) + '\n', 'utf8');

    const lines = [
      '# PhysForge V6.0 外部参考资源 146 条处置台账',
      '',
      `> 由 \`scripts/v6-generate-external-disposition.mjs\` 基于 \`BASELINE_99786679d.json\` 与实时目录自动对账生成（${payload.generatedAtUtc}）。`,
      '',
      '## 1. 汇总统计',
      '',
      `- 基线外部资源总数：**${counts.baselineTotal}**（实时台账记录：**${counts.recordedTotal}**，新增未在基线内：**${counts.extraLiveIds}**）`,
      `- V6 已恢复原生主入口（保留外部参考）：**${counts.restoreNativeKeepRef}**（原 33 条 \`replacesNativeIds\` 全量保留）`,
      `- V6 新增原生实验/模型对应（保留外部参考）：**${counts.mappedNativeKeepRef}**`,
      `- 已核查定案仅保留隔离参考（无对应原生模型，不纳入 V6 原生化）：**${counts.refOnlyIsolated}**`,
      `- 未核查候选存量：**${counts.candidateBacklog}**`,
      `- 按来源分布：\`phet=${counts.bySource.phet ?? 0}\` · \`myphysicslab=${counts.bySource.myphysicslab ?? 0}\` · \`falstad=${counts.bySource.falstad ?? 0}\` · \`ray-optics=${counts.bySource['ray-optics'] ?? 0}\` · \`geogebra=${counts.bySource.geogebra ?? 0}\``,
      `- 按学段分布：\`junior=${counts.byStage.junior ?? 0}\` · \`textbook=${counts.byStage.textbook ?? 0}\` · \`gaokao=${counts.byStage.gaokao ?? 0}\` · \`university=${counts.byStage.university ?? 0}\``,
      '',
      '> 注：所有外部条目默认隔离于“工具 → 外部参考库”，零外网请求；`localPath` 均为空时标 `online-only-reference`，不虚称已镜像离线化。Falstad（GPL-2.0）仅允许独立 iframe 沙箱加载，严禁复制源码。',
      '',
      '## 2. 逐条处置明细（146 条全量）',
      '',
      '| ID | 来源 | 学段 | 主题 | 原覆盖 | V6 原生对应 | 实验 | 覆盖范围 | 可用条件 | 许可核实 | 回退 | 备注/尚缺主题 |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|',
    ];
    for (const r of records) {
      lines.push(
        `| \`${r.id}\` | ${r.source} | ${r.stage} | ${sanitizeCell(r.titleZh)} | ${r.legacyReplacedNativeIds.join(', ') || '—'} | ${r.v6NativeCounterparts.join(', ') || '—'} | ${r.v6Experiments.join(', ') || '—'} | ${r.coverageScope} | ${r.availability} | ${sanitizeCell(r.license)} | \`${r.fallbackPath}\` | ${sanitizeCell(r.missingOrNote)} |`
      );
    }
    fs.writeFileSync(outMd, lines.join('\n') + '\n', 'utf8');
    console.log(JSON.stringify({ ok: true, outJson: path.relative(repoRoot, outJson), outMd: path.relative(repoRoot, outMd), counts }, null, 2));
  } finally {
    try {
      await server?.close();
    } finally {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
