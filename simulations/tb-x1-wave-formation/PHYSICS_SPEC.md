# 机械波的形成与传播 (`tb-x1-wave-formation`) 物理规格

## 1. 离散介质与参数
- 25 个等距介质质点（`spacing = 0.25 m`，跨度 `WAVE_SPAN_M = 6.0 m`）；参数保护 $\lambda \ge 0.2\text{ m}$，$T \ge 0.2\text{ s}$，$A \ge 0.05\text{ m}$。
- 波速 $v = \lambda / T$，角频率 $\omega = 2\pi / T$，波数 $k = 2\pi / \lambda$。

## 2. 两种波动模式
- `causalStartup = true`（因果起振）：距波源距离为 $d_i$，延迟时间 $\tau_i = t - d_i/v$；波前未到达（$\tau_i < 0$）质点严格保持 $y_i = 0, v_{yi} = 0$，到达后按 $A\sin(\omega\tau_i)$ 振动。
- `causalStartup = false`（稳态行波）：$y_i = A\sin(kx_i \mp \omega t)$，$v_{yi} = \mp A\omega\cos(kx_i \mp \omega t)$（$t=0$ 时左/右行波波形相同但质点速度反向）。

## 3. 特例与边界
- 所有质点横坐标 $x_i$ 恒定，不随波迁移；`|y_i| <= A`。
- `dt <= 0` 原态返回。

## 4. 不变量与误差预算
- 波速关系：$|v - \lambda/T| < 10^{-7}\text{ m/s}$。
- 质点横坐标偏差与振幅越界 $< 10^{-9}\text{ m}$。
- 波前因果违背计数严格为 0。
