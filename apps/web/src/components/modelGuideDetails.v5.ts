import type { ModelGuideDetail } from './modelGuideDetails.js';

export const V5_MODEL_GUIDE_DETAILS: Readonly<Record<string, ModelGuideDetail>> = {
  'gk-mech-instant-cut-acceleration': {
    formulas: [
      {
        name: '上轻绳下弹簧 · 剪断上绳瞬间',
        latex: 'a_A(0^+)=-\\frac{m_A+m_B}{m_A}g,\\quad a_B(0^+)=0',
        condition: '弹簧形变与弹力在剪断瞬间来不及改变，轻绳张力突变为零。',
      },
      {
        name: '上弹簧下轻绳 · 剪断下绳瞬间',
        latex: 'a_A(0^+)=+\\frac{m_B}{m_A}g,\\quad a_B(0^+)=-g',
        condition: '下绳张力瞬间归零，上方弹簧仍保留原平衡拉力 (m_A + m_B)g。',
      },
      {
        name: '倾斜双约束悬球 · 弹簧与轻绳对比',
        latex: 'a_{\\text{弹簧}}=g\\tan\\theta,\\quad a_{\\text{轻绳}}=g\\sin\\theta',
        condition: '剪断水平右绳瞬间：弹簧合力水平向左，轻绳合力垂直于绳切向。',
      },
    ],
    variables: [
      { symbol: 'm_A, m_B', name: '两物体质量', unit: 'kg', meaning: '决定静力平衡拉力与剪断瞬间加速度突变倍数。' },
      { symbol: 'k', name: '弹簧劲度系数', unit: 'N/m', meaning: '决定初始平衡伸长量及剪断后的振动频率。' },
      { symbol: 'F_{\\text{弹}}', name: '弹簧弹力', unit: 'N', meaning: '遵循形变连续性，在 t = 0⁻ 与 t = 0⁺ 保持相等。' },
      { symbol: 'T_{\\text{绳}}', name: '轻绳张力', unit: 'N', meaning: '可随约束破坏发生瞬时突变归零或重分配。' },
    ],
    derivation: [
      {
        title: '第一步：求剪断前静力平衡',
        detail: '在 t = 0⁻ 对系统做整体与隔离受力分析，确定各弹簧弹力与轻绳张力初值，验证平衡残差小于 10⁻⁹ N。',
        latex: '\\sum F(0^-) = 0',
      },
      {
        title: '第二步：区分刚性约束与弹性约束',
        detail: '剪断瞬间 t = 0⁺ 弹簧来不及产生宏观位移故弹力不变；轻绳/轻杆张力则立即突变至新的约束平衡值或零。',
        latex: 'F_{\\text{弹}}(0^+)=F_{\\text{弹}}(0^-),\\quad T_{\\text{剪断}}(0^+)=0',
      },
      {
        title: '第三步：隔离列牛顿第二定律并辛积分演化',
        detail: '对 A、B 分别代入突变后的受力求瞬时加速度，随后采用 VelocityVerlet 积分器跟踪剪断后的连续运动。',
        latex: 'a_i(0^+)=\\frac{\\sum F_i(0^+)}{m_i}',
      },
    ],
    demoSteps: [
      { stage: '预测', action: '选预设 2“上轻绳下弹簧”，先让学生预测剪断上绳瞬间 A、B 的加速度。', prompt: 'A 会和 B 一起做自由落体吗？' },
      { stage: '定格对比', action: '点击画布底部红色“一键剪断”按钮，对比右侧卡片 t = 0⁻ 与 t = 0⁺ 的数值跳变。' },
      { stage: '迁移对比', action: '切换至预设 4“倾斜悬球”，对照左弹簧与左轻绳剪断水平绳时的加速度大小与方向。' },
    ],
  },
  'gk-em-three-stage-combo-field': {
    formulas: [
      {
        name: '加速电场动能定理',
        latex: 'v_0=\\sqrt{\\frac{2|q|U_1}{m}}',
        condition: '带电粒子由静止开始经电压 U₁ 匀加速进入偏转电场。',
      },
      {
        name: '偏转电场出射偏转角',
        latex: '\\tan\\theta=\\frac{v_y}{v_0}=\\frac{q U_2 L_2}{2 d U_1 |q|}',
        condition: '粒子未打到极板时，偏转角大小与比荷 q/m 严格无关。',
      },
      {
        name: '有界磁场回旋半径与右边界相切临界',
        latex: 'R=\\frac{mv_1}{|qB|},\\quad B_{\\min}=\\frac{mv_1(1\\mp\\sin\\theta)}{|q|W_B}',
        condition: '洛伦兹力不做功，动能守恒；圆心位于入射速度垂线上。',
      },
    ],
    variables: [
      { symbol: 'U_1', name: '加速电压', unit: 'V', meaning: '决定粒子进入偏转电场时的水平初速度 v₀。' },
      { symbol: 'U_2', name: '偏转电压', unit: 'V', meaning: '决定偏转极板间匀强电场 E₂ = U₂/d 及出射偏转角。' },
      { symbol: 'B', name: '磁感应强度', unit: 'T', meaning: '正值垂直纸面向里，负值向外，控制回旋半径与转向。' },
      { symbol: 'W_B', name: '有界磁场宽度', unit: 'm', meaning: '决定粒子是否射出右边界或恰好相切折返。' },
    ],
    derivation: [
      {
        title: '第一步：加速与偏转拼接初条件',
        detail: '利用动能定理求 v₀，在偏转电场做类平抛运动得到出射位置 y₁ 与合速度 v₁。',
        latex: 'y_1=\\frac{qE_2}{2m}\\left(\\frac{L_2}{v_0}\\right)^2',
      },
      {
        title: '第二步：磁场几何寻圆心',
        detail: '从入射点沿洛伦兹力方向取长度 R = mv₁/|qB| 锁定圆心 O，绘制完整回旋参考圆。',
        latex: 'O=\\left(L_2-\\operatorname{sgn}(qB)R\\sin\\theta,\\;y_1+\\operatorname{sgn}(qB)R\\cos\\theta\\right)',
      },
      {
        title: '第三步：Boris 推进与相切临界二分捕获',
        detail: '磁场内采用时间对称 BorisPusher 确保动能守恒相对误差小于 10⁻⁶，并二分捕获右边界出射/转折点。',
      },
    ],
    demoSteps: [
      { stage: '标准演示', action: '加载预设 1 并点击运行，观察三段拼接轨迹与动态回旋圆心 O。' },
      { stage: '临界探索', action: '拖动蓝色手柄调整磁场宽度 W_B 或切换预设 2，体验刚好相切不出右边界的 B_min。', prompt: '为何增大加速电压 U₁ 后更容易从右边界飞出？' },
      { stage: '同位素分叉', action: '切换预设 4，验证两轨迹在偏转电场完全重合而在磁场中分叉。' },
    ],
  },
  'gk-mech-collision-spring-energy': {
    formulas: [
      {
        name: '共速最大弹性势能公式',
        latex: 'E_{p,\\max}=\\frac{1}{2}\\frac{m_1 m_2}{m_1+m_2}(v_{10}-v_{20})^2',
        condition: '光滑水平面无墙自由阶段，两滑块共速瞬间弹簧压缩量最大。',
      },
      {
        name: '弹性碰撞末速度',
        latex: 'v_1\'=\\frac{(m_1-m_2)v_{10}+2m_2 v_{20}}{m_1+m_2},\\quad v_2\'=\\frac{(m_2-m_1)v_{20}+2m_1 v_{10}}{m_1+m_2}',
        condition: '弹簧恢复原长分离后，总动量与总机械能同时守恒。',
      },
      {
        name: '靠墙阶段能量与动量特征',
        latex: 'E_{p,\\max}=\\frac{1}{2}m_1 v_{10}^2,\\quad p_{\\text{离墙前}}\\neq p_0',
        condition: '墙壁静止不做功故机械能守恒，但墙提供水平冲量使动量不守恒。',
      },
    ],
    variables: [
      { symbol: 'm_1, m_2', name: '滑块质量', unit: 'kg', meaning: '决定质量比、碰后是否反弹及约化质量 μ。' },
      { symbol: 'v_{10}, v_{20}', name: '滑块初速度', unit: 'm/s', meaning: '相对初速度决定共速瞬间最大压缩弹性势能。' },
      { symbol: 'k', name: '弹簧劲度系数', unit: 'N/m', meaning: '影响最大压缩形变量与相互作用持续时间，不影响 E_p,max。' },
      { symbol: 'E_p', name: '弹性势能', unit: 'J', meaning: '随弹簧形变实时在动能柱与势能柱之间转化。' },
    ],
    derivation: [
      {
        title: '第一步：自由阶段动量守恒求共速',
        detail: '接触弹簧后系统水平合外力为零，任意时刻总动量等于初动量，共速时相对动能完全转化为弹性势能。',
        latex: 'm_1v_{10}+m_2v_{20}=(m_1+m_2)v_{\\text{共}}',
      },
      {
        title: '第二步：VelocityVerlet 与四事件精确二分',
        detail: '耦合阶段使用二阶辛积分器推进，通过 bisectEvent 依次捕获碰触、最大压缩、离墙与分离四大临界。',
      },
      {
        title: '第三步：靠墙反弹分阶段判定',
        detail: 'B 离墙前受右墙支持力冲量，机械能仍守恒；恢复原长拉动 B 离墙后转入双滑块自由动量守恒阶段。',
      },
    ],
    demoSteps: [
      { stage: '守恒验证', action: '运行预设 1，观察示波器中 v₁、v₂ 交汇瞬间左侧红色 E_p 柱恰好达到解析峰值。' },
      { stage: '墙冲量辨析', action: '切换预设 2“靠墙弹簧反弹”，观察 B 离墙前后总动量的阶段性变化。', prompt: '整个过程中哪个物理量一直守恒，哪个物理量分阶段守恒？' },
      { stage: '质量比探究', action: '切换预设 4“小撞大反向弹回”，验证轻滑块 A 最终速度为负。' },
    ],
  },
};
