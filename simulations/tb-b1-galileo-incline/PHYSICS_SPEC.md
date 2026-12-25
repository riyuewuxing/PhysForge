# 伽利略理想斜面与牛顿第三定律 (`tb-b1-galileo-incline`) 物理规格

## 1. 坐标系与假设
- 两种模式：`'galileo-incline'`（双斜面折线轨道）与 `'action-reaction'`（双车对拉力传感器）。
- 折线轨道以谷底为弧长原点 $s = 0$：左斜面固定倾角 $35^\circ$（$s < 0$），右斜面倾角 $\beta \in [0^\circ, 45^\circ]$（$s \ge 0$），重力常数 $g = 9.8\text{ m/s}^2$；忽略滚动转动惯量，视为质点沿斜面平动。
- 对拉模式：A 车质量固定 $m_A = 2.0\text{ kg}$，B 车质量 $m_B = m_A \cdot \max(0.5, \text{massRatio})$，时变驱动力 $F(t) = 12\sin(2.4t) + 5\sin(4.8t)$。

## 2. 核心方程与事件定位
- 左斜面切向加速度：$a_L = g\sin 35^\circ - \operatorname{sgn}(v)\mu g\cos 35^\circ$（静止起滑取阻力向上）。
- 右斜面切向加速度：$a_R = -g\sin\beta - \operatorname{sgn}(v)\mu g\cos\beta$；近静止时若 $\sin\beta \le \mu\cos\beta$ 则静摩擦自锁 $a_R = 0$。
- 谷底过零（$s = 0$）与右斜面折返最高点（$v = 0$）通过 `bisectEvent` 精确截断定位，防止跨斜坡混用加速度。
- 对拉模式严格施加 $F_{AB}(t) = -F_{BA}(t)$。

## 3. 解析特例与边界
- 无摩擦（$\mu = 0$）且 $\beta > 0^\circ$：小球右斜面上升最高高度严格等于释放高度 $h_{\max} = h_0$，单位质量机械能 $E/m = gh_0 + v^2/2$ 守恒。
- 无摩擦且 $\beta = 0^\circ$：过谷底后在水平面保持匀速直线运动 $v = \sqrt{2gh_0}$。
- 牛顿第三定律任意质量比下恒满足 $F_{AB} + F_{BA} = 0$ 且总动量守恒。
- 边界：`rightAngleDeg` 夹紧 $[0^\circ, 45^\circ]$，`dt <= 0` 不推进，无 `NaN`/`Infinity`。

## 4. 误差预算与验收
- 无摩擦能量守恒误差 $< 10^{-6}\text{ J/kg}$；牛三力大小偏差 $|F_{AB} + F_{BA}| < 10^{-10}\text{ N}$。
