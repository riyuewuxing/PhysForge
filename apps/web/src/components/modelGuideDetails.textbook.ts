import type { ModelGuideDetail } from './modelGuideDetails.js';

/**
 * 44–81 号人教版 6 册同步新课（32 台）与高考专题补缺（6 台）模型详细教学指引。
 */
export const TEXTBOOK_MODEL_GUIDE_DETAILS: Readonly<Record<string, ModelGuideDetail>> = {
  // === Batch 1：必修一 + 必修二（14 台） ===
  'tb-b1-apparent-weight': {
    formulas: [
      { name: '视重与加速度关系', latex: 'N - mg = ma \\implies N = m(g + a)', condition: '规定竖直向上为正；a > 0 超重（N > mg），a < 0 失重（N < mg）' },
      { name: '完全失重临界态', latex: 'a = -g \\implies N = 0', condition: '自由落体、竖直上抛及在轨绕行航天器均处于完全失重，重力仍为 mg 未消失' },
    ],
    variables: [
      { symbol: 'N', name: '台秤支持力（视重）', unit: 'N', meaning: '台秤示数反映支持力/压力大小而非物体真实重力' },
      { symbol: 'a', name: '电梯竖直加速度', unit: 'm/s²', meaning: '唯一决定超重还是失重的物理量，与电梯运行速度方向无关' },
      { symbol: 'mg', name: '真实重力', unit: 'N', meaning: '地球引力所致，无论超重、失重还是完全失重均保持不变' },
    ],
    derivation: [
      { title: '1. 由牛顿第二定律推导视重', detail: '以人为研究对象，受向下重力 mg 和向上支持力 N；列向上正方向方程 N - mg = ma，立刻得 N = m(g + a)。', latex: 'N = m(g + a)' },
      { title: '2. 超重失重四象限归类', detail: '加速上升与减速下降的加速度均向上（超重）；减速上升与加速下降的加速度均向下（失重）；速度方向完全不决定超失重。', latex: 'a\\uparrow \\Rightarrow \\text{超重}; \\quad a\\downarrow \\Rightarrow \\text{失重}' },
      { title: '3. 侧孔水瓶停喷原理', detail: '自由下落时水与瓶子共同以加速度 g 下落，水层间静压强 ρ(g+a)h 降为零，故侧孔水柱瞬间停止喷射。', latex: 'p_{\\text{水}} = \\rho(g + a)h \\xrightarrow{a=-g} 0' },
    ],
    demoSteps: [
      { stage: '打破速度误区', action: '运行「三阶段上升」预设，指出起步加速上升超重、匀速正常、快到顶减速上升反而变成失重。', prompt: '电梯明明还在往上走，为什么台秤示数突然比真实体重轻了？' },
      { stage: '手动拉动 a 验证', action: '直接上下拖动画布加速度手柄 a，同步观察指针台秤刻度、支持力箭头长度与下方 N-t 曲线跳变。' },
      { stage: '完全失重断缆', action: '切至「断缆自由落体」预设运行，聚焦台秤归零瞬间与侧孔水瓶水柱截断停喷的教材经典现象。' },
    ],
  },
  'tb-b1-kinematics-graphs': {
    formulas: [
      { name: '匀变速运动三大核心式', latex: 'v = v_0 + at, \\quad x = v_0 t + \\frac{1}{2}at^2, \\quad v^2 - v_0^2 = 2ax', condition: '仅适用于加速度 a 恒定的直线运动；刹车问题须先核查停车时间 t_停' },
      { name: '纸带逐差法与瞬时速度', latex: '\\Delta x = x_{n+1} - x_n = aT^2, \\quad v_n = \\frac{x_n + x_{n+1}}{2T}', condition: '纸带相邻等时间隔位移差恒为 aT²；中间时刻瞬时速度等于该段平均速度' },
    ],
    variables: [
      { symbol: 'v_0, a', name: '初速度与加速度', unit: 'm/s, m/s²', meaning: '同向加速、反向减速，决定纸带点距变疏还是变密' },
      { symbol: 'T', name: '打点时间间隔', unit: 's', meaning: '相邻纸带点间耗时，决定 Δx = aT² 换算系数' },
      { symbol: 'x, s', name: '位移与路程', unit: 'm', meaning: '单向直线时相等；反向折返时位移为有向面积代数和、路程为面积绝对值和' },
    ],
    derivation: [
      { title: '1. v-t 图像的斜率与面积', detail: '直线斜率 k = Δv/Δt = a 代表加速度；图线与时间轴围成的梯形/三角形面积等于位移，时间轴下方为负位移。', latex: 'x = \\int_0^t v(\\tau)\\,d\\tau = \\frac{v_0 + v}{2}t' },
      { title: '2. 纸带相邻点距等差证明', detail: '第 n 段位移 x_n = v₀T + (n - ½)aT²，相邻两段相减得 x_{n+1} - x_n = aT²，点距均匀拉开即匀加速、等距即匀速。', latex: 'x_{n+1} - x_n = aT^2' },
      { title: '3. 刹车锁止 vs 自由折返', detail: '汽车受摩擦力刹车减到零后保持静止（位移锁定），而斜面上滑球减到零后会在重力分力下沿负方向反向加速折返。', latex: 't_{\\text{停}} = \\frac{v_0}{|a|}' },
    ],
    demoSteps: [
      { stage: '纸带与图像联动', action: '运行匀加速预设，对照固定打点计时器拉出的纸带点距越来越稀与右侧 v-t 斜率恒正。', prompt: '如果纸带上相邻点间距先变大后不变，说明小车经历了什么运动？' },
      { stage: '刹车陷阱对比', action: '依次对比「刹车锁止」与「反向折返」预设，观察刹车后速度贴零不变而折返预设穿过时间轴产生负面积。' },
      { stage: '拖拽调参实时验证', action: '拖动初速度 v₀ 与加速度 a 手柄，即时观察 v-t 阴影面积与总位移/总路程读数分化。' },
    ],
  },
  'tb-b1-free-fall': {
    formulas: [
      { name: '自由落体运动规律', latex: 'v = gt, \\quad h = \\frac{1}{2}gt^2, \\quad v^2 = 2gh', condition: '仅受重力、初速度为零，加速度 g 与物体质量无关' },
      { name: '竖直上抛对称规律', latex: 't_{\\text{上}} = t_{\\text{下}} = \\frac{v_0}{g}, \\quad H_{\\max} = \\frac{v_0^2}{2g}', condition: '上升与下落经过同一高度时速率相等、方向相反，全过程可视为 a = -g 匀变速' },
    ],
    variables: [
      { symbol: 'g', name: '重力加速度', unit: 'm/s²', meaning: '地球约 9.8 m/s²、月球约 1.63 m/s²，决定下落快慢' },
      { symbol: 'H', name: '释放高度 / 最大上升高度', unit: 'm', meaning: '决定自由落体总落地时间 t = √(2H/g)' },
      { symbol: 'v_t', name: '空气阻力收尾速度', unit: 'm/s', meaning: '充空气时羽毛阻力迅速平衡重力而达匀速，导致远慢于铁球' },
    ],
    derivation: [
      { title: '1. 为何重物与轻物在真空同步落地？', detail: '物体所受重力 G = mg 与质量成正比，惯性质量也为 m，由牛顿第二定律 a = mg/m = g，质量严格约去。', latex: 'a = \\frac{mg}{m} = g' },
      { title: '2. 频闪位移比例 1:3:5:7', detail: '第 1T、2T、3T 内位移分别正比于 1²、2²、3²，故各连续相等时间间隔内位移之比为 1 : 3 : 5 : (2n-1)。', latex: 'h_1 : h_2 : h_3 = 1 : 3 : 5' },
      { title: '3. 空气阻力造成日常错觉', detail: '羽毛迎风面积大、质量极小，空气阻力很快与重力平衡使加速度归零，并非重力规律本身依赖质量。', latex: 'a = g - \\frac{f_{\\text{空}}}{m}' },
    ],
    demoSteps: [
      { stage: '牛顿管真假对照', action: '先运行「充空气」预设看羽毛飘落落后，再一键切至「抽真空」预设见证铁球与羽毛严格并排触底。', prompt: '日常中石头比树叶落得快，是因为石头重力大还是空气阻力影响不同？' },
      { stage: '频闪 1:3:5 核对', action: '开启频闪打点图层，在画布中直接数出各相邻相等时间段的竖直间距比例。' },
      { stage: '月球与竖直上抛', action: '切换「月球重力」与「竖直上抛」预设，感受低重力慢镜头并验证上升下落严格时间对称。' },
    ],
  },
  'tb-b1-hooke-spring': {
    formulas: [
      { name: '胡克定律', latex: 'F = k\\Delta x = k|l - l_0|', condition: '在弹性限度内，弹力与形变量 Δx（非总长度 l）成正比，F-Δx 图线斜率即 k' },
      { name: '弹簧串联与并联等效刚度', latex: '\\frac{1}{k_{\\text{串}}} = \\frac{1}{k_1} + \\frac{1}{k_2}, \\quad k_{\\text{并}} = k_1 + k_2', condition: '两相同弹簧串联变软（k/2，伸长加倍），并联变硬（2k，伸长减半）' },
    ],
    variables: [
      { symbol: 'k', name: '劲度系数', unit: 'N/m', meaning: '由弹簧材料、粗细与匝数决定，表征弹簧软硬程度' },
      { symbol: '\\Delta x', name: '弹簧形变量', unit: 'm / cm', meaning: '实际长度与原长 l₀ 之差，平衡时 Δx = mg/k' },
      { symbol: 'l_0', name: '弹簧原长', unit: 'm / cm', meaning: '未受拉力时的自然长度，对应 F-l 图像的横轴截距' },
    ],
    derivation: [
      { title: '1. 区分 F-Δx 与 F-l 图像', detail: 'F-Δx 图像是过原点的直线；F-l 图像不过原点，横截距即原长 l₀，但两条直线的斜率都严格等于劲度系数 k。', latex: 'k = \\frac{\\Delta F}{\\Delta l} = \\frac{\\Delta F}{\\Delta x}' },
      { title: '2. 串联减半与并联加倍推导', detail: '串联时两弹簧受力均为 F，总伸长 Δx = F/k₁ + F/k₂ → 1/k_串 = 1/k₁ + 1/k₂；并联时伸长量相同、总力 F = (k₁+k₂)Δx。', latex: 'k_{\\text{串}} = \\frac{k_1 k_2}{k_1 + k_2}, \\quad k_{\\text{并}} = k_1 + k_2' },
      { title: '3. 无阻尼平衡位置与简谐振动', detail: '关闭阻尼从原长释放钩码，钩码会在平衡伸长量 x₀ = mg/k 上下对称振动，最低点伸长量恰为 2x₀。', latex: 'x_{\\max} = 2x_0 = \\frac{2mg}{k}' },
    ],
    demoSteps: [
      { stage: '钩码逐级加载', action: '在「单弹簧」预设下上下拖动钩码手柄改变悬挂个数，观察右侧 F-Δx 采样点沿斜率为 k 的过原点直线延展。', prompt: '弹簧拉到总长 2 倍时，弹力一定是原来的 2 倍吗？' },
      { stage: '串并联刚度对照', action: '保持钩码总重不变，依次切换「双弹簧串联」与「双弹簧并联」预设，直观对比伸长量 2 倍与 1/2 倍关系。' },
      { stage: '去阻尼过渡简谐', action: '关闭阻尼观察钩码围绕平衡位置持续振荡，预告后续简谐运动与机械能守恒。' },
    ],
  },
  'tb-b1-friction-transition': {
    formulas: [
      { name: '静摩擦力自适应平衡', latex: 'f_s = F_{\\text{拉}} \\quad (0 \\le F_{\\text{拉}} \\le f_{\\max})', condition: '静摩擦力被动随外力大小同步变化，上限为最大静摩擦力 f_max = μ_s N' },
      { name: '滑动摩擦力决定式', latex: 'f_k = \\mu_k N', condition: '滑动后仅与动摩擦因数 μ_k 和正压力 N 有关，与外拉力大小、接触面积及速度均无关' },
      { name: '静滑突变特征', latex: 'f_{\\max} = \\mu_s N > f_k = \\mu_k N', condition: '通常 μ_s 略大于 μ_k，突破最大静摩擦瞬间摩擦力突降且木块立刻获得加速度' },
    ],
    variables: [
      { symbol: 'F_{\\text{拉}}', name: '弹簧测力计拉力', unit: 'N', meaning: '主控外力，驱动系统经历静止平衡与加速滑动两阶段' },
      { symbol: 'f_{\\max}, f_k', name: '最大静摩擦与滑动摩擦', unit: 'N', meaning: '右侧特征曲线的尖峰高度与水平平台高度' },
      { symbol: '\\mu_s, \\mu_k', name: '静/动摩擦因数', unit: '无量纲', meaning: '仅由两接触面材料与粗糙程度决定，与接触面积无关' },
    ],
    derivation: [
      { title: '1. 特征曲线 45° 斜线与水平平台', detail: '拉力未达 f_max 时木块静止，合力为零故 f = F_拉（斜率 1 的 45° 直线）；超过 f_max 后开始滑动，摩擦力突跌并恒定在水平线 f_k = μ_k mg。', latex: 'f(F_{\\text{拉}}) = \\begin{cases} F_{\\text{拉}} & F_{\\text{拉}} \\le f_{\\max} \\\\ \\mu_k mg & F_{\\text{拉}} > f_{\\max} \\end{cases}' },
      { title: '2. 教材改进装置（定测力计抽木板）优势', detail: '拉木块时很难保持绝对匀速导致测力计示数抖动；改用定测力计拉住木块、下方任意变速抽出木板，木块始终静止平衡，示数永远稳定等于 f_k！', latex: 'F_{\\text{测}} \\equiv f_k \\quad (\\text{木板无需匀速抽出})' },
      { title: '3. 突破临界后的长程匀加速', detail: '装置 1 中拉力超过 f_max 后净合力 F_拉 - f_k > 0，木块沿无限桌面持续匀加速，镜头在死区起跑后平滑跟拍。', latex: 'a = \\frac{F_{\\text{拉}} - \\mu_k mg}{m}' },
    ],
    demoSteps: [
      { stage: '静滑突变全过程', action: '运行「装置 1 · 自动增力」预设，紧盯右侧 f-F_拉 曲线沿 45° 上升到 f_max 尖峰后骤降至水平线 f_k，同时木块起跑。', prompt: '继续加大拉力，木块加速变快了，滑动摩擦力为什么却保持水平不变？' },
      { stage: '教材改进装置对照', action: '切至「装置 2 · 定测力计抽木板」预设，变速抽出下方木板，观察上方木块静止不动、测力计读数稳如磐石。' },
      { stage: '影响因素验证', action: '增大木块质量 m 或动摩擦因数 μ_k，观察尖峰与平台等比例抬升。' },
    ],
  },
  'tb-b1-force-composition': {
    formulas: [
      { name: '二力合成平行四边形余弦式', latex: 'F_{\\text{合}} = \\sqrt{F_1^2 + F_2^2 + 2F_1F_2\\cos\\theta}', condition: '合力范围 |F₁ - F₂| ≤ F_合 ≤ F₁ + F₂；夹角 θ 越大合力越小' },
      { name: '等大分力特例', latex: 'F_1 = F_2 = F \\implies F_{\\text{合}} = 2F\\cos\\frac{\\theta}{2}', condition: '夹角 θ = 120° 时合力大小恰好等于分力大小 F_合 = F' },
      { name: '斜面重力正交分解', latex: 'G_1 = mg\\sin\\alpha \\;(\\text{沿斜面}), \\quad G_2 = mg\\cos\\alpha \\;(\\text{垂斜面})', condition: '切记 G₁、G₂ 是重力的两个效果分力，受力分析时绝不能与重力重复画' },
    ],
    variables: [
      { symbol: 'F_1, F_2', name: '两个分力矢量', unit: 'N', meaning: '平行四边形的两条邻边，合力为过共点的对角线' },
      { symbol: '\\theta', name: '两分力夹角', unit: '°', meaning: '0° 时同向相加最大，90° 勾股定理，180° 反向相减最小' },
      { symbol: '\\alpha', name: '斜面倾角', unit: '°', meaning: '倾角增大时下滑分力 G₁ 增大、压紧分力 G₂ 减小' },
    ],
    derivation: [
      { title: '1. 合力不一定大于分力', detail: '当 θ > 120°（等大分力）时，对角线短于邻边，即合力严格小于任一分力，彻底区别于标量加法。', latex: '|F_1 - F_2| \\le F_{\\text{合}} \\le F_1 + F_2' },
      { title: '2. 几何相似证斜面正交角', detail: '重力竖直向下、垂直斜面法线与竖直方向夹角等于斜面倾角 α，故邻边为 G cosα（压紧斜面）、对边为 G sinα（趋势下滑）。', latex: 'G_1^2 + G_2^2 = (mg)^2' },
      { title: '3. 受力分析防重复铁律', detail: '画物体受力图时只画重力、支持力与摩擦力；分解重力只是计算工具，不可把“下滑力”当作独立施力物体。', latex: 'N = G_2 = mg\\cos\\alpha' },
    ],
    demoSteps: [
      { stage: '拉动夹角破迷思', action: '在「平行四边形合成」模式下保持 F₁ = F₂，拖动 F₂ 箭头从 0° 缓慢张开到 120° 再到 180°。', prompt: '两个 10 N 的力合成，结果能不能恰好等于 10 N？甚至小于 10 N？' },
      { stage: '斜面倾角联动', action: '切至「斜面重力分解」模式，拖动倾角手柄 α 从小到大，对照 G₁ 变长、G₂ 变短的互补变化。' },
      { stage: '90° 与 120° 记忆锚点', action: '分别停在 θ = 90°（√2 F）与 θ = 120°（F）两个高频解题特例角度读取精确数值。' },
    ],
  },
  'tb-b1-galileo-incline': {
    formulas: [
      { name: '伽利略理想斜面能量守恒', latex: 'h_{\\text{末}} = h_0 \\;(\\mu = 0), \\quad \\beta = 0^\\circ \\implies v = \\sqrt{2gh_0} = \\text{常数}', condition: '无摩擦时右斜面放平，小球为追寻原高度 h₀ 将永远匀速直线运动下去' },
      { name: '牛顿第三定律', latex: '\\vec{F}_{AB} = -\\vec{F}_{BA}', condition: '作用力与反作用力永远等大、反向、共线、同生同灭、同性质，与两物体质量及运动状态无关' },
    ],
    variables: [
      { symbol: '\\beta', name: '右侧斜面倾角', unit: '°', meaning: '倾角越小，小球达到原高度 h₀ 所需爬行距离越长；β = 0° 时无限延伸' },
      { symbol: 'h_0', name: '左斜面释放高度', unit: 'm', meaning: '决定小球到达谷底的速率 √(2gh₀) 与无摩擦上升极限高度' },
      { symbol: 'F_{AB}, F_{BA}', name: '双车对拉力传感器读数', unit: 'N', meaning: '牛三对照模式中实时展示两条完全镜像对称的力-时间曲线' },
    ],
    derivation: [
      { title: '1. 理想实验逻辑外推链', detail: '实验事实（有摩擦略低于 h₀）→ 减小摩擦（更接近 h₀）→ 合理外推（光滑必等高）→ 极限推论（右坡放平则永不停歇），推翻亚里士多德「力是维持运动的原因」。', latex: '\\text{力是改变物体运动状态的原因（产生加速度）}' },
      { title: '2. 相互作用力与平衡力辨析', detail: '作用力与反作用力作用在两个不同物体上、不可抵消、必为同种性质力；一对平衡力作用在同一物体上、合力为零、性质可不同。', latex: '|F_{AB}(t)| \\equiv |F_{BA}(t)| \\quad (\\text{即使 } m_A \\neq m_B)' },
      { title: '3. 鸡蛋碰石头与拔河胜负真相', detail: '两车质量悬殊对拉时传感器曲线依然完全重合；大车动得慢只是因为质量大（惯性大）导致 a = F/m 更小，并非受力更小。', latex: '\\frac{a_A}{a_B} = \\frac{m_B}{m_A}' },
    ],
    demoSteps: [
      { stage: '伽利略逐步放缓右坡', action: '依次减小右侧斜面倾角 β 至 15°、5°，观察无摩擦小球总能顽强爬回虚线高度 h₀，最后切至 β = 0° 见证无限水平匀速。', prompt: '没有动力推动，小球在水平光滑面上为什么不会自己停下来？' },
      { stage: '有摩擦对照', action: '切换有摩擦衰减预设，说明现实中滚动停下是因为阻力做负功，而非“需要力来维持运动”。' },
      { stage: '牛三不等质量对拉', action: '切至「牛顿第三定律双车对拉」预设，把两车质量比拉大到悬殊值，观察两侧力传感器波形依然严格镜像重合。' },
    ],
  },
  'tb-b2-motion-composition': {
    formulas: [
      { name: '蜡块二维运动合成', latex: 'x = v_{0x}t + \\frac{1}{2}a_x t^2, \\quad y = v_y t', condition: '两分运动独立且等时；合加速度与合初速度不共线时轨迹为抛物线' },
      { name: '小船渡河最短时间', latex: 't_{\\min} = \\frac{d}{v_{\\text{船}}} \\quad (\\text{船头垂直河岸})', condition: '垂直河岸分速度最大，渡河时间与水流速度 v_水 完全无关' },
      { name: '小船渡河最短位移', latex: 'v_{\\text{船}} > v_{\\text{水}}:\\; \\cos\\theta = \\frac{v_{\\text{水}}}{v_{\\text{船}}}\\;(s_{\\min} = d); \\qquad v_{\\text{船}} < v_{\\text{水}}:\\; s_{\\min} = \\frac{v_{\\text{水}}}{v_{\\text{船}}}d', condition: '船速大于水速可偏上游直达对岸；船速小于水速时船头垂直合速度得最短斜程' },
    ],
    variables: [
      { symbol: 'v_{\\text{船}}, v_{\\text{水}}', name: '船静水速与水流速', unit: 'm/s', meaning: '矢量叠加决定合速度大小与实际航迹偏角' },
      { symbol: '\\theta', name: '船头朝向角', unit: '°', meaning: '控制垂直过河分量 v_船 sinθ 与抵消水流分量 v_船 cosθ' },
      { symbol: 'd', name: '河道宽度', unit: 'm', meaning: '决定渡河时间 t = d/(v_船 sinθ)' },
    ],
    derivation: [
      { title: '1. 曲线运动动力学判据', detail: '当蜡块竖直匀速而玻璃管水平匀加速时，合外力水平向右与斜向初速度成夹角，轨迹必向合力一侧（右侧）弯曲成抛物线。', latex: 'x = \\frac{a_x}{2v_y^2}y^2' },
      { title: '2. 最短时间与水速无关', detail: '河宽 d 方向的运动仅取决于垂直分速度 v_⊥ = v_船 sinθ；当 θ = 90°（船头正对岸）时 v_⊥ 最大、耗时最短，水速再大也只增大下游漂移而不改时间。', latex: 't = \\frac{d}{v_{\\text{船}}\\sin\\theta} \\ge \\frac{d}{v_{\\text{船}}}' },
      { title: '3. 船慢于水时的矢量圆法', detail: '以水流矢量末端为圆心、v_船 为半径作圆，从起点向圆作切线即得合速度最大偏角，此时船头恰好垂直合速度方向。', latex: '\\sin\\alpha_{\\max} = \\frac{v_{\\text{船}}}{v_{\\text{水}}}' },
    ],
    demoSteps: [
      { stage: '红蜡块变弯实验', action: '在「红蜡块」模式下对比 a_x = 0（倾斜直线）与 a_x > 0（向右弯曲抛物线），验证轨迹恒向合外力一侧弯曲。', prompt: '两个匀速直线运动的合运动一定是直线吗？一匀一加呢？' },
      { stage: '最短时间 vs 最短位移', action: '切至「小船渡河」模式，先保持船头垂直河岸演示最短时间，再拖动船头向上游偏转抵消水速实现垂直过河。' },
      { stage: '水急船慢挑战', action: '调大水流速度使 v_水 > v_船，拖动船头角度寻找下游漂移最小的最佳航向。' },
    ],
  },
  'tb-b2-projectile-basic': {
    formulas: [
      { name: '平抛水平与竖直分解', latex: 'x = v_0 t, \\quad y = \\frac{1}{2}gt^2 \\implies y = \\frac{g}{2v_0^2}x^2', condition: '水平匀速直线运动 + 竖直自由落体运动，落地时间 t = √(2h/g) 仅由高度决定' },
      { name: '合速度与偏角关系', latex: 'v = \\sqrt{v_0^2 + (gt)^2}, \\quad \\tan\\alpha = 2\\tan\\theta', condition: '水平射程 x = v₀√(2h/g)；任意相等时间 Δt 内速度增量 Δv = gΔt 竖直向下恒定' },
    ],
    variables: [
      { symbol: 'v_0', name: '水平抛出初速度', unit: 'm/s', meaning: '不改变落地时间，仅成正比决定水平射程' },
      { symbol: 'h', name: '抛出高度', unit: 'm', meaning: '唯一决定落地总时间 t = √(2h/g) 与竖直落地分速 √(2gh)' },
      { symbol: '\\Delta t', name: '频闪拍照间隔', unit: 's', meaning: '控制频闪点间距，便于核对水平等距与竖直 1:3:5 规律' },
    ],
    derivation: [
      { title: '1. 三球同步验证运动独立性', detail: 'A 球平抛、B 球自由落体、C 球水平匀速同时出发：任意时刻 A 与 B 严丝合缝等高（竖直同规律），A 与 C 严丝合缝同竖直线（水平同规律）。', latex: 'y_A(t) \\equiv y_B(t), \\quad x_A(t) \\equiv x_C(t)' },
      { title: '2. 频闪照片反推初速度', detail: '取连续三张频闪点：由竖直逐差 Δy = gT² 求时间间隔 T，再由水平等距 x = v₀T 即可精确算出平抛初速度。', latex: 'T = \\sqrt{\\frac{\\Delta y}{g}}, \\quad v_0 = \\frac{\\Delta x}{T}' },
      { title: '3. 匀变速曲线本质', detail: '平抛全程加速度恒为重力加速度 g（大小方向不变），故每经过相等时间 Δt，速度矢量末端均向下垂直增长 Δv = gΔt。', latex: '\\Delta\\vec{v} = \\vec{g}\\Delta t' },
    ],
    demoSteps: [
      { stage: '三球对齐实证', action: '运行默认三球同步预设，开启水平与竖直对齐虚线，见证 A、B、C 三球最终在落地点严格交汇。', prompt: '把水平初速度 v₀ 加大一倍，A 球会比 B 球晚落地吗？' },
      { stage: '调参证射程规律', action: '直接拖动初速度 v₀ 手柄与高度 h 手柄，分别验证落地时间对 v₀ 无关、对 √h 成正比。' },
      { stage: '频闪格点测初速', action: '暂停在频闪多点状态，演示利用相邻竖直格差 Δy 与水平格宽 Δx 反算 v₀ 的高考实验题通法。' },
    ],
  },
  'tb-b2-circular-transmission': {
    formulas: [
      { name: '线速度、角速度与周期关系', latex: 'v = \\omega r = \\frac{2\\pi r}{T}, \\quad a_n = \\frac{v^2}{r} = \\omega^2 r = \\omega v', condition: '核心辨析：v 定时 a_n ∝ 1/r；ω 定时 a_n ∝ r' },
      { name: '三类经典机械传动约束', latex: '\\text{皮带/齿轮}:\\; v_A = v_B \\implies \\frac{\\omega_A}{\\omega_B} = \\frac{r_B}{r_A}; \\qquad \\text{同轴}:\\; \\omega_A = \\omega_B \\implies \\frac{v_A}{v_B} = \\frac{r_A}{r_B}', condition: '皮带不打滑两轮同向，外啮合齿轮两轮反向，同轴轮转向与角速度全同' },
    ],
    variables: [
      { symbol: 'v', name: '边缘线速度', unit: 'm/s', meaning: '皮带与齿轮边缘传动中严格守恒的共同物理量' },
      { symbol: '\\omega', name: '转动角速度', unit: 'rad/s', meaning: '同轴固定双轮中严格相等的共同物理量' },
      { symbol: 'r_A, r_B', name: '两轮半径', unit: 'm', meaning: '决定传动比与向心加速度分配比例的关键几何参数' },
    ],
    derivation: [
      { title: '1. 皮带与齿轮为何等线速度？', detail: '皮带不可伸长且与轮缘无相对滑动，单位时间内经过两轮边缘的弧长 Δs 完全相等，故边缘线速度 v = Δs/Δt 必然相等。', latex: '\\Delta s_A = \\Delta s_B \\implies \\omega_A r_A = \\omega_B r_B' },
      { title: '2. 同轴双轮为何等角速度？', detail: '固定在同一刚性转轴上的两点相同时间内转过完全相同的圆心角 Δθ，故 ω 相同而线速度与半径成正比。', latex: '\\Delta\\theta_A = \\Delta\\theta_B \\implies \\frac{v_A}{r_A} = \\frac{v_B}{r_B}' },
      { title: '3. 消除 a_n 正反比矛盾', detail: '同一公式在皮带传动（等 v）下大轮向心加速度更小（a_n ∝ 1/r），而在同轴传动（等 ω）下大轮向心加速度更大（a_n ∝ r）。', latex: '\\text{等 }v:\\; a_n \\propto \\frac{1}{r}; \\quad \\text{等 }\\omega:\\; a_n \\propto r' },
    ],
    demoSteps: [
      { stage: '三大传动快速切换', action: '依次切换「皮带传动」「齿轮啮合」「同轴双轮」三套预设，指向两轮边缘红色速度箭头与转动快慢。', prompt: '皮带传动中大轮和小轮，哪一个转一圈用的时间更短？哪一个向心加速度更大？' },
      { stage: '拉动半径看比例', action: '直接拖动画布中的 B 轮半径手柄 r_B 设为 r_A 的 2 倍，核对角速度与向心加速度精确呈 1:2 或 2:1 比例。' },
      { stage: '自行车链条迁移', action: '联系自行车大牙盘（脚踏）→ 链条 → 小飞轮 → 同轴后车轮的二级传动链，完成综合迁移。' },
    ],
  },
  'tb-b2-centripetal-banking': {
    formulas: [
      { name: '向心力公式（演示器定量关系）', latex: 'F_n = m\\omega^2 r = m\\frac{v^2}{r}', condition: '向心力是按效果命名的合力或分力，受力分析绝不可额外画“向心力”' },
      { name: '火车弯道设计车速', latex: 'mg\\tan\\theta = m\\frac{v_0^2}{R} \\implies v_0 = \\sqrt{gR\\tan\\theta}', condition: 'v = v₀ 时内外轨均无侧压；v > v₀ 挤外轨；v < v₀ 挤内轨' },
      { name: '汽车过凸桥与凹桥支持力', latex: 'N_{\\text{凸}} = mg - m\\frac{v^2}{R}, \\quad N_{\\text{凹}} = mg + m\\frac{v^2}{R}', condition: '凸桥失重，临界飞离速度 v_临 = √(gR)；凹桥超重，压力最大易爆胎' },
    ],
    variables: [
      { symbol: 'v_0', name: '弯道规定设计速率', unit: 'm/s', meaning: '仅靠重力与支持力合力恰好提供向心力的无侧压理想速度' },
      { symbol: '\\theta, R', name: '外轨倾角与弯道半径', unit: '°, m', meaning: '决定规定车速 v₀ = √(gR tanθ) 的道路工程参数' },
      { symbol: 'N', name: '桥面支持力', unit: 'N', meaning: '凸桥顶减小（≤ mg），凹桥底增大（≥ mg）' },
    ],
    derivation: [
      { title: '1. 控制变量法验证 F_n = mω²r', detail: '塔轮演示器固定 m、r 将转速比调为 2:1，标尺格数严格呈 4:1（∝ ω²）；固定 m、ω 改 r 为 2:1，格数呈 2:1。', latex: 'F_n \\propto m,\\; \\omega^2,\\; r' },
      { title: '2. 火车偏离设计车速的轮缘受力', detail: '当 v > v₀ 时重力与支持力的水平合力 mg tanθ 不足，需要外轨向内挤压轮缘补充向心力；反之 v < v₀ 时内轨向外顶住轮缘。', latex: 'F_{\\text{侧}} = m\\frac{v^2}{R} - mg\\tan\\theta' },
      { title: '3. 凸桥临界飞离条件', detail: '车速增至 v = √(gR) 时重力全部用于充当向心力、桥面支持力归零（完全失重），汽车将沿切线水平飞出做平抛。', latex: 'N = 0 \\implies v_{\\text{临}} = \\sqrt{gR}' },
    ],
    demoSteps: [
      { stage: '塔轮演示器验证平方律', action: '打开「向心力演示器」预设，把塔轮转速比手柄调至 2:1，观察标尺露出格数跳至 4:1。' },
      { stage: '弯道超速与低速侧压', action: '切至「火车弯道」预设，左右拖动行驶速率 v 跨过设计车速 v₀，观察轮缘侧向挤压矢量从内轨反转至外轨。', prompt: '为什么高铁转弯时外轨总是比内轨修得高？' },
      { stage: '凸桥飞离与凹桥超重', action: '切至「拱桥」预设，增大车速至 √(gR) 见证凸桥顶支持力归零，并对比凹桥底支持力远超重力。' },
    ],
  },
  'tb-b2-kepler-satellites': {
    formulas: [
      { name: '开普勒第二与第三定律', latex: '\\frac{\\Delta S}{\\Delta t} = \\text{常数}, \\quad \\frac{a^3}{T^2} = k = \\frac{GM}{4\\pi^2}', condition: '中心天体相同，所有绕行天体的 a³/T² 为同一常数，与卫星自身质量无关' },
      { name: '圆轨道高轨低速规律', latex: 'v = \\sqrt{\\frac{GM}{r}}, \\quad \\omega = \\sqrt{\\frac{GM}{r^3}}, \\quad T = 2\\pi\\sqrt{\\frac{r^3}{GM}}', condition: '口诀「高轨、低速、大周期、小向心加速度」' },
      { name: '第一宇宙速度（环绕速度）', latex: 'v_1 = \\sqrt{\\frac{GM}{R_E}} = \\sqrt{gR_E} \\approx 7.9\\,\\text{km/s}', condition: '近地圆轨道最大环绕速度，也是地面发射人造卫星的最小发射速度' },
    ],
    variables: [
      { symbol: 'e', name: '椭圆偏心率', unit: '无量纲', meaning: '控制近日点与远日点距离差异，e 越大近远速度差越悬殊' },
      { symbol: 'r', name: '卫星轨道半径', unit: 'R_E', meaning: '地心到卫星的距离（注意是 R_E + h，而非离地高度 h）' },
      { symbol: 'v_1', name: '第一宇宙速度', unit: 'km/s', meaning: '约 7.9 km/s，所有更高圆轨道卫星的运行速度均小于 7.9 km/s' },
    ],
    derivation: [
      { title: '1. 黄金代换式 GM = gR²', detail: '忽略地球自转，地面物体重力等于万有引力 mg = GMm/R²，故可用易测量的 g 与地球半径 R 替代难以直测的 GM。', latex: 'GM = gR_E^2' },
      { title: '2. 地球同步卫星“六定”特征', detail: '周期必须严格等于地球自转周期 24 h，由开普勒第三定律反推出其轨道高度唯一确定（约 3.6×10⁴ km），且必位于赤道正上方。', latex: 'r_{\\text{同步}} = \\sqrt[3]{\\frac{GM T^2}{4\\pi^2}} \\approx 6.6 R_E' },
      { title: '3. 发射速度与运行速度辨析', detail: '轨道越高，克服引力势能所需发射速度越大（> 7.9 km/s），但进入圆轨道后稳定运行的线速度却越小（< 7.9 km/s）。', latex: 'v_{\\text{运行}} < v_1 < v_{\\text{发射}} < v_2' },
    ],
    demoSteps: [
      { stage: '等时面积扇形验证', action: '打开「开普勒椭圆」预设，拖动偏心率手柄 e，对比近日点粗短扇形与远日点细长扇形面积数值 S₁ ≡ S₂。' },
      { stage: '三轨卫星同屏竞速', action: '切至「近地/中轨/同步三卫星」预设运行，直观目睹近地卫星飞快超车、同步卫星与地面标记始终相对静止。', prompt: '发射同步卫星需要比 7.9 km/s 更大的发射速度，为什么它在天上飞得反而比空间站慢？' },
      { stage: '半径拖拽实时算周期', action: '拖动自定义卫星轨道半径手柄 r，观察 v、ω、T 与 7.9 km/s 基准的联动变化。' },
    ],
  },
  'tb-b2-work-power-vehicle': {
    formulas: [
      { name: '机车瞬时功率与极速', latex: 'P = Fv, \\quad v_m = \\frac{P_{\\text{额}}}{f}', condition: '无论哪种启动方式，最终匀速最大速度都取决于额定功率与恒定阻力之比' },
      { name: '恒定功率启动过程', latex: 'v\\uparrow \\implies F = \\frac{P_{\\text{额}}}{v}\\downarrow \\implies a = \\frac{P_{\\text{额}}/v - f}{m}\\downarrow', condition: '全程做加速度逐渐减小的变加速运动直至 F = f 达极速 v_m' },
      { name: '恒定加速度启动转折点', latex: 'F_0 = f + ma, \\quad v_1 = \\frac{P_{\\text{额}}}{F_0} < v_m, \\quad t_1 = \\frac{v_1}{a}', condition: '达到额定功率瞬间只是匀加速结束（v₁），之后转入恒功率继续变加速至 v_m' },
    ],
    variables: [
      { symbol: 'P_{\\text{额}}', name: '发动机额定功率', unit: 'kW', meaning: '决定功率天花板与最终最大极速 v_m = P_额/f' },
      { symbol: 'f', name: '恒定行驶阻力', unit: 'N', meaning: '决定匀速收尾时的平衡牵引力，阻力越大极速越低' },
      { symbol: 'v_1, v_m', name: '匀加末速与收尾极速', unit: 'm/s', meaning: '恒加启动核心辨析点：v₁ 仅是满功率起点，远未达到最大速度 v_m' },
    ],
    derivation: [
      { title: '1. 恒加启动两段式分界推导', detail: '第一阶段牵引力 F₀ = f + ma 恒定，功率 P = F₀at 线性升至 P_额，此时速度 v₁ = P_额/(f + ma)；此后功率锁死在 P_额，牵引力随速度增大而减小直至 F = f。', latex: 't_1 = \\frac{P_{\\text{额}}}{(f + ma)a}, \\quad v_1 = \\frac{P_{\\text{额}}}{f + ma} < \\frac{P_{\\text{额}}}{f} = v_m' },
      { title: '2. 恒功率启动求位移用动能定理', detail: '恒功率阶段牵引力是变力，无法套用匀变速位移公式，必须利用功 W_牵 = P_额 t 结合动能定理 P_额 t - fx = ½mv² - ½mv₁² 求解。', latex: 'P_{\\text{额}} t - fx = \\frac{1}{2}mv^2 - \\frac{1}{2}mv_1^2' },
      { title: '3. 汽车上坡换低速挡原理', detail: '发动机额定功率不变，上坡需要更大牵引力克服重力分力，由 F = P/v 必须降速换低挡以换取大牵引力。', latex: 'F = \\frac{P}{v} \\implies v\\downarrow \\Rightarrow F\\uparrow' },
    ],
    demoSteps: [
      { stage: '恒加启动破大坑', action: '运行「恒定加速度启动」预设，紧盯功率进度条打满瞬间（t = t₁）暂停。', prompt: '功率已经拉满到额定功率了，汽车现在达到最大速度了吗？接下来怎么动？' },
      { stage: '对比恒功率启动', action: '切至「恒定功率启动」预设，观察起步瞬间牵引力箭头极大、随后迅速缩短并平滑趋近阻力箭头 f。' },
      { stage: '极速决定因素验证', action: '拖动画布额定功率 P_额 或阻力 f 手柄，验证两种启动方式的最终极限速度完全一致。' },
    ],
  },
  'tb-b2-energy-conservation': {
    formulas: [
      { name: '机械能守恒定律', latex: 'E_{k1} + E_{p1} = E_{k2} + E_{p2} \\iff \\Delta E_k = -\\Delta E_p', condition: '只有重力或系统内弹力做功（其余力不做功或做功代数和为零）' },
      { name: '功能关系与摩擦生热', latex: 'W_{\\text{其他}} = \\Delta E_{\\text{机}}, \\quad E_{\\text{初}} = E_{\\text{末}} + Q_{\\text{热}}', condition: '存在滑动摩擦或空气阻力时机械能减少，减少量严格等于产生的内能 Q' },
    ],
    variables: [
      { symbol: 'E_k, E_p', name: '动能与重力势能', unit: 'J', meaning: '光滑轨道上此消彼长、总和恒定的两类机械能' },
      { symbol: 'Q', name: '摩擦 / 阻力生热', unit: 'J', meaning: '有阻尼时机械能损耗的去向，四柱账本满足 E_k + E_p + Q ≡ E_初' },
      { symbol: 'h_0', name: '初始释放高度', unit: 'm', meaning: '设定系统初始总机械能 mgh₀，决定光滑最低点速度 √(2gh₀)' },
    ],
    derivation: [
      { title: '1. 动能定理导出机械能守恒', detail: '只有重力做功时 W_G = -ΔE_p，结合动能定理 W_G = ΔE_k，立刻得到 ΔE_k + ΔE_p = 0，即总机械能守恒。', latex: 'W_G = -\\Delta E_p = \\Delta E_k \\implies \\Delta(E_k + E_p) = 0' },
      { title: '2. 落体打点实验误差根源', detail: '真实实验纸带受限位孔摩擦与空气阻力做负功，因此减小的重力势能 ΔE_p 总是略大于增加的动能 ΔE_k（若算出 ΔE_k > ΔE_p 必是初速不为零或测算失误）。', latex: '\\Delta E_p = \\Delta E_k + Q > \\Delta E_k' },
      { title: '3. 零势能面选取无关性', detail: '势能数值依赖零势能参考面，但势能变化量 ΔE_p 与守恒结论完全不随参考面平移而改变。', latex: '\\Delta E_p = mg(h_2 - h_1)' },
    ],
    demoSteps: [
      { stage: '光滑互补守恒', action: '运行「光滑抛物线滑道」预设，指向右侧 E_k、E_p、E_总 能量柱，观察两柱严丝合缝互补而总柱高度纹丝不动。', prompt: '滑块冲上另一侧时，最高能爬到比释放点更高的地方吗？' },
      { stage: '开启摩擦对账内能', action: '切至「粗糙滑道」预设，观察机械能总柱逐渐下降而 Q 生热柱同步升高，四柱总和依然严格平齐。' },
      { stage: '实验误差溯源', action: '切至「重锤打点验证」预设，对比实测 ΔE_p 与 ΔE_k 微小差值，点透高考实验题误差分析标准表述。' },
    ],
  },

  // === Batch 2：必修三 + 选必二（10 台） ===
  'tb-b3-electrostatic-induction': {
    formulas: [
      { name: '静电平衡核心条件', latex: '\\vec{E}_{\\text{内}} = \\vec{E}_{\\text{外}} + \\vec{E}_{\\text{感}} = \\vec{0}', condition: '导体内部合场强处处为零，净电荷只分布在外表面，整个导体为等势体' },
      { name: '电荷守恒与感应规律', latex: 'q_A + q_B = q_{\\text{初}}, \\quad \\text{近异远同}', condition: '导体接地时大地与导体连成整体，远端变成大地，故近端异种电荷被束缚、远端电荷归零' },
    ],
    variables: [
      { symbol: 'Q, d', name: '带电棒电量与间距', unit: 'μC, cm', meaning: '决定外电场强弱与导体两端感应电荷量的多少' },
      { symbol: 'E_{\\text{外}}, E_{\\text{感}}', name: '外场强与附加感生场强', unit: 'V/m', meaning: '导体内部二者大小相等、方向相反，实现完全屏蔽' },
      { symbol: 'q_A, q_B', name: '枕形导体 A、B 带电量', unit: 'nC', meaning: '检验先分开再移棒（带等量异种电）与先移棒再分开（均不带电）的关键读数' },
    ],
    derivation: [
      { title: '1. 自由电子定向移动达成平衡', detail: '带正电棒靠近时吸引金属内自由电子向近端聚集（带负电），远端因缺电子显正电；感应电荷反向激发 E_感，直至抵消 E_外 使内部电子不再定向移动。', latex: '\\vec{E}_{\\text{感}} = -\\vec{E}_{\\text{外}}' },
      { title: '2. 接地永远导走“远端”电荷', detail: '无论导线接在导体的左端还是右端，大地永远是离带电棒更远的「远端」，故接任意位置都是近端异种电荷保留、远端同种电荷被大地中和！', latex: '\\text{接地后}:\\; \\varphi_{\\text{导体}} = 0,\\; q_{\\text{远}} = 0' },
      { title: '3. 法拉第笼静电屏蔽', detail: '空腔金属网罩外表面重新分布电荷，使空腔内部合场强为零，保护罩内精密仪器免受外界强静电场干扰。', latex: '\\vec{E}_{\\text{腔内}} \\equiv \\vec{0}' },
    ],
    demoSteps: [
      { stage: '操作顺序对比实验', action: '带电棒靠近枕形导体 A/B：先演示「先分开 A、B 再移走棒」保留等量异种电荷，再对比「先移走棒再分开」立刻中和为零。', prompt: '如果用手摸一下靠近带电棒的近端（接地），近端电荷会被导走吗？' },
      { stage: '接地破除高频误区', action: '勾选「接地」开关，指出无论接地线接在哪一端，都是远端电荷归零而近端异种电荷牢牢留住。' },
      { stage: '法拉第网罩屏蔽', action: '切至「法拉第网罩」预设，对比加罩前后罩内场强读数归零与验电器箔片闭合。' },
    ],
  },
  'tb-b3-potential-work': {
    formulas: [
      { name: '静电场力做功与电势差', latex: 'W_{AB} = \\int_A^B q\\vec{E}\\cdot d\\vec{l} = qU_{AB} = q(\\varphi_A - \\varphi_B)', condition: '静电场是保守场，做功仅取决于初末位置电势差，与路径形状完全无关' },
      { name: '功能关系与电势能变化', latex: 'W_{AB} = E_{pA} - E_{pB} = -\\Delta E_p, \\quad U = Ed', condition: '正功电势能减、负功电势能增；U = Ed 仅适用于匀强电场且 d 为沿场强方向距离' },
    ],
    variables: [
      { symbol: 'U_{AB}', name: 'A、B 两点电势差', unit: 'V', meaning: '由电场自身决定，与试探电荷 q 大小正负无关' },
      { symbol: 'W_{AB}', name: '路径积分功', unit: 'J / μJ', meaning: '实时沿任意弯曲路径数值积分所得，永远严格等于 qU_AB' },
      { symbol: 'q', name: '试探电荷电量', unit: 'μC', meaning: '切换正负号可直观对比正负电荷在相同电势降落中的电势能相反变化' },
    ],
    derivation: [
      { title: '1. 路径无关性验证逻辑', detail: '将任意曲线拆为无数沿场强分量 dl_∥ 与垂场强分量 dl_⊥，垂直段做功恒为零，沿场强段累加仅与起点和终点的等势面差有关。', latex: '\\oint \\vec{E}\\cdot d\\vec{l} = 0' },
      { title: '2. 负电荷电势能反号法则', detail: '顺着电场线移动，电势 φ 必然降低；正电荷（q > 0）电势能 E_p = qφ 随之减小，但负电荷（q < 0）电势能反而增大！', latex: 'q < 0,\\; \\varphi\\downarrow \\implies E_p = q\\varphi \\uparrow' },
      { title: '3. 等势面零功特性', detail: '只要初末两点落在同一等势面（U_AB = 0），无论中途如何大幅绕弯，电场力所做总功必为零。', latex: '\\varphi_A = \\varphi_B \\implies W_{AB} = 0' },
    ],
    demoSteps: [
      { stage: '疯狂弯折路径验证保守性', action: '在画布中拖动黄色路径弯折手柄，把路径拉成大幅 S 形使弧长增倍，对照曲线积分 W_AB 与解析值 qU_AB 丝毫不差。', prompt: '路径变长了一倍，电场力做的功为什么一点没变？' },
      { stage: '正负电荷对照', action: '将试探电荷 q 切换为负值，让其顺电场线移动，对比电势降低但电势能反而升高的读数。' },
      { stage: '点电荷同心圆等势面', action: '切至「点电荷径向电场」模式，将终点 B 拖到与起点 A 同一同心圆上，验证任意绕行总功归零。' },
    ],
  },
  'tb-b3-meter-conversion': {
    formulas: [
      { name: '并联分流改装电流表', latex: 'R_{\\text{并}} = \\frac{I_g R_g}{I - I_g}, \\quad R_A = \\frac{R_g R_{\\text{并}}}{R_g + R_{\\text{并}}} = \\frac{I_g}{I}R_g', condition: '量程扩大为 n 倍时，并联分流小电阻 R_并 = R_g/(n - 1)，改装后总内阻更小' },
      { name: '串联分压改装电压表', latex: 'R_{\\text{串}} = \\frac{U}{I_g} - R_g, \\quad R_V = R_g + R_{\\text{串}} = \\frac{U}{I_g}', condition: '量程扩大为 n 倍时，串联分压大电阻 R_串 = (n - 1)R_g，改装后总内阻更大' },
      { name: '欧姆表闭合电路与中值电阻', latex: 'I = \\frac{E}{R_{\\text{中}} + R_x}, \\quad R_{\\text{中}} = \\frac{E}{I_g} = R_g + r + R_{\\text{调}}', condition: '当 R_x = R_中 时电流恰为 I_g/2（指针正中）；刻度呈左 ∞ 右 0、左密右疏非均匀分布' },
    ],
    variables: [
      { symbol: 'I_g, R_g', name: '表头满偏电流与内阻', unit: 'mA, Ω', meaning: '表头固有参数，满偏电压 U_g = I_g R_g' },
      { symbol: 'R_{\\text{并}}, R_{\\text{串}}', name: '分流 / 分压改装电阻', unit: 'Ω', meaning: '决定电表新量程与整体等效内阻的核心元件' },
      { symbol: 'R_{\\text{中}}', name: '欧姆表中值电阻', unit: 'Ω', meaning: '等于欧姆表总内阻，中值附近刻度最均匀、测量最准确' },
    ],
    derivation: [
      { title: '1. 电流表分流与电压表分压对称推导', detail: '表头满偏电流 I_g 固定：测更大电流必须让多余电流 (I - I_g) 从并联旁路走；测更大电压必须让多余电压 (U - I_g R_g) 落在串联电阻上。', latex: 'I_g R_g = (I - I_g)R_{\\text{并}}, \\quad U = I_g(R_g + R_{\\text{串}})' },
      { title: '2. 欧姆表“左 ∞ 右 0 且左密右疏”成因', detail: '电流表指针偏角正比于 I = E/(R_中 + R_x)：R_x = 0 时电流满偏在最右端，R_x → ∞ 时电流归零在最左端；因 I 与 R_x 成反比例非线性关系，高阻区压缩变密。', latex: '\\frac{I}{I_g} = \\frac{R_{\\text{中}}}{R_{\\text{中}} + R_x}' },
      { title: '3. 换挡必重新欧姆调零', detail: '切换倍率挡位会改变等效表头量程从而改变内阻 R_中，故每次换挡必须短接红黑表笔重新调零使满偏对齐 0 Ω。', latex: 'R_x = 0 \\implies I = I_g' },
    ],
    demoSteps: [
      { stage: '扩量程电阻计算对照', action: '在「电流表」与「电压表」模式分别翻倍目标量程，实时观察分流小电阻变小而分压大电阻成倍增大。', prompt: '想让理想电流表和理想电压表误差更小，各自内阻应该越小越好还是越大越好？' },
      { stage: '欧姆表非线性揭秘', action: '切至「欧姆表」模式，拖动待测电阻 R_x 依次经过 0、R_中/3、R_中、3R_中，验证中值半偏与左侧高阻刻度急剧拥挤。' },
      { stage: '中值选挡原则', action: '指出实测时指针应尽量落在中央 1/3 刻度区（偏角过小说明阻值太大应换大倍率挡，偏角过大换小倍率挡）。' },
    ],
  },
  'tb-b3-closed-circuit-ui': {
    formulas: [
      { name: '闭合电路路端电压 U-I 特性', latex: 'U = E - Ir', condition: '纵截距为电动势 E，横截距（纵轴从 0 起）为短路电流 I_短 = E/r，斜率绝对值为内阻 r' },
      { name: '电源输出功率与效率', latex: 'P_{\\text{出}} = UI = \\frac{E^2 R}{(R+r)^2}, \\quad \\eta = \\frac{U}{E} = \\frac{R}{R + r}', condition: 'R = r 时 P_出 取最大值 E²/(4r)，但此时效率仅 50%；R 越大效率越高' },
    ],
    variables: [
      { symbol: 'E, r', name: '电动势与电源内阻', unit: 'V, Ω', meaning: '决定 U-I 直线位置与倾角、最大输出功率 E²/(4r)' },
      { symbol: 'R', name: '外电路可变电阻', unit: 'Ω', meaning: '移动滑片驱动工作点沿 U-I 直线滑动，改变矩形面积 UI' },
      { symbol: '\\eta', name: '电源输出效率', unit: '%', meaning: 'R/(R+r)，随外阻单调递增，与最大输出功率条件并不重合' },
    ],
    derivation: [
      { title: '1. 几何矩形面积等于输出功率', detail: '在 U-I 图中任取工作点 (I, U)，其向两坐标轴围成的矩形面积恰好是 U·I = P_出；当工作点位于直线中点（U = E/2, I = E/(2r)，即 R = r）时矩形面积最大！', latex: 'S_{\\text{矩形}} = U\\cdot I = P_{\\text{出}}' },
      { title: '2. 两阻值等功率对偶性', detail: '由于 P_出(R) 是单峰曲线，对任意小于最大值的输出功率，存在两个不同外阻 R₁ < r < R₂ 输出功率相等，且必满足 R₁R₂ = r²，其中 R₂ 效率更高。', latex: 'P(R_1) = P(R_2) \\implies R_1 R_2 = r^2' },
      { title: '3. 纵轴非零起点的截距陷阱', detail: '读 U-I 图像求内阻 r 时，若纵轴不是从 0 V 开始，横截距并非短路电流，必须用两点差值 r = |ΔU/ΔI| 计算！', latex: 'r = \\left|\\frac{\\Delta U}{\\Delta I}\\right|' },
    ],
    demoSteps: [
      { stage: '扫频联动三视图', action: '开启自动扫频或手动拖动电路绿滑片，让学生同时盯着电路亮度、U-I 直线上的绿色功率矩形面积与右侧 P-R 单峰曲线。', prompt: '外电阻一直增大，路端电压和效率都在升高，为什么输出功率过了 R = r 反而下降了？' },
      { stage: '精准停在 R = r', action: '将外阻 R 调至恰好等于内阻 r，现场读出效率 50% 与最大输出功率 E²/(4r)。' },
      { stage: '对偶阻值对比', action: '演示 R = 0.5r 与 R = 2r 两组滑片位置，验证输出功率完全相等但 R = 2r 时效率高出一倍。' },
    ],
  },
  'tb-b3-oersted-flux': {
    formulas: [
      { name: '通电直导线磁场（奥斯特实验）', latex: 'B = \\frac{\\mu_0 I}{2\\pi r}', condition: '方向由右手安培定则判定：拇指指电流，弯曲四指指同心圆磁感线环绕方向' },
      { name: '磁通量定义与翻转变化量', latex: '\\Phi = BS\\cos\\alpha = BS_{\\perp}, \\quad |\\Delta\\Phi_{180^\\circ}| = 2BS', condition: 'α 为磁场与线圈法线夹角；磁通量是标量但有正负（表示穿入哪一面）' },
    ],
    variables: [
      { symbol: 'I', name: '直导线电流', unit: 'A', meaning: '大小控制磁针偏转角与磁感线疏密，正负号切换磁场环绕方向' },
      { symbol: '\\alpha', name: 'B 与法线夹角', unit: '°', meaning: 'α = 0° 正对穿入 Φ = BS，α = 90° 平行掠过 Φ = 0，α = 180° 反向穿入 Φ = -BS' },
      { symbol: '\\Phi', name: '磁通量', unit: 'Wb', meaning: '穿过某一面积的净磁感线条数，线圈匝数 N 不影响单匝磁通量 Φ' },
    ],
    derivation: [
      { title: '1. 奥斯特实验的放置讲究', detail: '小磁针天然指向南北，因此通电直导线必须沿南北方向架在小磁针正上方，使电流产生的东西向磁场与地磁场垂直从而获得最明显偏转。', latex: '\\tan\\theta_{\\text{偏}} = \\frac{B_{\\text{电流}}}{B_{\\text{地}}}' },
      { title: '2. 磁通量翻转 180° 为何是 2BS 而非 0？', detail: '规定正面穿入为 +BS，翻转 180° 后磁感线改为从反面穿入记为 -BS，故变化量 ΔΦ = (-BS) - (+BS) = -2BS，绝对值为 2BS！', latex: '\\Delta\\Phi = \\Phi_2 - \\Phi_1 = -BS - BS = -2BS' },
      { title: '3. 磁通量与匝数无关', detail: '磁通量 Φ = BS cosα 仅取决于截面积与磁场，与线圈绕了多少匝 N 无关；但法拉第电磁感应电动势 E = N|ΔΦ/Δt| 与匝数 N 成正比。', latex: '\\Phi \\text{ 与 } N \\text{ 无关}, \\quad E = N\\left|\\frac{\\Delta\\Phi}{\\Delta t}\\right|' },
    ],
    demoSteps: [
      { stage: '奥斯特换向偏转', action: '在「奥斯特实验」模式下拖动电流手柄由正变负，直观见证小磁针立刻对称反向偏转并对照截面磁感线箭头。' },
      { stage: '磁通量有效投影', action: '切至「旋转线圈磁通量」模式，拖动法线角度手柄 α 从 0° 转到 90° 再到 180°，盯着有效垂直投影面积 S_⊥ 缩放与 Φ 变号。', prompt: '线圈转过 180° 后穿过面积看起来一样大，为什么磁通量变化量不是 0 而是 2BS？' },
      { stage: '双向抵消说明', action: '补充说明若有正反两方向磁感线同时穿过同一平面，总磁通量取代数净差。' },
    ],
  },
  'tb-x2-ampere-force': {
    formulas: [
      { name: '安培力通式与左手定则', latex: 'F = BIL\\sin\\theta', condition: 'θ 为电流方向与磁场方向夹角；I ⊥ B 时 F = BIL 最大，I ∥ B 时 F = 0' },
      { name: '磁电式电流表辐向磁力矩', latex: 'M_{\\text{磁}} = NBIS, \\quad M_{\\text{弹}} = k\\theta \\implies \\theta = \\frac{NBS}{k}I \\propto I', condition: '软铁芯与弧形磁极构造辐向均匀磁场，使线圈转到任意角度都始终垂直磁感线，实现均匀刻度' },
    ],
    variables: [
      { symbol: 'I, B', name: '导体电流与磁感应强度', unit: 'A, T', meaning: '共同决定安培力大小，任一反向都会使安培力反向' },
      { symbol: '\\theta', name: '电流与磁场夹角', unit: '°', meaning: '决定有效垂直分量 B sinθ；仅当垂直时安培力最大' },
      { symbol: '\\theta_{\\text{表}}', name: '磁电式表针偏角', unit: '°', meaning: '在辐向磁场中与被测电流 I 严格成线性正比' },
    ],
    derivation: [
      { title: '1. 左手定则三维正交性', detail: '安培力方向永远既垂直于电流方向又垂直于磁场方向（垂直于 I 与 B 所确定的平面）；即使 I 与 B 斜交，F 仍垂直该平面。', latex: '\\vec{F} = I\\vec{L} \\times \\vec{B}' },
      { title: '2. 弯曲导线的等效长度', detail: '匀强磁场中任意弯曲通电导线所受安培力，等于连接起点与终点的直线等效长度 L_效 所受的安培力；闭合通电线圈在匀强磁场中所受合安培力恒为零。', latex: 'L_{\\text{效}} = |\\vec{r}_{\\text{终}} - \\vec{r}_{\\text{起}}|' },
      { title: '3. 磁电式电流表均匀刻度成因', detail: '若用普通平行匀强磁场，力矩 M = NBIS cosθ 随偏角变化导致刻度不均；改用辐向磁场后线圈平面始终与磁感线平行（力臂恒为最大），故 θ 严格正比于 I。', latex: '\\theta \\propto I \\iff \\text{刻度完全均匀}' },
    ],
    demoSteps: [
      { stage: '左手定则反转校验', action: '在「导轨导体棒」模式下分别反转电流 I 与磁场 B 方向，让学生先伸左手预判受力方向再核对红色安培力箭头。', prompt: '如果同时把电流方向和磁场方向都反向，导体棒的受力方向会变吗？' },
      { stage: '平行零力边界', action: '将电流与磁场夹角 θ 调至 0°，证实电流顺着磁感线时安培力严格归零。' },
      { stage: '磁电式表头解剖', action: '切至「磁电式电流表」模式，改变电流 I 观察线圈在辐向磁感线中偏转，展示偏角与电流的线性刻度关系。' },
    ],
  },
  'tb-x2-lenz-law': {
    formulas: [
      { name: '法拉第电磁感应定律与楞次定律', latex: 'E = -N\\frac{\\Delta\\Phi}{\\Delta t}', condition: '负号即楞次定律：感应电流的磁场总是阻碍引起感应电流的磁通量变化' },
      { name: '楞次定律两大等价推论', latex: '\\text{增反减同（磁场视角）} \\iff \\text{来拒去留（运动视角）}', condition: '“阻碍”绝非“阻止”，也不是阻碍原磁场本身，而是阻碍原磁通量的“变化”' },
    ],
    variables: [
      { symbol: 'B_{\\text{原}}', name: '条形磁铁原磁场', unit: 'T', meaning: '提供穿过螺线管的原始磁通量（N 极向外发出、S 极向内汇聚）' },
      { symbol: 'B_{\\text{感}}', name: '感应电流激发磁场', unit: 'T', meaning: '磁通量增时与 B_原 反向，磁通量减时与 B_原 同向' },
      { symbol: 'v', name: '磁铁插拔速度', unit: 'm/s', meaning: '决定磁通量变化率 |ΔΦ/Δt|，静止不动时感应电流立刻归零' },
    ],
    derivation: [
      { title: '1. 楞次定律标准四步判别法', detail: '① 定原磁场 B_原 方向 → ② 判磁通量 Φ 增还是减 → ③ 按“增反减同”定感应磁场 B_感 方向 → ④ 用右手螺旋定则由 B_感 推出感应电流方向。', latex: 'B_{\\text{原}} \\xrightarrow{\\Delta\\Phi} B_{\\text{感}} \\xrightarrow{\\text{安培定则}} I_{\\text{感}}' },
      { title: '2. 从能量守恒必然导出“来拒去留”', detail: '若靠近磁铁时线圈反过来吸引磁铁，磁铁越吸越快且电流越来越大，将凭空产生无限能量违背守恒律；故必为靠近排斥、远离吸引，靠外力克服阻力做功转化为电能。', latex: 'W_{\\text{外}} = Q_{\\text{电}}' },
      { title: '3. 速度归零则感应立刻消失', detail: '即使磁铁深插在螺线管正中央（原磁场最强、磁通量最大），只要停止移动（ΔΦ/Δt = 0），灵敏电流计指针立刻回零。', latex: 'v = 0 \\implies \\frac{\\Delta\\Phi}{\\Delta t} = 0 \\implies I_{\\text{感}} = 0' },
    ],
    demoSteps: [
      { stage: 'N 极插拔四步演练', action: '运行「N 极靠近」与「N 极远离」预设，对照画面上 B_原 与 B_感 箭头方向以及排斥/吸引受力箭头。', prompt: '磁铁静止停在螺线管里面时磁通量最大，此时电流表偏转最大吗？' },
      { stage: 'S 极反向对照', action: '把磁铁翻转为 S 极朝下重新插拔，验证电流计偏转方向反转，但「来拒去留」机械阻碍规律完全不变。' },
      { stage: '往复插拔快慢对比', action: '调大往复插拔速度手柄，直观观察灵敏电流计指针摆幅成倍增大（法拉第定律变化率效应）。' },
    ],
  },
  'tb-x2-self-inductance': {
    formulas: [
      { name: '自感电动势公式', latex: 'E_L = L\\left|\\frac{\\Delta I}{\\Delta t}\\right|', condition: '自感系数 L 由线圈匝数、形状、大小及有无铁芯决定，阻碍自身电流变化' },
      { name: '通电自感一阶上升规律', latex: 'I_L(t) = I_{\\infty}\\left(1 - e^{-t/\\tau}\\right), \\quad \\tau = \\frac{L}{R_{\\text{总}}}', condition: '开关闭合瞬间电感视为断路，随后电流按时间常数 τ 渐升，A₁ 逐渐变亮' },
      { name: '断电自感闪亮充要条件', latex: 'I_{L0} > I_{A0} \\iff R_L < R_A', condition: '开关断开瞬间线圈电流从 I_L0 反向流过灯泡 A；仅当 R_L < R_A 时灯泡才先闪亮再熄灭' },
    ],
    variables: [
      { symbol: 'L', name: '线圈自感系数', unit: 'H', meaning: '表征线圈维持原电流不变的“电磁惯性”大小' },
      { symbol: 'R_L, R_A', name: '线圈直流电阻与灯泡电阻', unit: 'Ω', meaning: '二者相对大小唯一决定断电瞬间灯泡是否发生闪亮' },
      { symbol: 'I_A(t)', name: '流过灯泡的实时电流', unit: 'A', meaning: '断电瞬间方向立刻反向，幅值跃变为稳态线圈电流 I_L0' },
    ],
    derivation: [
      { title: '1. 断电瞬间电流方向必反向', detail: '稳态时电源同时向右供电流经灯泡与线圈；断开电源瞬间线圈与灯泡组成闭合新回路，线圈为维持原向右电流不骤降，强迫电流反向向左穿过灯泡。', latex: 'I_A(t_{\\text{off}}^+) = -I_L(t_{\\text{off}}^-)' },
      { title: '2. 为何不一定闪亮？', detail: '稳态并联时电压相同：I_L0 = U/R_L，I_A0 = U/R_A；只有线圈内阻 R_L < R_A 时才有 I_L0 > I_A0，反向流过灯泡的瞬间电流超过原电流才会更亮一闪，否则只反向渐暗！', latex: '\\frac{I_{\\text{瞬}}}{I_{A0}} = \\frac{I_{L0}}{I_{A0}} = \\frac{R_A}{R_L}' },
      { title: '3. 能量来源与断电电弧', detail: '断电后灯泡继续发光消耗的能量全部来自线圈此前储存的磁场能 E_L = ½L I_L0²；大电感电路拉闸易产生高压电弧伤人。', latex: 'E_L = \\frac{1}{2}L I_{L0}^2' },
    ],
    demoSteps: [
      { stage: '通电自感延时渐亮', action: '运行「通电自感」预设，对比纯电阻支路灯泡 A₂ 瞬间点亮与串联电感支路 A₁ 缓慢渐亮。' },
      { stage: '断电闪亮 vs 不闪亮对比', action: '切至「断电自感」预设：先演示 R_L = 4 Ω < R_A = 16 Ω 时的剧烈反向闪亮，再拖动 R_L 手柄调至大于 R_A 观察直接反向渐灭不闪亮。', prompt: '断电自感中灯泡闪亮一下，是不是说明断开瞬间凭空多出了额外能量？' },
      { stage: 'I-t 反向跃变波形', action: '指引学生查看右侧 I_A(t) 波形在 t = t_off 处的垂直过零翻转跳变，巩固高考图像题核心特征。' },
    ],
  },
  'tb-x2-inductor-capacitor-ac': {
    formulas: [
      { name: '电感感抗公式', latex: 'X_L = 2\\pi f L = \\omega L', condition: '直流 f = 0 时 X_L = 0（通路）；频率越高感抗越大 → 通直流阻交流、通低频阻高频' },
      { name: '电容容抗公式', latex: 'X_C = \\frac{1}{2\\pi f C} = \\frac{1}{\\omega C}', condition: '直流 f = 0 时 X_C → ∞（断路）；频率越高容抗越小 → 隔直流同交流、通高频阻低频' },
      { name: '三支路灯泡电流幅值', latex: 'I_R = \\frac{U}{R}, \\quad I_L = \\frac{U}{\\sqrt{R^2 + X_L^2}}, \\quad I_C = \\frac{U}{\\sqrt{R^2 + X_C^2}}', condition: '当 f_0 = 1/(2π√(LC)) 时 X_L = X_C，电感支路与电容支路灯泡等亮交汇' },
    ],
    variables: [
      { symbol: 'f', name: '交流电源频率', unit: 'Hz', meaning: '主控扫频参数，反向调控电感支路与电容支路的明暗消长' },
      { symbol: 'X_L, X_C', name: '感抗与容抗', unit: 'Ω', meaning: '电感与电容对交变电流的阻碍作用，分别正比和反比于频率 f' },
      { symbol: 'L, C', name: '电感量与电容量', unit: 'H, μF', meaning: '决定高低频分界点与等亮交汇频率 f₀' },
    ],
    derivation: [
      { title: '1. 电感为何阻高频？', detail: '频率 f 越高，电流方向与大小变化越急剧（|di/dt| 越大），线圈激发的反抗自感电动势越强，故对高频交流阻碍显著。', latex: 'X_L \\propto f L' },
      { title: '2. 电容为何能“通交流”？', detail: '自由电荷并未真正穿过绝缘电介质，而是交变电压迫使极板周期性反复充电与放电，外电路形成持续交变电流；频率越高充放越快，阻碍越小。', latex: 'X_C \\propto \\frac{1}{f C}' },
      { title: '3. 工程高频/低频扼流圈应用', detail: '电感串联滤除高频干扰（扼流圈），电容并联把高频信号旁路接地或串联隔断直流分量（耦合电容）。', latex: 'X_L = X_C \\implies f_0 = \\frac{1}{2\\pi\\sqrt{LC}}' },
    ],
    demoSteps: [
      { stage: '直流模式定基调', action: '先切至「直流电源」预设，让学生一眼确认电阻与电感灯亮、电容支路彻底熄灭。', prompt: '把直流电源换成等有效值的交流电源，电容支路灯泡为什么亮起来了？电荷穿过极板了吗？' },
      { stage: '连续扫频看消长', action: '切至「交流电源」模式并拖动右下角黄色频率手柄 f 从 10 Hz 拉至 400 Hz，观察电阻灯恒亮、电感灯渐暗、电容灯渐亮。' },
      { stage: '定位等亮交汇点', action: '将频率停在右侧曲线交点 X_L = X_C 处，验证两盏灯亮度完全一致。' },
    ],
  },
  'tb-x2-sensors-lab': {
    formulas: [
      { name: '传感器电阻分压输出', latex: 'U_{\\text{出}} = \\frac{R_{\\text{下}}}{R_{\\text{上}} + R_{\\text{下}}} E', condition: '敏感元件（光敏/热敏）阻值随非电学量变化，经分压电路转化为电压信号' },
      { name: '施密特 / 阈值比较器判据', latex: 'U_{\\text{出}} \\ge U_{\\text{阈}} \\implies \\text{执行器触发导通}', condition: '调节串联分压电阻 R_ref 可改变触发所需的临界光照度或临界报警温度' },
    ],
    variables: [
      { symbol: 'R_{\\text{敏}}', name: '敏感元件阻值', unit: 'kΩ', meaning: '光敏电阻光照越强阻值越小；NTC 热敏电阻温度越高阻值越小' },
      { symbol: 'R_{\\text{ref}}', name: '串联调灵敏度分压电阻', unit: 'kΩ', meaning: '增大或减小 R_ref 可整体平移触发阈值（如让路灯天更黑才亮）' },
      { symbol: 'U_{\\text{阈}}', name: '比较器触发阈值电压', unit: 'V', meaning: '决定执行器（路灯/蜂鸣器/门锁）自动切换开关状态的分界红线' },
    ],
    derivation: [
      { title: '1. 传感器通用信号链条', detail: '一切自动控制电路均遵循「非电学物理量（光/热/磁）→ 敏感元件电学量变化（R 或 U_H）→ 分压/放大转换 → 阈值比较器驱动执行器」。', latex: '\\text{物理激励} \\to \\Delta R \\text{ 或 } U_H \\to U_{\\text{出}} \\gtrless U_{\\text{阈}}' },
      { title: '2. 灵敏度调节方向推理（高考必考）', detail: '以自动路灯为例：若要求天更黑（光敏阻值更大）路灯才亮，必须保持触发分压比不变，因此应同步增大与之串联的调节电阻 R_ref。', latex: '\\frac{R_{\\text{光}}}{R_{\\text{光}} + R_{\\text{ref}}} = \\text{常数} \\implies R_{\\text{光}}\\uparrow \\text{ 需 } R_{\\text{ref}}\\uparrow' },
      { title: '3. 霍尔磁控门禁非接触优势', detail: '磁铁靠近霍尔元件直接产生霍尔电压 U_H ∝ B，无机械触点磨损，广泛用于手机翻盖息屏与电动门限位。', latex: 'U_H = k_H I B' },
    ],
    demoSteps: [
      { stage: '昼夜路灯自动控制', action: '打开「光敏自动路灯」预设，拖动底部光照强度手柄模拟日落天黑，观察工作点越过红色阈值线瞬间路灯自动点亮。', prompt: '如果希望天比现在更黑一点路灯才亮，应该把串联调压电阻 R_ref 调大还是调小？' },
      { stage: '高温火警报警器', action: '切至「NTC 热敏火警」预设，升高温度演示阻值骤降触发高温报警，再调 R_ref 演示修改报警温度设定值。' },
      { stage: '霍尔磁控门禁', action: '切至「霍尔磁控门禁」预设，模拟磁铁靠近与远离，体会磁信号到数字开关量的无接触转换。' },
    ],
  },

  // === Batch 3：选必一 + 选必三（8 台） ===
  'tb-x1-impulse-momentum': {
    formulas: [
      { name: '动量定理（合外力冲量）', latex: '\\vec{I}_{\\text{合}} = \\int \\vec{F}_{\\text{合}}\\,dt = \\Delta\\vec{p} = m\\vec{v}_2 - m\\vec{v}_1', condition: '矢量式！冲量等于 F-t 图线与时间轴围成的有向面积；反弹时 Δp 大小等于 m(v₁ + v₂)' },
      { name: '缓冲减震平均冲击力', latex: '\\bar{F}_{\\text{合}} = \\frac{\\Delta p}{\\Delta t}, \\quad \\bar{F}_{\\text{地}} = mg + \\frac{m(1+e)\\sqrt{2gh}}{\\Delta t}', condition: '动量变化量一定时，延长缓冲时间 Δt 可成倍压低平均冲击力（安全气囊与海绵垫原理）' },
    ],
    variables: [
      { symbol: '\\Delta t', name: '缓冲作用时间', unit: 'ms', meaning: '水泥地极短（15 ms 尖峰毁物），海绵垫极长（180 ms 平缓减震）' },
      { symbol: 'e', name: '地面恢复系数', unit: '无量纲', meaning: 'e = 0 完全缓冲停住（Δp = mv）；e > 0 反弹使动量变化量增至 (1+e)mv' },
      { symbol: '\\bar{F}_{\\text{撞}}', name: '平均撞击力', unit: 'N', meaning: '受重力与缓冲冲量共同决定，落地算地面对物体的力切勿漏掉 mg' },
    ],
    derivation: [
      { title: '1. 等面积脉宽变换直观证缓冲', detail: '同一高度落下触地停稳，动量变化量 Δp = mv 严格相等，即 F-t 脉冲阴影面积守恒；把底宽 Δt 拉长 10 倍，脉冲峰值必然压低至 1/10。', latex: '\\text{Area}(F\\text{-}t) = \\Delta p = \\text{常数}' },
      { title: '2. 竖直撞击别漏重力冲量', detail: '合冲量 (F̄_地 - mg)Δt = Δp，故地面对物体的平均支持力为 F̄_地 = mg + Δp/Δt；当 Δt 极短时 Δp/Δt 远大于 mg，但在长缓冲下 mg 不可忽略。', latex: '(\\bar{F}_{\\text{地}} - mg)\\Delta t = m(v_2 - (-v_1))' },
      { title: '3. 反弹比停住冲击更大', detail: '若物体以同样速度撞地后弹起，速度反向使 Δp = m(v_反 + v_落) > mv_落，相同作用时间内承受的冲击力比停住更大。', latex: '|\\Delta p_{\\text{反弹}}| = (1 + e)mv > mv' },
    ],
    demoSteps: [
      { stage: '水泥地 vs 海绵垫', action: '依次对比「水泥地（15 ms）」与「海绵垫（180 ms）」预设，盯着右侧半正弦脉冲由瘦高尖峰拉扁为矮胖缓波，而阴影面积数值严格不变。', prompt: '鸡蛋掉在海绵垫上没摔碎，是因为冲量变小了吗？' },
      { stage: '连续拉动缓冲时间', action: '拖动右下角绿色 Δt 手柄在 10–250 ms 间滑动，实时观测平均撞击力按反比骤降。' },
      { stage: '弹性反弹符号辨析', action: '切至「弹性反弹」预设，强调速度正负号取反导致 Δp 增大而非相减。' },
    ],
  },
  'tb-x1-spring-oscillator': {
    formulas: [
      { name: '简谐运动回复力与周期', latex: 'F = -kx, \\quad a = -\\frac{k}{m}x = -\\omega^2 x, \\quad T = 2\\pi\\sqrt{\\frac{m}{k}}', condition: '周期仅由振子质量 m 与弹簧刚度 k 决定，与振幅 A 完全无关（等时性）' },
      { name: '运动学三量相位关系', latex: 'x = A\\cos(\\omega t), \\quad v = -A\\omega\\sin(\\omega t), \\quad a = -A\\omega^2\\cos(\\omega t)', condition: '加速度与位移始终严格反相（差 π）；速度与位移相位正交（差 π/2）' },
      { name: '简谐总机械能与振幅平方律', latex: 'E = E_k + E_p = \\frac{1}{2}kA^2 = \\frac{1}{2}m(A\\omega)^2', condition: '振幅加倍时周期不变，但最大速度加倍、总能量增为 4 倍' },
    ],
    variables: [
      { symbol: 'A', name: '振幅', unit: 'm', meaning: '偏离平衡位置的最大距离，决定总能量 ½kA² 但不改变周期 T' },
      { symbol: '\\omega', name: '圆频率', unit: 'rad/s', meaning: 'ω = √(k/m) = 2π/T，等于参考圆匀速圆周运动的角速度' },
      { symbol: 'E_k, E_p', name: '动能与弹性势能', unit: 'J', meaning: '每个完整振动周期内完成两次动能与势能互换（能量变化周期为 T/2）' },
    ],
    derivation: [
      { title: '1. 参考圆投影建立简谐图像', detail: '匀速圆周运动点在直径上的投影坐标 x = R cos(ωt)、加速度投影 a_x = -ω²R cos(ωt) = -ω²x，严格满足简谐微分方程，把抽象三角函数变成几何旋转。', latex: 'a_x = -\\omega^2 x' },
      { title: '2. 过平衡位置与端点极值口诀', detail: '过平衡位置 O（x = 0）：F = 0、a = 0、E_p = 0，但速度与动能达最大；达最大位移端点（x = ±A）：v = 0、E_k = 0，但回复力、加速度与势能达最大。', latex: 'v_{\\max} = A\\omega, \\quad a_{\\max} = A\\omega^2' },
      { title: '3. 对称性与 4A 路程律', detail: '任意一个完整周期 T 内路程必为 4A，任意半周期 T/2 内路程必为 2A；但 1/4 周期内路程不一定等于 A（仅从平衡位置或端点出发才等于 A）。', latex: 's(T) = 4A, \\quad s(T/2) = 2A' },
    ],
    demoSteps: [
      { stage: '参考圆同步联动', action: '运行默认预设，指认参考圆旋转点、水平弹簧振子以及右侧 x-t / v-t / a-t 同步移动黑点。', prompt: '振子经过平衡位置时回复力和加速度都为零，它为什么不停下来？' },
      { stage: '振幅翻倍证等时性', action: '在画布中拖动蓝色振幅手柄把 A 翻倍，核对周期 T 纹丝不动，而能量柱总高精准跃升为 4 倍。' },
      { stage: '四分之一周期路程陷阱', action: '暂停在非端点非平衡位置，对比 1/4 周期内经过平衡位置时走过路程大于 A、经过端点时小于 A。' },
    ],
  },
  'tb-x1-wave-formation': {
    formulas: [
      { name: '横波传播与质点带动', latex: 'v = \\frac{\\lambda}{T} = \\lambda f, \\quad y_i(t) = A\\sin\\!\\left(\\omega\\left(t - \\frac{x_i}{v}\\right)\\right)', condition: '波前抵达前质点静止；各质点仅在各自平衡位置上下简谐振动，绝不随波迁移' },
      { name: '双图辨析（波形图 vs 振动图）', latex: '\\text{波形图 } y\\text{-}x:\\; \\text{一瞬间众质点}; \\qquad \\text{振动图 } y\\text{-}t:\\; \\text{一质点全过程}', condition: '从 y-x 图读波长 λ，从 y-t 图读周期 T，结合“上下坡法”互推传播与振动方向' },
    ],
    variables: [
      { symbol: 'P', name: '红色追踪质点编号', unit: '—', meaning: '用于把单个质点的上下往复运动单独投影绘制为下方 y-t 振动图' },
      { symbol: '\\lambda, T', name: '波长与周期', unit: 'm, s', meaning: '分别对应 y-x 图与 y-t 图的横向单周期长度' },
      { symbol: 'v', name: '波速', unit: 'm/s', meaning: '沿水平方向匀速前进的波形传播速度（不同于质点竖直振动速度）' },
    ],
    derivation: [
      { title: '1. 起振方向全员一致定律', detail: '后一个质点完全复制前一个质点的振动历史（只是滞后 Δt = Δx/v），因此波前刚到达时每个质点的起振方向都与波源最初起振方向完全相同！', latex: '\\text{任意质点起振方向} \\equiv \\text{波源起振方向}' },
      { title: '2. 上下坡法双方向互推', detail: '顺着波的传播方向看：上坡向下振、下坡向上振；反之已知某质点振动方向，即可唯一反推出波是向左还是向右传播。', latex: '\\text{波向右} \\leftrightarrow \\text{波向左} \\implies \\text{同一波坡振动箭头瞬间反向}' },
      { title: '3. 质点路程与波前进距离切勿混淆', detail: '经过一个周期 T，波形水平推进 1 个波长 λ，而每个质点在竖直方向往返走过的路程是 4A，二者毫无比例关系。', latex: 'x_{\\text{波}} = vt, \\quad s_{\\text{质点}} = \\frac{t}{T}\\cdot 4A' },
    ],
    demoSteps: [
      { stage: '波前初生证不迁移', action: '运行「初生波前」预设，盯着单个红点只沿竖直导轨上下运动而整个波包向右推进，彻底破除质点随波漂流错觉。', prompt: '波向右跑了 1 个波长，红点向右移动了多少米？' },
      { stage: '切换传播方向验上下坡', action: '暂停后一键切换波的传播方向（向右 ↔ 向左），观察同一波坡处红点速度箭头瞬间倒转。' },
      { stage: '拖动追踪点看相位滞后', action: '沿波绳拖动红点更换质点编号 P，观察下方 y-t 振动曲线同步左右平移（相位滞后 Δφ = 2πΔx/λ）。' },
    ],
  },
  'tb-x1-polarization-fiber': {
    formulas: [
      { name: '马吕斯定律（偏振片透射光强）', latex: 'I_1 = \\frac{1}{2}I_0, \\quad I_2 = I_1\\cos^2\\theta', condition: '自然光过起偏器光强减半变为线偏振光；过夹角 θ 的检偏器按 cos²θ 衰减，θ = 90° 完全消光' },
      { name: '光导纤维全反射与最大受光角', latex: '\\sin C = \\frac{n_2}{n_1} \\;(n_1 > n_2), \\quad \\text{NA} = \\sin\\alpha_{\\max} = \\sqrt{n_1^2 - n_2^2}', condition: '纤芯折射率 n₁ 必须大于包层 n₂；入纤角不超过 α_max 才能在芯包界面持续全反射传输' },
    ],
    variables: [
      { symbol: '\\theta', name: '检偏器透振夹角', unit: '°', meaning: '0°/180° 最亮透射，90° 正交消光，证实光是横波' },
      { symbol: 'n_1, n_2', name: '纤芯与包层折射率', unit: '无量纲', meaning: '折射率差越大，临界角 C 越小、光纤越容易束光不漏光' },
      { symbol: '\\alpha_{\\text{in}}', name: '端面入纤角', unit: '°', meaning: '超过最大受光角后芯包界面入射角小于临界角 C，发生包层漏光损耗' },
    ],
    derivation: [
      { title: '1. 偏振为何是横波独有标志？', detail: '纵波振动方向与传播方向平行（旋转对称），无论怎样旋转狭缝都不会消光；只有振动方向垂直传播方向的横波才会随检偏器转过 90° 彻底消光。', latex: '\\theta = 90^\\circ \\implies I_2 = 0 \\implies \\text{光是横波}' },
      { title: '2. 马吕斯平方律由来', detail: '光强正比于电场振幅平方 I ∝ E²；过检偏器后透射电场振幅投影为 E₂ = E₁ cosθ，平方即得 I₂ = I₁ cos²θ。', latex: 'E_2 = E_1\\cos\\theta \\implies I_2 = I_1\\cos^2\\theta' },
      { title: '3. 光纤数值孔径几何推导', detail: '端面折射 sin α_in = n₁ sin γ，芯包界面入射角 θ_i = 90° - γ ≥ C ⇒ cos γ ≥ n₂/n₁ ⇒ sin γ ≤ √(1 - n₂²/n₁²)，代入即得 sin α_max = √(n₁² - n₂²)。', latex: '\\sin\\alpha_{\\max} = n_1\\sqrt{1 - \\left(\\frac{n_2}{n_1}\\right)^2} = \\sqrt{n_1^2 - n_2^2}' },
    ],
    demoSteps: [
      { stage: '正交消光证横波', action: '在「偏振光学」模式下旋转检偏器金色手柄从 0° 转至 90°，观察接收屏由亮渐暗至彻底消光，读出 cos²θ 曲线。', prompt: '如果换成声波（纵波）通过两个正交狭缝，也会这样消光吗？' },
      { stage: '光纤全反射束光', action: '切至「光导纤维」模式，在较小入纤角下观察光线在纤芯内部多跳全反射无损传至右端。' },
      { stage: '超角漏光演示', action: '调大左侧入纤角手柄 α_in 越过最大受光角，直观目睹芯包界面入射角跌破临界角 C 后光线折射漏入包层。' },
    ],
  },
  'tb-x3-oil-film-molecular-force': {
    formulas: [
      { name: '油膜法估测分子直径', latex: 'V_{\\text{纯}} = \\frac{V_{\\text{滴}}}{N_{\\text{滴}}} \\cdot c, \\quad d = \\frac{V_{\\text{纯}}}{S}', condition: '把油酸分子简化为紧挨单层球体（或立方体），忽略分子间隙，数量级约 10⁻¹⁰ m' },
      { name: '分子力与分子势能关系', latex: 'F(r) = F_{\\text{斥}} - F_{\\text{引}} = -\\frac{dE_p}{dr}', condition: 'r = r₀ 时 F_斥 = F_引（合力为零），且分子势能 E_p 取最小值 −ε（而非零！）' },
    ],
    variables: [
      { symbol: 'd', name: '单分子油膜厚度（直径）', unit: 'm', meaning: '典型值约 10⁻¹⁰ m，纯油酸体积除以实测油膜面积 S' },
      { symbol: 'r_0', name: '分子平衡间距', unit: 'nm', meaning: '约 10⁻¹⁰ m；r < r₀ 斥力占优，r > r₀ 引力占优' },
      { symbol: 'E_p(r)', name: '分子势能', unit: '相对能量', meaning: '取无穷远为零势能时，r = r₀ 处达到负的势能深谷最低点' },
    ],
    derivation: [
      { title: '1. 油膜实验三大高频误差判断', detail: '① 油膜未充分散开（S 偏小）→ d 偏大；② 酒精挥发使溶液实际浓度偏高（按原浓度算 V_纯 偏小）→ d 偏小；③ 滴数多数了（单滴体积偏小）→ d 偏小。', latex: 'd = \\frac{V_{\\text{纯}}}{S} \\implies S\\downarrow \\Rightarrow d\\uparrow' },
      { title: '2. 斥力随距离变化比引力更快', detail: 'r 增大时分子引力与斥力都在减小，但斥力衰减得更剧烈（Lennard-Jones 1/r¹³ vs 1/r⁷），故 r < r₀ 斥力胜出，r > r₀ 引力胜出。', latex: 'F_{\\text{斥}} \\propto r^{-13}, \\quad F_{\\text{引}} \\propto r^{-7}' },
      { title: '3. 为何 r = r₀ 势能最小而非零？', detail: '从无穷远（E_p = 0）拉近到 r₀ 过程中引力始终做正功，势能一路降低至负谷底；继续压近至 r < r₀ 克服斥力做功，势能又急速回升。', latex: 'r = r_0 \\implies F = 0,\\; E_p = E_{p,\\min} < 0' },
    ],
    demoSteps: [
      { stage: '油膜方格估算', action: '在「油膜法」模式下演示大于半格算一格、小于半格舍去的面积估算法，并拖动方格数模拟「未散开」观察 d 偏大。', prompt: '油酸溶液里为什么要先用大量酒精稀释？为什么不能直接滴纯油酸？' },
      { stage: '上下双图对齐核对', action: '切至「分子力与分子势能」模式，横向拖动黄色间距点穿过 r = r₀ 绿线，指出上方 F 穿零点正对下方 E_p 谷底。' },
      { stage: '做功决定势能增减', action: '来回拖动间距点，统一归结为“分子力做正功势能减，克服分子力做功势能增”。' },
    ],
  },
  'tb-x3-boyle-gas-basic': {
    formulas: [
      { name: '玻意耳定律（等温变化）', latex: 'pV = C \\quad \\text{或} \\quad p_1 V_1 = p_2 V_2', condition: '一定质量理想气体在温度 T 恒定时，压强与体积成反比' },
      { name: '图像化曲为直变换', latex: 'p = C \\cdot \\frac{1}{V}', condition: 'P-V 图为双曲线不便检验反比；改作 P-1/V 图像呈过原点直线，斜率 C = nRT 正比于温度' },
    ],
    variables: [
      { symbol: 'p, V', name: '封闭气体压强与体积', unit: 'kPa, mL', meaning: '注射器活塞位置与压力表实时读数，等温压缩时乘积恒定' },
      { symbol: 'T', name: '热力学温度', unit: 'K', meaning: '决定等温双曲线离原点远近与 P-1/V 直线斜率（温度越高越靠上）' },
    ],
    derivation: [
      { title: '1. 为什么实验必须“缓慢推拉且不手握针筒”？', detail: '快速压缩对外做功来不及散热会使温度升高，手握针筒会传热升温，两者都会破坏「等温」前提导致 P-1/V 图像向上弯曲。', latex: 'T = \\text{常数} \\implies pV = nRT = \\text{常数}' },
      { title: '2. 化曲为直的数据处理思想', detail: '肉眼无法判断一条曲线究竟是 1/V 还是 1/V²，改以 1/V 为横轴后若数据点严格落在过原点直线上，即确证反比关系。', latex: 'k = \\frac{p}{1/V} = pV = nRT' },
      { title: '3. 漏气与死体积误差诊断', detail: '若橡胶管存在未计入的死体积 V₀，则 p(V + V₀) = C 导致 P-1/V 向下弯曲；若高压时漏气，乘积 pV 减小同样使右端向下偏折。', latex: 'p = \\frac{C}{V + V_0}' },
    ],
    demoSteps: [
      { stage: '推拉注射器采点', action: '左右拖动绿色活塞改变体积 V，让右侧压力表与 P-V / P-1/V 双图同步采样，验证体积加倍压强精准减半。', prompt: '为什么处理实验数据时要把 P-V 双曲线改成 P-1/V 图像？' },
      { stage: '高温对照等温线', action: '勾选「高温对照线」，对比红色高温曲线位于蓝色低温曲线上方且 P-1/V 直线斜率更陡。' },
      { stage: '微观撞壁解释', action: '引导学生观察针筒内微粒密度变化：温度不变分子平均动能不变，体积减半使单位体积分子数翻倍，撞壁频次翻倍故压强翻倍。' },
    ],
  },
  'tb-x3-blackbody-debroglie': {
    formulas: [
      { name: '普朗克能量量子化与黑体辐射谱', latex: '\\varepsilon = h\\nu, \\quad B(\\lambda, T) = \\frac{2hc^2}{\\lambda^5}\\frac{1}{e^{hc/(\\lambda k_B T)} - 1}', condition: '能量只能一份份按 hν 不连续发射/吸收，一举消除经典瑞利-金斯公式的紫外灾难' },
      { name: '维恩位移定律与斯特藩-玻尔兹曼律', latex: '\\lambda_{\\max} T = b \\approx 2.898\\times 10^{-3}\\,\\text{m}\\cdot\\text{K}, \\quad M = \\sigma T^4', condition: '温度升高时辐射总功率按 T⁴ 暴增，且峰值波长向短波（红→白→蓝）左移' },
      { name: '德布罗意物质波波长', latex: '\\lambda = \\frac{h}{p} = \\frac{h}{mv} = \\frac{h}{\\sqrt{2mE_k}}', condition: '一切实物粒子都具有波粒二象性；宏观物体因质量巨大导致波长极短无法观察衍射' },
    ],
    variables: [
      { symbol: 'T', name: '黑体绝对温度', unit: 'K', meaning: '黑体辐射谱只与温度 T 有关，与材料成分和形状无关' },
      { symbol: '\\lambda_{\\max}', name: '辐射峰值波长', unit: 'nm', meaning: '反比于温度 T，决定恒星与高温炉火的发光颜色' },
      { symbol: '\\lambda_{\\text{dB}}', name: '德布罗意波长', unit: 'm', meaning: '电子经百伏加速波长约 10⁻¹⁰ m（与晶格间距可比），而篮球约 10⁻³⁴ m' },
    ],
    derivation: [
      { title: '1. 紫外灾难如何催生量子力学', detail: '经典能量均分定理推出瑞利-金斯公式 B ∝ T/λ⁴，短波区趋于无穷大与实验彻底矛盾；普朗克假设谐振子能量离散 ε = nhν，抑制高频模态使短波归零，完美吻合实验。', latex: 'E_n = n h \\nu \\quad (n = 0,1,2,\\dots)' },
      { title: '2. 恒星颜色测温原理', detail: '低温铁块发暗红光（长波），升温变黄白，极高温蓝巨星峰值进入蓝紫光区；测量 λ_max 即可远程算出恒星表面温度。', latex: 'T = \\frac{2.898\\times 10^{-3}\\,\\text{m}\\cdot\\text{K}}{\\lambda_{\\max}}' },
      { title: '3. 微观显著波动 vs 宏观经典极限', detail: '电子质量 m_e ≈ 9.1×10⁻³¹ kg 极小，德布罗意波长与晶体原子间距同数量级故可清晰衍射；宏观篮球动量巨大，波长比原子核还小 20 个数量级。', latex: '\\lambda_e \\sim 10^{-10}\\,\\text{m} \\gg \\lambda_{\\text{篮球}} \\sim 10^{-34}\\,\\text{m}' },
    ],
    demoSteps: [
      { stage: '黑体谱与紫外灾难', action: '在「黑体辐射」模式下拖动温度黄点从 3000 K 升至 7000 K，对比普朗克曲线峰值剧增并向左穿越可见光色带，而虚线经典曲线在短波狂飙发散。', prompt: '为什么烧红的铁块温度越高颜色越偏白偏蓝？' },
      { stage: '物质波尺度鸿沟', action: '切至「德布罗意物质波」模式，依次切换电子、质子与篮球对比数量级读数，点明宏观世界看不到波动性的根本原因。' },
      { stage: '电子衍射衔接', action: '拖动电子动能蓝点，观察动能增大时波长缩短、衍射条纹随之变密。' },
    ],
  },
  'tb-x3-nuclear-fission-fusion': {
    formulas: [
      { name: '爱因斯坦质能方程与核能释放', latex: '\\Delta E = \\Delta m\\,c^2, \\quad 1\\,\\text{u} \\leftrightarrow 931.5\\,\\text{MeV}', condition: '质量亏损并非质量凭空消失，而是静质量随结合能释放转化为辐射/动能对应的质量' },
      { name: '比结合能与核稳定度', latex: '\\frac{E_B}{A} = \\frac{(Zm_p + Nm_n - M_{\\text{核}})c^2}{A}', condition: '比结合能越大原子核越稳定；中等质量核 ⁵⁶Fe 处于曲线最高峰最稳定' },
      { name: '典型重核裂变与轻核聚变方程', latex: '{}^{235}_{92}\\text{U} + {}^{1}_{0}\\text{n} \\to {}^{144}_{56}\\text{Ba} + {}^{89}_{36}\\text{Kr} + 3{}^{1}_{0}\\text{n}, \\quad {}^{2}_{1}\\text{H} + {}^{3}_{1}\\text{H} \\to {}^{4}_{2}\\text{He} + {}^{1}_{0}\\text{n}', condition: '反应前后核子数（质量数）与电荷数严格守恒，产物总比结合能升高故放能' },
    ],
    variables: [
      { symbol: 'A', name: '核子数（质量数）', unit: '整数', meaning: '比结合能曲线横坐标，A = 56（铁）为全周期表最稳定顶峰' },
      { symbol: 'E_B / A', name: '比结合能', unit: 'MeV/核子', meaning: '拆散一个核子平均所需能量，产物高于反应物即对外放能' },
      { symbol: '\\Delta m', name: '质量亏损', unit: 'u / kg', meaning: '反应前总静质量减去反应后总静质量，严格大于零时释放核能' },
    ],
    derivation: [
      { title: '1. 为何裂变与聚变都能放出巨大核能？', detail: '在比结合能曲线上，重核（如 ²³⁵U）在右侧斜坡、轻核（如 ²H/³H）在左侧陡坡；裂变向左爬坡、聚变向右爬坡，两者都朝更稳定的 ⁵⁶Fe 峰顶攀升，故总结合能增大、必然释放能量！', latex: '\\Delta E = E_{B,\\text{末}} - E_{B,\\text{初}} > 0' },
      { title: '2. 聚变单核子释能远超裂变', detail: '左侧轻核比结合能坡度极陡（氘氚聚变生成极稳定的 ⁴He 凸起，单核子跃升约 3.5 MeV），而右侧重核裂变单核子仅抬升约 0.9 MeV，故等质量聚变放能约为裂变的 4 倍。', latex: '\\Delta(E_B/A)_{\\text{聚变}} \\approx 3.5\\,\\text{MeV} > \\Delta(E_B/A)_{\\text{裂变}} \\approx 0.9\\,\\text{MeV}' },
      { title: '3. 链式反应临界体积与热核聚变门槛', detail: '重核裂变放出 2–3 个中子需达到临界体积以维持链式反应；轻核聚变需数千万度高温克服质子库仑斥力才能发生。', latex: 'k_{\\text{增殖}} \\ge 1 \\;(\\text{链式反应})' },
    ],
    demoSteps: [
      { stage: '攀登比结合能高峰', action: '在「比结合能曲线」模式下拖动蓝点巡检 ²H、⁴He（显著凸起）、⁵⁶Fe（顶峰）与 ²³⁵U，一图讲透裂变与聚变为何都能放能。', prompt: '结合能越大是不是原子核就越稳定？（区分总结合能与比结合能！）' },
      { stage: '裂变与聚变动态核对', action: '依次切至「²³⁵U 裂变」与「氘氚聚变」模式拖动进度点，实时核对电荷数、质量数守恒与单核子释能倍数差。' },
      { stage: '质能守恒纠偏', action: '强调“质量亏损”是静质量转化为粒子动能和光子能量，总能量与相对论总质量依然严格守恒。' },
    ],
  },

  // === 高考专题补缺 6 模型（6 台） ===
  'gk-mech-incline-pulley-system': {
    formulas: [
      { name: '整体法求系统加速度', latex: 'a = \\frac{F_{\\text{外合}}}{m_A + m_B}', condition: '两物体加速度大小相等（共线或绳拉展开）时优先列整体方程消去未知内力' },
      { name: '水平双物块内力与 μ 无关定理', latex: 'N_{AB} = \\frac{m_B}{m_A + m_B} F', condition: '两物块与地面动摩擦因数相同时，内力 N_AB 严格按质量比分配，与 μ 及倾角 θ 均无关！' },
      { name: '斜面定滑轮悬挂加速度与绳张力', latex: 'a = \\frac{m_B g - m_A g(\\sin\\theta + \\mu\\cos\\theta)}{m_A + m_B}, \\quad T = m_B(g - a)', condition: '加速下落侧 B 处于失重态（T < m_B g），仅静止或匀速时才有 T = m_B g' },
    ],
    variables: [
      { symbol: 'F', name: '水平外推力', unit: 'N', meaning: '驱动水平双物块的外部动力，按质量比分配给被动推物块 B' },
      { symbol: 'N_{AB}', name: 'A、B 间水平弹力', unit: 'N', meaning: '经典高考“内力公式”验证核心：光滑或粗糙同 μ 均恒等于 m_B F/(m_A + m_B)' },
      { symbol: 'T', name: '跨滑轮轻绳张力', unit: 'N', meaning: '斜面滑轮模式中的连接内力，加速运动时切忌误代为 m_B g' },
    ],
    derivation: [
      { title: '1. 内力公式消去 μ 的优雅证明', detail: '整体法：a = [F - μ(m_A+m_B)g]/(m_A+m_B) = F/(m_A+m_B) - μg；隔离 B：N_AB - μm_B g = m_B a，代入后 -μm_B g 项恰好完全抵消！', latex: 'N_{AB} = m_B\\!\\left(\\frac{F}{m_A+m_B} - \\mu g\\right) + \\mu m_B g = \\frac{m_B}{m_A+m_B}F' },
      { title: '2. 斜面连接体同样适用', detail: '只要两物块沿同一粗糙斜面受沿斜面恒力 F 拉动且 μ 相同，重力分力与摩擦力项同样精确抵消，内力仍为 m_B F/(m_A+m_B)。', latex: 'N_{AB} = \\frac{m_{\\text{被拉}}}{m_{\\text{总}}} F' },
      { title: '3. 滑轮系统静摩擦自锁区间', detail: '斜面滑轮静止时需检查 |m_B g - m_A g sinθ| ≤ μ m_A g cosθ，落在区间内系统自锁静止，超界才向重侧加速。', latex: '|m_B - m_A\\sin\\theta| \\le \\mu m_A\\cos\\theta' },
    ],
    demoSteps: [
      { stage: 'μ 无关性震撼验证', action: '在「水平双物块」模式下对比光滑（μ = 0）与粗糙（μ = 0.3）预设：加速度暴跌但内力读数 N_AB 纹丝不动！', prompt: '地面变粗糙了、加速度明显变小了，两块砖之间的挤压力为什么一牛顿都没变？' },
      { stage: '内力比例公式口算', action: '拖动外推力手柄 F 或改变质量比，让学生用 N_AB = [m_B/(m_A+m_B)]F 现场口算并对答案。' },
      { stage: '斜面滑轮失重张力', action: '切至「斜面定滑轮」模式，对比自锁静止（T = m_B g）与加速下滑（T < m_B g），破除绳拉力总等于悬挂重力的误区。' },
    ],
  },
  'gk-mech-bullet-block-momentum': {
    formulas: [
      { name: '系统动量守恒求共速', latex: 'mv_0 = (m + M)v_{\\text{共}} \\implies v_{\\text{共}} = \\frac{m}{m + M}v_0', condition: '光滑水平面外力为零，无论子弹嵌入还是滑块相对滑动，全过程系统总动量严格守恒' },
      { name: '能量转化与临界最小板长', latex: 'Q = f d_{\\text{相}} = \\frac{1}{2}mv_0^2 - \\frac{1}{2}(m+M)v_{\\text{共}}^2 = \\frac{Mm v_0^2}{2(m+M)} \\implies L_{\\min} = \\frac{M v_0^2}{2\\mu g(m+M)}', condition: 'L ≥ L_min 时达到共速不滑落（相对划痕 d_相 = L_min）；L < L_min 时穿出各自匀速' },
    ],
    variables: [
      { symbol: 'v_0', name: '子弹 / 滑块初速度', unit: 'm/s', meaning: '决定总动量与临界最小板长 L_min（正比于 v₀²）' },
      { symbol: 'L, L_{\\min}', name: '木板实际长与最小不滑落板长', unit: 'm', meaning: '核心临界分水岭：决定最终是「共速嵌入」还是「穿出分离」' },
      { symbol: 'd_{\\text{相}}', name: '相对滑行划痕长度', unit: 'm', meaning: '等于 v-t 图中两速度线围成的三角形（共速）或梯形（穿出）面积' },
    ],
    derivation: [
      { title: '1. 约化质量速算系统最大产热', detail: '代入 v_共 化简动能损失，得最大生热 Q_max = ½ [mM/(m+M)] v₀²；与阻力做功 f·L_min = μmg·L_min 联立，直接秒解临界板长 L_min。', latex: 'L_{\\min} = \\frac{M v_0^2}{2\\mu g(m + M)}' },
      { title: '2. 子弹/木块各自对地位移对账', detail: '滑块受阻力减速：-f x_块 = ½m v_共² - ½m v₀²；木板受摩擦力加速：f x_板 = ½M v_共²；两式相加自动导出 -f(x_块 - x_板) = ΔE_k 总！', latex: 'x_{\\text{块}} - x_{\\text{板}} = d_{\\text{相}}' },
      { title: '3. 穿出工况的两方程联立', detail: '当 L < L_min 时未共速即穿出，需联立动量守恒 mv₀ = mv₁ + Mv₂ 与能量守恒 ½mv₀² = ½mv₁² + ½Mv₂² + fL 求解穿出末速。', latex: 'fL = \\frac{1}{2}mv_0^2 - \\frac{1}{2}mv_1^2 - \\frac{1}{2}Mv_2^2' },
    ],
    demoSteps: [
      { stage: '临界板长三态对照', action: '依次对比 L > L_min（共速留板）、L = L_min（刚好滑到右端共速）与 L < L_min（穿出分离）三种工况。', prompt: '整个过程中木块和滑块各自机械能守恒吗？系统总动量呢？' },
      { stage: '划痕面积几何验证', action: '核对画布木板上的灼热划痕长度 d_相 与右侧 v-t 图像阴影面积及能量柱生热 Q 的严格自洽。' },
      { stage: '拖拽跨越临界线', action: '直接在画布拖动木板右端长度手柄 L 或初速度手柄 v₀，观察状态标签在「共速嵌入」与「穿出滑落」间实时跃迁。' },
    ],
  },
  'gk-em-dynamic-circuit-bridge': {
    formulas: [
      { name: '惠斯通电桥平衡条件', latex: 'U_{AB} = \\varphi_A - \\varphi_B = 0 \\iff R_1 R_4 = R_2 R_3', condition: '平衡时桥路两点等电势，跨接其间的灵敏电流计无电流、电容器不带电' },
      { name: '含内阻桥臂电势差与电容电量', latex: 'U_{AB} = U_{\\text{路}}\\left(\\frac{R_2}{R_1+R_2} - \\frac{R_4}{R_3+R_4}\\right), \\quad Q = C U_{AB}', condition: '电容器充电极性取决于 φ_A 与 φ_B 的高低相对关系' },
      { name: '跨越平衡点极性翻转总流过电荷量', latex: '\\Delta Q = |Q_1 - Q_2| = C|U_{AB1} - U_{AB2}| = |Q_1| + |Q_2|', condition: '极板正负号翻转时先放完旧电荷再反向充入新电荷，通过电流表的总电量是绝对值相加！' },
    ],
    variables: [
      { symbol: 'R_4', name: '可调桥臂电阻', unit: 'Ω', meaning: '拖动跨越平衡阻值 R₂R₃/R₁ 即可触发电势高低互换与电容极性翻转' },
      { symbol: '\\varphi_A, \\varphi_B', name: '桥路左右节点电势', unit: 'V', meaning: '以电源负极为零电势参考，二者之差直接决定电容极板正负' },
      { symbol: 'Q, \\Delta Q', name: '电容带电量与流过电量', unit: 'μC', meaning: '高频高考易错点：反向充电时 ΔQ 为两态电量绝对值之和而非之差' },
    ],
    derivation: [
      { title: '1. 分压法秒算桥压 U_AB', detail: '稳态下电容器相当于断路，电桥退化为左右两条独立并联分压支路；取负极为零电势，直接算出 φ_A = U_路·R₂/(R₁+R₂) 与 φ_B = U_路·R₄/(R₃+R₄) 作差即可。', latex: '\\varphi_A = \\frac{R_2}{R_1+R_2}U_{\\text{路}}, \\quad \\varphi_B = \\frac{R_4}{R_3+R_4}U_{\\text{路}}' },
      { title: '2. 为什么极性翻转电荷量要相加？', detail: '设左板先带 +10 μC 后变为 -6 μC，左板必须先流走 10 μC 归零，再继续流走 6 μC 才带 -6 μC，总共流过导线 16 μC（ΔQ = |Q_初 - Q_末|）。', latex: '\\Delta Q = |Q_{\\text{初}} - Q_{\\text{末}}|' },
      { title: '3. 非理想电源内阻 r 联动效应', detail: '当 r > 0 时调节 R₄ 不仅改变右臂分压，还会改变总外阻与路端电压 U_路，连带影响左臂电势 φ_A！', latex: 'U_{\\text{路}} = \\frac{R_{\\text{外}}}{R_{\\text{外}} + r} E' },
    ],
    demoSteps: [
      { stage: '跨越平衡零点', action: '左右拖动右下角绿色 R₄ 手柄缓缓穿过平衡阻值，盯着 A/B 电势互换、曲线穿零与电容极板正负号翻转。', prompt: '电容左极板从 +12 μC 变成 -8 μC，这个过程中流过电桥的电荷量是 4 μC 还是 20 μC？' },
      { stage: '平衡条件速算', action: '切换至平衡预设，验证对角乘积 R₁R₄ = R₂R₃ 时桥压严格归零。' },
      { stage: '内阻联动进阶', action: '切至「大内阻」预设再次拖动 R₄，提醒学生注意左臂 φ_A 也随之轻微浮动的高考陷阱。' },
    ],
  },
  'gk-em-particle-magnetic-boundary': {
    formulas: [
      { name: '缩放圆（定方向变速率）相切临界', latex: 'R(1 + \\sin\\theta) = d \\;(\\text{斜入射条形场}), \\quad R = \\frac{mv}{qB}', condition: '圆心沿入射速度垂线滑动，圆与边界相切即最大不出界临界速率' },
      { name: '旋转圆（定速率变方向）最大弦长包络', latex: 'L_{\\max} = 2R, \\quad \\text{包络边界半径 } = 2R', condition: '所有不同角度入射粒子的圆心分布在半径为 R 的圆上，能到达的最远边界距入射点 2R' },
      { name: '圆形磁场磁聚焦与磁发散', latex: 'R = R_B \\implies \\text{平行入射必同点射出，一点发散必平行射出}', condition: '两圆半径相等构成菱形几何，入射方向改变但出射点或出射方向锁定唯一' },
    ],
    variables: [
      { symbol: 'R, R_B', name: '轨迹半径与圆形磁场半径', unit: 'm', meaning: '磁聚焦成立的充要几何条件是 R = R_B' },
      { symbol: 'd', name: '条形磁场边界宽度', unit: 'm', meaning: '缩放圆相切判据中的核心空间尺度' },
      { symbol: '\\theta', name: '入射速度偏角', unit: '°', meaning: '旋转圆中连续扫描方向形成半径 2R 的红色外包络' },
    ],
    derivation: [
      { title: '1. 缩放圆相切几何方程', detail: '速度方向固定而增大速率，轨迹圆按比例膨胀；设入射角与边界夹角或法线夹角 θ，由圆心到边界距离等于半径 R 立即写出临界半径。', latex: 'R_{\\text{切}} = \\frac{d}{1 + \\sin\\theta}' },
      { title: '2. 旋转圆“圆心圆 + 2R 包络”', detail: '速率定则半径 R 定，改变发射角等价于把刚性半径圆绕入射点 O 旋转；任意点距 O 最远为直径 2R，故粒子扫过区域边界是以 O 为圆心、2R 为半径的圆弧。', latex: 'r_{\\text{包络}} = 2R' },
      { title: '3. 磁聚焦菱形全等证明', detail: '设磁场圆心 O_B、轨迹圆心 O_轨、入射点 A、出射点 P；当 R = R_B 时四边 O_B A = O_B P = O_轨 A = O_轨 P = R 构成菱形，故 O_轨 P ∥ O_B A，出射速度必平行固定方向！', latex: 'O_B A = O_B P = O_{\\text{轨}} A = O_{\\text{轨}} P = R' },
    ],
    demoSteps: [
      { stage: '缩放圆相切突变', action: '在「缩放圆」模式下拖长黄色速度矢量手柄越过相切边界，直观看到圆心角与在场时间在穿透瞬间断崖式跌落。', prompt: '为什么刚好相切不穿出的粒子，在磁场里停留的时间反而比刚穿出的粒子长得多？' },
      { stage: '旋转圆 2R 包络', action: '切至「旋转圆」模式，旋转速度方向手柄验证所有轨迹簇全部被红色 2R 包络半圆严密兜住，且打到最远点时弦长恰为直径。' },
      { stage: '磁聚焦菱形验证', action: '切至「磁聚焦」模式确认 R = R_B 时多角度粒子严丝合缝平行射出，再微调边界半径 R_B 破坏等半径演示立刻发散。' },
    ],
  },
  'gk-optics-thin-lens-mirror-combo': {
    formulas: [
      { name: '水下点光源透光圆半径与面积', latex: '\\sin C = \\frac{1}{n}, \\quad R = H\\tan C = \\frac{H}{\\sqrt{n^2 - 1}}, \\quad S = \\frac{\\pi H^2}{n^2 - 1}', condition: '水面入射角超过临界角 C 的光线全反射折返水底，上方仅见半径 R 的明亮透光圆' },
      { name: '近轴视深公式', latex: 'h_{\\text{视}} = \\frac{H}{n}', condition: '正上方小视角俯视水底物体，折射使物体看起来比实际深度更浅（约 3/4 水深）' },
      { name: '高斯薄透镜成像公式与放大率', latex: '\\frac{1}{u} + \\frac{1}{v} = \\frac{1}{f}, \\quad m = \\left|\\frac{v}{u}\\right| = \\frac{f}{|u - f|}', condition: '2f 分大小、f 分虚实；实像倒立在异侧，虚像正立在同侧' },
    ],
    variables: [
      { symbol: 'H, n', name: '光源水深与液体折射率', unit: 'm, 无量纲', meaning: '共同决定全反射临界角 C、透光圆半径 R 及视深 h_视' },
      { symbol: 'u, v, f', name: '物距、像距与焦距', unit: 'cm', meaning: '决定凸透镜成像性质、像距大小与放大率 m' },
      { symbol: 'C', name: '水-空气全反射临界角', unit: '°', meaning: '水的折射率 n ≈ 4/3，临界角约 48.6°' },
    ],
    derivation: [
      { title: '1. 透光圆半径代数化简', detail: '由 sin C = 1/n 得 cos C = √(n² - 1)/n，故 tan C = 1/√(n² - 1)，乘以水深 H 即得半径 R = H/√(n² - 1)，面积 S = πH²/(n² - 1)。', latex: '\\tan C = \\frac{\\sin C}{\\sqrt{1 - \\sin^2 C}} = \\frac{1}{\\sqrt{n^2 - 1}}' },
      { title: '2. 视深小角近似证明', detail: '近轴观察时入射角与折射角极小，tan θ ≈ sin θ；由 n sin θ₁ = sin θ₂ 得 x/H_实 · n ≈ x/h_视，立刻推出 h_视 = H/n。', latex: 'h_{\\text{视}} \\approx \\frac{\\tan\\theta_1}{\\tan\\theta_2} H \\approx \\frac{\\sin\\theta_1}{\\sin\\theta_2} H = \\frac{H}{n}' },
      { title: '3. 凸透镜成实像最小物像距 4f', detail: '物像间距 L = u + v = u + uf/(u-f) = u²/(u-f)；由均值不等式当 u = v = 2f 时取最小值 L_min = 4f。', latex: 'L_{\\min} = (u + v)_{\\min} = 4f \\quad (u = v = 2f)' },
    ],
    demoSteps: [
      { stage: '水下透光圆实测', action: '在「水下点光源」模式下上下拖动光源深度手柄 H，观察绿色透光圆直径与临界全反射红线同步缩放。', prompt: '如果向水里滴入折射率更大的透明油层或换高折射率液体，透光圆会变大还是变小？' },
      { stage: '凸透镜跨 2f 与 f 扫描', action: '切至「薄凸透镜」模式，向右连续拖动物距手柄 u 依次跨过 2f（等大实像）与 f（平行光不成像 → 正立放大虚像）。' },
      { stage: '物像间距极值核对', action: '停在 u = 2f 处核对 u + v = 4f，解释为什么光具座长度小于 4f 时光屏上永远承接不到清晰实像。' },
    ],
  },
  'gk-thermo-pv-cycle-work': {
    formulas: [
      { name: '理想气体三图互译基准方程', latex: '\\frac{pV}{T} = nR \\implies p = \\frac{nR}{V}T', condition: 'P-T 图中过原点的斜直线为等容线，且斜率 k = nR/V 越大对应体积 V 越小' },
      { name: '闭合循环净功与热力学第一定律', latex: 'W_{\\text{净}} = \\oint p\\,dV, \\quad \\Delta U_{\\text{环}} = 0 \\implies Q_{\\text{净}} = W_{\\text{对外}}', condition: 'P-V 图顺时针循环对外做正功（净吸热，热机）；逆时针外界做正功（净放热，制冷机）' },
      { name: 'P-V 斜线段温度极值陷阱', latex: 'p = -kV + b \\implies T = \\frac{pV}{nR} = \\frac{-kV^2 + bV}{nR}', condition: 'P-V 图中连接两点的负斜率直线段温度呈开口向下的抛物线——中点温度高于两端（先升后降）！' },
    ],
    variables: [
      { symbol: 'W_{\\text{净}}', name: '整循环净功', unit: 'J', meaning: '严格等于左侧 P-V 闭合回路围成的有向面积（顺正逆负）' },
      { symbol: 'Q_{\\text{净}}', name: '整循环净吸热', unit: 'J', meaning: '回到初态内能变化为零，故净吸热数值严格等于对外净功' },
      { symbol: 'T_{\\max}', name: '斜线过程最高温度', unit: 'K', meaning: '出现在斜线段与双曲线等温线相切的切点处，绝非端点' },
    ],
    derivation: [
      { title: '1. 矩形循环 P-V → P-T 精确映射', detail: '两条等容竖线映射为 P-T 图中两条过原点的射线（小体积更陡、大体积更缓），两条等压横线映射为水平线段，整体围成梯形。', latex: 'V_1 < V_2 \\implies k_{V_1} > k_{V_2}' },
      { title: '2. 斜线过程温度“先升后降”证明', detail: '沿负斜率直线 p + kV = b，乘积 pV = V(b - kV) 是关于 V 的二次函数，在直线中点（p = b/2, V = b/(2k)）取极大值，故在 P-T 图中必弯曲成外凸抛物弧！', latex: 'T(V) = \\frac{bV - kV^2}{nR} \\implies T_{\\max}\\text{ 在 } V = \\frac{b}{2k}' },
      { title: '3. 顺时针热机与逆时针制冷对比', detail: '顺时针膨胀段压强高于压缩段，对外做功大于外界做功，净效果吸热对外做功；逆时针相反，需外界做功把热量净排出。', latex: 'W_{\\text{顺}} > 0 \\;(\\text{净吸热}), \\quad W_{\\text{逆}} < 0 \\;(\\text{净放热})' },
    ],
    demoSteps: [
      { stage: '矩形循环双图互译', action: '先在「矩形循环」模式下拖动黄色拐角手柄，同步观察右侧 P-T 梯形两条过原点等容射线斜率随体积反比摆动。' },
      { stage: '揭秘斜线温度最高点', action: '切至「三角形斜线循环」预设，重点指出左侧一条直线段在右侧 P-T 图中竟弯成明显外凸抛物弧。', prompt: '如果斜线两端点的温度恰好相等，从起点走到终点气体内能是一直不变的吗？' },
      { stage: '顺逆循环吸放热反转', action: '一键切换循环方向（顺时针 ↔ 逆时针），对照净功面积与净吸热正负号同时翻转。' },
    ],
  },
};
