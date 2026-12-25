# 向心力演示与弯道拱桥 (`tb-b2-centripetal-banking`) 物理规格

## 1. 坐标系与假设
- 三种模式：`'demonstrator'`（双塔向心力演示器）、`'train-bank'`（火车外轨垫高弯道）、`'bridge'`（凸形/凹形拱桥）。
- 重力常数 $g = 9.8\text{ m/s}^2$；演示器基准参数 `DEMO_OMEGA_BASE = 2.0 rad/s`、`DEMO_ARM_R = 0.25 m`、`DEMO_BASE_MASS = 1.0 kg`。
- 参数下界保护：`massKg >= 0.5`、`radiusM >= 5`、`omegaRatio >= 0.2`、`speedMps >= 0`。

## 2. 核心方程
- 演示器：$F_{n1} = m_0 \omega_0^2 r_0$，$F_{n2} = m (\omega_0 \cdot \text{omegaRatio})^2 r_0$，标尺比例 `scaleRatio = Fn2 / Fn1`。
- 火车过弯：设计临界无侧压速度 $v_0 = \sqrt{g R \tan\theta}$；轮缘侧压力 $F_{\text{side}} = \frac{m v^2}{R}\cos\theta - m g \sin\theta$（$>0$ 外轨向内挤，$=0$ 无侧压，$<0$ 内轨向外挤）。
- 拱桥：
  - 凹形路面支持力：$N = m g + \frac{m v^2}{R}$（超重）；
  - 凸形拱桥支持力（单向接触非负）：$N = \max(0, m g - \frac{m v^2}{R})$，临界飞离速度 $v_{\text{crit}} = \sqrt{g R}$。
- 相位角按 `theta1 += omega0 * dt`、`theta2 += omega0 * ratio * dt`、`carPhase` 周期性回绕。

## 3. 解析特例与边界
- `omegaRatio = 1, m = 1` $\implies F_{n2} = F_{n1}$，`scaleRatio = 1`。
- $v = \sqrt{g R \tan\theta}$ $\implies$ `railSideForceN = 0`。
- 凸桥 $v \ge \sqrt{g R}$ $\implies N = 0$（完全失重临界飞离）；凹桥 $v = 0 \implies N = mg$。
- 边界：`bankDeg = 0`、`speedMps = 0`、`dt <= 0` 无 `NaN`/`Infinity`。

## 4. 误差预算与验收
- 代数解析表达式与 `checkInvariants` 残差 $< 10^{-6}\text{ N}$；角相位随 `dt` 线性推进。
