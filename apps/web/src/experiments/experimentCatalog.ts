export type ExperimentTrack = 'junior' | 'competition';

export interface ExperimentDefinition {
  /** Stable experiment ID independent of display title or ordering. */
  readonly id: string;
  readonly track: ExperimentTrack;
  readonly code: string; // 'J01' .. 'J10', 'C01' .. 'C10'
  readonly title: string;
  readonly modelId: string;
  readonly presetId: string;
  readonly comparePresetIds?: readonly string[];
  /** Pure physics module backing this experiment when extending existing native engines. */
  readonly physicsCoreModule?: string;
  readonly question: string;
  readonly steps: readonly string[];
  readonly expectedSummary: string;
  readonly boundaryNote: string;
  readonly variables: readonly string[];
}

/**
 * Lightweight experiment registry populated in S5 and remediated in V6 Review R1:
 * - J01-J10: Junior high physics experiments (10 independent entries)
 * - C01-C10: Competition physics experiments (10 independent entries)
 * Every entry binds to an authentic native model, real preset, and real paramSchema keys.
 * Kept plugin-free so App.tsx and catalog views stay within the initial bundle budget.
 */
export const EXPERIMENT_CATALOG: readonly ExperimentDefinition[] = [
  // === 初中 J01-J10 ===
  {
    id: 'exp-j01-lever-balance',
    track: 'junior',
    code: 'J01',
    title: '杠杆平衡条件探究',
    modelId: 'junior-lever-balance',
    presetId: 'balanced-2n-3n',
    comparePresetIds: ['along-rod-zero-torque', 'unbalanced-fulcrum-shift'],
    physicsCoreModule: '@physforge/physics-core#evaluateLeverBalance',
    question: '当力作用线经过支点或沿杆方向时，力矩如何变化？两侧力×力臂满足什么关系时杠杆水平平衡？',
    steps: ['拖动支点或左右挂点观察垂直力臂变化', '验证 2 N×0.30 m 与 3 N×0.20 m 水平平衡', '切换沿杆施力（90°）验证零力矩'],
    expectedSummary: '忽略杆重时 2 N×0.30 m 与 3 N×0.20 m 合力矩为零，沿杆施力转矩为零，移支点后向重侧倾斜。',
    boundaryNote: '轻质刚性直杆，忽略杆重与转轴摩擦。',
    variables: ['fulcrumX', 'leftForceN', 'leftArmM', 'leftAngleDeg', 'rightForceN', 'rightArmM'],
  },
  {
    id: 'exp-j02-pulley-system',
    track: 'junior',
    code: 'J02',
    title: '滑轮组省力与绳端位移关系',
    modelId: 'junior-pulley-system',
    presetId: 'two-strand-ideal-100n',
    comparePresetIds: ['two-strand-with-movable-weight', 'fixed-pulley-n1'],
    physicsCoreModule: '@physforge/physics-core#evaluatePulleySystem',
    question: '两股绳子承重提升 100 N 重物时，理想拉力与拉绳距离分别是多少？加入动滑轮自重如何影响机械效率？',
    steps: ['设置承重股数 n=2 与理想轻滑轮', '提升 0.20 m 观察拉绳距离 0.40 m 与拉力 50 N', '切换计入 20 N 动滑轮自重比较拉力与效率'],
    expectedSummary: '理想 2 股提 100 N 需 50 N 拉力、提升 0.20 m 拉绳 0.40 m；加动滑轮自重 20 N 时需 60 N、效率 83.3%。',
    boundaryNote: '不计绳重与轴摩擦；定滑轮（n=1）不计动滑轮自重。',
    variables: ['supportingStrands', 'loadWeightN', 'movablePulleyWeightN', 'liftHeightM'],
  },
  {
    id: 'exp-j03-buoyancy-archimedes',
    track: 'junior',
    code: 'J03',
    title: '阿基米德浮力与排水实验',
    modelId: 'junior-buoyancy-archimedes',
    presetId: 'water-100cm3-submerged',
    comparePresetIds: ['deep-submerge-constant-buoyancy', 'wood-block-floating', 'neutral-suspension'],
    physicsCoreModule: '@physforge/physics-core#evaluateArchimedesBuoyancy',
    question: '物体完全浸没在均匀液体中后，浮力是否随深度继续增大？漂浮、悬浮、下沉的密度条件是什么？',
    steps: ['取水密度 1000 kg/m³、排液 100 cm³ 读取浮力 0.98 N', '切换深水完全浸没验证浮力恒为 0.98 N', '切换木块自由漂浮验证 F浮 = G 与浸入比 ρ物/ρ液'],
    expectedSummary: 'ρ液=1000 kg/m³、V排=100 cm³、g=9.8 m/s² 时浮力严格为 0.98 N，完全浸没后与深度无关。',
    boundaryNote: '假设液体不可压缩且均匀，忽略表面张力与空气浮力。',
    variables: ['mode', 'liquidDensityKgM3', 'objectDensityKgM3', 'objectVolumeCm3', 'submergedFraction', 'depthM'],
  },
  {
    id: 'exp-j04-liquid-pressure',
    track: 'junior',
    code: 'J04',
    title: '液体压强与深度关系',
    modelId: 'junior-liquid-pressure',
    presetId: 'water-20cm-1960pa',
    comparePresetIds: ['vessel-shape-compare', 'communicating-vessels'],
    physicsCoreModule: '@physforge/physics-core#evaluateHydrostaticPressure',
    question: '同种静止液体同一深度的表压是否与容器形状有关？水深 0.20 m 处表压是多少？',
    steps: ['读取水深 0.20 m 处表压 1960 Pa 与 U 形管高度差', '拖动探头至液面验证表压 0 Pa', '切换容器形状与连通器比较等深表压与液位'],
    expectedSummary: '水深 0.20 m 时表压 p=ρgh=1960 Pa（g=9.8 m/s²），自由液面表压为零，与容器形状无关。',
    boundaryNote: '仅计表压（不含大气压），适用开口静止不可压缩均匀液体。',
    variables: ['vesselShape', 'liquidDensityKgM3', 'depthM'],
  },
  {
    id: 'exp-j05-spring-scale',
    track: 'junior',
    code: 'J05',
    title: '弹簧测力计原理与胡克定律',
    modelId: 'tb-b1-hooke-spring',
    presetId: 'single-hooke',
    comparePresetIds: ['stiff-spring', 'series-springs', 'parallel-springs'],
    question: '在弹性限度内，弹簧伸长量与拉力之间是什么关系？串联和并联弹簧等效刚度如何变化？',
    steps: ['挂载 2 个 0.5 kg 钩码（mg=9.8 N）等待阻尼平衡', '核验 k=40 N/m 时平衡伸长量 Δx=0.245 m', '切换 k=80 N/m 与串并联预设对比伸长量'],
    expectedSummary: '线性区 F=kΔx，k=40 N/m 挂 9.8 N 平衡伸长 0.245 m；串联等效刚度减半，并联翻倍。',
    boundaryNote: '复用胡克定律原生底座（最多 6 钩码）。教学线性量程按总载荷 20 N 标示，超过该范围会显示超量程警告，不能继续线性外推胡克定律；当前未内置单独调零手柄。',
    variables: ['k1', 'hookCount', 'config'],
  },
  {
    id: 'exp-j06-friction-inquiry',
    track: 'junior',
    code: 'J06',
    title: '静摩擦与滑动摩擦探究',
    modelId: 'tb-b1-friction-transition',
    presetId: 'static-equilibrium',
    comparePresetIds: ['ramp-transition', 'heavy-normal-force', 'smooth-surface'],
    question: '拉力小于最大静摩擦力时摩擦力等于多少？起滑瞬间和匀速滑动时摩擦力如何变化？',
    steps: ['默态 m=3 kg、μs=0.5、μk=0.35，观察 10 N 拉力下静摩擦等于 10 N', '切换斜坡递增预设见证突破 f_max=14.7 N 突降至 f_k=10.3 N', '对比不同正压力、摩擦因数与教材改进抽板装置'],
    expectedSummary: '静止时静摩擦等于外拉力（10 N < 14.7 N），突破 f_max 后滑动摩擦恒为 μkN≈10.3 N。',
    boundaryNote: '引擎强制保证 μk ≤ μs。',
    variables: ['pullForceN', 'muStatic', 'muKinetic'],
  },
  {
    id: 'exp-j07-series-parallel',
    track: 'junior',
    code: 'J07',
    title: '串并联电路电流与电压规律',
    modelId: 'junior-series-parallel',
    presetId: 'series-6v-6ohm-6ohm',
    comparePresetIds: ['parallel-6v-6ohm-6ohm', 'switch-open-zero-current', 'short-circuit-warning'],
    question: '两只 6 Ω 电阻接在理想 6 V 电源上，串联与并联的总电流分别是多少？',
    steps: ['查看理想 6 V 串联两只 6 Ω 总电流 0.50 A、分压各 3.00 V', '切换并联观察干路 2.00 A 与两支路各 1.00 A', '切换开关断开（0 A）与短路告警'],
    expectedSummary: '理想 6 V + 两只 6 Ω：串联总电流 0.50 A，并联总电流 2.00 A（各支路 1.00 A），满足 KCL/KVL。',
    boundaryNote: '理想电源（r=0）零欧姆短路无有限解，显式告警提示断开开关。',
    variables: ['topology', 'emfV', 'r1Ohm', 'r2Ohm', 'switchClosed', 'shortFault'],
  },
  {
    id: 'exp-j08-ohms-law',
    track: 'junior',
    code: 'J08',
    title: '欧姆定律与 I–U 特性探究',
    modelId: 'junior-ohms-law',
    presetId: 'fixed-10ohm-iu-curve',
    comparePresetIds: ['fixed-20ohm-compare', 'manual-blank-10ohm', 'zero-resistance-limit'],
    question: '保持电阻为 10 Ω 不变，横轴 U、纵轴 I 图像斜率是多少？换阻值后数据如何处理？',
    steps: ['在 10 Ω 下核验 3 V 对应 0.30 A 与拟合斜率 0.100 A/V', '调节电压点击“采集 (U, I) 点”记录数据', '切换 20 Ω 确认旧组归档、不混用拟合直线'],
    expectedSummary: '定值电阻 I = U/R，10 Ω 时 3 V→0.30 A、斜率 0.100 A/V；切换电阻自动分组清空活动拟合。',
    boundaryNote: 'R = 0 Ω 时显式短路保护，禁止除零输出无穷大。',
    variables: ['resistanceOhm', 'voltageV', 'sampleInit'],
  },
  {
    id: 'exp-j09-plane-mirror',
    track: 'junior',
    code: 'J09',
    title: '平面镜成像与反射对称',
    modelId: 'junior-plane-mirror',
    presetId: 'vertical-030m-symmetric',
    comparePresetIds: ['rotated-mirror-30deg', 'finite-mirror-outside-fov'],
    question: '物距为 0.30 m 时像距和物像距离分别是多少？旋转平面镜后虚像是否仍关于镜面对称？',
    steps: ['查看物距 0.30 m 时像距 0.30 m、垂足及虚线反向延长线', '切换斜置 30° 镜面验证对称与垂直关系', '切换有限镜面视野外预设区分像的存在性与可见范围'],
    expectedSummary: '平面镜成等大正立虚像，d像 = d物（0.30 m → 物像距 0.60 m），旋转后严格对称，可见性受有限镜面截获条件约束。',
    boundaryNote: '理想薄平面镜几何反射模型，区分虚像几何存在与有限镜面反射视野。',
    variables: ['objectX', 'objectY', 'mirrorAngleDeg', 'mirrorHalfLength', 'eyeX', 'eyeY'],
  },
  {
    id: 'exp-j10-convex-lens',
    track: 'junior',
    code: 'J10',
    title: '凸透镜成像规律',
    modelId: 'gk-optics-thin-lens-mirror-combo',
    presetId: 'lens-real-magnified',
    comparePresetIds: ['lens-virtual-magnifier'],
    question: '物距从 u > 2f 移至 u = f 再到 u < f 时，像距、大小与虚实如何变化？',
    steps: ['默认 f=20 cm、u=30 cm 读取倒立放大 2 倍实像 v=+60 cm、M=−2，光屏移至 60 cm 清晰承接', '移至焦点 u=f=20 cm 观察出射光线严格平行无有限像，再测近焦 u=22/18 cm', '切换 u=12 cm < f 预设观察正立放大 2.5 倍虚像 v=−30 cm（光屏不可承接）'],
    expectedSummary: 'f=20 cm, u=30 cm → v=+60 cm（M=−2 倒立实像）；f=10 cm, u=30 cm → v=+15 cm（M=−0.5）；u=f 平行出射无有限像；u<f 成正立虚像不可承接。',
    boundaryNote: '薄透镜近轴近似底座，精确区分 u=f（|u−f|≤10⁻⁶ cm）与近焦有限像；含可移动光屏位置 s 与真实光线裁剪。',
    variables: ['focalLengthCm', 'objectDistCm', 'screenDistCm'],
  },

  // === 竞赛 C01-C10 ===
  {
    id: 'exp-c01-spring-dangle-stick',
    track: 'competition',
    code: 'C01',
    title: '弹簧悬挂刚性细棒耦合振动',
    modelId: 'comp-spring-dangle-stick',
    presetId: 'coupled-eccentric-swing',
    comparePresetIds: ['vertical-equilibrium', 'pure-vertical-oscillation', 'inertia-compare-ends'],
    physicsCoreModule: '@physforge/physics-core#stepDangleStick',
    question: '均匀刚杆一端由无质量弹簧悬挂时，平动与转动如何耦合？竖直平衡伸长量与小扰动纯竖直周期是多少？',
    steps: ['拖动杆端或质心后释放，观察弹簧力、力矩与 (Δθ, ω) 相轨迹', '切换竖直静平衡验证 Δℓ = mg/k 且 τ = 0', '对比均匀杆与两端集中惯量预设验证角加速度变化与杆长/能量守恒'],
    expectedSummary: '均匀杆 I=mL²/12，纯竖直平衡伸长 mg/k，周期 2π√(m/k)，耦合摆动相对能量误差 < 1e-5 且杆长恒定。',
    boundaryNote: '|b-a| → 0 时弹簧方向奇异，引擎显式标记 singular 并安全停驻。',
    variables: ['massKg', 'lengthM', 'stiffnessK', 'restLengthM', 'inertiaFactor', 'initOffsetX', 'initAngleOffsetDeg'],
  },
  {
    id: 'exp-c02-chaos-double-pendulum',
    track: 'competition',
    code: 'C02',
    title: '混沌双摆与初值敏感性',
    modelId: 'comp-chaos-normal-coriolis',
    presetId: 'chaos-double-pendulum',
    question: '微小初值扰动（δθ₀=10⁻⁴ rad）如何随时间放大并导致双摆轨迹指数分离？',
    steps: ['运行双初值对照并观察分离过程', '检查机械能守恒误差', '对比同初值确定性复现'],
    expectedSummary: '短时收敛一致、同初值严格可复现，长时允许蝴蝶效应分离但能量保持守恒阈值内。',
    boundaryNote: '长时混沌不对两轨迹做像素级相等判据。',
    variables: ['mode', 'theta1Deg', 'theta2Deg'],
  },
  {
    id: 'exp-c03-rigid-rolling-slip',
    track: 'competition',
    code: 'C03',
    title: '刚体平动打滑转纯滚',
    modelId: 'comp-rigid-rolling-slip',
    presetId: 'solid-sphere-slip-to-roll',
    comparePresetIds: ['bowling-backspin-return', 'four-rigid-bodies-incline-race'],
    question: '不同转动惯量的刚体在同斜面纯滚动时加速度有何区别？打滑转纯滚临界时刻是什么？',
    steps: ['运行实心球打滑转纯滚', '验证纯滚瞬间 v = ωR', '对比四刚体斜面竞速'],
    expectedSummary: '实心球水平滑转滚 t_c=2v₀/(7μg), v_c=5v₀/7；斜面纯滚 a=g sinθ/(1+I/mR²)。',
    boundaryNote: '刚体不变形，静摩擦足够时无滑移耗散。',
    variables: ['shape', 'muK', 'inclineDeg'],
  },
  {
    id: 'exp-c04-normal-modes-beat',
    track: 'competition',
    code: 'C04',
    title: '耦合双振子简正模与拍频',
    modelId: 'comp-chaos-normal-coriolis',
    presetId: 'coupled-normal-modes-beat',
    question: '同相、反相简正模的角频率分别是多少？单端激励为何会出现能量周期性拍频传递？',
    steps: ['运行单端激励观察能量交替传递', '核验 ω₁=√(k/m) 与 ω₂=√((k+2kc)/m)', '令 kc=0 验证无能量传递'],
    expectedSummary: '对称耦合双振子满足解析本征频率 √(k/m) 与 √((k+2kc)/m)，总能量守恒。',
    boundaryNote: '等质量线性弹簧近似。',
    variables: ['springKw', 'springKc', 'normalExcite'],
  },
  {
    id: 'exp-c05-coriolis-frame',
    track: 'competition',
    code: 'C05',
    title: '科里奥利力与双参考系对照',
    modelId: 'comp-chaos-normal-coriolis',
    presetId: 'coriolis-rotating-disk',
    question: '为什么旋转圆盘观察者看到曲线偏转，而地面惯性系中物体做匀速直线运动？',
    steps: ['观察地面系与旋转圆盘双视口', '切换旋转方向观察科里奥利力反向', '令 Ω=0 验证两视口重合'],
    expectedSummary: '圆盘轨迹经逆坐标变换严格还原为地面匀速直线；Ω=0 时两图一致。',
    boundaryNote: '无界自由平面，不将参考圆视为碰撞边界。',
    variables: ['diskOmegaRadps', 'puckSpeedMps'],
  },
  {
    id: 'exp-c06-nonlinear-oscillation',
    track: 'competition',
    code: 'C06',
    title: '非线性大角单摆与受迫共振',
    modelId: 'mech-shm-resonance',
    presetId: 'large-angle-nonisochronous',
    comparePresetIds: ['small-angle-pendulum-reference', 'damped-phase-spiral', 'forced-resonance-peak'],
    question: '大角度单摆的周期如何偏离小角公式 2π√(l/g)？阻尼受迫共振峰出现在什么条件？',
    steps: ['对比 2° 小角与 60° 大角摆', '观察阻尼相空间螺线收敛', '扫描驱动频率观察共振峰'],
    expectedSummary: '小角趋于 2π√(l/g)，大角周期明显变长；无驱动阻尼机械能单调不增。',
    boundaryNote: '参考圆仅属线性理论近似。',
    variables: ['initialAngleDeg', 'dampingGamma', 'driveOmega'],
  },
  {
    id: 'exp-c07-composite-em-field',
    track: 'competition',
    code: 'C07',
    title: '三段复合电磁场与临界磁场',
    modelId: 'gk-em-three-stage-combo-field',
    presetId: 'standard-three-stage',
    comparePresetIds: ['critical-tangent-bmin', 'return-to-deflect-field', 'dual-isotope-compare'],
    question: '加速、偏转、有界磁场三段衔接中，磁感应强度多大时粒子刚好与右边界相切？',
    steps: ['运行标准三段场轨迹', '切换临界相切 B_min 预设', '验证撞板立即终止且纯磁场动能守恒'],
    expectedSummary: 'Boris 推进器下纯磁场动能相对误差 < 1e-6，撞板精确终止无空转。',
    boundaryNote: '忽略重力与辐射阻尼。',
    variables: ['uAccelV', 'uDeflectV', 'bFieldT'],
  },
  {
    id: 'exp-c08-rlc-oscillation',
    track: 'competition',
    code: 'C08',
    title: 'LC 电磁振荡与 RLC 串联谐振',
    modelId: 'em-lc-rlc-oscillation',
    presetId: 'rlc-series-resonance-peak',
    comparePresetIds: ['lc-free-energy-exchange', 'rlc-damped-decay', 'rlc-critical-decay'],
    question: '何时出现 RLC 串联电流谐振峰？欠阻尼、临界阻尼、过阻尼波形如何区分？',
    steps: ['观察理想 LC 电场能与磁场能互补', '验证谐振频率 ω₀ = 1/√(LC)', '切换阻尼状态比较能量耗散'],
    expectedSummary: '理想 LC 周期 2π√(LC)，谐振时 X_L = X_C、电流幅值达 U_m/R。',
    boundaryNote: '线性集总元件模型。',
    variables: ['inductanceH', 'capacitanceF', 'resistanceR'],
  },
  {
    id: 'exp-c09-three-body-gravity',
    track: 'competition',
    code: 'C09',
    title: '引力三体互相施力与近遇',
    modelId: 'comp-three-body-gravity',
    presetId: 'hierarchical-massive-m3',
    comparePresetIds: ['m3-zero-limit-binary', 'mutual-figure-eight', 'close-encounter-event'],
    question: '三体互相施力时改变第三体质量 m₃ 如何影响主双体轨道与系统质心？近遇时如何避免奇点发散？',
    steps: ['观察 m₃=0.4 时主双体与质心偏移', '切换 m₃=0 极限对照二体轨道', '运行 8 字形三体与近遇碰撞保护预设检查守恒量'],
    expectedSummary: '任意两体互施等大反向万有引力，动量/角动量/能量守恒；m₃ 改变真实扰动 m₁、m₂；近遇自动加密步长并在碰撞半径安全停驻。',
    boundaryNote: '无量纲 ScaleContext (G=1)，含显式碰撞停驻半径防止 r→0 奇点发散。',
    variables: ['scenario', 'm1', 'm2', 'm3', 'collisionRadius'],
  },
  {
    id: 'exp-c10-quantum-tunneling',
    track: 'competition',
    code: 'C10',
    title: '一维波包量子隧穿与共振透射',
    modelId: 'comp-relativity-quantum-tunneling',
    presetId: 'tdse-sub-barrier-tunneling',
    comparePresetIds: ['tdse-double-barrier-resonance', 'minkowski-lorentz-twins'],
    question: '能量低于势垒高度的波包为何仍有非零透射概率？总概率归一化如何随时间保持？',
    steps: ['运行单势垒亚势垒隧穿', '观察左/中/右区域占据概率之和', '切换双势垒观察共振透射峰'],
    expectedSummary: '幺正 TDSE 演化保持总概率守恒，清楚区分势垒穿透与反射概率。',
    boundaryNote: '有限反射盒内为区域占据概率，非无限远稳态 R/T。',
    variables: ['barrierHeightV0', 'barrierWidth'],
  },
];

const EXPERIMENT_BY_ID: ReadonlyMap<string, ExperimentDefinition> = new Map(
  EXPERIMENT_CATALOG.map((exp) => [exp.id, exp])
);

export function getExperimentById(id: string): ExperimentDefinition | undefined {
  return EXPERIMENT_BY_ID.get(id);
}

export type ResolvedStartupRoute =
  | { readonly kind: 'presenter'; readonly sessionId: string }
  | { readonly kind: 'native'; readonly modelId: string; readonly presetId?: string; readonly experimentId?: string }
  | { readonly kind: 'external'; readonly extId: string }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'default' };

/**
 * Resolves startup URL parameters with deterministic V6.0 precedence:
 * 1. ?mode=presenter
 * 2. explicit ?model=... (+ optional ?preset=...)
 * 3. ?experiment=<stableId>
 * 4. ?ext=<extId>
 * 5. default studio workbench
 */
export function resolveStartupRoute(
  search: string,
  lookupExperiment: (id: string) => ExperimentDefinition | undefined = getExperimentById
): ResolvedStartupRoute {
  const query = new URLSearchParams(search);
  if (query.get('mode') === 'presenter') {
    return { kind: 'presenter', sessionId: query.get('session') ?? '' };
  }

  const hasModel = query.has('model');
  const hasPreset = query.has('preset');
  const model = query.get('model')?.trim() ?? '';
  const preset = query.get('preset')?.trim() || undefined;
  if (!model && (hasModel || hasPreset)) {
    return { kind: 'error', message: '课堂链接缺少模型 ID。' };
  }
  if (model) {
    return { kind: 'native', modelId: model, presetId: preset };
  }

  if (query.has('experiment')) {
    const expId = query.get('experiment')?.trim() ?? '';
    if (!expId) {
      return { kind: 'error', message: '实验链接缺少实验 ID。' };
    }
    const exp = lookupExperiment(expId);
    if (!exp) {
      return { kind: 'error', message: `找不到指定实验（${expId}）。` };
    }
    return {
      kind: 'native',
      modelId: exp.modelId,
      presetId: exp.presetId,
      experimentId: exp.id,
    };
  }

  if (query.has('ext')) {
    const extId = query.get('ext')?.trim() ?? '';
    if (!extId) {
      return { kind: 'error', message: '外部参考链接缺少资源 ID。' };
    }
    return { kind: 'external', extId };
  }

  return { kind: 'default' };
}
