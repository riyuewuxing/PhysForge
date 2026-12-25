# 静电场做功与电势差 (`tb-b3-potential-work`) 物理规格

## 1. 坐标系与场模型
- 二维平面直角坐标系，起点固定为 $A(-1.6, 0)\text{ m}$；点电荷场源位于 $S(-2.4, 0)\text{ m}$。
- 两种模式：
  - `uniform-field`：$\mathbf{E} = (E, 0)$，电势 $\varphi(x) = -Ex$。
  - `point-charge`：$r = \max(0.35, |\mathbf{r} - \mathbf{r}_S|)$，电势 $\varphi = \frac{kQ}{r}$，场强 $\mathbf{E} = \frac{kQ}{r^3}(\mathbf{r} - \mathbf{r}_S)$。

## 2. 路径积分与核心方程
- 连接 $A \to B$ 的二次贝塞尔曲线以法向偏移量 `pathDetourM` 控制弯折，进度 $s = (t \bmod 4.0) / 4.0$。
- 分段中点数值线积分（160 段）：$W_{\text{path}} = \sum q\,\mathbf{E}(\mathbf{r}_{\text{mid}})\cdot\Delta\mathbf{r}$。
- 理论电势差与做功：$U_{AB} = \varphi_A - \varphi_B$，$W_{\text{exact}} = qU_{AB}$；电势能 $E_p = q\varphi$，$\Delta E_k = E_{pA} - E_p$。

## 3. 解析特例与边界
- 匀强场中沿等势面移动（$x_B = x_A$）时 $U_{AB} = 0, W = 0$。
- 任意弯折 `pathDetourM` 改变弧长但不改变静电场保守做功。
- 点电荷最小半径钳位 $r \ge 0.35\text{ m}$ 防止源点发散；`dt <= 0` 不推进。

## 4. 不变量与误差预算
- 路径无关残差：$|W_{\text{path}} - qU_{AB}| \le \max(0.02\text{ mJ}, 1.5\%|W_{\text{exact}}|)$。
- 能量转化守恒：$|E_p + \Delta E_k - E_{pA}| < 10^{-5}\text{ mJ}$。
