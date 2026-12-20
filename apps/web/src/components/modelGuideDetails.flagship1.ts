import type { ModelGuideDetail } from './modelGuideDetails.js';

/**
 * 1–22 号旗舰力学与电磁学模型详细教学指引（核心公式、变量说明、原理推导、课堂演示步骤）。
 */
export const FLAGSHIP1_MODEL_GUIDE_DETAILS: Readonly<Record<string, ModelGuideDetail>> = {
  'builder-composite-em-field': {
    formulas: [
      { name: '洛伦兹力与回旋半径', latex: 'qvB = m\\frac{v^2}{R} \\implies R = \\frac{mv}{qB}', condition: '纯匀强磁场且 v ⊥ B；速度大小不变，轨迹为圆弧' },
      { name: '回旋周期与偏转时间', latex: 'T = \\frac{2\\pi m}{qB}, \\quad t = \\frac{\\theta}{2\\pi}T', condition: '周期与速率 v 及半径 R 无关，运动时间仅由圆心角 θ 决定' },
      { name: '正交电磁场配速分解', latex: 'v_{\\text{漂}} = \\frac{E}{B}, \\quad qE = qv_{\\text{漂}}B', condition: 'E ⊥ B 时合运动 = 匀速直线漂移 + 匀速圆周（摆线）' },
    ],
    variables: [
      { symbol: 'B', name: '磁感应强度', unit: 'T', meaning: '决定洛伦兹力强弱，越大则回旋半径 R 越小、周期 T 越短' },
      { symbol: 'v_0', name: '入射初速度', unit: 'm/s', meaning: '控制轨道半径 R，在放缩圆问题中用于寻找边界相切临界' },
      { symbol: 'q/m', name: '粒子比荷', unit: 'C/kg', meaning: '电荷量与质量之比，决定粒子偏转难易程度与圆周周期' },
      { symbol: 'E', name: '匀强电场强度', unit: 'N/C', meaning: '在正交复合场中改变粒子动能并决定漂移速度 E/B' },
    ],
    derivation: [
      { title: '1. 确定受力与圆心几何', detail: '纯磁场中洛伦兹力始终垂直速度方向，只改变方向不改变速率；过入射点与出射点作速度垂线，交点即为圆心。', latex: '\\vec{F}_L = q\\vec{v} \\times \\vec{B}, \\quad \\vec{F}_L \\perp \\vec{v}' },
      { title: '2. 放缩圆与旋转圆临界判据', detail: '定方向变速率时圆心沿入射垂线移动形成放缩圆，相切临界满足几何距离等于 R；定速率变方向时圆心在以入射点为圆心、R 为半径的圆上旋转，最大弦长为 2R。', latex: 'R_{\\text{临}}(1 + \\sin\\theta) = d \\quad (\\text{条形边界相切})' },
      { title: '3. 圆形磁场磁聚焦条件', detail: '当粒子轨道半径恰好等于圆形磁场半径 R = R_B 时，入射点、出射点与两圆心构成菱形，所有平行入射粒子必汇聚于同一点射出。', latex: 'R = R_B \\implies \\text{平行入射必同点汇聚}' },
      { title: '4. 正交复合场配速法', detail: '将初速度拆分为漂移速度 v_漂 = E/B（其洛伦兹力与电场力平衡）和剩余分速度（仅受剩余洛伦兹力做匀速圆周），合轨迹即为摆线。', latex: '\\vec{v} = \\vec{v}_{\\text{漂}} + \\vec{v}_{\\text{圆}}, \\quad y_{\\max} = \\frac{2mE}{qB^2}\\;(\\text{静止释放})' },
    ],
    demoSteps: [
      { stage: '情境导入', action: '选择「放缩圆 / 有界磁场」预设，暂停状态先让学生手绘圆心位置并预测粒子从哪条边射出。', prompt: '速度加倍后，粒子在磁场中停留的时间一定减半吗？' },
      { stage: '临界探索', action: '拖动画布中的初速度手柄 v₀ 连续增大，停在轨迹恰好与右边界相切的临界态。', prompt: '相切瞬间圆心角如何变化？为何一旦穿透右边界，运动时间会突然跳降？' },
      { stage: '磁聚焦验证', action: '切换至「圆形磁场磁聚焦」预设，验证 R = R_B 时的平行汇聚，再微调 B 破坏等半径条件对照发散效果。' },
      { stage: '复合场进阶', action: '切至「正交电磁场摆线」预设并打开示波器，对照动能曲线验证「洛伦兹力不做功、只有电场力做功」。' },
    ],
  },
  'wave-vibration-coupling': {
    formulas: [
      { name: '波速、波长与频率关系', latex: 'v = \\lambda f = \\frac{\\lambda}{T}', condition: '波速由介质决定，频率由波源决定，波长由两者共同决定' },
      { name: '一维简谐行波方程', latex: 'y(x,t) = A\\sin\\!\\left(2\\pi\\left(\\frac{t}{T} - \\frac{x}{\\lambda}\\right) + \\varphi_0\\right)', condition: '沿 +x 方向传播；固定 t 为波形图，固定 x 为质点振动图' },
      { name: '双波源相干干涉条件', latex: '\\Delta r = |r_1 - r_2| = \\begin{cases} k\\lambda & \\text{振动加强（同相源）} \\\\ (k + \\tfrac{1}{2})\\lambda & \\text{振动减弱（同相源）} \\end{cases}', condition: '两波源频率相同、相位差恒定；反相波源加强减弱互换' },
      { name: '多普勒频移公式', latex: 'f\' = f\\frac{v \\pm v_o}{v \\mp v_s}', condition: '波源与观察者相互靠近时接收频率升高，远离时降低' },
    ],
    variables: [
      { symbol: 'A', name: '振幅', unit: 'm', meaning: '质点离开平衡位置的最大位移，决定波的能量密度' },
      { symbol: '\\lambda', name: '波长', unit: 'm', meaning: '相邻两个同相质点之间的距离，一个周期内波前进的距离' },
      { symbol: 'T', name: '周期', unit: 's', meaning: '质点完成一次全振动的时间，等于波源振动周期' },
      { symbol: 'v_s', name: '波源运动速度', unit: 'm/s', meaning: '多普勒模式中决定前方波前挤压程度，v_s > v 时出现马赫锥' },
    ],
    derivation: [
      { title: '1. 因果起振与相位滞后', detail: '波源振动经时间 Δt = x/v 传至距波源 x 处，故该质点振动相位始终落后波源 Δφ = 2πx/λ，波前未到前质点保持静止。', latex: '\\Delta\\varphi = \\frac{2\\pi x}{\\lambda}' },
      { title: '2. 上下坡法判别振动方向', detail: '沿波的传播方向看，处于「上坡」的质点下一瞬间位置下移（向下振动），处于「下坡」的质点向上振动；可由偏导 ∂y/∂t = -v·∂y/∂x 严格证明。', latex: 'v_y = \\frac{\\partial y}{\\partial t} = -v\\frac{\\partial y}{\\partial x}' },
      { title: '3. 叠加原理与驻波形成', detail: '两列等幅反向行波叠加，空间项与时间项分离：相邻波节间距 λ/2，波节处振幅恒为零，能量在波腹与波节间局域转换不向外净传输。', latex: 'y = 2A\\cos\\!\\left(\\frac{2\\pi x}{\\lambda}\\right)\\sin(\\omega t)' },
    ],
    demoSteps: [
      { stage: '双图对照', action: '默认行波预设下运行仿真，同时指向画布上方 y-x 波形图与下方追踪质点 y-t 振动图。', prompt: '为什么上方波形向右跑，红点却只在原地上下动？' },
      { stage: '上下坡实证', action: '点击暂停，让学生用上下坡法判断红点振动方向，随后点击「单步」验证红点下一帧位移方向。' },
      { stage: '干涉与反相', action: '切换至「双波源干涉」预设，观察中垂线亮纹，再将相位差切换为 π 对比中垂线明暗反转。' },
      { stage: '多普勒拓展', action: '切换至「多普勒效应」预设，拉高波源速度 v_s 逼近并超过波速，展示波前挤压与马赫激波锥。' },
    ],
  },
  'em-induction-double-rod': {
    formulas: [
      { name: '动生电动势与安培力', latex: 'E = BLv, \\quad I = \\frac{E_{\\text{合}}}{R_{\\text{总}}}, \\quad F_A = BIL', condition: '导体棒垂直切割匀强磁感线，安培力始终阻碍相对运动' },
      { name: '恒力单杆收尾速度', latex: 'v_m = \\frac{FR}{B^2L^2}', condition: '当安培力增大至 F_A = F 时加速度归零，进入匀速态' },
      { name: '接电容器无电阻加速度', latex: 'a = \\frac{F}{m + CB^2L^2}', condition: '充电电流 I = C\\frac{dU}{dt} = CBLa 与加速度成正比，故做匀加速运动' },
      { name: '双杆广义动量守恒', latex: 'm_1v_1 + m_2v_2 = m_1v_0 \\; (L_1=L_2); \\quad \\frac{m_1\\Delta v_1}{L_1} = \\frac{m_2\\Delta v_2}{L_2}', condition: '光滑无外力双杆受等大反向安培力冲量（不等距时冲量比等于 L₁:L₂）' },
    ],
    variables: [
      { symbol: 'B', name: '磁感应强度', unit: 'T', meaning: '决定感应电动势与电磁阻尼强弱（阻尼系数正比于 B²）' },
      { symbol: 'L', name: '导轨间距', unit: 'm', meaning: '有效切割长度；不等距双杆中决定两杆最终速度比' },
      { symbol: 'R', name: '回路总电阻', unit: 'Ω', meaning: '限制感应电流并耗散焦耳热，决定收敛时间常数 τ = mR/(B²L²)' },
      { symbol: 'C', name: '接入电容', unit: 'F', meaning: '电容回路中等效增加惯性质量 Δm = CB²L²，储存电场能' },
    ],
    derivation: [
      { title: '1. 单杆恒力微分方程与指数收敛', detail: '由牛顿第二定律 m dv/dt = F - B²L²v/R，速度按指数趋近收尾速度 v_m，加速度与电流同步按指数衰减至零。', latex: 'v(t) = v_m\\!\\left(1 - e^{-t/\\tau}\\right), \\quad \\tau = \\frac{mR}{B^2L^2}' },
      { title: '2. 动量定理求电荷量与位移', detail: '对变加速过程两边积分，安培力冲量与通过电荷量 q = ΔΦ/R 线性关联，无需解微分方程即可由初末速度反推位移。', latex: 'Ft - BLq = m\\Delta v, \\quad q = \\frac{BLx}{R}' },
      { title: '3. 电容电路匀加速机制', detail: '理想无电阻接电容时 U_C = BLv，瞬时电流 I = C d(BLv)/dt = CBLa；代入 F - BIL = ma 消去时间即得恒定加速度。', latex: 'F - CB^2L^2 a = ma \\implies a = \\frac{F}{m + CB^2L^2}' },
      { title: '4. 能量守恒与焦耳热分配', detail: '外力做功转化为动能增量与回路总焦耳热；双杆串联回路中电流处处相等，焦耳热按电阻比例分配。', latex: 'W_F = \\Delta E_k + Q_{\\text{总}}, \\quad \\frac{Q_1}{Q_2} = \\frac{R_1}{R_2}' },
    ],
    demoSteps: [
      { stage: '单杆建模', action: '选择单杆恒力接电阻预设，运行并展开下方 I-t 与 v-t 示波器，观察速度渐近平台与电流上升趋稳。', prompt: '把电阻 R 增大一倍，最终收尾速度 v_m 会变大还是变小？' },
      { stage: '电容反直觉对照', action: '切换至「单杆接电容器」预设，暂停后提问学生导体棒做什么运动，再运行验证 v-t 呈严格斜直线（匀加速）。' },
      { stage: '双杆动量守恒', action: '切换至「双杆无外力切割」预设，运行至两杆共速，读出总动量守恒与总动能减少量恰好等于焦耳热 Q。' },
      { stage: '不等距拓展', action: '切至不等距双杆预设（L₁ ≠ L₂），观察最终并非共速而是满足 B L₁ v₁ = B L₂ v₂（回路总电动势归零）。' },
    ],
  },
  'mech-block-conveyor': {
    formulas: [
      { name: '滑动摩擦加速度', latex: 'a = \\mu g\\cos\\theta \\pm g\\sin\\theta', condition: '符号取决于滑块相对传送带的运动方向（相对向上则摩擦向下）' },
      { name: '相对位移与划痕长度', latex: '\\Delta x_{\\text{rel}} = \\left|x_{\\text{块}} - x_{\\text{带}}\\right| = \\int |v_{\\text{块}} - v_{\\text{带}}|\\,dt', condition: '等于 v-t 图像中两速度曲线围成的面积；往返时划痕取最大覆盖段' },
      { name: '摩擦生热公式', latex: 'Q = f_k \\cdot s_{\\text{rel}}', condition: 's_rel 为相对路程（非位移），等于系统机械能损失（外力无额外功时）' },
      { name: '倾斜传送带共速后判据', latex: '\\mu \\ge \\tan\\theta \\implies \\text{共速匀速}; \\quad \\mu < \\tan\\theta \\implies \\text{继续加速下滑}', condition: '共速瞬间滑动摩擦突变为静摩擦或反向滑动摩擦' },
    ],
    variables: [
      { symbol: '\\mu', name: '动摩擦因数', unit: '无量纲', meaning: '决定最大静摩擦与滑动摩擦加速度上限，也是倾斜带共速分界依据' },
      { symbol: 'v_{\\text{带}}', name: '传送带速度', unit: 'm/s', meaning: '决定滑块共速目标及相对运动方向翻转点' },
      { symbol: '\\theta', name: '传送带倾角', unit: '°', meaning: '引入重力沿斜面分力 mg sinθ，与 μg cosθ 竞争决定共速后状态' },
      { symbol: 'Q', name: '摩擦生热', unit: 'J', meaning: '系统内能增量，严格等于滑动摩擦力乘以相对路程' },
    ],
    derivation: [
      { title: '1. 共速临界事件精准捕获', detail: '只要 v_块 ≠ v_带，滑块受恒定滑动摩擦力；当两速度相等瞬间进入临界点，必须重新判定静摩擦能否提供维持共速所需的合力。', latex: 'v_{\\text{块}}(t^*) = v_{\\text{带}} \\implies \\text{重新受力分析}' },
      { title: '2. 水平传送带能量对账', detail: '静止放上滑块至共速：滑块位移 x_块 = v²/(2μg)，皮带位移 x_带 = v²/(μg)，相对划痕 Δx = x_块，故生热 Q = ½mv² = ΔE_k，电机总耗功 W = mv²。', latex: 'Q = f\\Delta x = \\frac{1}{2}mv^2 = \\Delta E_k, \\quad W_{\\text{电机}} = Q + \\Delta E_k = mv^2' },
      { title: '3. 倾斜带两段斜率突变', detail: '向下传送带初速为零释放：先以 a₁ = g(sinθ + μcosθ) 加速至共速；若 μ < tanθ，摩擦力反向，改以 a₂ = g(sinθ - μcosθ) 继续加速。', latex: 'a_1 = g(\\sin\\theta + \\mu\\cos\\theta) \\xrightarrow{\\text{共速}} a_2 = g(\\sin\\theta - \\mu\\cos\\theta)' },
    ],
    demoSteps: [
      { stage: '打破直觉', action: '打开「水平传送带」预设，静止释放滑块，开启受力矢量观察滑动摩擦力指向右侧（与运动同向，做正功）。', prompt: '摩擦力一定阻碍物体运动吗？电机多消耗的能量去哪儿了？' },
      { stage: '临界突折观察', action: '切换「倾斜向下传送带（μ < tanθ）」预设并打开 v-t 示波器，运行至共速钉点。', prompt: '共速瞬间 v-t 曲线为什么出现折角？摩擦力方向发生了什么变化？' },
      { stage: '分界条件验证', action: '把动摩擦因数 μ 逐步调大至超过 tanθ，重新运行对比共速后由「继续加速」变为「匀速随行」。' },
      { stage: '板块迁移', action: '切换至「板块模型」预设，对比外力驱动木板时两体何时共同加速、何时相对滑动并核对生热与划痕长度。' },
    ],
  },
  'builder-optics-ray': {
    formulas: [
      { name: '折射定律（斯涅尔定律）', latex: 'n_1\\sin\\theta_1 = n_2\\sin\\theta_2', condition: '光线从折射率 n₁ 介质斜射入 n₂ 介质，入射角与折射角均与法线夹角' },
      { name: '全反射临界角', latex: '\\sin C = \\frac{n_2}{n_1} \\quad (n_1 > n_2)', condition: '光从光密介质射向光疏介质且入射角 θ₁ ≥ C 时折射光完全消失' },
      { name: '平行玻璃砖侧移量', latex: '\\Delta d = h\\frac{\\sin(\\theta_1 - \\theta_2)}{\\cos\\theta_2}', condition: '出射光线与入射光线严格平行，侧移量随厚度 h 与折射率 n 增大而增大' },
      { name: '薄透镜成像与双缝条纹间距', latex: '\\frac{1}{u} + \\frac{1}{v} = \\frac{1}{f}, \\quad \\Delta x = \\frac{L}{d}\\lambda', condition: '实像 v > 0、虚像 v < 0；双缝干涉明暗条纹等间距分布' },
    ],
    variables: [
      { symbol: 'n', name: '绝对折射率', unit: '无量纲', meaning: 'n = c/v，反映介质对光的偏折能力，红光最小、紫光最大' },
      { symbol: 'C', name: '全反射临界角', unit: '°', meaning: '折射角达到 90° 时的入射角阈值，越大越不易发生全反射' },
      { symbol: 'u, v, f', name: '物距、像距与焦距', unit: 'cm / m', meaning: '决定凸透镜成像的实虚、倒正与放大率 m = |v/u|' },
      { symbol: '\\lambda, d, L', name: '波长、双缝距与屏距', unit: 'nm / mm / m', meaning: '共同决定双缝干涉相邻亮纹间距 Δx' },
    ],
    derivation: [
      { title: '1. 全反射临界条件推导', detail: '在折射定律中令光疏侧折射角 θ₂ = 90°，即得 sin C = n₂/n₁；当 θ₁ > C 时 sin θ₂ > 1 无实数解，能量 100% 反射回光密介质。', latex: 'n_1\\sin C = n_2\\sin 90^\\circ \\implies C = \\arcsin\\!\\left(\\frac{n_2}{n_1}\\right)' },
      { title: '2. 玻璃砖平行出射与三棱镜色散', detail: '平行界面两次折射满足 n₁sinθ₁ = n₂sinθ₂ = n₁sinθ₃，故 θ₃ = θ₁；三棱镜两面不平行且 n_紫 > n_红，紫光偏向角更大从而展开光谱。', latex: 'n_{\\text{紫}} > n_{\\text{红}} \\implies \\delta_{\\text{紫}} > \\delta_{\\text{红}}' },
      { title: '3. 凸透镜 2f 与 f 两大分界点', detail: '由 1/v = 1/f - 1/u：u > 2f 成倒立缩小实像，u = 2f 等大，f < u < 2f 倒立放大实像，u < f 时 v < 0 成正立放大虚像。', latex: 'v = \\frac{uf}{u - f}, \\quad m = \\left|\\frac{v}{u}\\right|' },
    ],
    demoSteps: [
      { stage: '全反射临界', action: '在「全反射」预设下拖动入射光线手柄缓慢增大入射角，紧盯折射光线贴近界面并瞬间消失。', prompt: '临界角瞬间，反射光强度发生了什么变化？' },
      { stage: '色散与侧移', action: '依次切换「平行玻璃砖」与「三棱镜色散」预设，改变玻璃折射率观察红紫光偏向角分离。' },
      { stage: '透镜动态追踪', action: '切至「凸透镜成像」预设，从 u > 2f 缓慢向右拖动物点跨越 2f 与 f，观察「物近像远像变大」及跨焦点虚实翻转。' },
      { stage: '波动光学衔接', action: '切至「杨氏双缝干涉」预设，分别增大波长 λ 与双缝间距 d，对照公式验证条纹变宽与变密规律。' },
    ],
  },
  'builder-mechanics-lab': {
    formulas: [
      { name: '牛顿第二定律与约束方程', latex: '\\sum \\vec{F} = m\\vec{a}, \\quad \\mathbf{A}\\ddot{\\mathbf{q}} = \\mathbf{b}', condition: '通过 Udwadia-Kalaba 精确求解轻绳/刚性杆理想约束反力' },
      { name: '一维碰撞动量守恒与恢复系数', latex: 'm_1v_1 + m_2v_2 = m_1v_1\' + m_2v_2\', \\quad e = \\frac{v_2\' - v_1\'}{v_1 - v_2}', condition: 'e = 1 完全弹性碰撞（动能守恒）；e = 0 完全非弹性碰撞（共速，动能损失最大）' },
      { name: '阿特伍德机加速度与张力', latex: 'a = \\frac{m_2 - m_1}{m_1 + m_2}g, \\quad T = \\frac{2m_1m_2}{m_1 + m_2}g', condition: '轻绳不可伸长且滑轮光滑无质量，绳张力介于 m₁g 与 m₂g 之间' },
    ],
    variables: [
      { symbol: 'e', name: '碰撞恢复系数', unit: '无量纲', meaning: '0 ≤ e ≤ 1，刻画碰撞后相对分离速度与碰前相对接近速度之比' },
      { symbol: 'T', name: '轻绳张力', unit: 'N', meaning: '连接体之间的理想约束内力，保证两物体加速度大小严格相等' },
      { symbol: 'k', name: '弹簧劲度系数', unit: 'N/m', meaning: '控制气垫导轨弹簧振子的恢复力与固有振荡角频率' },
      { symbol: '\\Delta E_k', name: '碰撞动能损失', unit: 'J', meaning: '非弹性碰撞中转化为内能的机械能，满足 ΔE_k = ½μ(1-e²)(v₁-v₂)²' },
    ],
    derivation: [
      { title: '1. 弹性碰撞速度解析公式', detail: '联立动量守恒与恢复系数 e = 1，直接解得碰后速度；当 m₁ = m₂ 时两球严格交换速度（牛顿摆物理基础）。', latex: 'v_1\' = \\frac{(m_1-m_2)v_1 + 2m_2v_2}{m_1+m_2}, \\quad v_2\' = \\frac{(m_2-m_1)v_2 + 2m_1v_1}{m_1+m_2}' },
      { title: '2. 碰撞动能损失通用表达', detail: '在质心系中碰撞使相对动能乘以 e²，故动能损失仅与约化质量 μ = m₁m₂/(m₁+m₂)、相对初速和 (1-e²) 有关。', latex: '\\Delta E_k = \\frac{1}{2}\\frac{m_1m_2}{m_1+m_2}(1 - e^2)(v_1 - v_2)^2' },
      { title: '3. 整体法与隔离法求约束内力', detail: '阿特伍德机中先以两物块为整体求加速度 a，再隔离任一物块由 m₁g - T = -m₁a 解得绳张力 T，体现超失重与调和平均特征。', latex: 'T = m_1(g + a) = m_2(g - a) = \\frac{2m_1m_2}{m_1+m_2}g' },
    ],
    demoSteps: [
      { stage: '等质速度交换', action: '选择「牛顿摆 / 弹性碰撞」预设，保持 m₁ = m₂、e = 1 运行，观察动量无损耗接力传递。', prompt: '为什么拉起 2 个球撞击后不会弹出 1 个高速球？' },
      { stage: '恢复系数扫描', action: '将恢复系数 e 从 1.0 依次降至 0.5 与 0.0，对比示波器中动量守恒线平直但总动能阶梯下降。' },
      { stage: '阿特伍德机受力', action: '切至「阿特伍德机」预设并开启 Auto-FBD 受力矢量，对比重物侧 T < m₂g（失重）与轻物侧 T > m₁g（超重）。' },
    ],
  },
  'builder-circuit-mna': {
    formulas: [
      { name: '闭合电路欧姆定律与路端电压', latex: 'I = \\frac{E}{R_{\\text{外}} + r}, \\quad U = E - Ir', condition: '纯电阻外电路；外阻增大时电流减小、路端电压升高' },
      { name: '电源输出功率极值', latex: 'P_{\\text{出}} = I^2R = \\frac{E^2R}{(R+r)^2} \\le \\frac{E^2}{4r}', condition: '当且仅当外电阻 R = r 时输出功率取最大值，此时效率 η = 50%' },
      { name: 'RC 回路充放电瞬态规律', latex: 'u_C(t) = E\\!\\left(1 - e^{-t/\\tau}\\right), \\quad \\tau = RC', condition: '时间常数 τ 决定充放电快慢；稳态时电容视为断路' },
      { name: '修正节点分析方程（MNA）', latex: '\\mathbf{G}\\mathbf{v} + \\mathbf{B}\\mathbf{i}_V = \\mathbf{i}_s', condition: '基于基尔霍夫电流定律（KCL）联立求解任意复杂拓扑节点电势' },
    ],
    variables: [
      { symbol: 'E, r', name: '电源电动势与内阻', unit: 'V, Ω', meaning: '决定电路总驱动能力与内压降 Ir 的大小' },
      { symbol: '\\tau = RC', name: 'RC 时间常数', unit: 's', meaning: '电容电压充电至 63.2% 终值或放电至 36.8% 初值所需时间' },
      { symbol: 'P_{\\text{出}}', name: '电源输出功率', unit: 'W', meaning: '外电路消耗总功率，随外电阻呈先增后减单峰曲线' },
      { symbol: 'R_{\\text{滑}}', name: '滑动变阻器阻值', unit: 'Ω', meaning: '动态改变电路分压或限流工作点' },
    ],
    derivation: [
      { title: '1. 均值不等式证最大输出功率', detail: '将分母展开为 (R+r)² = (R-r)² + 4Rr，故 P_出 = E² / [(R-r)²/R + 4r]，当 R = r 时取极大值 E²/(4r)。', latex: 'P_{\\text{出}} = \\frac{E^2}{\\frac{(R-r)^2}{R} + 4r} \\le \\frac{E^2}{4r}' },
      { title: '2. 串反并同动态推演逻辑', detail: '某电阻 R 增大 → 总阻增大 → 总电流减小 → 路端电压升高；由此推出与 R 串联支路电流/电压减小，并联支路增大。', latex: 'R\\uparrow \\implies I_{\\text{总}}\\downarrow \\implies U_{\\text{路}}\\uparrow' },
      { title: '3. RC 一阶线性微分方程求解', detail: '充电时 E = iR + q/C = RC(du_C/dt) + u_C，分离变量积分即得指数趋近过程，充电总热损恒等于电容储能 ½CE²。', latex: 'Q_R = E_C = \\frac{1}{2}CE^2, \\quad W_{\\text{电源}} = CE^2' },
    ],
    demoSteps: [
      { stage: '功率极值验证', action: '切至「输出功率极值」预设，拖动外电阻 R 跨过内阻 r，观察 P_出 先升后降并在 R = r 处达峰。', prompt: '此时电源效率 η 是最高吗？为什么最大功率不等于最高效率？' },
      { stage: 'RC 暂态波形', action: '切至「RC 充放电」预设，运行仿真并对比示波器中 u_C(t) 指数上升与电流 i(t) 指数衰减曲线，调大 C 观察变慢。' },
      { stage: '非线性伏安点', action: '切至「小灯泡 / 二极管」预设，改变电动势 E 观察钨丝亮度与非线性工作点偏离欧姆直线。' },
    ],
  },
  'builder-custom-ode-lab': {
    formulas: [
      { name: '一阶自治/非自治常微分方程组', latex: '\\dot{x} = v, \\quad \\dot{v} = f(x, v, t)', condition: '相平面 (x, v) 上任意一点的切线方向由矢量场 (v, f) 唯一决定' },
      { name: '典型杜芬非线性振子', latex: '\\ddot{x} + \\gamma\\dot{x} + \\alpha x + \\beta x^3 = F_0\\cos(\\omega t)', condition: 'β ≠ 0 引入非线性刚度，可展现双势阱、滞后跳跃甚至混沌' },
      { name: '龙格-库塔四阶/自适应积分', latex: 'y_{n+1} = y_n + \\frac{h}{6}(k_1 + 2k_2 + 2k_3 + k_4)', condition: '局部截断误差 O(h⁵)，精确跟踪非线性系统的长期相轨线' },
    ],
    variables: [
      { symbol: 'x, v', name: '广义坐标与广义速度', unit: 'm, m/s', meaning: '构成二维相空间状态点，完整刻画系统瞬时动力学状态' },
      { symbol: '\\gamma', name: '线性阻尼系数', unit: 's⁻¹', meaning: '决定相空间体积收缩速率，γ = 0 时为保守哈密顿系统' },
      { symbol: '\\omega, F_0', name: '驱动圆频率与幅值', unit: 'rad/s, N', meaning: '周期外激励参数，决定稳态极限环或倍周期分岔行为' },
    ],
    derivation: [
      { title: '1. 高阶方程降阶为相空间流', detail: '任意二阶动力学方程均引入速度变量 v = dx/dt 改写为二维一阶方程组，把时间演化映射为相平面轨线。', latex: '\\frac{dv}{dx} = \\frac{f(x,v)}{v}' },
      { title: '2. 平衡点与稳定性判定', detail: '令 v = 0 且 f(x*, 0) = 0 求得平衡点；线性化雅可比矩阵特征值实部为负对应稳定焦点/节点，纯虚对应保守中心，有正实部对应鞍点。', latex: 'J = \\begin{pmatrix} 0 & 1 \\\\ \\partial_x f & \\partial_v f \\end{pmatrix}' },
      { title: '3. 能量耗散与吸引子', detail: '无阻尼时能量 E(x,v) 守恒形成闭轨；加入阻尼后 dE/dt = -γv² ≤ 0，轨线螺旋跌向稳定平衡点或受迫极限环。', latex: '\\frac{dE}{dt} = -\\gamma v^2 \\le 0' },
    ],
    demoSteps: [
      { stage: '保守闭轨', action: '选择无阻尼保守振子预设运行，对比时间波形与相平面闭合轨线，指出面积与能量对应关系。', prompt: '为什么保守系统的两条不同初值相轨线永远不会相交？' },
      { stage: '加入阻尼', action: '调大阻尼系数 γ，观察相轨线由闭合椭圆变为向原点盘旋收敛的螺线。' },
      { stage: '非线性探索', action: '切换至非线性/受迫预设，微调初值或驱动幅值观察极限环或双势阱跃迁。' },
    ],
  },
  'mech-kinematics-chase': {
    formulas: [
      { name: '匀变速位移与速度公式', latex: 'x(t) = x_0 + v_0 t + \\frac{1}{2}at^2, \\quad v(t) = v_0 + at', condition: '矢量式，需统一规定正方向；刹车类问题须限制 t ≤ t_停' },
      { name: '刹车停车时间与位移截断', latex: 't_{\\text{停}} = \\frac{v_0}{|a|}, \\quad x_{\\text{停}} = \\frac{v_0^2}{2|a|}', condition: 't > t_停 后速度恒为 0、位移锁定为 x_停，绝不反向倒退' },
      { name: '共速间距极值判据', latex: 'v_1(t_{\\text{共}}) = v_2(t_{\\text{共}}) \\implies \\Delta x_{\\text{极值}} = x_2(t_{\\text{共}}) - x_1(t_{\\text{共}})', condition: '慢追快在共速时距离最大，快追慢在共速时距离最小（判断是否相撞）' },
    ],
    variables: [
      { symbol: 'd_0', name: '初始间距', unit: 'm', meaning: '两车 t = 0 时刻的位置差 x₂(0) - x₁(0)，直接决定能否相撞' },
      { symbol: 't_{\\text{共}}', name: '共速时刻', unit: 's', meaning: 'v-t 图像两直线交点对应时刻，是间距增减转换的分界点' },
      { symbol: 't_{\\text{停}}', name: '前车刹停时刻', unit: 's', meaning: '排查「刹车陷阱」必须先算的基准时间' },
    ],
    derivation: [
      { title: '1. 相对运动与 v-t 面积法', detail: '两车位移差 Δx(t) = d₀ + ∫(v₂ - v₁)dt，恰为 v-t 图两线围成的有向面积；v₁ > v₂ 时间距缩小，v₁ < v₂ 时间距扩大。', latex: '\\Delta x(t) = d_0 + \\int_0^t (v_2 - v_1)\\,d\\tau' },
      { title: '2. 避免相撞的临界条件', detail: '后车追前车时，若在共速时刻 t_共 仍满足 x₁(t_共) < x₂(t_共)，则此后后车更慢永不相撞；恰好等于时为临界擦碰。', latex: '\\Delta x_{\\min} = d_0 - \\frac{(v_1 - v_2)^2}{2|a_{\\text{rel}}|} \\ge 0' },
      { title: '3. 刹车陷阱核查流程', detail: '遇到减速追及必先计算 t_停 = v₀/|a|：若按公式解出的追及时间 t_遇 > t_停，原二次方程失效，须改为以 x_停 为固定终点重算追及时间。', latex: 't_{\\text{遇}} > t_{\\text{停}} \\implies x_1(t_{\\text{实}}) = d_0 + x_{\\text{停}}' },
    ],
    demoSteps: [
      { stage: '共速极值', action: '运行快追慢预设并观察 v-t 示波器，拖回时间轴精确停在两线交点 t_共。', prompt: '为什么追不上时最近距离一定出现在速度相等那一刻？' },
      { stage: '刹车陷阱', action: '切至「前车紧急刹车」预设，观察前车停稳后速度线贴紧零轴不再变负，对照真实追及时间与误算值差异。' },
      { stage: '安全车距实验', action: '调节初始间距 d₀ 与刹车减速度，寻找刚好不追尾的临界安全距离。' },
    ],
  },
  'mech-dynamic-equilibrium': {
    formulas: [
      { name: '三力共点平衡矢量闭环', latex: '\\vec{F}_1 + \\vec{F}_2 + m\\vec{g} = \\vec{0}', condition: '三力首尾相接必构成闭合矢量三角形，平移后各边长即力大小' },
      { name: '正弦定理与辅助圆法', latex: '\\frac{mg}{\\sin\\gamma} = \\frac{F_1}{\\sin\\alpha} = \\frac{F_2}{\\sin\\beta} = 2R_{\\text{外}}', condition: '当重力大小方向恒定且 F₁、F₂ 夹角 γ 恒定时，顶点必在固定外接圆上移动' },
      { name: '活结与死结张力判别', latex: 'T_{\\text{左}} = T_{\\text{右}} = \\frac{mg}{2\\cos\\theta} \\;(\\text{活结})', condition: '同一轻绳绕过光滑滑轮/挂钩（活结）两侧张力严格相等且平分夹角' },
    ],
    variables: [
      { symbol: 'mg', name: '物体重力', unit: 'N', meaning: '闭合矢量三角形中的固定已知边（大小方向均不变）' },
      { symbol: 'T_1, T_2', name: '两分力 / 绳拉力', unit: 'N', meaning: '随悬点或挡板角度变化的两条动态矢量边' },
      { symbol: '\\theta', name: '绳与竖直/水平夹角', unit: '°', meaning: '控制矢量三角形顶点滑动位置的核心几何角' },
    ],
    derivation: [
      { title: '1. 一恒一变单定方向（垂线最短）', detail: '若 F₁ 方向固定、F₂ 方向旋转，则从重力末端向 F₁ 方向线作垂线时 F₂ 取极小值，旋转经过垂足呈现「先减小后增大」。', latex: 'F_{2\\min} = mg\\sin\\alpha \\quad (F_2 \\perp F_1)' },
      { title: '2. 相似三角形法', detail: '当力的三角形与空间几何三角形（如支架杆、绳、竖直墙）三边对应平行时，直接由几何边长比例读出各力单调性。', latex: '\\frac{F_1}{L_1} = \\frac{F_2}{L_2} = \\frac{mg}{H}' },
      { title: '3. 活结夹角决定唯一张力', detail: '轻绳总长 L 固定、两墙间距 d 固定时，sinθ = d/L 与绳端上下微移无关，因此活结竖直移动悬点时绳中张力竟保持不变。', latex: '\\sin\\theta = \\frac{d}{L} \\implies T = \\frac{mg}{2\\cos\\theta} = \\text{常数}' },
    ],
    demoSteps: [
      { stage: '图解法直观化', action: '选择「斜面挡板旋转」预设，拖动挡板角度手柄缓慢旋转，同步观察右侧闭合矢量三角形中弹力边先缩短后拉长。', prompt: '挡板与斜面成多少度时，挡板所受压力最小？' },
      { stage: '活结死结对比', action: '对比「活结滑轮」与「死结节点」预设，上下拖动右端悬点，验证活结张力惊人地保持不变而死结显著改变。' },
      { stage: '辅助圆验证', action: '切至「圆弧辅助圆」预设，拖动旋转角度观察矢量顶点严格贴合外接圆周滑动，过直径时对应分力取极大值。' },
    ],
  },
  'mech-constrained-velocity': {
    formulas: [
      { name: '绳拉船速度关联方程', latex: 'v_{\\text{船}}\\cos\\theta = v_{\\text{绳}} \\implies v_{\\text{船}} = \\frac{v_{\\text{绳}}}{\\cos\\theta}', condition: '实际合速度 v_船 沿水平面，分解为沿绳收缩分量与垂绳摆动分量' },
      { name: '刚性杆两端速度约束', latex: 'v_A\\cos\\alpha = v_B\\sin\\alpha \\implies v_B = v_A\\cot\\alpha', condition: '刚性杆不可伸缩，两端沿杆方向分速度时刻严格相等' },
      { name: '接触面法向速度关联', latex: '\\vec{v}_1\\cdot\\hat{n} = \\vec{v}_2\\cdot\\hat{n}', condition: '两刚体紧贴不脱离且不嵌入，沿公法线方向分速度必相等' },
    ],
    variables: [
      { symbol: 'v_{\\text{船}}', name: '小船实际合速度', unit: 'm/s', meaning: '必须作为平行四边形的「对角线」而非分速度来分解' },
      { symbol: 'v_{\\text{绳}}', name: '收绳速率', unit: 'm/s', meaning: '沿绳方向的分速度（缩短绳长的速度）' },
      { symbol: '\\theta', name: '绳与水面夹角', unit: '°', meaning: '小船靠岸时 θ 增大、cosθ 减小，导致均匀收绳时船做加速运动' },
    ],
    derivation: [
      { title: '1. 几何微分法严格证明', detail: '设岸高 H、水平距 x、绳长 l，有 l² = x² + H²；两边对时间求导 2l·dl/dt = 2x·dx/dt，即 v_绳 = (x/l)v_船 = v_船 cosθ。', latex: 'l^2 = x^2 + H^2 \\xrightarrow{\\frac{d}{dt}} v_{\\text{绳}} = \\frac{x}{l}v_{\\text{船}} = v_{\\text{船}}\\cos\\theta' },
      { title: '2. 按运动效果分解铁律', detail: '小船实际仅沿水面运动（合速度水平），它同时带来两个效果：使绳子变短（沿绳分速度）和使绳子绕滑轮转动（垂绳分速度），二者正交。', latex: '\\vec{v}_{\\text{船}} = \\vec{v}_{\\parallel} + \\vec{v}_{\\perp}, \\quad v_{\\parallel} = v_{\\text{绳}}' },
      { title: '3. 靠岸加速特征', detail: '若岸上匀速收绳（v_绳 恒定），靠岸过程中 θ 增大使 cosθ 减小，因此 v_船 = v_绳/cosθ 不断增大，小船做变加速直线运动。', latex: '\\theta\\uparrow \\implies \\cos\\theta\\downarrow \\implies v_{\\text{船}}\\uparrow' },
    ],
    demoSteps: [
      { stage: '破除常见误区', action: '打开「绳拉船」预设并开启速度分解图层，先让学生投票「v_船 = v_绳 cosθ 还是 v_绳 / cosθ」。', prompt: '哪一个才是平行四边形的对角线——船的实际速度还是收绳速度？' },
      { stage: '定量核验', action: '匀速收绳运行仿真，紧盯分解矩形中沿绳蓝箭头与岸上收绳速度数值完全相等，而船速随靠岸持续飙升。' },
      { stage: '靠墙滑杆迁移', action: '切至「靠墙滑杆」预设，观察杆顶与杆底速度在沿杆方向上的投影矢量时刻等长。' },
    ],
  },
  'mech-projectile-coupling': {
    formulas: [
      { name: '平抛速度偏角与位移偏角', latex: '\\tan\\alpha = \\frac{v_y}{v_0} = \\frac{gt}{v_0}, \\quad \\tan\\theta = \\frac{y}{x} = \\frac{gt}{2v_0} \\implies \\tan\\alpha = 2\\tan\\theta', condition: '任意时刻速度反向延长线必过此时水平位移的中点' },
      { name: '斜面平抛落点飞行时间', latex: 't = \\frac{2v_0\\tan\\beta}{g}', condition: '从倾角为 β 的斜面顶端水平抛出再落回斜面，t 与 v₀ 成正比且落点速度偏角恒定' },
      { name: '同初速安全包络线方程', latex: 'y = \\frac{v_0^2}{2g} - \\frac{g}{2v_0^2}x^2', condition: '所有抛射角轨迹的外包络线仍是抛物线，包络外目标绝对打不到' },
    ],
    variables: [
      { symbol: 'v_0', name: '抛出初速率', unit: 'm/s', meaning: '决定平抛水平射程与安全包络线的高度/宽度尺度' },
      { symbol: '\\beta', name: '斜面倾角', unit: '°', meaning: '约束位移偏角 tanθ = tanβ 或垂直撞击速度方向' },
      { symbol: '\\alpha, \\theta', name: '速度偏角与位移偏角', unit: '°', meaning: '满足 tanα = 2tanθ，是平抛几何解题的黄金桥梁' },
    ],
    derivation: [
      { title: '1. 离斜面最远距离（正交分解）', detail: '沿斜面与垂直斜面建立坐标系：垂直方向初速 v₀sinβ、加速度 -gcosβ，当垂直速度归零（合速度平行斜面）时距离斜面最远。', latex: 't_{\\text{远}} = \\frac{v_0\\tan\\beta}{g} = \\frac{t_{\\text{总}}}{2}, \\quad d_{\\max} = \\frac{v_0^2\\sin^2\\beta}{2g\\cos\\beta}' },
      { title: '2. 垂直打在斜面上的时间', detail: '末速度垂直斜面意味着 tanα = cotβ，即 gt/v₀ = 1/tanβ，直接解出 t = v₀/(g tanβ)。', latex: 'v_y = \\frac{v_0}{\\tan\\beta} \\implies t = \\frac{v_0}{g\\tan\\beta}' },
      { title: '3. 二次空气阻力不对称性', detail: '加入阻尼 F_d = -cv|v| 后水平速度持续衰减，下降段比上升段更陡峭，最大射程抛射角小于 45°。', latex: 'm\\dot{\\vec{v}} = m\\vec{g} - c|\\vec{v}|\\vec{v}' },
    ],
    demoSteps: [
      { stage: '斜面平抛规律', action: '切至「斜面平抛」预设，依次调大 v₀ 并对比落点速度箭头方向。', prompt: '改变初速度 v₀，小球撞击斜面瞬间的速度方向会变吗？' },
      { stage: '最远点定位', action: '开启速度分解图层，在轨迹中点附近暂停，验证速度矢量平行斜面时恰好对应离斜面最远时刻（t_总/2）。' },
      { stage: '安全包络与阻力', action: '切换「安全包络线」预设观察多角度轨迹簇紧贴包络抛物线；再切至「空气阻力」对比真空对称抛物线。' },
    ],
  },
  'mech-vertical-circular': {
    formulas: [
      { name: '竖直圆周最高点动力学方程', latex: 'mg + N = m\\frac{v_{\\text{顶}}^2}{R}', condition: '轻绳/内轨只能提供向下拉力/压力（N ≥ 0）；轻杆/管可双向施力' },
      { name: '绳模型与杆模型临界速度', latex: 'v_{\\text{顶,绳}} \\ge \\sqrt{gR} \\;(v_{\\text{底}} \\ge \\sqrt{5gR}); \\quad v_{\\text{顶,杆}} \\ge 0 \\;(v_{\\text{底}} \\ge \\sqrt{4gR})', condition: '不计摩擦时由机械能守恒 ½mv_底² = ½mv_顶² + 2mgR 换算' },
      { name: '圆轨道脱轨角判据', latex: 'N = 0 \\implies \\cos\\theta_{\\text{脱}} = \\frac{v_{\\text{底}}^2 - 2gR}{3gR}', condition: '当 √(2gR) < v_底 < √(5gR) 时，小球在圆心上方 θ_脱 处脱轨转斜抛' },
    ],
    variables: [
      { symbol: 'v_{\\text{底}}', name: '最低点初速度', unit: 'm/s', meaning: '决定全过程是摆动、中途脱轨斜抛还是完整过最高点' },
      { symbol: 'R', name: '圆轨道半径', unit: 'm', meaning: '决定临界速度标度 √(gR) 与最高最低点拉力差' },
      { symbol: 'N, T', name: '法向支持力 / 绳拉力', unit: 'N', meaning: '绳模型中降至 0 即松弛脱轨；完整圆周最低与最高点拉力差恒为 6mg' },
    ],
    derivation: [
      { title: '1. 最低点与最高点 6mg 拉力差', detail: '最低点 T_底 - mg = mv_底²/R，最高点 T_顶 + mg = mv_顶²/R，结合能量守恒 v_底² - v_顶² = 4gR 相减即得恒定差值 6mg。', latex: 'T_{\\text{底}} - T_{\\text{顶}} = 6mg' },
      { title: '2. 脱轨临界角推导', detail: '在圆心上方与竖直夹角 θ 处：mg cosθ + N = mv²/R 且 ½mv² = ½mv_底² - mgR(1+cosθ)，令 N = 0 即解出 cosθ_脱。', latex: '3gR\\cos\\theta_{\\text{脱}} = v_{\\text{底}}^2 - 2gR' },
      { title: '3. 脱轨后的运动模态', detail: 'N = 0 后小球只受重力且速度沿切线斜向上，故立刻转为斜抛运动，最高点速度不为零（保留水平分速度 v cosθ_脱）。', latex: 'v_{\\text{斜抛顶}} = v_{\\text{脱}}\\cos\\theta_{\\text{脱}} > 0' },
    ],
    demoSteps: [
      { stage: '临界边界对比', action: '在「轻绳模型」下依次设置 v_底 略小于与略大于 √(5gR)，开启 Auto-FBD 观察最高点张力箭头是否归零。', prompt: '在 √(2gR) 和 √(5gR) 之间，小球会沿原路返回还是掉下来？' },
      { stage: '脱轨转斜抛', action: '设定 v_底 处于脱轨区间运行，紧盯张力归零钉点处轨迹无缝切入抛物线。' },
      { stage: '轻杆对照', action: '切至「轻杆模型」并用相同初速对比，观察轻杆在最高点提供向上的支持力，使临界速度降至 0。' },
    ],
  },
  'mech-conical-turntable': {
    formulas: [
      { name: '圆锥摆周期与向心力', latex: 'mg\\tan\\theta = m\\omega^2 L\\sin\\theta \\implies T = 2\\pi\\sqrt{\\frac{L\\cos\\theta}{g}} = 2\\pi\\sqrt{\\frac{h}{g}}', condition: '周期仅由悬点到圆周平面的竖直高度 h 决定，与摆球质量无关' },
      { name: '圆盘单物块临界打滑角速度', latex: '\\mu mg = m\\omega_c^2 r \\implies \\omega_c = \\sqrt{\\frac{\\mu g}{r}}', condition: '半径 r 越大的外侧物块越先达到最大静摩擦力' },
      { name: '圆盘轻绳双物块整体失稳', latex: 'T + f_2 = m_2\\omega^2 r_2, \\quad f_1 - T = m_1\\omega^2 r_1', condition: '随 ω 增大经历「各自静摩擦 → 外侧满载绷绳 → 内侧静摩擦反转 → 整体飞出」四阶段' },
    ],
    variables: [
      { symbol: '\\omega', name: '旋转角速度', unit: 'rad/s', meaning: '主控参数，决定所需向心力 mω²r 与各临界跃迁点' },
      { symbol: 'r_1, r_2', name: '内外物块旋转半径', unit: 'm', meaning: '同轴旋转时角速度相同，半径大者向心需求更大' },
      { symbol: 'f_s, T', name: '静摩擦力与绳张力', unit: 'N', meaning: '合力提供向心力；内侧静摩擦力在临界过程中可先减至零再反向' },
    ],
    derivation: [
      { title: '1. 圆锥摆等高即等周期', detail: '水平向心方程与竖直平衡方程消去 sinθ 后得 ω² = g/(L cosθ) = g/h，故同一高度圆锥面内旋转的所有摆球角速度相同。', latex: '\\omega = \\sqrt{\\frac{g}{h}}' },
      { title: '2. 双物块第一临界（绳刚绷紧）', detail: '当外侧物块所需向心力刚好等于最大静摩擦时，轻绳开始张紧提供拉力，此时内侧物块尚未满载。', latex: '\\omega_1 = \\sqrt{\\frac{\\mu g}{r_2}}' },
      { title: '3. 双物块第二临界（整体滑动）', detail: '两物块位于圆心同侧时，两静摩擦均指向圆心满载；位于圆心异侧时，内侧静摩擦先减为零再向外反向直至满载。', latex: '\\omega_{\\text{滑}} = \\sqrt{\\frac{\\mu(m_1+m_2)g}{|m_2 r_2 \\pm m_1 r_1|}}' },
    ],
    demoSteps: [
      { stage: '圆锥摆等高实验', action: '打开「圆锥摆」预设，增大角速度 ω 观察摆角 θ 张大、圆周平面升高，验证周期由竖直高度 h 决定。' },
      { stage: '双物块四阶段扫描', action: '切至「圆盘双物块」预设并开启 Auto-FBD，缓慢拉高 ω 滑块。', prompt: '绳子绷紧后，内侧物块的静摩擦力方向一定会一直指向圆心吗？' },
      { stage: '反向临界定格', action: '继续调高 ω，在画布上精准指出内侧物块静摩擦箭头缩短为零并向外反转的临界时刻。' },
    ],
  },
  'mech-spring-separation': {
    formulas: [
      { name: '弹簧弹力与平衡压缩量', latex: 'F_{\\text{弹}} = kx, \\quad x_0 = \\frac{(m_A + m_B)g\\sin\\theta}{k}', condition: '弹簧形变量不能突变，撤去或施加外力瞬间弹簧弹力保持不变' },
      { name: '两物块刚好分离的临界条件', latex: 'N_{AB} = 0 \\quad \\text{且} \\quad a_A = a_B', condition: '分离瞬间两物体加速度仍相等但相互作用力恰归零，此时弹簧通常未回原长' },
      { name: '恒力拉升分离瞬间形变量', latex: 'k x_{\\text{分}} - m_A g = m_A a, \\quad a = \\frac{F - m_B g}{m_B}', condition: '若 F 恒定则分离时加速度由上物块 B 单独决定，联立即解 x_分' },
    ],
    variables: [
      { symbol: 'k', name: '弹簧劲度系数', unit: 'N/m', meaning: '决定弹簧弹力随形变量变化的斜率与振动周期' },
      { symbol: 'N_{AB}', name: '两物块间弹力', unit: 'N', meaning: '监测分离的核心判据，N_AB 降至 0 即发生分离' },
      { symbol: 'F', name: '外加拉力', unit: 'N', meaning: '竖直或沿斜面拉动上物块的外力，决定分离位置与时间' },
    ],
    derivation: [
      { title: '1. 为何分离不在弹簧原长处？', detail: '只有当外力使共同加速度恰好等于 -g（自由落体）时分离才在原长；若向上加速 a > 0，对下物块 A 有 kx_分 - m_A g = m_A a > 0，故弹簧仍处于压缩状态。', latex: 'x_{\\text{分}} = \\frac{m_A(g + a)}{k} > 0' },
      { title: '2. 匀加速拉动的变力特征', detail: '若要求整体以恒定加速度 a 上升，分离前外力 F(t) = (m_A+m_B)(g+a) - kx(t) 随上升线性增大，分离瞬间达到最大值并保持恒定。', latex: 'F_{\\max} = m_B(g + a)' },
      { title: '3. 速度极值与平衡位置', detail: '撤去外力或弹簧自由弹起过程中，物体最大速度永远出现在合外力为零的平衡位置，而非弹簧原长位置。', latex: 'kx_{\\text{平}} = mg \\implies a = 0,\\; v = v_{\\max}' },
    ],
    demoSteps: [
      { stage: '打破原长误区', action: '打开「弹簧分离」预设并展开 N(t) 示波器，提问学生两物块会在弹簧恢复原长时分离还是之前分离。', prompt: '如果两物块一起向上加速，分离瞬间弹簧是压缩、原长还是伸长？' },
      { stage: '定格分离钉点', action: '运行仿真并在 N_AB = 0 事件钉点暂停，对照弹簧实时压缩量与两物块加速度分叉曲线。' },
      { stage: '参数敏感度对比', action: '增大外力 F 或改变质量比 m_A : m_B，观察分离位置向下方压缩区移动的定量规律。' },
    ],
  },
  'mech-collision-recoil': {
    formulas: [
      { name: '系统动量守恒', latex: 'm_1\\vec{v}_1 + m_2\\vec{v}_2 = m_1\\vec{v}_1\' + m_2\\vec{v}_2\'', condition: '系统合外力为零（或某坐标方向合外力为零时该方向分动量守恒）' },
      { name: '人船 / 弧形槽反冲位移关系', latex: 'm_1 x_1 = m_2 x_2, \\quad x_1 + x_2 = L', condition: '初始总动量为零的水平反冲系统，任意时刻水平位移大小反比于质量' },
      { name: '等质量二维弹性斜碰直角规律', latex: '\\vec{v}_1\' \\cdot \\vec{v}_2\' = 0 \\implies \\theta_1 + \\theta_2 = 90^\\circ', condition: 'm₁ = m₂、一球静止且为完全弹性斜碰（非正碰）时，碰后两球速度严格垂直' },
    ],
    variables: [
      { symbol: 'm_1, m_2', name: '两物体质量', unit: 'kg', meaning: '决定反冲位移分配比例与碰撞后速度分配' },
      { symbol: 'e', name: '恢复系数', unit: '无量纲', meaning: 'e = 1 弹性碰动能守恒，0 ≤ e < 1 非弹性碰产生内能损耗' },
      { symbol: 'v_{\\text{cm}}', name: '质心速度', unit: 'm/s', meaning: '动量守恒时质心速度恒定，质心系中两球碰后速度等比反号' },
    ],
    derivation: [
      { title: '1. 弧形槽单方向动量守恒', detail: '滑块沿光滑弧形槽下滑时，竖直方向受地面支持力与重力不平衡（竖直动量不守恒），但水平合外力为零，故水平动量守恒且系统机械能守恒。', latex: '0 = m_1 v_{1x} + m_2 v_{2x}, \\quad m_1 g h = \\frac{1}{2}m_1 v_1^2 + \\frac{1}{2}m_2 v_2^2' },
      { title: '2. 质心参考系简化碰撞', detail: '转换至质心系 v_i* = v_i - v_cm，总动量恒为零；弹性碰撞仅使各球质心系速度反向而速率不变，变换回实验室系即得通解。', latex: '\\vec{v}_i\'^* = -e\\,\\vec{v}_i^*' },
      { title: '3. 等质二维弹性斜碰直角证明', detail: '由动量守恒 v₀ = v₁\' + v₂\' 两边平方得 v₀² = v₁\'² + v₂\'² + 2 v₁\'·v₂\'，对照动能守恒 v₀² = v₁\'² + v₂\'² 立得 v₁\'·v₂\' = 0。', latex: '\\vec{v}_1\' \\cdot \\vec{v}_2\' = 0' },
    ],
    demoSteps: [
      { stage: '一维碰撞与质心系', action: '运行「一维弹性碰撞」预设，先在实验室系观察，再切换「质心参考系」体验对称反弹的简洁性。', prompt: '为什么动量守恒时系统质心永远匀速运动？' },
      { stage: '二维直角分离', action: '切至「二维弹性斜碰」预设（等质量），调节瞄准偏心距运行，验证两球出射方向夹角始终保持 90°。' },
      { stage: '弧形槽反冲', action: '切至「光滑弧形槽反冲」预设，验证滑块滑至最高点时水平共速为零，滑回槽底时水平位移严格反比于质量。' },
    ],
  },
  'astro-orbital-mechanics': {
    formulas: [
      { name: '万有引力充当向心力', latex: 'G\\frac{Mm}{r^2} = m\\frac{v^2}{r} = m\\omega^2 r = m\\frac{4\\pi^2}{T^2}r', condition: '圆轨道高轨低速：v = √(GM/r)，T = 2π√(r³/GM)' },
      { name: '开普勒第三定律与活力公式', latex: '\\frac{a^3}{T^2} = \\frac{GM}{4\\pi^2}, \\quad v^2 = GM\\!\\left(\\frac{2}{r} - \\frac{1}{a}\\right)', condition: '椭圆轨道半长轴 a 决定周期与总机械能 E = -GMm/(2a)' },
      { name: '霍曼双脉冲变轨速度增量', latex: '\\Delta v_1 = \\sqrt{\\frac{GM}{r_1}}\\!\\left(\\sqrt{\\frac{2r_2}{r_1+r_2}} - 1\\right), \\quad \\Delta v_2 = \\sqrt{\\frac{GM}{r_2}}\\!\\left(1 - \\sqrt{\\frac{2r_1}{r_1+r_2}}\\right)', condition: '近地点点火加速进入转移椭圆，远地点再次点火圆化至高轨' },
    ],
    variables: [
      { symbol: 'a, e', name: '半长轴与偏心率', unit: 'R_E, 无量纲', meaning: '决定椭圆轨道尺度与扁平程度（e = 0 为圆，0 < e < 1 为椭圆）' },
      { symbol: 'r_1, r_2', name: '初始与目标轨道半径', unit: 'R_E', meaning: '决定霍曼转移椭圆半长轴 a = (r₁ + r₂)/2 与两次点火 Δv' },
      { symbol: 'L_1 \\text{–} L_5', name: '拉格朗日平动点', unit: '—', meaning: '限制性三体问题中共转系合力为零的五个驻留平衡点' },
    ],
    derivation: [
      { title: '1. 变轨“越加速反而越慢”辨析', detail: '近地点加速仅使瞬时速率大于原圆轨速并抬升机械能；在飞向远地点过程中引力做负功减速，远地点再加速圆化后，新圆轨速度 v₂ = √(GM/r₂) 反而低于原圆轨 v₁。', latex: 'v_{\\text{转近}} > v_1 > v_2 > v_{\\text{转远}}' },
      { title: '2. 开普勒第二定律源于角动量守恒', detail: '万有引力是有心力（力矩为零），故卫星角动量 L = mr²ω 守恒，扫掠面积速率 dA/dt = ½r²ω = L/(2m) 为常数。', latex: '\\frac{dA}{dt} = \\frac{L}{2m} = \\text{常数}' },
      { title: '3. 双星系统共周期绕质心', detail: '两星靠相互引力提供向心力且周期与角速度相同，轨道半径反比于质量，总质量满足 m₁ + m₂ = 4π²L³/(GT²)。', latex: 'm_1 r_1 = m_2 r_2, \\quad r_1 + r_2 = L' },
    ],
    demoSteps: [
      { stage: '开普勒面积律', action: '打开「开普勒椭圆」预设，调大偏心率 e 观察卫星近地点飙速、远地点慢行且扫掠面积速率恒定。' },
      { stage: '霍曼变轨两连击', action: '切至「霍曼双脉冲变轨」预设，对比低轨、转移椭圆与高轨三段速度曲线，解释为何高轨圆速度反而更低。', prompt: '从低轨升到高轨，机械能增大了，为什么线速度反而变小？' },
      { stage: '双星与拉格朗日点', action: '切换至「双星系统」与「拉格朗日点」预设并切入共转参考系或 3D 视角，观察三体驻留平衡点分布。' },
    ],
  },
  'mech-shm-resonance': {
    formulas: [
      { name: '简谐运动回复力与固有周期', latex: 'F = -kx, \\quad T_{\\text{弹}} = 2\\pi\\sqrt{\\frac{m}{k}}, \\quad T_{\\text{摆}} = 2\\pi\\sqrt{\\frac{L}{g}}', condition: '单摆公式仅在小摆角（θ ≤ 5°）近似下成立，大摆角周期显著拉长' },
      { name: '受迫阻尼振子稳态振幅', latex: 'A(\\omega) = \\frac{F_0/m}{\\sqrt{(\\omega_0^2 - \\omega^2)^2 + (2\\gamma\\omega)^2}}', condition: '驱动频率 ω 接近固有频率 ω₀ 时发生共振，阻尼 γ 越小峰值越尖锐' },
      { name: '大摆角单摆精确周期级数', latex: 'T = T_0\\!\\left(1 + \\frac{1}{4}\\sin^2\\frac{\\theta_0}{2} + \\frac{9}{64}\\sin^4\\frac{\\theta_0}{2} + \\cdots\\right)', condition: '真实回复力矩正比于 sinθ < θ，故大摆角周期严格大于 T₀' },
    ],
    variables: [
      { symbol: '\\omega_0', name: '系统固有角频率', unit: 'rad/s', meaning: '由系统自身属性（k/m 或 g/L）决定，与外力频率无关' },
      { symbol: '\\omega', name: '驱动力角频率', unit: 'rad/s', meaning: '稳态受迫振动的实际振动频率严格等于驱动频率 ω' },
      { symbol: '\\gamma', name: '阻尼系数', unit: 's⁻¹', meaning: '抑制共振峰值高度并展宽共振带宽，决定自由振动包络衰减快慢' },
    ],
    derivation: [
      { title: '1. 单摆小角近似误差来源', detail: '单摆切向方程为 d²θ/dt² + (g/L)sinθ = 0；仅当 θ 很小时 sinθ ≈ θ 化为简谐运动，摆角达 60° 时周期比小角公式长约 7.3%。', latex: '\\ddot{\\theta} + \\frac{g}{L}\\sin\\theta = 0' },
      { title: '2. 阻尼振动三种形态', detail: '比较阻尼比 ζ = γ/ω₀：ζ < 1 为欠阻尼指数衰减振荡，ζ = 1 为临界阻尼最快回稳，ζ > 1 为过阻尼缓慢单调回零。', latex: 'x(t) = A_0 e^{-\\gamma t}\\cos(\\omega_d t + \\varphi), \\quad \\omega_d = \\sqrt{\\omega_0^2 - \\gamma^2}' },
      { title: '3. 共振能量输入与相位滞后', detail: '当 ω = ω₀ 时驱动力与速度同相（相对位移滞后 π/2），外力每个周期都在全程做正功，能量输入达最大从而形成共振峰。', latex: '\\tan\\delta = \\frac{2\\gamma\\omega}{\\omega_0^2 - \\omega^2}' },
    ],
    demoSteps: [
      { stage: '大摆角实证', action: '切至「大摆角单摆」预设，同时运行大摆角真实单摆与小角参考摆，几周期后清晰看到相位逐渐拉开。', prompt: '大摆角单摆的周期是比 2π√(L/g) 更长还是更短？' },
      { stage: '扫描共振峰', action: '切至「受迫共振」预设，依次把驱动频率比 ω/ω₀ 调至 0.6、1.0、1.5，对比稳态振幅剧烈抬升与回落。' },
      { stage: '阻尼抑制演示', action: '保持 ω = ω₀ 不变，增大阻尼系数 γ，观察共振峰被显著压低（工程减震器原理）。' },
    ],
  },
  'em-electrostatic-field': {
    formulas: [
      { name: '库仑定律与点电荷场强', latex: 'F = k\\frac{q_1q_2}{r^2}, \\quad E = k\\frac{Q}{r^2}', condition: '真空中点电荷；合场强服从矢量平行四边形叠加原理' },
      { name: '点电荷电势与标量叠加', latex: '\\varphi = k\\frac{Q}{r}, \\quad \\varphi_{\\text{总}} = \\sum_i \\varphi_i', condition: '取无穷远处为零电势点；电势是标量，直接按正负代数相加' },
      { name: '场强与电势梯度关系', latex: 'E_x = -\\frac{\\partial\\varphi}{\\partial x}, \\quad U_{AB} = \\varphi_A - \\varphi_B = \\int_A^B \\vec{E}\\cdot d\\vec{l}', condition: '电场线处处垂直于等势面，且由高电势指向低电势；等势面越密场强越大' },
    ],
    variables: [
      { symbol: 'Q', name: '场源电荷量', unit: 'μC / C', meaning: '正电荷向外发出电场线（电势为正），负电荷汇聚电场线（电势为负）' },
      { symbol: 'E', name: '电场强度', unit: 'N/C 或 V/m', meaning: '描述电场力的性质，是矢量，方向为正试探电荷受力方向' },
      { symbol: '\\varphi', name: '电势', unit: 'V', meaning: '描述电场能的性质，是标量，决定电荷电势能 E_p = qφ' },
    ],
    derivation: [
      { title: '1. 等量异种电荷连线与中垂线特征', detail: '连线上中点场强最小但不为零，电势从正电荷单调降到负电荷；中垂面是 φ = 0 的等势面，中点场强最大、向两侧递减。', latex: '\\varphi_{\\text{中垂}} \\equiv 0, \\quad E_{\\text{中}} = \\frac{2kQ}{(d/2)^2}' },
      { title: '2. 等量同种电荷“零场强非零电势”', detail: '连线中点两场强等大反向抵消（E = 0），但两电势同号相加并不为零（φ = 4kQ/d ≠ 0）；中垂线上从 O 点向外场强先增后减。', latex: 'E_O = 0, \\quad \\varphi_O = \\frac{4kQ}{d} \\neq 0' },
      { title: '3. 粒子曲线轨迹与电势能变化', detail: '带电粒子轨迹向受力（电场线切线）凹侧弯曲；电场力做正功电势能减小，负电荷向高电势运动时电势能反而减小。', latex: 'W_{AB} = qU_{AB} = -\\Delta E_p' },
    ],
    demoSteps: [
      { stage: '同种异种对比', action: '依次切换「等量异种」与「等量同种」预设，开启等势线与电场线图层，重点指向连线中点读数。', prompt: '电场强度为零的地方电势一定为零吗？电势为零的地方场强一定为零吗？' },
      { stage: '拖拽源电荷重排', action: '直接在画布上拖动源电荷位置或改变电量比例，观察零场点向电量较小一侧偏移。' },
      { stage: '粒子偏转追踪', action: '切换带电粒子偏转预设运行，结合等势线疏密与粒子速率变化验证能量守恒。' },
    ],
  },
  'em-capacitor-millikan': {
    formulas: [
      { name: '电容定义式与平行板决定式', latex: 'C = \\frac{Q}{U}, \\quad C = \\frac{\\varepsilon_r \\varepsilon_0 S}{4\\pi k d}', condition: '决定式由极板几何与电介质决定，与 Q、U 无关' },
      { name: '接电源 vs 断电源场强公式', latex: 'U\\text{恒定}:\\; E = \\frac{U}{d}; \\qquad Q\\text{恒定}:\\; E = \\frac{4\\pi k Q}{\\varepsilon_r S}', condition: '断电源时改变板距 d，极板间场强 E 与油滴受力竟然保持不变！' },
      { name: '密立根油滴悬浮平衡', latex: 'qE = mg \\implies q = \\frac{mgd}{U} = n e', condition: '油滴带电量总是元电荷 e = 1.6×10⁻¹⁹ C 的整数倍' },
    ],
    variables: [
      { symbol: 'd, S', name: '极板间距与正对面积', unit: 'mm, cm²', meaning: '调节电容 C 的两大几何参数，在 U 恒定和 Q 恒定下对 E 影响迥异' },
      { symbol: '\\varepsilon_r', name: '相对介电常数', unit: '无量纲', meaning: '插入电介质后 ε_r 增大、电容 C 成倍增大' },
      { symbol: 'U, Q', name: '极板电压与带电量', unit: 'V, C', meaning: '接电源锁死 U（静电计偏角不变），断电源锁死 Q' },
    ],
    derivation: [
      { title: '1. Q 恒定时 E 与 d 无关的代数证明', detail: '将 C = ε_r S/(4πkd) 代入 E = U/d = Q/(Cd)，分子分母的 d 恰好约去，得到 E = 4πkQ/(ε_r S)，与板距 d 无关。', latex: 'E = \\frac{Q}{Cd} = \\frac{4\\pi k Q}{\\varepsilon_r S}' },
      { title: '2. 静电计指针偏角物理意义', detail: '静电计本质是测电势差 U：断电时增大 d 使 C 减小、U = Q/C 增大，指针张角变大；插入电介质使 C 增大、U 减小，张角变小。', latex: 'Q\\text{恒定}:\\; d\\uparrow \\implies C\\downarrow \\implies U\\uparrow' },
      { title: '3. 接地极板电势与油滴运动', detail: '下极板接地（φ_下 = 0）时，板内某固定点电势 φ_P = E·y_P；判断油滴上下运动只需看 qE 与 mg 的大小比较。', latex: 'a = \\frac{qE - mg}{m}' },
    ],
    demoSteps: [
      { stage: '接电源动态实验', action: '选择「接电源（U 恒定）」模式使油滴悬浮平衡，缓慢拉大板距 d，观察电场线变疏且油滴立刻向下加速坠落。', prompt: '如果先断开电源再拉大板距 d，油滴还会掉下来吗？' },
      { stage: '断电源反直觉验证', action: '切至「断开电源（Q 恒定）」模式再次拉大板距 d，验证电场线疏密不变、油滴稳稳悬停而静电计电压飙升。' },
      { stage: '插入电介质', action: '在两种模式下分别调大相对介电常数 ε_r，对比接电源时电量充入、断电源时板间电压下降与油滴下落。' },
    ],
  },
  'em-ac-field-oscilloscope': {
    formulas: [
      { name: '交变方波电场分段运动', latex: 'a(t) = \\pm\\frac{qE_0}{m}, \\quad v(t) = v_0 + \\int_0^t a(\\tau)\\,d\\tau', condition: '粒子能否单向运动还是往复振荡，完全取决于入射初相位 t₀/T' },
      { name: '示波管偏转量与偏转角', latex: 'y = \\frac{qU_y L^2}{2mv_0^2 d}, \\quad \\tan\\theta = \\frac{qU_y L}{mv_0^2 d}', condition: '若先经同一加速电压 U₁ 加速，则 y = U_y L²/(4 U₁ d)，与粒子比荷 q/m 无关！' },
      { name: '等效重力场加速度', latex: '\\vec{g}_{\\text{效}} = \\vec{g} + \\frac{q\\vec{E}}{m}, \\quad \\tan\\alpha = \\frac{qE}{mg}', condition: '复合匀强场中把重力与恒定电场力合成为等效重力，物理最低点偏转 α 角' },
    ],
    variables: [
      { symbol: 'T, \\varphi_0', name: '交变周期与入射相位', unit: 's, rad', meaning: '决定粒子在一个周期内正反向加速的时间占比与净位移' },
      { symbol: 'U_y, U_x', name: '偏转电压与扫描电压', unit: 'V', meaning: '控制示波管荧光屏光点的竖直与水平偏转位置' },
      { symbol: 'g_{\\text{效}}', name: '等效重力加速度', unit: 'm/s²', meaning: '简化重力与匀强电场复合场圆周/摆动问题的核心等价量' },
    ],
    derivation: [
      { title: '1. 交变电场三大典型初相位', detail: '方波电场：t₀ = 0 入射时速度恒 ≥ 0 做单向脉动加速；t₀ = T/4 入射时速度对称正负交替做往复振荡（净位移为零）；t₀ = T/8 时前进多、后退少。', latex: 't_0 = 0 \\Rightarrow \\text{单向前进}; \\quad t_0 = \\frac{T}{4} \\Rightarrow \\text{对称往复}' },
      { title: '2. 示波管与比荷无关的推论', detail: '由 qU₁ = ½mv₀² 替换偏转公式中的 mv₀²，电荷 q 与质量 m 全部消掉，说明不同离子经同一加速-偏转系统会沿完全重合的轨迹飞出。', latex: 'y = \\frac{U_y L^2}{4 U_1 d}' },
      { title: '3. 等效最高点与最低点', detail: '在等效重力场中，沿等效重力方向的直径两端即为真正的「等效最低点」（速度最大）与「等效最高点」（圆周临界速度 √(g_效 R)）。', latex: 'v_{\\text{效顶,临}} = \\sqrt{g_{\\text{效}} R}' },
    ],
    demoSteps: [
      { stage: '相位切换对比', action: '打开「交变方波电场」预设，依次把入射初相位设为 0、T/4、T/8，观察下方 v-t 曲线面积由全正变为正负对称抵消。', prompt: '什么时候粒子会在两极板之间来回震荡而不向一侧前进？' },
      { stage: '示波管扫描', action: '切至「示波管」预设，调节偏转电压与扫描频率，直观展示正弦信号如何经锯齿波展开为稳定波形。' },
      { stage: '等效重力场', action: '切至「等效重力场」预设，调节水平电场强度 E，观察平衡位置与最高/最低点直径同步倾斜 α 角。' },
    ],
  },
  'em-wireframe-rotation': {
    formulas: [
      { name: '线框平动切割电动势与电量', latex: 'E = BLv, \\quad q = \\frac{\\Delta\\Phi}{R} = \\frac{BL\\Delta x}{R}', condition: '完全在匀强磁场内部运动时 ΔΦ = 0，无感应电流、不受安培力' },
      { name: '线框穿过双反向磁场电动势', latex: 'E_{\\text{跨界}} = 2BLv, \\quad F_A = \\frac{4B^2L^2v}{R}', condition: '左右两边同时处于反向磁场中切割，电动势叠加为 2 倍、安培力增为 4 倍' },
      { name: '线框绕轴旋转切割电动势', latex: 'e(t) = NBS\\omega\\sin(\\omega t)', condition: '从中性面开始计时，磁通量最大时电动势为零，平行磁场时电动势最大' },
    ],
    variables: [
      { symbol: 'L, d', name: '线框边长与磁场宽度', unit: 'm', meaning: '决定是否存在完全在磁场内的无流阶段（d > L 时有平台段）' },
      { symbol: '\\Delta\\Phi', name: '磁通量变化量', unit: 'Wb', meaning: '决定通过横截面的总电荷量 q = ΔΦ/R，与运动快慢无关' },
      { symbol: 'Q_{\\text{热}}', name: '线框产生焦耳热', unit: 'J', meaning: '等于克服安培力做的功，由动能损失或重力势能差算出' },
    ],
    derivation: [
      { title: '1. 进出磁场两段电流反向', detail: '进入磁场时磁通量增大，由楞次定律产生逆时针（示例）电流；穿出磁场时磁通量减小，电流方向立刻反向，但两段安培力均阻碍运动（均向左）。', latex: 'I_{\\text{进}} = -I_{\\text{出}}, \\quad \\vec{F}_{A,\\text{进}} \\parallel \\vec{F}_{A,\\text{出}}' },
      { title: '2. 进出两段通过电荷量严格相等', detail: '虽然穿出时速度比进入时慢、耗时更长，但因为 |ΔΦ_进| = |ΔΦ_出| = BL²，两阶段流过截面的总电荷量 q = BL²/R 完全相同。', latex: 'q_{\\text{进}} = q_{\\text{出}} = \\frac{BL^2}{R}' },
      { title: '3. 穿过磁场速度减少量', detail: '对每段穿越应用动量定理：-B L q = m Δv，得出进入与穿出两阶段的速度减少量严格相等 Δv_进 = Δv_出 = B²L³/(mR)！', latex: '\\Delta v_{\\text{进}} = \\Delta v_{\\text{出}} = \\frac{B^2L^3}{mR}' },
    ],
    demoSteps: [
      { stage: '单区三阶段观察', action: '运行「单区域磁场」预设并打开 I-t 示波器，清晰指出进入脉冲、内部零电流匀速段、穿出反向脉冲三段结构。', prompt: '穿出磁场时速度慢了，为什么穿出阶段通过的电荷量竟然和进入阶段完全相等？' },
      { stage: '反向磁场 4 倍阻尼', action: '切至「双反向磁场」预设，观察线框跨越中线瞬间电流翻倍、减速骤然加剧（安培力 4 倍效应）。' },
      { stage: '旋转切割对比', action: '切至「旋转切割」预设，观察线框转过中性面瞬间的电流换向与正弦电动势波形。' },
    ],
  },
};
