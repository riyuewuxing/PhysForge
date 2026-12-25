# 弹簧振子简谐运动 (`tb-x1-spring-oscillator`) 物理规格

## 1. 坐标系与假设
- 一维光滑水平面，平衡位置 $x = 0$；无空气阻尼、轻弹簧遵循胡克定律。
- 参数下界保护：$m \ge 0.05\text{ kg}$，$k \ge 0.5\text{ N/m}$，$A \ge 0.05\text{ m}$。

## 2. 解析求解方程
- 角频率与周期：$\omega = \sqrt{k/m}$，$T = 2\pi/\omega$，相位 $\phi(t) = \omega t + \phi_0$。
- 位移、速度、加速度与回复力：
  $$x(t) = A\cos\phi,\quad v(t) = -A\omega\sin\phi,\quad a(t) = -\omega^2 x,\quad F(t) = -kx$$
- 能量：$E_k = \tfrac{1}{2}mv^2$，$E_p = \tfrac{1}{2}kx^2$，$E = \tfrac{1}{2}kA^2$。

## 3. 特例与边界
- 周期 $T$ 严格与振幅 $A$ 及初相 $\phi_0$ 无关（等时性）。
- $\phi = 0, \pi$ 时 $v = 0$、$|a|$ 最大；$\phi = \pi/2, 3\pi/2$ 时 $x = 0$、$|v|$ 最大。
- `dt <= 0` 不推进时间。

## 4. 守恒与误差预算
- 机械能守恒：$|E_k + E_p - \tfrac{1}{2}kA^2| < 10^{-6}\text{ J}$。
- 动力学自洽：$\max(|F + kx|, |ma - F|) < 10^{-6}\text{ N}$；周期误差 $< 10^{-7}\text{ s}$。
