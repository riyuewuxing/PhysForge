# 光的偏振与光纤全反射 (`tb-x1-polarization-fiber`) 物理规格

## 1. 模式与参数保护
- 两种模式：`polarization`（起偏器/检偏器马吕斯定律）与 `optical-fiber`（阶跃型光纤受光与全反射）。
- 参数下界：$n_1 \ge 1.0, n_2 \ge 1.0$；空气端面入射角钳位 $\alpha_{\text{in}} \in [0^\circ, 89^\circ]$。

## 2. 核心解析方程
- **偏振模式**：自然光经起偏器后光强比 $I_1/I_0 = 0.5$；检偏器出射光强比（马吕斯定律）：
  $$\frac{I_2}{I_0} = 0.5 \cos^2\theta$$
- **光纤模式**：
  - 端面折射（空气 $n_0 = 1$）：$\sin\alpha_{\text{core}} = \sin\alpha_{\text{in}} / n_1$，纤芯-包层界面入射角 $\theta_i = 90^\circ - \alpha_{\text{core}}$。
  - 临界角 $C = \arcsin(\min(1, n_2/n_1))$，数值孔径 $\text{NA} = \sqrt{\max(0, n_1^2 - n_2^2)}$，最大受光角 $\alpha_{\max} = \arcsin(\min(1, \text{NA}))$。
  - 当且仅当 $n_1 > n_2$ 且 $\theta_i \ge C$ 时发生全反射（否则按斯涅尔定律计算包层折射角 $\theta_t$）。

## 3. 特例与边界
- $\theta = 0^\circ$ 时 $I_2/I_0 = 0.5$；$\theta = 90^\circ$ 时完全消光 $I_2/I_0 = 0$。
- $n_1 \le n_2$ 时不可能发生全反射；`dt <= 0` 原态返回。

## 4. 不变量与误差预算
- 马吕斯定律残差 $< 10^{-7}$；端面折射残差 $< 10^{-6}$；全反射判据与数值孔径判据（$\sin\alpha_{\text{in}} \le \text{NA}$）布尔严格一致。
