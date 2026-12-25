# 运动学图像与打点纸带 (`tb-b1-kinematics-graphs`) 物理规格

## 1. 坐标系与假设
- 一维水平直线运动，向右为正；打点计时器周期 $T = \max(0.02, \text{tickIntervalS})$，最多保留 `MAX_DOTS = 240` 个点。
- 支持 `brakeStop` 刹车锁止开关：开启后当速度减速至 $0$ 时锁定 $v = 0, a = 0$，防止出现“刹车倒车”误区。

## 2. 核心方程与子步截断
- 段内匀变速精确推进：$x(t+\Delta t) = x + v\Delta t + \frac{1}{2}a\Delta t^2$，$v(t+\Delta t) = v + a\Delta t$；因打点时刻与速度过零时刻均在 `while (remaining > 1e-10)` 内精确解析截断，每小段内 $v$ 不变号，故累计路程增量严格等于 $|\Delta x|$。
- 刹车过零时间解析式：$\Delta t_{\text{stop}} = -v/a$（当 `brakeStop && !stopped && v*a < 0`）。

## 3. 解析特例与边界
- 匀加速（$v_0 = 0$）：相邻打点间距差严格满足 $\Delta x = a T^2$，中间时刻瞬时速度等于该段平均速度 $v_{n} = (x_{n+1} - x_{n-1})/(2T)$。
- 刹车问题（$v_0 = 10\text{ m/s}, a = -2\text{ m/s}^2, \text{brakeStop} = \text{true}$）：$t = 5\text{ s}$ 后锁止，$x = 25\text{ m}$，$s_{\text{total}} = 25\text{ m}$ 不回退。
- 边界：$a = 0$ 匀速、`v0 = 0` 静止、`dt <= 0` 不推进、无除零或 `NaN`。

## 4. 误差预算与验收
- 运动学解析位置与速度误差 $< 10^{-8}$（截断容差 `1e-10 s`）；相邻等时位移差误差 $< 10^{-6}\text{ m}$。
