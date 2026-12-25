# 热力学 P–V 循环与净功 (`gk-thermo-pv-cycle-work`) 物理规格

## 1. 常数与参数域
- 单原子理想气体：$C_V = \tfrac{3}{2}R$，$R = 8.314\text{ J/(mol}\cdot\text{K)}$；单位换算 `1 atm·L = 100 J`（$10^5\text{ Pa}\cdot 10^{-3}\text{ m}^3$）。
- 下界保护：$P_A \ge 0.5\text{ atm}$，$V_A \ge 0.5\text{ L}$，倍率 $\ge 1.2$，$n \ge 0.2\text{ mol}$。
- 循环形状：`rect-pv`（矩形四段）或 `triangle-pv`（三角形三段）；方向：`cw`（热机 $W_{\text{净}} > 0$）或 `ccw`（制冷机 $W_{\text{净}} < 0$）。

## 2. 状态方程与闭合积分
- 循环周期映射 $s = (t \bmod 6.0) / 6.0$，沿多边形顶点线性插值得到 $(P, V)$。
- $T = 100 PV / (nR)$，$U = 1.5 \cdot 100 PV$。
- 闭合梯形法精确计算多边形有向面积：$W_{\text{净}} = \oint P\,dV = \sum \tfrac{1}{2}(P_i + P_{i+1})(V_{i+1} - V_i)\cdot 100$。
- 整循环 $\Delta U = 0 \implies Q_{\text{净}} = W_{\text{净}}$。

## 3. 不变量与误差预算
- 状态方程残差 $|100 PV - nRT| < 10^{-4}\text{ J}$。
- 第一定律闭合残差 $|Q_{\text{净}} - W_{\text{净}}| < 10^{-5}\text{ J}$。
