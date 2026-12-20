import type { ModelGuideDetail } from './modelGuideDetails.js';

/**
 * 23–43 号旗舰电磁/波动/光学/热学/近代/STSE/实验/竞赛模型详细教学指引。
 */
export const FLAGSHIP2_MODEL_GUIDE_DETAILS: Readonly<Record<string, ModelGuideDetail>> = {
  'em-eddy-vortex-field': {
    formulas: [
      { name: '麦克斯韦—法拉第感生电场定律', latex: '\\oint \\vec{E}_{\\text{感}} \\cdot d\\vec{l} = -\\frac{d\\Phi_B}{dt}', condition: '变化磁场在空间激发闭合涡旋电场，即使没有金属导线也客观存在' },
      { name: '圆柱形变化磁场感生场强分布', latex: 'E_{\\text{感}}(r) = \\begin{cases} \\dfrac{r}{2}\\left|\\dfrac{dB}{dt}\\right| & (r \\le R) \\\\[6pt] \\dfrac{R^2}{2r}\\left|\\dfrac{dB}{dt}\\right| & (r > R) \\end{cases}', condition: '区域内随半径线性增大，区域外按 1/r 衰减，边界 r = R 处取最大值' },
      { name: '电磁阻尼与电磁驱动', latex: 'P_{\\text{涡}} = \\frac{E_{\\text{感}}^2}{R_{\\text{涡}}}, \\quad \\vec{F}_{\\text{阻}} \\text{ 阻碍相对运动}', condition: '开槽增大涡流回路电阻 R_涡，从而大幅削弱涡流损耗与阻尼力矩' },
    ],
    variables: [
      { symbol: 'dB/dt', name: '磁感应强度变化率', unit: 'T/s', meaning: '决定感生涡旋电场的强弱与方向（正负号切换涡旋顺逆时针）' },
      { symbol: 'E_{\\text{感}}', name: '感生涡旋电场强度', unit: 'V/m', meaning: '非保守场，沿闭合路径做功不为零，是感生电动势的根本来源' },
      { symbol: 'R', name: '变化磁场区半径', unit: 'm', meaning: '区分感生场强线性增长区（r ≤ R）与反比衰减区（r > R）' },
    ],
    derivation: [
      { title: '1. 轴对称回路求感生场强', detail: '取半径为 r 的同心圆闭合路径，由对称性 E_感 沿切线处处等大：2πr·E_感 = |dΦ/dt|；r ≤ R 时 Φ = πr²B，r > R 时 Φ = πR²B，立即推出分段公式。', latex: '2\\pi r\\,E_{\\text{感}} = \\begin{cases} \\pi r^2 |\\dot{B}| & r \\le R \\\\ \\pi R^2 |\\dot{B}| & r > R \\end{cases}' },
      { title: '2. 感生与动生的本质分野', detail: '动生电动势的推动力是洛伦兹力分力，感生电动势的推动力是变化磁场激发的涡旋电场力，两者都服从 E = |dΦ/dt|。', latex: '\\mathcal{E} = \\left|\\frac{d\\Phi_B}{dt}\\right|' },
      { title: '3. 开槽抑涡机制', detail: '整块导体内部涡流回路宽、电阻极小，焦耳热与制动阻力巨大；沿垂直电流方向开槽割断大回路，使阻尼力急剧下降（变压器硅钢片叠压同理）。', latex: 'R_{\\text{涡}}\\uparrow \\implies I_{\\text{涡}}\\downarrow \\implies F_{\\text{阻}}\\downarrow' },
    ],
    demoSteps: [
      { stage: '涡旋场可视化', action: '打开「感生涡旋电场」预设，调节 dB/dt 正负号，观察闭合环形电场线顺逆反转以及磁场外 r > R 仍有电场。', prompt: '磁场区外根本没有磁场，为什么放一个试探电荷还是会受力？' },
      { stage: '整板 vs 梳状板', action: '切至「电磁阻尼对比」预设，释放整块铜摆与开槽梳状摆，直观对比整板瞬间刹停而开槽摆持续摆动。' },
      { stage: '工程联系', action: '联系高铁涡流制动、电磁炉加热与变压器铁芯绝缘叠片，区分「利用涡流」与「抑制涡流」两类应用。' },
    ],
  },
  'em-ac-generator-rms': {
    formulas: [
      { name: '正弦交流电瞬时电动势', latex: 'e(t) = E_m\\sin(\\omega t) = NBS\\omega\\sin(\\omega t)', condition: '从中性面（Φ 最大）开始计时；垂直中性面开始计时为余弦函数' },
      { name: '有效值热效应定义式', latex: 'I_{\\text{rms}}^2 R T = \\int_0^T i^2(t) R\\,dt \\implies I_{\\text{rms}} = \\sqrt{\\frac{1}{T}\\int_0^T i^2(t)\\,dt}', condition: '任意周期波形通用；正弦波满周期为 I_m/√2，半波整流为 I_m/2' },
      { name: '平均值（仅用于算电荷量）', latex: '\\bar{E} = N\\frac{\\Delta\\Phi}{\\Delta t}, \\quad q = N\\frac{\\Delta\\Phi}{R_{\\text{总}}}', condition: '测热用有效值，耐压用峰值，算通过电荷量必须用平均值' },
    ],
    variables: [
      { symbol: 'E_m', name: '电动势峰值', unit: 'V', meaning: 'E_m = NBSω，取决于匝数、磁场、面积与转速，决定电容耐压要求' },
      { symbol: 'I_{\\text{rms}}', name: '电流有效值', unit: 'A', meaning: '交流电表读数、用电器额定值与焦耳热计算均采用有效值' },
      { symbol: '\\omega', name: '线圈角速度', unit: 'rad/s', meaning: '同时决定交流电频率 f = ω/(2π) 与电动势峰值 E_m' },
    ],
    derivation: [
      { title: '1. 中性面相位正交关系', detail: '磁通量 Φ(t) = BS cos(ωt)，求导得 e(t) = -N dΦ/dt = NBSω sin(ωt)；故 Φ 最大时 e = 0（电流换向），Φ = 0 时 e 达峰值。', latex: '\\Phi = BS\\cos(\\omega t) \\implies e = NBS\\omega\\sin(\\omega t)' },
      { title: '2. 削峰填谷几何求有效值', detail: '把 i²(t) = I_m² sin²(ωt) = ½I_m²(1 - cos 2ωt) 的上半峰削下填入下半谷，整周期高度恰好拉平为 ½I_m²，开方即得 I_rms = I_m/√2。', latex: '\\langle \\sin^2(\\omega t) \\rangle = \\frac{1}{2} \\implies I_{\\text{rms}} = \\frac{I_m}{\\sqrt{2}}' },
      { title: '3. 非对称波形分段产热法', detail: '对于半波整流或高低交替方波，严禁直接除以 √2，必须按 Q = I₁²Rt₁ + I₂²Rt₂ = I_rms²RT 对整周期累加求根。', latex: 'I_{\\text{半波}} = \\sqrt{\\frac{1}{T}\\left(\\frac{I_m^2}{2}\\cdot\\frac{T}{2}\\right)} = \\frac{I_m}{2}' },
    ],
    demoSteps: [
      { stage: '中性面追踪', action: '运行「正弦交流电」预设，在线圈垂直磁感线（中性面）处暂停，对比磁通量峰值与电动势归零换向。', prompt: '线圈每转一圈，电流方向改变几次？' },
      { stage: '削峰填谷可视化', action: '切至「有效值削峰填谷」预设，展示 i²(t) 阴影面积拉平过程，再依次切换半波整流与方波对照有效值比值。' },
      { stage: '四值辨析总结', action: '结合面板读数梳理瞬时值、峰值（耐压）、有效值（电表/热功）与平均值（电荷量）各自适用场景。' },
    ],
  },
  'em-transformer-grid': {
    formulas: [
      { name: '理想变压器电压与电流比', latex: '\\frac{U_1}{U_2} = \\frac{n_1}{n_2}, \\quad P_{\\text{入}} = P_{\\text{出}} \\implies U_1 I_1 = U_2 I_2 + U_3 I_3', condition: '原副线圈磁通量变化率相同；多副线圈时必须用功率守恒而非单组电流反比' },
      { name: '远距离输电线损与压降', latex: 'I_{\\text{线}} = \\frac{P_{\\text{送}}}{U_{\\text{送}}}, \\quad \\Delta U = I_{\\text{线}}R_{\\text{线}}, \\quad \\Delta P = I_{\\text{线}}^2 R_{\\text{线}} = \\left(\\frac{P_{\\text{送}}}{U_{\\text{送}}}\\right)^2 R_{\\text{线}}', condition: '输送功率一定时，输电电压提高为 n 倍，线路热损骤降至 1/n²' },
      { name: '等效电阻法（原线圈串电阻）', latex: 'R_{\\text{等效}} = \\left(\\frac{n_1}{n_2}\\right)^2 R_{\\text{负}}', condition: '将变压器与副线圈负载整体等效为原边电阻，迅速解决原边串联限流电阻问题' },
    ],
    variables: [
      { symbol: 'n_1/n_2', name: '原副线圈匝数比', unit: '无量纲', meaning: '决定变压比与阻抗变换比 (n₁/n₂)²' },
      { symbol: 'U_{\\text{送}}', name: '高压输电电压', unit: 'kV', meaning: '降低输电电流与线路焦耳热损的最有效手段' },
      { symbol: '\\Delta P, \\eta', name: '线路损耗与输电效率', unit: 'kW, %', meaning: 'η = (P_送 - ΔP)/P_送，衡量高压输电经济性' },
    ],
    derivation: [
      { title: '1. 因果链条辨析', detail: '理想变压器中：原边输入电压 U₁ 决定副边电压 U₂；副边负载决定输出电流 I₂ 与功率 P₂；输出功率反过来决定输入功率 P₁ 与输入电流 I₁。', latex: 'U_1 \\to U_2 \\xrightarrow{R_{\\text{负}}} I_2, P_2 \\to P_1, I_1' },
      { title: '2. 高压输电 1/n² 减损推导', detail: '在输送功率 P 不变前提下，U_送 增为 n 倍使 I_线 减为 1/n，代入 ΔP = I_线² R_线 得热损减为 1/n²；严禁用 U_送²/R_线 误算线损。', latex: '\\Delta P = \\frac{P^2 R_{\\text{线}}}{U_{\\text{送}}^2} \\propto \\frac{1}{U_{\\text{送}}^2}' },
      { title: '3. 级联降压变压器衔接', detail: '降压变压器原边电压 U₃ = U_送 - ΔU，故用户负荷增大时 I_线 增大、ΔU 增大，导致用户端电压 U₄ 略降。', latex: 'U_3 = U_2 - I_{\\text{线}}R_{\\text{线}}' },
    ],
    demoSteps: [
      { stage: '负载因果验证', action: '在理想变压器模式下减小用户负载电阻 R_负，观察 U₂ 保持恒定而 I₂、P_出 与原边 I₁ 同步攀升。', prompt: '副线圈多并联几盏灯，原线圈电流会变大还是变小？' },
      { stage: '高压减损实测', action: '切至「远距离高压输电」预设，把输电电压提高为原来的 2 倍，对照右侧功率账本验证线损 ΔP 恰好跌至 1/4。' },
      { stage: '易错警醒', action: '特意指出「用 ΔP = U_送²/R_线 得出电压越高损耗越大的荒谬结论」错在把 U_送 当成了线损压降 ΔU。' },
    ],
  },
  'em-lc-rlc-oscillation': {
    formulas: [
      { name: '理想 LC 电磁振荡周期与频率', latex: 'T = 2\\pi\\sqrt{LC}, \\quad f = \\frac{1}{2\\pi\\sqrt{LC}}', condition: '无电阻理想回路，电场能与磁场能周期性无损互换' },
      { name: '电容电荷与回路电流正交关系', latex: 'q(t) = Q_m\\cos(\\omega_0 t), \\quad i(t) = -\\omega_0 Q_m\\sin(\\omega_0 t)', condition: '电荷最大时电流为零，电流最大时电荷为零，二者相位差 π/2' },
      { name: 'RLC 串联阻抗与谐振条件', latex: 'Z = \\sqrt{R^2 + \\left(\\omega L - \\frac{1}{\\omega C}\\right)^2}, \\quad \\omega_{\\text{谐}} = \\frac{1}{\\sqrt{LC}}', condition: '谐振时 X_L = X_C，总阻抗最小 Z = R，回路电流幅值达极大' },
    ],
    variables: [
      { symbol: 'L', name: '电感自感系数', unit: 'mH / H', meaning: '类比力学质量 m，储存磁场能 E_L = ½Li²' },
      { symbol: 'C', name: '电容电容量', unit: 'μF / F', meaning: '1/C 类比弹簧劲度系数 k，储存电场能 E_C = q²/(2C)' },
      { symbol: 'q, i', name: '极板电量与回路电流', unit: 'C, A', meaning: '表征电场能与磁场能瞬时分配的一对正交状态量' },
    ],
    derivation: [
      { title: '1. 机电类比建立方程', detail: '由基尔霍夫电压定律 L di/dt + q/C = 0 且 i = dq/dt，得 d²q/dt² + q/(LC) = 0，与弹簧振子 m d²x/dt² + kx = 0 数学同构。', latex: 'L\\ddot{q} + \\frac{1}{C}q = 0 \\iff m\\ddot{x} + kx = 0' },
      { title: '2. 充放电四阶段识别', detail: '电量减少为放电阶段（电场能 → 磁场能，电流增大）；电量增多为充电阶段（磁场能 → 电场能，电流减小），每周期完成两次充放电。', latex: 'E_C + E_L = \\frac{q^2}{2C} + \\frac{1}{2}Li^2 = \\text{常数}' },
      { title: '3. 阻尼衰减与交流谐振', detail: '加入电阻 R 后能量以 i²R 持续发热衰减；外加交流源且 ω = 1/√(LC) 时电感电容压降等大反相抵消，实现选频谐振。', latex: 'U_L + U_C = 0 \\;(\\omega = \\omega_0)' },
    ],
    demoSteps: [
      { stage: '能量互换追踪', action: '运行「理想 LC 振荡」预设并打开 q-t 与 i-t 双通道，在电容电量归零瞬间暂停。', prompt: '此时极板不带电了，为什么电流没有立刻停止，反而达到最大值？' },
      { stage: '周期公式验算', action: '将电容 C 增大为 4 倍，观察振荡周期精准拉长为原来的 2 倍。' },
      { stage: 'RLC 阻尼与谐振', action: '依次切换 RLC 阻尼衰减与交流谐振预设，调节频率至 ω₀ 附近观察电流峰锐升。' },
    ],
  },
  'em-3d-magnetic-fields': {
    formulas: [
      { name: '毕奥—萨伐尔定律', latex: 'd\\vec{B} = \\frac{\\mu_0}{4\\pi}\\frac{I\\,d\\vec{l} \\times \\hat{r}}{r^2}', condition: '任意三维载流导线在空间激发磁场的普适积分法则' },
      { name: '直导线与长螺线管磁场', latex: 'B_{\\text{直}} = \\frac{\\mu_0 I}{2\\pi r}, \\quad B_{\\text{螺}} = \\mu_0 n I', condition: '有限长螺线管内部近匀强、两端发散漏磁且管口中心约为内部一半' },
      { name: '三维洛伦兹螺旋运动', latex: 'R = \\frac{mv_{\\perp}}{qB}, \\quad h = v_{\\parallel}T = \\frac{2\\pi m v_{\\parallel}}{qB}', condition: '初速度与磁场成斜角时，沿磁场匀速、垂直磁场回旋，螺距 h 恒定' },
    ],
    variables: [
      { symbol: 'I', name: '导线电流', unit: 'A', meaning: '决定空间磁感应强度成正比缩放，反向则磁感线整体反向' },
      { symbol: 'n', name: '单位长度匝数', unit: 'm⁻¹', meaning: '螺线管绕线密度，决定管内磁场强弱与均匀区比例' },
      { symbol: 'v_{\\parallel}, v_{\\perp}', name: '平行与垂直磁场分速度', unit: 'm/s', meaning: '分别决定带电粒子三维螺旋线的螺距 h 与回旋半径 R' },
    ],
    derivation: [
      { title: '1. 右手螺旋定则三维直觉', detail: '单根直导线磁感线为同心圆环；弯成环形电流叠加后轴线磁场增强；多匝密绕成螺线管后外部相邻磁感线相互抵消、内部叠加成强匀强场。', latex: '\\vec{B}(\\vec{r}) = \\oint d\\vec{B}' },
      { title: '2. 亥姆霍兹线圈匀强区成因', detail: '两相同环形线圈间距恰好等于半径 R 时，中点处磁场一阶与二阶导数同时为零，从而在中心形成大范围高均匀度磁场。', latex: 'd = R \\implies \\left.\\frac{\\partial^2 B_z}{\\partial z^2}\\right|_{z=0} = 0' },
      { title: '3. 螺旋轨迹正交解耦', detail: '平行磁感线方向不受洛伦兹力故匀速前进，垂直方向做匀速圆周，两者合成为等螺距圆柱螺旋线。', latex: '\\vec{F} = q\\vec{v}_{\\perp} \\times \\vec{B}' },
    ],
    demoSteps: [
      { stage: '3D 视角建立空间感', action: '打开「有限螺线管」预设，用鼠标拖动旋转 3D 视角，带领学生从端面与侧面观察立体闭合磁感线。', prompt: '螺线管外部的磁感线是中断的还是连续闭合的？管口磁场为什么变弱？' },
      { stage: '3D/2D 压平对照', action: '点击「2D 剖面」一键压平，把立体磁感线与课本平面「点 ⊙ / 叉 ⊗」截面图无缝对应起来。' },
      { stage: '三维螺旋粒子', action: '切换带电粒子三维螺旋预设或亥姆霍兹线圈，调整粒子俯仰角观察螺距与半径变化。' },
    ],
  },
  'wave-2d-ripple-fdtd': {
    formulas: [
      { name: '二维标量波动方程', latex: '\\frac{\\partial^2 u}{\\partial t^2} = c^2\\left(\\frac{\\partial^2 u}{\\partial x^2} + \\frac{\\partial^2 u}{\\partial y^2}\\right)', condition: '水波池小振幅浅水波演化方程，采用二阶中心差分（2D FDTD）实时求解' },
      { name: '明显衍射与双缝干涉判据', latex: 'a \\lesssim \\lambda \\;(\\text{明显衍射}); \\quad d\\sin\\theta = k\\lambda \\;(\\text{双缝明纹})', condition: '障碍物或狭缝宽度 a 与波长 λ 可比或更小时绕射现象显著' },
      { name: '惠更斯折射定律', latex: '\\frac{\\sin\\theta_1}{\\sin\\theta_2} = \\frac{c_1}{c_2} = \\frac{\\lambda_1}{\\lambda_2} = n_{21}', condition: '波进入慢速介质时频率不变、波长变短、传播方向向法线偏折' },
    ],
    variables: [
      { symbol: '\\lambda', name: '入射波波长', unit: 'grid / cm', meaning: '决定衍射发散角与干涉条纹间距的关键尺度' },
      { symbol: 'a, d', name: '缝宽与双缝间距', unit: 'grid / cm', meaning: '调控单缝衍射张角与双缝干涉条纹疏密' },
      { symbol: '\\langle u^2 \\rangle', name: '均方波强', unit: '相对单位', meaning: '接收屏上时间平均强度，定量反映明暗干涉/衍射条纹分布' },
    ],
    derivation: [
      { title: '1. 惠更斯次波叠加原理', detail: '波前上每一点都可视为发射球面/圆面次波的新波源；狭缝挡住其余次波后，缝内有限次波向外扩散即为衍射。', latex: 'u_{i,j}^{n+1} = 2u_{i,j}^n - u_{i,j}^{n-1} + \\left(\\frac{c\\Delta t}{\\Delta x}\\right)^2\\nabla_h^2 u_{i,j}^n' },
      { title: '2. 数值稳定条件（CFL）', detail: '二维网格步进必须满足 cΔt/Δx ≤ 1/√2 才能保证数值不发散，并配合四周海绵吸收层消除边界虚假反射。', latex: '\\frac{c\\Delta t}{\\Delta x} \\le \\frac{1}{\\sqrt{2}}' },
      { title: '3. 介质交界波长压缩与偏折', detail: '频率 f 在边界连续不变，进入低速区 c₂ < c₁ 后 λ₂ = c₂/f 缩短，波前同相面连续衔接必然迫使波线向法线偏折。', latex: 'f_1 = f_2 \\implies \\frac{\\lambda_1}{c_1} = \\frac{\\lambda_2}{c_2}' },
    ],
    demoSteps: [
      { stage: '单缝衍射对比', action: '打开「单缝衍射」预设运行至稳态，逐步缩小缝宽 a 使之接近波长 λ，观察波前从直进变为半圆形剧烈散开。', prompt: '为什么日常声音能“绕过墙壁”听见，而光几乎沿直线传播？' },
      { stage: '双缝干涉条纹', action: '切至「双缝干涉」预设，待波到达接收屏后指认腹线（强亮带）与节线（平静带）以及右侧均方强度峰谷。' },
      { stage: '折射波前偏折', action: '切至「双介质折射」预设，直观对比波进入慢速区后波峰间距（波长）明显变密且波前折转。' },
    ],
  },
  'optics-wave-interference': {
    formulas: [
      { name: '空气劈尖等厚干涉条纹', latex: '2e + \\frac{\\lambda}{2} = k\\lambda \\;(\\text{亮}), \\quad \\Delta l = \\frac{\\lambda}{2\\theta}', condition: '含下表面反射半波损失 λ/2；棱边 e = 0 处为暗纹，相邻条纹高度差 λ/2' },
      { name: '牛顿环半径公式', latex: 'r_k = \\sqrt{kR\\lambda} \\;(\\text{暗环}), \\quad r_k\' = \\sqrt{\\left(k - \\tfrac{1}{2}\\right)R\\lambda} \\;(\\text{亮环})', condition: '因空气膜厚度 e ≈ r²/(2R) 随 r 平方增长，条纹呈内疏外密同心圆' },
      { name: '多缝光栅主极大与缺级条件', latex: 'd\\sin\\theta = k\\lambda, \\quad \\frac{d}{a} = \\frac{k}{m} \\in \\mathbb{Z}^+ \\implies \\text{第 } k \\text{ 级缺级}', condition: '总光强 = 多缝干涉因子 × 单缝衍射包络，衍射零点吃掉重合主极大' },
    ],
    variables: [
      { symbol: '\\lambda', name: '入射单色光波长', unit: 'nm', meaning: '波长越长条纹间距越宽、牛顿环半径越大、衍射角越大' },
      { symbol: 'R', name: '平凸透镜曲率半径', unit: 'm', meaning: '牛顿环中决定空气膜厚度变化速率，R 越大环越疏' },
      { symbol: 'd/a', name: '光栅常数与缝宽比', unit: '无量纲', meaning: '若 d/a 为整数 p，则所有 p 的整数倍干涉主极大全部缺级' },
    ],
    derivation: [
      { title: '1. 半波损失成因与中心亮暗', detail: '光从光疏介质（空气）射向光密介质（玻璃）界面反射时产生 π 相位突变（等效光程差 λ/2）；因此厚度为零的接触点呈暗斑，若间隙充入折射率介于两玻璃间的液体则半波损失抵消、中心变亮。', latex: '\\Delta L = 2ne + \\frac{\\lambda}{2}' },
      { title: '2. 牛顿环内疏外密几何证明', detail: '由球面弦高 r² = 2Re - e² ≈ 2Re，得 Δr_k ∝ √(k+1) - √k 随级次 k 增大单调减小，故越向外环越密。', latex: 'r_k \\propto \\sqrt{k} \\implies \\Delta r_k \\text{ 随 } k \\text{ 递减}' },
      { title: '3. 光栅强度调制与缺级', detail: 'N 缝光栅归一化光强为 I(θ) = [sin(β)/β]² · [sin(Nα)/(N sinα)]²；当 d sinθ = kλ 与 a sinθ = mλ 同时满足时，单缝因子为零造成缺级。', latex: 'I(\\theta) = I_0\\left(\\frac{\\sin\\beta}{\\beta}\\right)^2\\left(\\frac{\\sin N\\alpha}{N\\sin\\alpha}\\right)^2' },
    ],
    demoSteps: [
      { stage: '牛顿环半波损失', action: '打开「牛顿环」预设，先观察中心暗斑与内疏外密圆环，再切换「半波损失」开关展示中心立刻翻亮。', prompt: '把空气隙换成玻璃砖检测工件平整度时，弯曲条纹凸向棱边说明工件是凹还是凸？' },
      { stage: '劈尖精密测厚', action: '切至「空气劈尖」预设，微调劈尖倾角 θ 与波长 λ，观察等间距平行条纹疏密变化。' },
      { stage: '光栅缺级定位', action: '切至「多缝光栅」预设，将 d/a 调为 3 与 4，对照衍射包络虚线精准指认第 3、6 级或第 4、8 级主极大消失。' },
    ],
  },
  'thermo-piston-gas-laws': {
    formulas: [
      { name: '理想气体状态方程', latex: '\\frac{pV}{T} = nR = \\text{常数}', condition: '定质量理想气体适用，T 必须使用热力学温度（K = °C + 273.15）' },
      { name: '卡口汽缸临界离卡温度', latex: 'T_c = \\frac{p_0 + mg/S}{p_1} T_1', condition: 'T ≤ T_c 时活塞顶卡口做等容升温；T > T_c 后浮起做等压膨胀' },
      { name: '克拉珀龙方程解变质量问题', latex: 'pV = \\frac{m}{M}RT \\implies p_0 V + k p_0 V_0 = p_k V', condition: '等温打气/抽气可通过总物质的量叠加或等效总体积法避免硬套 p₁V₁ = p₂V₂' },
    ],
    variables: [
      { symbol: 'p, V, T', name: '压强、体积与热力学温度', unit: 'Pa, L, K', meaning: '刻画气体平衡宏观态的三个基本状态参量' },
      { symbol: 'T_c', name: '离卡临界温度', unit: 'K', meaning: '卡口汽缸从等容过程转入等压过程的精确转折温度' },
      { symbol: 'k', name: '打气 / 抽气次数', unit: '次', meaning: '变质量气室中改变气体总物质的量 n 的操作步数' },
    ],
    derivation: [
      { title: '1. 卡口汽缸两阶段分段判定', detail: '先假设活塞刚好离开卡口（卡口支持力 N = 0）算出平衡压强 p_平 = p₀ + mg/S 及临界温度 T_c；若目标温度低于 T_c 则仍顶卡口等容，高于则脱离等压。', latex: 'N_{\\text{卡}} = (p_{\\text{平}} - p)S \\ge 0' },
      { title: '2. 倾斜水银管是否溢出判据', detail: '先假设水银未溢出算出新气柱长度 l\'；若 l\' + h > L_管 则必有水银流出，此时必须设剩余水银长 x 为未知数重构等温方程 p\'(L - x) = p₀l₀。', latex: '(p_0 + \\rho g x\\sin\\theta)(L - x) = p_1 l_1' },
      { title: '3. 抽气等比衰减规律', detail: '容积为 V 的气罐每次用容积 ΔV 的抽气筒等温抽气一次，压强乘以 V/(V+ΔV)，连续抽 k 次后压强呈指数衰减。', latex: 'p_k = p_0\\left(\\frac{V}{V + \\Delta V}\\right)^k' },
    ],
    demoSteps: [
      { stage: '卡口浮起转折', action: '打开「卡口汽缸」预设，缓慢拖高温度 T 穿过 T_c，紧盯卡口支持力归零后活塞开始平滑上升。', prompt: '升温全过程中，气体是一直等压膨胀的吗？' },
      { stage: '水银溢出边界', action: '切至「倾斜水银管」预设，逐步改变倾角跨越临界值，观察水银触及管口溢出并重新平衡。' },
      { stage: '变质量打气对账', action: '切至「打气/抽气」预设，递增次数 k，对比打气线性增压与抽气等比降压的曲线差异。' },
    ],
  },
  'thermo-cycles-kinetic-md': {
    formulas: [
      { name: '热力学第一定律', latex: '\\Delta U = Q + W', condition: 'ΔU > 0 内能增、Q > 0 吸热、W > 0 外界对气体做功（对外做功 W < 0）' },
      { name: '理想气体内能与循环净功', latex: 'U = \\frac{f}{2}nRT, \\quad W_{\\text{净}} = \\oint p\\,dV', condition: '单原子理想气体 f = 3；P-V 闭合回路顺时针循环对外做正功（热机）' },
      { name: '卡诺热机效率上限与微观压强', latex: '\\eta_C = 1 - \\frac{T_2}{T_1}, \\quad p = \\frac{2}{3}n_0\\bar{E}_k', condition: '所有热机效率无法超过同温限卡诺效率；宏观压强源于分子高频撞壁冲量' },
    ],
    variables: [
      { symbol: 'T_1, T_2', name: '高温与低温热源温度', unit: 'K', meaning: '决定卡诺循环的理论最高热机效率 η_C = 1 - T₂/T₁' },
      { symbol: 'W_{\\text{净}}, Q_{\\text{吸}}', name: '循环净功与总吸热', unit: 'J', meaning: '热机实际效率 η = W_净 / Q_吸，净功等于 P-V 闭合面积' },
      { symbol: '\\bar{E}_k', name: '分子平均平动动能', unit: 'J', meaning: '温度的微观标志，满足 E_k̄ = (3/2)k_B T' },
    ],
    derivation: [
      { title: '1. 循环过程内能闭环为零', detail: '理想气体沿闭合循环回到初态时 ΔU_环 = 0，故整循环净吸热严格等于对外所做净功（Q_吸 - Q_放 = W_对外）。', latex: '\\Delta U_{\\text{环}} = 0 \\implies Q_{\\text{净}} = W_{\\text{对外}}' },
      { title: '2. 宏观压强微观统计来源', detail: '大量硬球分子无规则弹性撞击器壁，单次动量变化 2mv_x，单位时间单位面积冲量统计平均即形成稳定宏观压强。', latex: 'p = \\frac{1}{3}\\rho\\langle v^2 \\rangle = \\frac{2}{3}n_0\\bar{E}_k' },
      { title: '3. 布朗运动涨落本质', detail: '花粉微粒本身不是分子，其无规则折线轨迹源于周围液体分子热运动对其各方向撞击力的瞬时不平衡，温度越高、微粒越小运动越剧烈。', latex: '\\langle \\Delta r^2 \\rangle \\propto D t' },
    ],
    demoSteps: [
      { stage: '宏观热机循环', action: '选择「卡诺 / 矩形循环」预设，逐段查看各分支吸放热与做功符号，核对闭合面积等于净功。', prompt: '热机效率能不能通过消除机械摩擦做到 100%？' },
      { stage: '微观分子碰撞', action: '切至「硬球微观盒」模式，调高温度观察分子速率加快、壁面统计压强同步上升且速率分布逼近麦克斯韦曲线。' },
      { stage: '布朗花粉追踪', action: '开启花粉微粒轨迹线，说明连线并非分子真实路径而是等时间隔位置记录，直观证实分子永不停息的无规则运动。' },
    ],
  },
  'modern-photoelectric-compton': {
    formulas: [
      { name: '爱因斯坦光电效应方程', latex: 'E_{km} = h\\nu - W_0 = \\frac{hc}{\\lambda} - W_0', condition: '单光子一次性把全部能量交给一个电子；仅当 ν ≥ ν_c = W₀/h 时发生光电效应' },
      { name: '遏止电压与最大初动能', latex: 'eU_c = E_{km} = h\\nu - W_0 \\implies U_c = \\frac{h}{e}\\nu - \\frac{W_0}{e}', condition: 'U_c-ν 直线斜率恒为普朗克常量与元电荷之比 h/e，与金属种类无关' },
      { name: '康普顿散射波长偏移', latex: '\\Delta\\lambda = \\lambda\' - \\lambda = \\frac{h}{m_e c}(1 - \\cos\\theta)', condition: '证明光子不仅有能量 E = hν，而且具有动量 p = h/λ；偏移量只与散射角 θ 有关' },
    ],
    variables: [
      { symbol: 'W_0, \\nu_c', name: '金属逸出功与截止频率', unit: 'eV, Hz', meaning: '由阴极金属材料本身决定，表征电子脱离金属表面的最小能量门槛' },
      { symbol: 'U_c', name: '遏止电压', unit: 'V', meaning: '使光电流恰好减为零的反向电压，只与入射光频率和金属材料有关，与光强无关' },
      { symbol: '\\lambda_C', name: '电子康普顿波长', unit: 'pm', meaning: 'h/(m_e c) ≈ 2.43 pm，散射角 90° 时波长恰好增加 1 个康普顿波长' },
    ],
    derivation: [
      { title: '1. 为何光强增大不改变遏止电压？', detail: '单色光频率不变时，增大光强仅增加单位时间入射的光子数（使饱和光电流 I_m 成正比增大），每个光子的能量 hν 未变，故最大初动能与遏止电压不变。', latex: 'I_{\\text{光强}}\\uparrow \\implies I_{\\text{饱和}}\\uparrow,\\; U_c\\text{不变}' },
      { title: '2. 密立根实验直测 h/e', detail: '绘制不同金属的 U_c-ν 图像，得到一族互相平行的斜直线：斜率全等于 h/e，横截距为截止频率 ν_c，纵截距为 -W₀/e。', latex: 'k = \\frac{\\Delta U_c}{\\Delta\\nu} = \\frac{h}{e}' },
      { title: '3. 康普顿效应能量与动量守恒', detail: '光子与静止自由电子弹性碰撞同时满足能量守恒 hν + m_ec² = hν\' + E_e 与相对论动量守恒，消去电子反冲角即得波长偏移式。', latex: '\\vec{p}_{\\gamma} = \\vec{p}_{\\gamma}\' + \\vec{p}_e' },
    ],
    demoSteps: [
      { stage: '截止波长门槛', action: '打开「光电效应」预设，拖大入射光波长 λ 超过截止波长，同时把光强拉到最大，证实光电流依然严格为零。', prompt: '为什么很暗的紫光能打出电子，极强的红光照射再久却一个电子也打不出？' },
      { stage: '遏止电压验证', action: '调回短波光，负向调节阳极电压至 U = -U_c 观察光电流刚好归零；增大光强确认饱和电流抬升但左交点 U_c 纹丝不动。' },
      { stage: '康普顿散射', action: '切至「康普顿散射」预设，改变散射角 θ 从 0° 至 180°，验证散射光子波长变长、能量部分传给反冲电子。' },
    ],
  },
  'modern-rutherford-bohr': {
    formulas: [
      { name: '氢原子玻尔能级与轨道半径', latex: 'E_n = \\frac{E_1}{n^2} = -\\frac{13.6\\,\\text{eV}}{n^2}, \\quad r_n = n^2 r_1', condition: '基态 E₁ = -13.6 eV，r₁ = 0.53 Å；越向高能级越密集，电离能为 13.6 eV' },
      { name: '能级跃迁频率条件', latex: 'h\\nu = \\frac{hc}{\\lambda} = E_m - E_n \\quad (m > n)', condition: '吸收光子必须严格匹配能级差（电离除外）；实物粒子碰撞只需动能 ≥ ΔE' },
      { name: '卢瑟福库仑散射角公式', latex: '\\cot\\frac{\\theta}{2} = \\frac{4\\pi\\varepsilon_0 E_k}{Z_1 Z_2 e^2} b', condition: '瞄准距离 b 越小偏转角 θ 越大，正碰（b = 0）时 θ = 180° 弹回' },
    ],
    variables: [
      { symbol: 'n', name: '主量子数', unit: '正整数', meaning: '标定定态能级，n = 1 为基态，n ≥ 2 为激发态' },
      { symbol: 'b', name: '瞄准距离', unit: 'fm', meaning: 'α 粒子初速度延长线到原子核中心的垂直距离，决定散射角大小' },
      { symbol: '\\Delta E', name: '能级差 / 光子能量', unit: 'eV', meaning: '决定发射或吸收光谱线的唯一波长 λ = hc/ΔE' },
    ],
    derivation: [
      { title: '1. 核式结构的直接证据', detail: '汤姆孙枣糕模型无法提供强库仑排斥力；极少数 α 粒子发生 > 90° 甚至近 180° 偏转，证明原子几乎全部质量与正电荷集中在极小原子核内。', latex: 'd_{\\min} = \\frac{k(2e)(Ze)}{E_k} \\sim 10^{-14}\\,\\text{m}' },
      { title: '2. 跃迁谱线条数计算', detail: '一群处于第 n 能级的氢原子向低能级跃迁最多发出 C_n² = n(n-1)/2 种频率光子；单个氢原子最多发出 n-1 种。', latex: 'N_{\\text{群}} = \\frac{n(n-1)}{2}, \\quad N_{\\text{单}} \\le n - 1' },
      { title: '3. 跃迁时动能与势能反向变化', detail: '电子从高轨道跃迁至低轨道放出光子，总能量减小，但因库仑力做正功，电势能减小更多、电子动能反而增大。', latex: 'E_k = -E_n > 0, \\quad E_p = 2E_n < 0' },
    ],
    demoSteps: [
      { stage: '卢瑟福散射实验', action: '打开「卢瑟福散射」预设，拖动瞄准距离 b 从远到近逼近原子核，观察绝大多数几乎直穿而极近处剧烈大角弹回。', prompt: '为什么绝大多数 α 粒子几乎不偏转？这说明原子内部是什么结构？' },
      { stage: '氢原子分立光谱', action: '切至「玻尔能级」预设，选择 n = 3 → 2、4 → 2、5 → 2 等巴尔末系跃迁，在可见光谱条中核对红青蓝紫分立亮线。' },
      { stage: '光子 vs 电子激发辨析', action: '演示用能量不等于 ΔE 的光子照射无法被吸收，强调与实物电子碰撞激发的本质区别。' },
    ],
  },
  'modern-nuclear-recoil-decay': {
    formulas: [
      { name: 'α 与 β 衰变核反应守恒', latex: '{}^{A}_{Z}\\text{X} \\to {}^{A-4}_{Z-2}\\text{Y} + {}^{4}_{2}\\text{He}, \\quad {}^{A}_{Z}\\text{X} \\to {}^{A}_{Z+1}\\text{Y} + {}^{0}_{-1}\\text{e}', condition: '质量数 A 与电荷数 Z 严格守恒；β 电子源于核内中子转化为质子' },
      { name: '磁场反冲双圆半径比', latex: 'p_1 = p_2 = p \\implies R = \\frac{p}{qB} \\implies \\frac{R_{\\text{子}}}{R_{\\text{粒}}} = \\frac{q_{\\text{粒}}}{q_{\\text{子}}}', condition: 'α 衰变同带正电形成外切圆，β 衰变异号形成内切圆，大圆永远是放出粒子' },
      { name: '放射性衰变半衰期规律', latex: 'N(t) = N_0\\left(\\frac{1}{2}\\right)^{t/\\tau} = N_0 e^{-\\lambda t}', condition: '半衰期 τ 由核内部结构决定，与温度、压强及化学状态完全无关' },
    ],
    variables: [
      { symbol: 'Z, A', name: '电荷数与质量数', unit: '整数', meaning: '决定子核电荷量大小及两圆半径比 R_子/R_粒 = q_粒/q_子' },
      { symbol: '\\tau', name: '半衰期', unit: 's / 年', meaning: '大量原子核衰变掉一半所需的统计时间' },
      { symbol: 'N_0', name: '初始原子核样本数', unit: '个', meaning: '样本越大，蒙特卡洛随机衰变越紧密贴合理论指数曲线' },
    ],
    derivation: [
      { title: '1. 为何 α 外切而 β 内切？', detail: '静止母核衰变时动量守恒，子核与放出粒子必向相反方向飞出；由左手定则，同号电荷反向运动受反向洛伦兹力故偏往异侧（外切圆），异号电荷受同向洛伦兹力偏往同侧（内切圆）。', latex: '\\vec{p}_{\\text{子}} + \\vec{p}_{\\text{粒}} = \\vec{0}' },
      { title: '2. 谁的半径更大、动能更大？', detail: '因动量大小相等，半径 R = p/(qB) 反比于电荷量（粒子电荷小 → 大圆），动能 E_k = p²/(2m) 反比于质量（粒子质量极小 → 几乎带走全部衰变动能）。', latex: '\\frac{E_{k,\\text{粒}}}{E_{k,\\text{子}}} = \\frac{m_{\\text{子}}}{m_{\\text{粒}}}' },
      { title: '3. 半衰期统计涨落本质', detail: '每个核在单位时间衰变概率 λ 恒定且彼此独立，仅当 N₀ 足够大时大数定律才保证剩余数平滑服从 2^(-t/τ)。', latex: '\\lambda = \\frac{\\ln 2}{\\tau}' },
    ],
    demoSteps: [
      { stage: '外切 vs 内切判别', action: '先后切换「α 衰变」与「β 衰变」预设运行，让学生根据径迹外切/内切迅速判定衰变类型与大圆归属。', prompt: '为什么每次衰变都是小粒子走大圆、重子核走小圆？' },
      { stage: '样本统计对比', action: '切至「半衰期蒙特卡洛」预设，先设极小样本（如 N₀ = 20）观察明显锯齿涨落，再调大样本验证曲线紧密贴合理论指数线。' },
      { stage: '环境无关性强调', action: '指出半衰期不受高温高压或化合反应影响，这也是 ¹⁴C 考古断代可靠的物理基础。' },
    ],
  },
  'stse-tokamak-magnetic-mirror': {
    formulas: [
      { name: '磁矩绝热不变量', latex: '\\mu = \\frac{E_{\\perp}}{B} = \\frac{mv_{\\perp}^2}{2B} = \\text{近似常数}', condition: '磁场空间缓慢变化时，粒子回旋磁矩守恒，进入强场区垂直动能必然升高' },
      { name: '磁镜反射与损失锥临界角', latex: '\\sin^2\\alpha_0 = \\frac{B_{\\min}}{B_{\\max}} = \\frac{1}{R_m}', condition: '初始投掷角 α ≥ α₀ 的粒子被反射约束在磁瓶内；α < α₀ 落入损失锥逃逸' },
      { name: '托卡马克螺旋安全因子', latex: '\\vec{B} = \\vec{B}_{\\text{环}} + \\vec{B}_{\\text{极}}', condition: '叠加极向磁场使磁感线绕环呈螺旋状，抵消纯环向场梯度漂移导致的电荷分离' },
    ],
    variables: [
      { symbol: '\\mu', name: '轨道磁矩', unit: 'J/T', meaning: '磁镜约束的核心绝热不变量，保证垂直动能随 B 同步升降' },
      { symbol: 'R_m', name: '磁镜比 B_max/B_min', unit: '无量纲', meaning: '磁瓶两端与中央磁场强弱之比，越大则损失锥越小、约束越强' },
      { symbol: '\\alpha', name: '初始投掷角', unit: '°', meaning: '粒子初速度与磁感线的夹角，决定粒子是被反射还是逃逸' },
    ],
    derivation: [
      { title: '1. 磁镜反射力学机制', detail: '总动能 E = E_∥ + E_⊥ = E_∥ + μB 守恒；当粒子向强场端推进时 B 增大导致 E_⊥ = μB 增大，E_∥ 持续缩减至零并被轴向磁镜力推回中央。', latex: 'F_{\\parallel} = -\\mu\\frac{\\partial B}{\\partial z}' },
      { title: '2. 损失锥条件推导', detail: '刚好能在最强场 B_max 处折返的粒子满足 E_⊥(max) = E，即 μB_max = ½mv² = (½mv² sin²α₀ / B_min)·B_max，化简即得 sin²α₀ = B_min/B_max。', latex: '\\sin\\alpha_0 = \\sqrt{\\frac{B_{\\min}}{B_{\\max}}}' },
      { title: '3. 托卡马克抑制漂移', detail: '纯环向磁场内侧强外侧弱，正负离子朝上下相反方向漂移形成垂直电场进而向外逃逸；引入极向场构造螺旋磁面把上下电势短接中和。', latex: '\\vec{v}_{\\nabla B} \\propto \\frac{\\vec{B} \\times \\nabla B}{qB^2}' },
    ],
    demoSteps: [
      { stage: '磁镜往复约束', action: '打开「磁镜 / 磁瓶」预设并旋转 3D 视角，观察粒子靠近两端强场时螺距变密、速度折返，右侧磁矩 μ 保持近恒定。', prompt: '磁场不做功，是什么力量把高速飞向瓶口的离子“推”回来了？' },
      { stage: '突破损失锥', action: '减小初始投掷角 α 至临界角 α₀ 以下重新运行，演示粒子从磁瓶端部逃逸（对应地球范艾伦辐射带极光原理）。' },
      { stage: '托卡马克立体展示', action: '切至「托卡马克」预设，展示环形与极向叠加后的螺旋约束轨道，联系可控核聚变「人造太阳」。' },
    ],
  },
  'stse-em-devices-suite': {
    formulas: [
      { name: '速度选择器与电磁流量计', latex: 'qE = qvB \\implies v = \\frac{E}{B}, \\quad Q_{\\text{流}} = \\frac{\\pi D U}{4B}', condition: '速度选择器只筛速度，与电荷正负、大小、质量全部无关' },
      { name: '质谱仪与回旋加速器', latex: 'R = \\frac{1}{B}\\sqrt{\\frac{2mU}{q}}, \\quad E_{km} = \\frac{q^2 B^2 R_D^2}{2m}', condition: '回旋加速器最大动能仅由 D 形盒半径 R_D 与 B 决定，与加速电压 U 无关' },
      { name: '霍尔电压与磁流体发电电动势', latex: 'U_H = \\frac{IB}{nqd}, \\quad E_{\\text{MHD}} = Bdv', condition: '正负电荷在洛伦兹力下向两侧偏转积累，直至电场力与洛伦兹力平衡' },
    ],
    variables: [
      { symbol: 'E, B', name: '正交电场与磁场', unit: 'V/m, T', meaning: '六大器件统一围绕 qE = qvB 平衡或 qvB = mv²/R 偏转展开' },
      { symbol: 'R_D', name: 'D 形盒最大半径', unit: 'm', meaning: '决定回旋加速器粒子出射时的极限动能上限' },
      { symbol: 'n', name: '载流子数密度', unit: 'm⁻³', meaning: '霍尔元件中决定灵敏度（半导体 n 远小于金属，故霍尔电压更显著）' },
    ],
    derivation: [
      { title: '1. 六大器件两大统一模型', detail: '偏转类（质谱仪、回旋加速器）用 R = mv/(qB) 与 T = 2πm/(qB)；平衡类（速度选择器、霍尔效应、流量计、磁流体发电机）全部归结为 qU/d = qvB → U = Bdv。', latex: '\\text{平衡类通式}:\\; U = Bdv; \\quad \\text{偏转类通式}:\\; R = \\frac{mv}{qB}' },
      { title: '2. 回旋加速器交流频率同步', detail: '粒子在磁场中周期 T = 2πm/(qB) 与速率无关，故只需令狭缝交变电场周期严格等于 T，每次过缝皆可同步加速；增大 U 仅减少圈数不改最大动能。', latex: 'f_{\\text{交}} = \\frac{qB}{2\\pi m}' },
      { title: '3. 霍尔电压极性判别载流子正负', detail: '同方向电流下，正电荷顺流运动与负电子逆流运动所受洛伦兹力指向同一侧面，因此该侧面电势高低直接暴露载流子电性。', latex: 'I = nqvS \\implies U_H = Bdv = \\frac{IB}{nqd}' },
    ],
    demoSteps: [
      { stage: '器件大一统对比', action: '依次在下拉菜单切换速度选择器、质谱仪与回旋加速器，对照 2D 受力图强调本质仅两个方程。', prompt: '想让回旋加速器射出更高能量的粒子，把狭缝加速电压提高一倍有用吗？' },
      { stage: '霍尔极性辨析', action: '切至「霍尔元件」预设，切换载流子类型（电子 vs 空穴）观察上下极板高低电势立刻互换。' },
      { stage: '流量计与 MHD', action: '切换「电磁流量计」与「磁流体发电机」3D/2D 视图，验证电动势与流体流速严格成正比。' },
    ],
  },
  'stse-em-launch-regen-brake': {
    formulas: [
      { name: '电磁弹射安培推力与加速度', latex: 'F = BIL, \\quad a = \\frac{BIL - f_{\\text{阻}}}{m}', condition: '恒压驱动时随速度增大反电动势 E_反 = BLv 抬升，电流与推力同步下降' },
      { name: '再生制动感应电动势与制动力', latex: 'E = BLv, \\quad I = \\frac{BLv - U_{\\text{充}}}{R_{\\text{总}}}, \\quad F_{\\text{制}} = BIL', condition: '车速越快制动力越强；低速时 E ≤ U_充 需切换机械刹车补足' },
      { name: '能量回收效率', latex: '\\eta_{\\text{回}} = \\frac{E_{\\text{回收}}}{\\Delta E_k} = \\frac{\\int U_{\\text{充}}I\\,dt}{\\frac{1}{2}m(v_0^2 - v^2)}', condition: '回收电能与回路焦耳热损耗共同消耗车辆动能' },
    ],
    variables: [
      { symbol: 'B, L', name: '磁场强度与有效轨宽', unit: 'T, m', meaning: '决定机电耦合强度 BL，影响推力大小与制动灵敏度' },
      { symbol: 'R_{\\text{总}}', name: '回路等效内阻', unit: 'Ω', meaning: '内阻越小，弹射与回收过程的焦耳热损越低、效率越高' },
      { symbol: '\\eta_{\\text{回}}', name: '动能回收效率', unit: '%', meaning: '衡量新能源汽车再生制动把动能转化为电池化学能的比例' },
    ],
    derivation: [
      { title: '1. 弹射阶段的机电反向耦合', detail: '接通电源后电流产生推力加速载具，载具提速又切割磁感线产生反电动势 E_反 = BLv 抑制电流，形成先大后小的平滑加速曲线。', latex: 'I(t) = \\frac{U - BLv(t)}{R}' },
      { title: '2. 再生制动的双向可逆性', detail: '撤去驱动改接充电储能端，载具惯性切割磁感线变成发电机，安培力自然反向制动并把机械能转成电能充入电池。', latex: 'F_{\\text{制}}v = U_{\\text{充}}I + I^2 R' },
      { title: '3. 效率与制动强度权衡', detail: '短路制动（U_充 = 0）制动力最大但动能 100% 变热浪费；提高 U_充 可提高回收占比，但单次制动距离会变长。', latex: '\\eta_{\\text{瞬}} = \\frac{U_{\\text{充}}}{BLv}' },
    ],
    demoSteps: [
      { stage: '电磁弹射体验', action: '打开「舰载电磁弹射」预设运行，通过示波器观察电流随速度上升而下降的反电动势现象。', prompt: '为什么弹射起步瞬间电流最大、加速度最大，后半段却趋于平缓？' },
      { stage: '再生制动能量账本', action: '切至「电磁再生制动」预设，对比回收电能与焦耳热占比，说明电车下坡越开电越多的原理。' },
      { stage: '降低电阻提效', action: '调小回路电阻 R 并重跑，直观验证降低内阻既增强制动又显著拉高能量回收率。' },
    ],
  },
  'stse-gravity-assist-rendezvous': {
    formulas: [
      { name: '引力弹弓（行星系速率守恒）', latex: '|\\vec{v}_{\\text{出}}\'| = |\\vec{v}_{\\text{入}}\'|, \\quad \\vec{v}_{\\text{出}} = \\vec{v}_p + \\vec{v}_{\\text{出}}\'', condition: '在行星随动参考系中飞掠是完全弹性双曲线散射，速率不变仅偏转方向' },
      { name: '最大借力增速上限', latex: 'v_{\\text{出},\\max} = v_{\\text{入}} + 2v_p', condition: '正对迎面擦过行星并折返 180° 时太阳系速度最多可增 2v_p，能量取自行星公转' },
      { name: '同轨追及调相周期差', latex: 'T = 2\\pi\\sqrt{\\frac{a^3}{GM}} \\implies \\text{降轨周期变短，可“抄近道”追及前方目标}', condition: '追赶同一圆轨前方的空间站必须先减速降轨，绝不能直接加速' },
    ],
    variables: [
      { symbol: 'v_p', name: '行星公转速度', unit: 'km/s', meaning: '引力弹弓借力的真正能量来源，行星自身速率微不可察地略减' },
      { symbol: '\\delta', name: '双曲线偏转角', unit: '°', meaning: '近心点越贴近行星，偏转角越大、借力增速效果越显著' },
      { symbol: '\\Delta v', name: '变轨点火增量', unit: 'm/s', meaning: '交会对接中控制降轨调相与最终同步圆化的推进脉冲' },
    ],
    derivation: [
      { title: '1. 引力弹弓为何不违背能量守恒？', detail: '以行星为参考系，探测器沿双曲线进出速率守恒；变换回太阳系参考系加上行星公转矢量 v_p 后，方向转向与行星同向使合速度剧增，增量能量来自质量庞大的行星微弱减速。', latex: '\\vec{v}_{\\text{日}} = \\vec{v}_{\\text{行}} + \\vec{v}_{\\text{相对}}' },
      { title: '2. 空间站交会“先刹车再追上”', detail: '若直接向前加速，探测器会抬升至更高椭圆轨道、半长轴变大、周期变长，反而越落越远；唯有向后点火减速进入低轨，靠更短周期快速拉近相位后再升轨对接。', latex: 'a_{\\text{低}} < a_0 \\implies T_{\\text{低}} < T_0 \\implies \\omega_{\\text{低}} > \\omega_0' },
      { title: '3. 调相圈数精准匹配', detail: '设初始落后相位角 Δθ，调节降轨半长轴使整数圈后满足 n(T₀ - T_低) = (Δθ/2π)T₀，即可在交点精准交会。', latex: '\\Delta\\theta = 2\\pi n\\left(1 - \\frac{T_{\\text{低}}}{T_0}\\right)' },
    ],
    demoSteps: [
      { stage: '参考系揭秘弹弓', action: '打开「引力弹弓」预设，先在太阳系看探测器飞掠后速度暴增，再一键切换「行星参考系」观察进出速率完全对称。', prompt: '没有点燃发动机，探测器暴增的动能究竟是从哪里“偷”来的？' },
      { stage: '反直觉交会对接', action: '切至「空间站交会对接」预设，先提问「在空间站后面怎么追上它」，再运行展示先减速降轨抄近道追及全过程。' },
      { stage: '近心距调节', action: '调节飞掠近心距参数，对比贴近行星时偏转角增大与更剧烈的增速效果。' },
    ],
  },
  'exp-mechanics-error-lab': {
    formulas: [
      { name: '牛顿第二定律实验理想式与真实式', latex: 'a_{\\text{理}} = \\frac{mg}{M}, \\quad a_{\\text{实}} = \\frac{mg - f_{\\text{余}}}{M + m}', condition: '只有平衡摩擦力（f_余 = 0）且满足 m ≪ M 时，a-mg 图线才呈过原点直线' },
      { name: '绳拉力与钩码重力系统误差', latex: 'T = \\frac{M}{M + m}mg = \\frac{mg}{1 + m/M} < mg', condition: '钩码本身也在加速失重，m 增大时 T 显著小于 mg，导致 a-F 末端向下弯曲' },
      { name: '打点纸带逐差法求加速度', latex: 'a = \\frac{(x_4 + x_5 + x_6) - (x_1 + x_2 + x_3)}{9T^2}', condition: '充分利用 6 段位移压低偶然测量误差，避免只用首尾两段导致中间数据浪费' },
    ],
    variables: [
      { symbol: 'M, m', name: '小车质量与钩码质量', unit: 'kg', meaning: '比值 m/M 决定拉力的系统误差幅度与 a-F 曲线下弯程度' },
      { symbol: '\\theta', name: '木板平衡倾角', unit: '°', meaning: '过小出现横轴截距（未平衡够），过大出现纵轴截距（过度平衡）' },
      { symbol: 'T', name: '相邻计数点时间间隔', unit: 's', meaning: '50 Hz 电源每 5 个点取一计数点时 T = 0.1 s' },
    ],
    derivation: [
      { title: '1. 截距误差诊断口诀', detail: '横截距（F > 0 才有加速度）说明未平衡或平衡摩擦力不足，mgsinθ < μmgcosθ；纵截距（F = 0 已有加速度）说明垫木过高过度平衡。', latex: 'a = \\frac{1}{M}F - \\frac{f_{\\text{余}}}{M}' },
      { title: '2. 末端下弯原因推导', detail: '以整体求得 a = mg/(M+m)，若横轴误以钩码重力 F = mg 描点，则图像斜率 1/(M+m) 随 m 增大不断减小，曲线向下弯曲逼近极限 g。', latex: '\\lim_{m\\to\\infty} a = g' },
      { title: '3. 逐差法等价性证明', detail: 'x₄ - x₁ = 3aT²、x₅ - x₂ = 3aT²、x₆ - x₃ = 3aT² 三式平均，所有 6 段测量数据权重均等，随机误差方差缩为单差法的 1/9。', latex: 'x_{i+3} - x_i = 3aT^2' },
    ],
    demoSteps: [
      { stage: '截距故障模拟', action: '依次切换「未平衡摩擦」与「过度平衡」预设，观察 a-F 拟合直线从横截距平移至纵截距。', prompt: '如果只给一张实验图线，你怎么一眼诊断出哪一步操作出了错？' },
      { stage: 'm ≪ M 失效弯曲', action: '持续调大钩码质量 m 逼近小车质量 M，观察数据点明显向下偏离虚线理论直线。' },
      { stage: '纸带逐差演练', action: '切至纸带逐差预设，对照各段间距与计算出的加速度偏差，展示逐差法如何稳定压低读数误差。' },
    ],
  },
  'exp-electrical-error-lab': {
    formulas: [
      { name: '伏安法内接与外接测量值', latex: 'R_{\\text{内测}} = R_x + R_A > R_x, \\quad R_{\\text{外测}} = \\frac{R_x R_V}{R_x + R_V} < R_x', condition: '口诀「大内偏大、小外偏小」；临界分界 R_x = √(R_A R_V)' },
      { name: '测 E、r 两种接法系统误差', latex: '\\text{外接(相对电源)}:\\; E_{\\text{测}} < E,\\; r_{\\text{测}} < r; \\qquad \\text{内接}:\\; E_{\\text{测}} = E,\\; r_{\\text{测}} = r + R_A', condition: '测干电池（r 很小）常用电流表外接（相对电源），因为 R_A 与 r 可比会严重拉大 r_测' },
      { name: '精密仪器读数通式', latex: 'L = L_{\\text{主}} + n \\times \\text{分度值}', condition: '游标卡尺不估读；螺旋测微器（千分尺）必须估读至 0.001 mm 位' },
    ],
    variables: [
      { symbol: 'R_x', name: '待测电阻真实值', unit: 'Ω', meaning: '与 √(R_A R_V) 比较决定选用电流表内接法还是外接法' },
      { symbol: 'R_A, R_V', name: '电流表与电压表内阻', unit: 'Ω', meaning: '非理想电表分压与分流效应是电路系统误差的根源' },
      { symbol: 'E_{\\text{测}}, r_{\\text{测}}', name: '拟合电动势与内阻', unit: 'V, Ω', meaning: '由 U-I 图像纵截距与斜率绝对值读出，与真值对比量化误差' },
    ],
    derivation: [
      { title: '1. 内外接临界电阻推导', detail: '内接相对误差 R_A/R_x，外接相对误差约 R_x/R_V；令二者相等即得临界阻值 R_c = √(R_A R_V)，R_x > R_c 用内接，反之用外接。', latex: '\\frac{R_A}{R_x} = \\frac{R_x}{R_V} \\implies R_c = \\sqrt{R_A R_V}' },
      { title: '2. 测 E、r 等效电源法秒判误差', detail: '电压表并联电源时把电压表并入电源看作新等效电源：开路分流使 E_效 = R_V/(R_V+r)·E < E，并联降阻使 r_效 = r//R_V < r；电流表串入电源则 E_效 = E、r_效 = r + R_A。', latex: 'E_{\\text{效}} = \\frac{R_V}{R_V + r}E, \\quad r_{\\text{效}} = \\frac{r R_V}{r + R_V}' },
      { title: '3. 螺旋测微器半毫米刻度防漏', detail: '主尺下方刻线为 0.5 mm 刻度，读数前必先确认 0.5 mm 线是否露出，再加可动刻度格数 × 0.01 mm（含一位估读）。', latex: 'd = L_{\\text{固定}} + (n_{\\text{可动}} + \\text{估读}) \\times 0.01\\,\\text{mm}' },
    ],
    demoSteps: [
      { stage: '大内小外实测', action: '打开「伏安法内外接」预设，分别把 R_x 设为小阻值与大阻值并切换内外接，直接看相对误差百分比跳变。', prompt: '为什么测小电阻用内接误差会大得离谱？' },
      { stage: '测 E-r 图像偏移', action: '切至「测电源电动势与内阻」预设，调小电压表内阻 R_V 放大误差效果，直观观察测量直线绕短路点向下偏转。' },
      { stage: '卡尺千分尺读数', action: '切至「精密仪器读数」预设，随机拖动游标或旋钮让学生现场读数并即时核对标准值。' },
    ],
  },
  'comp-rigid-rolling-slip': {
    formulas: [
      { name: '刚体定轴转动定律与纯滚条件', latex: '\\tau = I\\alpha, \\quad v_{\\text{cm}} = \\omega R, \\quad a_{\\text{cm}} = \\alpha R', condition: '纯滚动时接触点瞬时速度为零，受静摩擦力而非滑动摩擦力，静摩擦不做功' },
      { name: '不同刚体斜面纯滚加速度', latex: 'a = \\frac{g\\sin\\theta}{1 + c}, \\quad I = c m R^2', condition: '实心球 c = 2/5 最快，实心圆柱 c = 1/2 次之，空心圆环 c = 1 最慢' },
      { name: '滑滚向纯滚转换时间', latex: 't_{\\text{纯}} = \\frac{|v_0 - \\omega_0 R|}{\\mu g(1 + 1/c)}', condition: '滑动摩擦力同时减速平动、加速转动，直至 v = ωR 瞬间转为静摩擦纯滚' },
    ],
    variables: [
      { symbol: 'c', name: '转动惯量形状系数', unit: '无量纲', meaning: 'I = cmR²，越大表示质量越集中在边缘，越难被角加速' },
      { symbol: 'v_{\\text{cm}}, \\omega R', name: '质心平动速与边缘线速', unit: 'm/s', meaning: '二者不等时发生打滑生热，曲线汇合瞬间达成纯滚动' },
      { symbol: '\\mu', name: '接触面摩擦因数', unit: '无量纲', meaning: '斜面上需满足 μ ≥ [c/(1+c)]tanθ 才能维持纯滚动不打滑' },
    ],
    derivation: [
      { title: '1. 斜面纯滚加速度推导', detail: '平动 mg sinθ - f = ma，转动 fR = Iα = cmR²(a/R) ⇒ f = cma；消去静摩擦 f 即得 a = g sinθ / (1 + c)，与质量 m 和半径 R 均无关！', latex: 'mg\\sin\\theta - cma = ma \\implies a = \\frac{g\\sin\\theta}{1+c}' },
      { title: '2. 能量视角看谁滚得最快', detail: '重力势能 mgh 分配给平动动能 ½mv² 与转动动能 ½Iω² = ½cmv²；形状系数 c 越小，分到平动的动能占比越大，故实心球最先到达底端。', latex: 'mgh = \\frac{1}{2}(1 + c)mv^2' },
      { title: '3. 保龄球滑滚转纯滚', detail: '水平无自旋抛出（ω₀ = 0）：滑摩向后减慢 v(t) = v₀ - μgt，同时力矩 μmgR 加速转动 ω(t) = μgt/(cR)，在 v = ωR 处汇合进入无损耗纯滚。', latex: 'v_{\\text{纯}} = \\frac{v_0}{1 + c}' },
    ],
    demoSteps: [
      { stage: '斜面滚球赛跑', action: '打开「斜面纯滚」预设，依次对比实心球、实心圆柱与空心圆环滚下同一斜面的加速度。', prompt: '质量越大或者半径越大的实心球会滚得更快吗？' },
      { stage: '保龄球滑滚转纯滚', action: '切至「滑滚转换」预设并观察 v 与 ωR 双曲线，指出两线交汇瞬间滑动摩擦力骤降为零的临界点。' },
      { stage: '回旋自旋球演示', action: '设定反向大初始自旋 ω₀ < 0，观察刚体先向前减速停下再自动倒滚回来的惊奇力学现象。' },
    ],
  },
  'comp-chaos-normal-coriolis': {
    formulas: [
      { name: '双摆拉格朗日动力学与混沌发散', latex: '\\frac{d}{dt}\\left(\\frac{\\partial L}{\\partial \\dot{\\theta}_i}\\right) - \\frac{\\partial L}{\\partial \\theta_i} = 0, \\quad |\\delta\\vec{x}(t)| \\sim |\\delta\\vec{x}_0|e^{\\lambda t}', condition: '完全决定论方程在高能态下李雅普诺夫指数 λ > 0，呈现极端初值敏感性' },
      { name: '双耦合振子简正模频率', latex: '\\omega_1 = \\sqrt{\\frac{k}{m}} \\;(\\text{同相}), \\quad \\omega_2 = \\sqrt{\\frac{k + 2k_c}{m}} \\;(\\text{反相})', condition: '任意自由运动均可分解为对称与反对称两个简正模的线性叠加，弱耦合出现拍频' },
      { name: '旋转参考系科里奥利力', latex: '\\vec{F}_{\\text{科}} = -2m(\\vec{\\omega} \\times \\vec{v}\')', condition: '仅作用于旋转系中运动物体，北半球使水平运动物体向右偏转（气旋逆时针）' },
    ],
    variables: [
      { symbol: '\\delta\\theta_0', name: '双摆初角微扰', unit: 'rad / °', meaning: '极微小的初始角度差（如 0.01°）会在几秒内指数放大至完全失联' },
      { symbol: 'k_c', name: '耦合弹簧刚度', unit: 'N/m', meaning: '决定两振子能量拍频交换速率 Δω = ω₂ - ω₁' },
      { symbol: '\\vec{\\omega}', name: '转盘角速度', unit: 'rad/s', meaning: '决定科里奥利力与离心惯性力强弱，决定旋转系轨迹弯曲方向' },
    ],
    derivation: [
      { title: '1. 决定论与不可预测性区分', detail: '双摆无任何随机噪声且总机械能严格守恒，但由于非线性耦合导致相空间邻近轨线指数分离，微末测量误差迅速吞没长期预测能力。', latex: '\\lambda = \\lim_{t\\to\\infty}\\frac{1}{t}\\ln\\frac{|\\delta(t)|}{|\\delta(0)|} > 0' },
      { title: '2. 简正坐标解耦与拍频', detail: '引入和差坐标 q₁ = x₁ + x₂ 与 q₂ = x₁ - x₂，耦合方程立刻解耦为两个独立简谐振子；只拉动一个物块时两模式等幅叠加产生能量往返传递的拍频。', latex: 'x_1(t) = A\\cos\\!\\left(\\frac{\\omega_2-\\omega_1}{2}t\\right)\\cos\\!\\left(\\frac{\\omega_1+\\omega_2}{2}t\\right)' },
      { title: '3. 科里奥利偏转的惯性本质', detail: '在惯性地面系看来球只是沿直线匀速运动；但转盘自身在下方转动，因此在转盘观察者眼中球似乎受到垂直速度方向的横向力而偏转。', latex: '\\vec{a}\' = \\vec{a} - 2\\vec{\\omega}\\times\\vec{v}\' - \\vec{\\omega}\\times(\\vec{\\omega}\\times\\vec{r}\')' },
    ],
    demoSteps: [
      { stage: '蝴蝶效应可视化', action: '打开「混沌双摆」预设（两条初角差极微的双摆同屏释放），先重合摆动数秒后突然彻底分道扬镳。', prompt: '如果计算机精度再提高一千倍，就能永远准确预测双摆轨迹吗？' },
      { stage: '耦合拍频能量互换', action: '切至「耦合简正模」预设，先展示同相/反相纯简正模，再只激发单侧振子观察能量在两球间完整来回交接。' },
      { stage: '科里奥利双参考系', action: '切至「科里奥利力」预设，在惯性系直线运动与转盘系弯曲偏转之间一键切换，联系傅科摆与台风旋转方向。' },
    ],
  },
  'comp-relativity-quantum-tunneling': {
    formulas: [
      { name: '洛伦兹变换与因子', latex: 'x\' = \\gamma(x - vt), \\quad t\' = \\gamma\\!\\left(t - \\frac{vx}{c^2}\\right), \\quad \\gamma = \\frac{1}{\\sqrt{1 - \\beta^2}}', condition: 'β = v/c < 1；光速 c 在所有惯性系中严格不变，时空间隔 s² = c²t² - x² 守恒' },
      { name: '钟慢尺缩效应', latex: '\\Delta t = \\gamma\\Delta\\tau, \\quad L = \\frac{L_0}{\\gamma}', condition: '运动时钟变慢、沿运动方向长度收缩；两异地事件的同时性具有相对性' },
      { name: '一维含时薛定谔方程与隧穿', latex: 'i\\hbar\\frac{\\partial\\psi}{\\partial t} = -\\frac{\\hbar^2}{2m}\\frac{\\partial^2\\psi}{\\partial x^2} + V(x)\\psi, \\quad T \\approx e^{-2\\kappa a}', condition: '即使粒子能量 E < V₀，波函数在势垒内指数衰减而不归零，仍有非零概率透射' },
    ],
    variables: [
      { symbol: '\\beta = v/c', name: '相对光速比', unit: '无量纲', meaning: '决定闵可夫斯基坐标轴剪刀合拢角度与钟慢尺缩因子 γ' },
      { symbol: 'V_0, a', name: '势垒高度与宽度', unit: 'eV, nm', meaning: '隧穿概率 T 对势垒宽度 a 与 √(V₀ - E) 呈指数级高度敏感' },
      { symbol: '|\\psi(x,t)|^2', name: '概率密度分布', unit: 'nm⁻¹', meaning: '全空间积分总概率 ∫|ψ|²dx ≡ 1（幺正守恒），撞垒后拆为反射与透射两波包' },
    ],
    derivation: [
      { title: '1. 闵可夫斯基图与同时的相对性', detail: '光锥 ±45° 在一切惯性系保持不动；运动系 ct\' 轴与 x\' 轴对称向光锥收拢夹角 arctan(β)，平行于 x\' 轴的等时线倾斜，故类空间隔事件的先后次序可因参考系反转。', latex: '\\tan\\theta = \\beta = \\frac{v}{c}' },
      { title: '2. 量子隧穿的波动必然性', detail: '经典粒子 E < V₀ 动能为负绝无可能进入势垒；量子力学中势垒内波函数满足 ψ\'\' = κ²ψ（κ = √(2m(V₀-E))/ħ），呈指数衰减穿越有限宽势垒后恢复振荡波传播。', latex: '\\kappa = \\frac{\\sqrt{2m(V_0 - E)}}{\\hbar}' },
      { title: '3. 幺正概率守恒核验', detail: '数值求解 TDSE 过程中，反射概率 R 与透射概率 T 之和始终严格等于 1，印证量子演化是概率守恒的幺正过程。', latex: 'R + T = \\int_{-\\infty}^{\\infty} |\\psi(x,t)|^2\\,dx = 1' },
    ],
    demoSteps: [
      { stage: '时空剪刀变换', action: '打开「闵可夫斯基时空图」预设，拖动 β = v/c 滑块，观察坐标轴剪刀式合拢而 45° 光锥纹丝不动，指出两类空事件先后顺序翻转。', prompt: '因果关联（类时）的两个事件，能通过高速飞船把顺序颠倒过来吗？' },
      { stage: '高斯波包撞势垒', action: '切至「量子隧穿」预设运行，观察能量低于势垒高度的波包撞击势垒后同时分裂出反射波包与透射波包。' },
      { stage: '势垒宽度指数敏感', action: '微调势垒宽度 a 观察透射概率 T 急剧变化，联系扫描隧道显微镜（STM）原子级成像原理。' },
    ],
  },
};
