# 奥斯特实验与磁通量 (`tb-b3-oersted-flux`) 物理规格

## 1. 模式与常数
- 真空磁导率 $\mu_0 = 4\pi \times 10^{-7}\text{ T}\cdot\text{m/A}$；水平地磁场参考分量 $B_{\text{地}} = 30.0\text{ }\mu\text{T}$。
- 两种模式：`oersted`（通电直导线偏转小磁针）与 `flux`（匀强磁场中转动线圈磁通量）。

## 2. 核心解析方程
- **奥斯特模式**：导线距磁针竖直距离 $d = \max(0.015\text{ m}, 0.01 \cdot d_{\text{cm}})$，电流产生磁场：
  $$B_I = \frac{\mu_0 I}{2\pi d} \times 10^6\text{ }\mu\text{T},\qquad \theta = \operatorname{atan2}(B_I, B_{\text{地}})$$
- **磁通量模式**：法线与磁场夹角 $\alpha(t) = \alpha_0 + \omega t$，
  $$\Phi(t) = BS\cos\alpha,\qquad \Delta\Phi = \Phi - \Phi_0,\qquad \frac{d\Phi}{dt} = -BS\omega\sin\alpha$$

## 3. 解析特例与边界
- $I = 0 \implies B_I = 0, \theta = 0^\circ$；电流反向 $\theta$ 对称反号。
- $\alpha = 0^\circ$ 时 $\Phi = BS$ 最大且 $d\Phi/dt = 0$；$\alpha = 90^\circ$ 时 $\Phi = 0$ 且 $|d\Phi/dt| = BS|\omega|$ 最大。
- `dt <= 0` 不推进时间；距离下限保护避免除零奇点。

## 4. 不变量与误差预算
- 矢量合成一致：$|\tan\theta - B_I/B_{\text{地}}| < 10^{-5}$。
- 磁通量上界：$\max(0, |\Phi| - BS) < 10^{-6}\text{ Wb}$。
