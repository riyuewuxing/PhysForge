# 弹簧悬挂刚性细棒耦合振动 (`comp-spring-dangle-stick`) 物理规格

## 1. 坐标系与状态向量
- 世界坐标 $x$ 向右、$y$ 向上；固定悬点 $\mathbf{b} = (0, 1.0)\text{ m}$。
- 刚杆质量 $m$、杆长 $L$、质心 $\mathbf{r} = (x, y)$、相对 $+x$ 轴夹角 $\theta$（竖直悬挂且连接点在上时 $\theta = \pi/2$）。
- 状态向量 $(x, y, \theta, v_x, v_y, \omega)$；质量分布通过 `inertiaFactor` 显式区分（均匀杆 `1.0` 即 $I = mL^2/12$，两端集中 `3.0` 即 $I = mL^2/4$，居中集中 `0.5` 即 $I = mL^2/24$）。

## 2. 动力学方程（复用 `@physforge/physics-core#stepDangleStick`）
- 杆端连接点：$\mathbf{a} = \mathbf{r} + \frac{L}{2}(\cos\theta, \sin\theta)$。
- 双向理想线性弹簧力（可拉可压）：$\mathbf{F} = k(|\mathbf{b}-\mathbf{a}| - \ell_0)\frac{\mathbf{b}-\mathbf{a}}{|\mathbf{b}-\mathbf{a}|}$。
- 质心平动：$\ddot{\mathbf{r}} = \mathbf{F}/m + (0, -g)$；刚体转动：$\ddot{\theta} = \big((\mathbf{a}-\mathbf{r})\times\mathbf{F}\big)/I$。
- 奇异保护：当 $|\mathbf{b}-\mathbf{a}| < 10^{-9}\text{ m}$ 时标记 `singular=true` 并安全停驻，绝不捏造方向。
- 积分器：固定子步 $\le 1/480\text{ s}$ 的经典四阶 Runge-Kutta (RK4)。

## 3. 解析特例与守恒审计
- 静平衡（$\theta = \pi/2, x = 0$）：伸长量 $\Delta\ell_{\text{eq}} = mg/k$，合力与合力矩均为 $0$。
- 纯竖直小扰动：周期 $T = 2\pi\sqrt{m/k}$，角速度恒为 $0$。
- 偏心耦合摆动：总机械能 $E = \frac{1}{2}mv^2 + \frac{1}{2}I\omega^2 + mgy + \frac{1}{2}k(|\mathbf{b}-\mathbf{a}|-\ell_0)^2$ 守恒（相对漂移 $< 10^{-5}$），杆长严格恒定为 $L$。
- 拖动杆端或质心后释放，重新以释放时刻建立能量基准并显示相轨迹 $(\theta - \pi/2, \omega)$。
