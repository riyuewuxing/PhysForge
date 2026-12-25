# 机车两种启动方式 (`tb-b2-work-power-vehicle`) 物理规格

## 1. 坐标系与假设
- 沿平直轨道前进方向为正；忽略空气阻力随速度变化，阻力 $f$ 恒定。
- 数值参数下界保护：$m \ge 500\text{ kg}$，$f \ge 200\text{ N}$，$P_{\text{额}} \ge 10\text{ kW}$，$a_0 \ge 0.2\text{ m/s}^2$。

## 2. 状态向量与分段动力学方程
- 状态：`t, x, v, a, tractionForceN, powerWatts, ratedPowerWatts, maxSpeedMps, phase1EndSpeedMps, phase1EndTimeS, phase (1|2), tractionWorkJ, dragWorkJ`。
- 两种模式：
  - `const-power`（恒定功率启动）：全程处于 `phase = 2`；为防止 $v=0$ 时牵引力发散，设抓地上限 $F_{\text{cap}} = f + 4m$，取 $F = \min(F_{\text{cap}}, P_{\text{额}}/v)$，$a = (F - f)/m$。
  - `const-accel`（匀加速启动）：`phase = 1` 时 $F = f + ma_0$、$P = Fv$、$a = a_0$；当 $P = P_{\text{额}}$ 时转入 `phase = 2` 恒定功率变加速阶段。

## 3. 数值积分与事件定位
- 连续段采用步长 $\le 0.005\text{ s}$ 的经典 RK4 同步积分位移 $x$、速度 $v$ 与功 $W_{\text{牵}} = \int Fv\,dt$、$W_{\text{阻}} = \int fv\,dt$。
- 阶段切换点 $P(t) - P_{\text{额}} = 0$ 使用 `bisectEvent`（`timeTolerance = 1e-8 s`）精确定位，保留切换时刻 $t_1$、末速 $v_1$ 并按剩余时间 `remaining` 继续积分。

## 4. 解析特例与边界
- 渐近最大速度：$v_m = P_{\text{额}} / f$。
- 匀加速阶段末速：$v_1 = P_{\text{额}} / (f + ma_0)$，理论时刻 $t_1 = v_1 / a_0$。
- 边界：`dt <= 0` 原态返回；速度零起不发散。

## 5. 误差预算与守恒验收
- 动能定理对账：$\left|\tfrac{1}{2}mv^2 - (W_{\text{牵}} - W_{\text{阻}})\right| / \max(100, E_k) < 10^{-4}$。
- 界限约束：$P \le P_{\text{额}} + 1.0\text{ W}$，$v \le v_m + 10^{-3}\text{ m/s}$。
