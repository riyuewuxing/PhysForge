# 粒子在有界磁场中的动态圆 (`gk-em-particle-magnetic-boundary`) 物理规格

## 1. 模式与几何约定
- 参数下界：$B \ge 0.1\text{ T}$，$q/m \ge 0.2 \times 10^6\text{ C/kg}$，$v \ge 0.2 \times 10^6\text{ m/s}$，$d \ge 0.3\text{ m}$。
- 轨道半径 $R = mv/(qB)$，回旋周期 $T = 2\pi m/(qB)$（单位 $\mu\text{s}$）。
- 三种经典模型：
  - `scaling-circle`（缩放圆）：条带 $x \in [-1.2, -1.2 + d]$，从 $(-1.2, 0)$ 射入顺时针偏转，临界相切公式 $R(1 + \sin\theta) = d$。
  - `rotating-circle`（旋转圆）：从 $(0, -0.9)$ 恒速射入上半平面逆时针偏转，包络圆直径 $2R$。
  - `magnetic-focusing`（磁聚焦/发散）：圆心原点、半径 $R_B = d$ 的圆形磁场，从底端 $(0, -d)$ 射入；当 $R = R_B$ 时构成等边菱形，任意入射角 $\theta$ 出射方向严格水平向右（`0°`）。

## 2. 边界与周期演示
- 演示粒子沿解析圆弧以 `3.0 s` 为一周期平滑扫过偏转角 $\alpha$；`dt <= 0` 原态返回。

## 3. 不变量与误差预算
- 轨道半径残差 $|R - v/((q/m)B)| < 10^{-5}\text{ m}$。
- 偏转时间一致残差 $|t_{\text{in}} - (\alpha/360^\circ)T| < 10^{-5}\text{ }\mu\text{s}$。
