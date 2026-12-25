# 常见传感器与自动控制电路 (`tb-x2-sensors-lab`) 物理规格

## 1. 模式与参数域
- 三种模式：`photoresistor`（光敏电阻）、`thermistor`（NTC 热敏电阻）、`hall`（霍尔磁敏传感器）。
- 参数下界：$V_{cc} \ge 3\text{ V}$，$R_{\text{ref}} \ge 0.5\text{ k}\Omega$；激励量钳位于 $[0, 100]$（`autoCycle = true` 时按 $50 + 48\sin(0.9t - \pi/2)$ 往复循环）。

## 2. 器件特性与分压方程
- **光敏电阻**（暗亮路灯控制，取光敏电阻两端电压）：
  $$R_G = 0.6 + 32 e^{-0.055 s}\text{ k}\Omega,\qquad U_{\text{out}} = V_{cc}\frac{R_G}{R_G + R_{\text{ref}}}$$
- **NTC 热敏电阻**（高温报警，取定值电阻两端电压）：
  $$R_T = 0.5 + 30 e^{-0.045 s}\text{ k}\Omega,\qquad U_{\text{out}} = V_{cc}\frac{R_{\text{ref}}}{R_T + R_{\text{ref}}}$$
- **霍尔传感器**：$U_H = 0.18 s\text{ mV}$（$0\text{–}18\text{ mV}$ 线性），放大输出 $U_{\text{out}} = \text{clamp}((s/100)V_{cc}, 0, V_{cc})$。
- 互补电压 $U_{\text{comp}} = V_{cc} - U_{\text{out}}$；执行器开关阈值判据 `actuatorOn = (U_out >= thresholdV) ? 1 : 0`。

## 3. 边界与适用说明
- **教学理想化说明**：光敏与热敏指数阻温/阻光关系为典型半导体器件半定量模型；比较器为理想零回差阈值模型。
- `dt <= 0` 原态返回。

## 4. 不变量与误差预算
- 分压守恒：$|U_{\text{out}} + U_{\text{comp}} - V_{cc}| < 10^{-6}\text{ V}$。
- 比较器触发逻辑严格自洽。
