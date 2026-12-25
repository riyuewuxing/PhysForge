# 斜面滑轮与双物块整体隔离法 (`gk-mech-incline-pulley-system`) 物理规格

## 1. 模式与参数下界
- 两种模式：`incline-pulley`（斜面物块 A + 定滑轮悬挂 B，行程物理限位 $s \in [-1.2, 1.2]\text{ m}$）与 `two-blocks-push`（光滑/等摩擦水平面外力 $F$ 推紧靠双物块 A、B，无假挡板）。
- 下界保护：$m_A, m_B \ge 0.5\text{ kg}$，$\mu \ge 0$，$g = 9.8\text{ m/s}^2$。

## 2. 动力学解析方程
- **水平双物块推力**：
  - $F \le \mu(m_A+m_B)g$ 时静止，$a = 0$，$N_{AB} = \max(0, F - \mu m_A g)$。
  - $F > \mu(m_A+m_B)g$ 时 $a = \frac{F - \mu(m_A+m_B)g}{m_A+m_B}$，$N_{AB} = m_B(a + \mu g) = \frac{m_B}{m_A+m_B}F$（与 $\mu$ 无关）。
- **斜面定滑轮**：驱动力 $D = m_B g - m_A g\sin\theta$，静摩擦上限 $f_{\max} = \mu m_A g\cos\theta$；$|D| \le f_{\max}$ 时 $a = 0, T = m_B g$；否则 $a = (D - \operatorname{sgn}(D)f_{\max})/(m_A+m_B)$，$T = m_B(g - a)$。

## 3. 边界与不变量误差预算
- 斜面限位停驻后 $v = 0, a = 0$（容差 $10^{-4}$）。
- 水平运动内力分配残差 $|N_{AB} - \frac{m_B}{m_A+m_B}F| < 10^{-4}\text{ N}$；斜面隔离 B 牛顿第二定律残差 $|m_B g - T - m_B a| < 10^{-4}\text{ N}$。
