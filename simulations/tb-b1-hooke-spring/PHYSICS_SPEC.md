# 弹力、胡克定律与弹簧串并联 (`tb-b1-hooke-spring`) 物理规格

## 1. 坐标系与适用假设
- 一维竖直坐标系，以弹簧原长自由端为原点、**竖直向下为正**；适用范围限于线弹性理想无质量弹簧（忽略空气阻力以外的高阶非线性及塑性屈服）。
- 常数：$g = 9.8\text{ m/s}^2$；单个钩码质量 `HOOK_MASS_KG = 0.5 kg`。
- 参数域：`config ∈ {'single', 'series', 'parallel'}`，`k1, k2 ≥ 1 N/m`，`hookCount ∈ ℤ≥0`，`damping ∈ {true, false}`。

## 2. 等效刚度、状态方程与数值积分
- 状态向量：$(x, v, t)$（伸长量 $x$，速度 $v$，物理时刻 $t$）。
- 等效刚度：单根 $k_{\text{eff}} = k_1$；串联 $k_{\text{eff}} = \frac{k_1 k_2}{k_1 + k_2}$；并联 $k_{\text{eff}} = k_1 + k_2$。
- 载荷与静平衡：$F_{\text{load}} = m_{\text{load}} g$，$x_{\text{eq}} = F_{\text{load}} / k_{\text{eff}}$。
- 阻尼项：`damping=true` 时 $c = 2\zeta\sqrt{k_{\text{eff}} m_{\text{dyn}}}$（$\zeta = 0.36$）；`damping=false` 时 $c = 0$。
- 运动微分方程：$m_{\text{dyn}}\ddot{x} = F_{\text{load}} - k_{\text{eff}} x - c \dot{x}$，总机械能 $E = \frac{1}{2}m_{\text{dyn}} v^2 + \frac{1}{2}k_{\text{eff}} x^2 - F_{\text{load}} x$。

## 3. 解析特例、边界条件与误差预算
- **解析特例 1（串并联等效刚度）**：`single(40)` → `40 N/m`；`series(30, 60)` → `20 N/m`；`parallel(30, 60)` → `90 N/m`（相对误差 $< 10^{-6}$）。
- **解析特例 2（阻尼稳态平衡）**：`series(40, 40)` 挂 2 钩码（$m=1.0\text{ kg}$），$k_{\text{eff}}=20\text{ N/m}$，稳态 $x_{\text{eq}} = 9.8/20 = 0.49\text{ m}$，$F_{\text{弹}} = 9.8\text{ N}$（位置容差 $< 0.01\text{ m}$）。
- **守恒律（无阻尼）**：`damping=false` 时长时演化总能量相对漂移满足 `engine.ts#checkInvariants` 阈值。
- **边界值**：`hookCount=0` 时 $x_{\text{eq}}=0$；`dt=0` 零推进且全部观测量有限无 `NaN`/`Infinity`。J05 教学线性量程为总载荷 $F_{\max}=20\text{ N}$，`isOverRange = (F_{load}>20 N)` 只产生教学警告，不截断物理载荷，也不允许把超量程结果外推为线性标定。

## 4. 与验证测试的对应关系
- 独立断言见同目录 `engine.test.ts`；注意规格书仅定义物理契约与误差预算，不以“引用测试”替代独立解析推导与实机检查。
