import type { ModelGuideDetail } from './modelGuideDetails.js';

export const V6_MODEL_GUIDE_DETAILS: Readonly<Record<string, ModelGuideDetail>> = {
  'junior-lever-balance': {
    formulas: [
      { name: '杠杆平衡条件', latex: 'F_1 d_1 = F_2 d_2', condition: '忽略杆重与转轴摩擦的轻质直杆水平平衡条件。' },
      { name: '有效垂直力臂', latex: 'd = r|\\cos\\theta|', condition: 'θ 为施力方向与垂直杆方向夹角，沿杆 θ=90° 时力矩为零。' },
    ],
    variables: [
      { symbol: 'd', name: '垂直力臂', unit: 'm', meaning: '支点到力作用线的垂直距离，决定力对杠杆的转动效果。' },
      { symbol: '\\tau', name: '力矩', unit: 'N·m', meaning: '力与垂直力臂乘积，约定逆时针方向为正值。' },
    ],
    derivation: [
      { title: '计算有效力臂', detail: '将斜向施力按与竖直方向的偏角 θ 分解，有效垂直力臂为 r|cosθ|。', latex: 'd = r|\\cos\\theta|' },
      { title: '判别平衡与倾斜', detail: '将左右两侧力矩代数相加，合转矩为零则水平平衡，非零则向合力矩方向倾斜。', latex: '\\Sigma\\tau = \\tau_1 + \\tau_2' },
      { title: '验证沿杆特例', detail: '当施力方向沿杆指向或背离支点（θ = 90°）时，力臂与转矩同时归零。', latex: '\\cos 90^\\circ = 0 \\Rightarrow \\tau = 0' },
    ],
    demoSteps: [
      { stage: '经典平衡', action: '打开默认预设 2 N×0.30 m 与 3 N×0.20 m，核验净力矩严格为零。' },
      { stage: '沿杆施力', action: '切换沿杆零力矩预设（θ = 90°），观察有效力臂与转矩同时归零。' },
      { stage: '移支点对比', action: '拖动支点破坏两侧力矩平衡，观察杠杆向净力矩对应一侧倾斜。' },
    ],
  },
  'junior-pulley-system': {
    formulas: [
      { name: '滑轮组省力公式', latex: 'F = \\frac{G+G_{\\text{动}}}{n}', condition: '忽略绳重与轮轴摩擦，n 为承担动滑轮与重物的绳股数。' },
      { name: '绳端位移约束', latex: 's = nh,\\quad \\eta = \\frac{Gh}{Fs}', condition: '提升高度 h 与拉绳距离 s 严格满足 n 倍绳长约束关系。' },
    ],
    variables: [
      { symbol: 'n', name: '承重股数', unit: '股', meaning: '共同承担动滑轮与重物总重的有效绳子股数。' },
      { symbol: '\\eta', name: '机械效率', unit: '%', meaning: '有用功 Gh 占拉绳总功 Fs 的百分比指标。' },
    ],
    derivation: [
      { title: '受力平衡关系', detail: '忽略绳重与轴摩擦时，n 股承重绳子共同承担重物与动滑轮的总重量。', latex: 'nF = G + G_{\\text{动}}' },
      { title: '功与机械效率', detail: '按绳长约束 s = nh 计算总功与有用功，推导仅与重量相关的效率表达。', latex: '\\eta = \\frac{G}{G+G_{\\text{动}}}' },
      { title: '定滑轮退化验证', detail: '当承重股数 n = 1 时为单个定滑轮，不计动滑轮自重且拉力位移均不变。', latex: 'F = G,\\quad s = h' },
    ],
    demoSteps: [
      { stage: '理想两股', action: '查看两股承重提升 100 N 重物，核验拉力 50 N、提升 0.2 m 拉绳 0.4 m。' },
      { stage: '计入动滑轮', action: '切换含 20 N 动滑轮预设，核验所需拉力增至 60 N、机械效率降至 83.3%。' },
      { stage: '定滑轮对照', action: '切换单定滑轮（n = 1）预设，确认定滑轮只改方向不省力不费距离。' },
    ],
  },
  'junior-buoyancy-archimedes': {
    formulas: [
      { name: '阿基米德原理', latex: 'F_{\\text{浮}} = \\rho_{\\text{液}} g V_{\\text{排}}', condition: '适用均匀不可压缩静止液体，取标准教学重力加速度 g = 9.8 m/s²。' },
      { name: '测力计示数与漂浮条件', latex: 'F_{\\text{示}} = \\max(0, G - F_{\\text{浮}})', condition: '自由漂浮平衡时浮力等于重力且浸入体积比等于密度比 ρ物/ρ液。' },
    ],
    variables: [
      { symbol: 'V_{\\text{排}}', name: '排开液体体积', unit: 'cm³', meaning: '物体浸入自由液面以下部分所排开的液体体积。' },
      { symbol: 'F_{\\text{示}}', name: '测力计示数', unit: 'N', meaning: '物体重力减去当前所受浮力后的弹簧测力计读数。' },
    ],
    derivation: [
      { title: '计算排液浮力', detail: '将 100 cm³ 换算为 10⁻⁴ m³，代入水的密度与 g = 9.8 得 0.98 N 浮力。', latex: 'F_{\\text{浮}} = 1000 \\times 9.8 \\times 10^{-4} = 0.98\\,\\mathrm{N}' },
      { title: '漂浮平衡条件', detail: '物体密度小于液体密度时自由浮沉至稳态平衡，满足浮力等于自身重力。', latex: 'f_{\\text{sub}} = \\rho_{\\text{物}}/\\rho_{\\text{液}}' },
      { title: '浸没深度无关性', detail: '物体完全浸没后排开液体体积保持恒定，在均匀液体中浮力不随深度增大。', latex: '\\frac{\\partial F_{\\text{浮}}}{\\partial h} = 0' },
    ],
    demoSteps: [
      { stage: '水中排液验证', action: '打开默认预设，确认水中排液 100 cm³ 时浮力读数严格等于 0.98 N。' },
      { stage: '深水恒浮力', action: '切换深水完全浸没预设，确认继续下沉时排液体积与浮力均保持 0.98 N。' },
      { stage: '自由漂浮', action: '切换木块自由漂浮预设，观察稳态浸入比例趋近 60% 且浮力等于重力。' },
    ],
  },
  'junior-liquid-pressure': {
    formulas: [
      { name: '静水表压公式', latex: 'p = \\rho g h', condition: '适用开口静止均匀不可压缩液体，仅计算表压而不含大气压强。' },
      { name: 'U 形管液位差', latex: '\\Delta h = \\frac{p}{\\rho_0 g}', condition: 'U 形管内装纯水（ρ0 = 1000 kg/m³），同深表压与容器形状无关。' },
    ],
    variables: [
      { symbol: 'h', name: '竖直深度', unit: 'm', meaning: '压强探头中心到液体自由液面的竖直距离。' },
      { symbol: 'p', name: '液体表压', unit: 'Pa', meaning: '单位面积所受液体压强，自由液面处严格为 0 Pa。' },
    ],
    derivation: [
      { title: '静水柱受力平衡', detail: '单位截面积上高为 h 的液柱重量 ρgh 由下方液体压强均匀承托。', latex: 'p = \\rho g h' },
      { title: '连通器等高原理', detail: '同种静止液体在开口连通器底部同一水平面压强相等，故各支管液面等高。', latex: '\\rho g h_1 = \\rho g h_2 \\Rightarrow h_1 = h_2' },
      { title: '自由液面零表压', detail: '开口容器自由液面处深度 h = 0，因此不包含大气压的相对表压严格为零。', latex: 'p(h=0) = 0\\,\\mathrm{Pa}' },
    ],
    demoSteps: [
      { stage: '深度标定', action: '打开默认纯水 0.20 m 预设，读取表压 1960 Pa 与 U 形管高度差 20 cm。' },
      { stage: '异形容器比较', action: '切换上宽下窄容器预设，确认探头同深度时表压与液位差严格不变。' },
      { stage: '连通器等高', action: '切换连通器预设，观察静止同种液体在多根支管中自由液面等高。' },
    ],
  },
  'junior-plane-mirror': {
    formulas: [
      { name: '平面镜对称律', latex: 'd_{\\text{像}} = d_{\\text{物}},\\quad |\\mathbf{P}\\mathbf{P}\'| = 2d_{\\text{物}}', condition: '理想薄平面镜成像，虚像位于反射光线反向延长线交点处。' },
      { name: '光的反射定律', latex: '\\theta_r = \\theta_i', condition: '反射光线须落在有限镜面范围内才能被对应位置的观察眼看到。' },
    ],
    variables: [
      { symbol: 'd_{\\text{物}}', name: '物距', unit: 'm', meaning: '物体位置到平面镜所在无限平面的垂直距离。' },
      { symbol: 'd_{\\text{像}}', name: '像距', unit: 'm', meaning: '虚像位置到平面镜所在无限平面的垂直距离。' },
    ],
    derivation: [
      { title: '镜像反射坐标', detail: '依据镜面单位法向向量计算物点在镜面背后的严格对称虚像坐标。', latex: "\\mathbf{P}' = \\mathbf{P} - 2(\\mathbf{P}\\cdot\\hat{n})\\hat{n}" },
      { title: '有限镜面视野判定', detail: '求观察眼与虚像连线同镜面的交点，判断交点是否落在有限镜面半长之内。', latex: '|\\mathbf{R}\\cdot\\hat{t}| \\le L_m' },
      { title: '旋转镜面对称性', detail: '任意旋转平面镜倾角 α 后，物像连线仍严格垂直于镜面且物距等于像距。', latex: "(\\mathbf{P}'-\\mathbf{P})\\cdot\\hat{t} = 0" },
    ],
    demoSteps: [
      { stage: '竖直对称', action: '打开默认物距 0.30 m 预设，验证像距 0.30 m、物像相距 0.60 m 且含反向延长线。' },
      { stage: '旋转镜面', action: '切换斜置 30° 镜面预设，观察物像连线始终与镜面垂直且保持等距对称。' },
      { stage: '视野判定', action: '切换有限镜面视野外预设，区分虚像几何存在与有限镜面反射可见性。' },
    ],
  },
  'junior-series-parallel': {
    formulas: [
      { name: '串联电流与电压', latex: 'I = I_1 = I_2 = \\frac{E}{R_1+R_2},\\; U_1+U_2=E', condition: '理想直流电源（r=0）与纯电阻负载闭合回路。' },
      { name: '并联电流与电压', latex: 'I = I_1 + I_2,\\; I_k = \\frac{E}{R_k},\\; U_1=U_2=E', condition: '开路时电流全为 0；短路故障时无有限电流解。' },
    ],
    variables: [
      { symbol: 'R_{\\text{eq}}', name: '等效电阻', unit: 'Ω', meaning: '串联为 R₁+R₂，并联为 R₁R₂/(R₁+R₂)。' },
      { symbol: 'I', name: '干路电流', unit: 'A', meaning: '流过电流表与电源的总电流。' },
    ],
    derivation: [
      { title: '串联等流分压', detail: '单一闭合回路中电荷守恒保证各处电流相等，两电阻分压之和等于 E。', latex: 'U_1 = IR_1,\\; U_2 = IR_2' },
      { title: '并联等压分流', detail: '两支路并接在电源两端电压相等，总电流满足节点 KCL 求和。', latex: 'I = \\frac{E}{R_1} + \\frac{E}{R_2}' },
      { title: '开路与短路边界', detail: '开关断开电流归零；理想电源直连短路显式告警保护。', latex: 'R_{\\text{eq}} = 0 \\Rightarrow \\text{Short Circuit}' },
    ],
    demoSteps: [
      { stage: '串联 0.5 A', action: '理想 6 V 串联两只 6 Ω，确认总电流 0.50 A、分压各 3.00 V。' },
      { stage: '并联 2.0 A', action: '切换到并联预设，确认干路 2.00 A、两支路各 1.00 A。' },
      { stage: '边界检查', action: '分别切换开关断开与短路故障，检查零电流与显式短路提示。' },
    ],
  },
  'junior-ohms-law': {
    formulas: [
      { name: '欧姆定律（定值电阻）', latex: 'I = \\frac{U}{R}', condition: '恒定电阻 R > 0；R = 0 触发短路保护。' },
      { name: 'I–U 图像斜率', latex: 'k = \\frac{\\Delta I}{\\Delta U} = \\frac{1}{R}', condition: '横轴 U (V)、纵轴 I (A)，不同阻值独立分组拟合。' },
    ],
    variables: [
      { symbol: 'U', name: '负载电压', unit: 'V', meaning: '定值电阻两端电压（图像横轴）。' },
      { symbol: 'k', name: '拟合斜率', unit: 'A/V', meaning: '过原点最小二乘斜率，理论等于 1/R。' },
    ],
    derivation: [
      { title: '正比关系', detail: '固定 R 时电流与电压成正比，3 V / 10 Ω = 0.30 A。', latex: 'I = \\frac{1}{R} U' },
      { title: '斜率意义', detail: '以 U 为横轴、I 为纵轴时斜率严格等于电导 1/R。', latex: 'k = \\frac{\\sum U_i I_i}{\\sum U_i^2}' },
      { title: '分组防混拟合', detail: '更换电阻阻值时自动归档旧组并清空当前拟合，严禁混点。', latex: 'R_{\\text{new}} \\ne R_{\\text{old}} \\Rightarrow \\text{New Group}' },
    ],
    demoSteps: [
      { stage: '10 Ω 基准', action: '核验横轴 U、纵轴 I，3 V 对应 0.30 A，拟合斜率 0.100 A/V。' },
      { stage: '逐点采集', action: '改变电压 U 并点击“采集 (U, I) 点”验证拟合直线重合。' },
      { stage: '换阻分组', action: '切换 20 Ω 对比预设，确认旧组虚线保留且活动斜率更新为 0.050 A/V。' },
    ],
  },
  'comp-spring-dangle-stick': {
    formulas: [
      { name: '平面刚体动力学', latex: 'm\\ddot{\\mathbf{r}}=\\mathbf{F}-mg\\hat{y},\\quad I\\ddot{\\theta}=(\\mathbf{a}-\\mathbf{r})\\times\\mathbf{F}', condition: '可拉可压理想线性弹簧连接刚杆一端，均匀杆 I = mL²/12。' },
      { name: '总机械能分账', latex: 'E = \\frac{1}{2}mv^2 + \\frac{1}{2}I\\omega^2 + mgy + \\frac{1}{2}k(\\Delta\\ell)^2', condition: '无耗散保守演化下四项能量总和守恒且刚杆长度严格恒定为 L。' },
    ],
    variables: [
      { symbol: 'I', name: '绕质心转动惯量', unit: 'kg·m²', meaning: '均匀细杆为 mL²/12，可乘惯量系数对比两端集中质量分布。' },
      { symbol: '\\tau', name: '弹簧合力矩', unit: 'N·m', meaning: '弹簧力相对刚杆质心产生的二维叉积力矩。' },
    ],
    derivation: [
      { title: '端点刚体运动学', detail: '由质心坐标与转角 θ 严格确定弹簧连接点 a 的位置与力臂矢量。', latex: '\\mathbf{a}=\\mathbf{r}+\\frac{L}{2}(\\cos\\theta,\\sin\\theta)' },
      { title: '总机械能守恒审计', detail: '每步同步计算平动动能、转动动能、重力势能与弹簧弹性势能总和。', latex: 'E=K_{\\text{平}}+K_{\\text{转}}+U_g+U_s' },
      { title: '奇异保护边界', detail: '当弹簧长度 |b − a| 趋近零时力方向不可定义，引擎显式标记并停驻。', latex: '|\\mathbf{b}-\\mathbf{a}| < 10^{-9}\\,\\mathrm{m}' },
    ],
    demoSteps: [
      { stage: '静平衡伸长', action: '切换竖直静平衡预设，核验弹簧伸长量严格等于 mg/k 且合力矩为零。' },
      { stage: '偏心耦合摆', action: '运行偏心耦合摆动预设，实时观察力矩、杆长恒定性、能量分账与相轨迹。' },
      { stage: '惯量对照', action: '切换两端集中惯量预设，对比不同转动惯量下的角速度与摆频变化。' },
    ],
  },
  'comp-three-body-gravity': {
    formulas: [
      { name: '相互引力三体方程', latex: 'm_i\\ddot{\\mathbf{r}}_i=\\sum_{j\\ne i}Gm_im_j\\frac{\\mathbf{r}_j-\\mathbf{r}_i}{|\\mathbf{r}_j-\\mathbf{r}_i|^3}', condition: '无量纲天文单位 (G = 1)，任意两体均互施等大反向万有引力。' },
      { name: '系统守恒量', latex: '\\mathbf{P}=\\sum m_i\\mathbf{v}_i,\\quad L_z=\\sum m_i(x_iv_{yi}-y_iv_{xi})', condition: '孤立三体系统质心做匀速运动，总动量与总角动量保持守恒。' },
    ],
    variables: [
      { symbol: 'R_{\\text{cm}}', name: '系统质心', unit: '无量纲', meaning: '三个天体按质量加权的位置中心，用于检验孤立系惯性。' },
      { symbol: 'd_{\\min}', name: '最小体间距', unit: '无量纲', meaning: '用于自适应加密辛积分子步并判定碰撞停驻半径阈值。' },
    ],
    derivation: [
      { title: '牛顿第三定律成对累加', detail: '按无序对 (i, j) 同步累加等大反向万有引力，保证总动量严格守恒。', latex: '\\mathbf{F}_{ij}=-\\mathbf{F}_{ji}' },
      { title: '近遇自适应加密积分', detail: '随最小间距 d_min 动态细分 Velocity-Verlet 子步以保证近遇精度。', latex: '\\Delta h = \\Delta t / N_{\\text{sub}}(d_{\\min})' },
      { title: '退化二体极限检验', detail: '当第三体质量 m₃ 归零时不再对主双体产生反作用，严格还原开普勒轨道。', latex: 'm_3 \\to 0 \\Rightarrow \\mathbf{a}_{1,2} = \\mathbf{a}_{1,2}^{(2)}' },
    ],
    demoSteps: [
      { stage: '三体互扰', action: '运行主双体扰动预设并与 m₃ = 0 极限对比，确认主双体轨道真实发生偏移。' },
      { stage: '8 字形解', action: '切换 8 字形周期三体预设，检查动量、角动量与总机械能守恒误差。' },
      { stage: '近遇保护', action: '切换近遇强引力预设，验证触发碰撞停驻半径时状态有限无发散。' },
    ],
  },
};
