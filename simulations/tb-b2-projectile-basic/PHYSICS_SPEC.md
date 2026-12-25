# 平抛运动三球对照 (`tb-b2-projectile-basic`) 物理规格

## 1. 坐标系与假设
- 水平向右为 $+x$，竖直向上为 $+y$，地面位于 $y = 0$；抛出点位于 $(0, H)$（$H = \max(0.5, \text{heightM})$），重力加速度 $g = \max(0.5, \text{gravityG})$。
- 忽略空气阻力，同帧展示平抛 A 球、自由落体 B 球、水平匀速 C 球与频闪点列（上限 `MAX_STROBES = 36`）。

## 2. 核心方程与事件定位
- 精确解析推进：$x_A = x_C = v_0 t$，$y_A = y_B = H - \frac{1}{2} g t^2$，$v_{xA} = v_0$，$v_{yA} = v_{yB} = -g t$。
- 子步同时对频闪时刻 `nextStrobeIndex * strobeDtS` 截断，并调用 `bisectEvent`（`timeTolerance = 1e-8 s`）精确定位落地时刻 $y_A(t^*) = 0$，落地后置 `landed = true`、`y = 0` 并触发 `halt: true`。

## 3. 解析特例与边界
- 落地时间与初速度无关：$t_{\text{land}} = \sqrt{2H/g}$，水平射程 $R = v_0 \sqrt{2H/g}$。
- 任一时刻严格满足 $y_A(t) = y_B(t)$（竖直自由落体分量）与 $x_A(t) = x_C(t)$（水平匀速分量）。
- 边界：$v_0 = 0$ 时退化为纯自由落体；`dt <= 0` 不推进；落地后不再穿透地下。

## 4. 误差预算与验收
- 落地时间误差 $< 10^{-7}\text{ s}$；平抛与 B/C 对照球位置差恒为 $0$（误差 $< 10^{-12}\text{ m}$）。
