# 电表改装与欧姆表 (`tb-b3-meter-conversion`) 物理规格

## 1. 表头参数与边界保护
- 表头满偏电流 $I_g = \max(10^{-5}\text{ A}, I_{g,\mu\text{A}} \cdot 10^{-6})$，表头内阻 $R_g = \max(1\text{ }\Omega, R_g)$。
- 三种模式：`ammeter`（并联分流扩量程）、`voltmeter`（串联分压扩量程）、`ohmmeter`（内部电源调零与非线性刻度）。

## 2. 核心解析方程
- **电流表改装**（目标量程 $I_{\max} \ge 1.5 I_g$）：
  $$R_{\text{分}} = \frac{I_g R_g}{I_{\max} - I_g},\qquad R_{\text{eq}} = \frac{R_g R_{\text{分}}}{R_g + R_{\text{分}}},\qquad I_{\text{表}} = I_{\text{in}}\frac{R_{\text{分}}}{R_g + R_{\text{分}}}$$
- **电压表改装**（目标量程 $U_{\max} \ge 1.5 I_g R_g$）：
  $$R_{\text{串}} = \frac{U_{\max}}{I_g} - R_g,\qquad R_{\text{eq}} = R_g + R_{\text{串}},\qquad I_{\text{表}} = \frac{U_{\text{in}}}{R_{\text{eq}}}$$
- **欧姆表**（电池 $E \ge 0.5\text{ V}$）：
  $$R_{\text{中}} = \frac{E}{I_g},\qquad R_{\text{调}} = \max(0, R_{\text{中}} - R_g),\qquad I_{\text{表}} = \frac{E}{R_{\text{中}} + R_x}$$
- 指针偏转比例钳位于 $[0, 1.15]$（允许演示小幅过偏），每步以阻尼系数 0.35 趋近稳态。

## 3. 解析特例与边界
- 电流表满偏输入 $I_{\text{in}} = I_{\max} \implies I_{\text{表}} = I_g$（偏转比 1.0）。
- 欧姆表待测 $R_x = R_{\text{中}} \implies I_{\text{表}} = I_g/2$（半偏中值电阻）。
- 欧姆表 $R_x = 0$ 时满偏；`dt <= 0` 不推进状态。

## 4. 不变量与误差预算
- 电流表分流等压：$|I_g R_g - (I_{\max} - I_g)R_{\text{分}}| < 10^{-5}\text{ V}$。
- 电压表满偏：$|I_g(R_g + R_{\text{串}}) - U_{\max}| < 10^{-5}\text{ V}$。
- 欧姆表中值电阻：$|R_{\text{eq}} - E/I_g| < 10^{-3}\text{ }\Omega$。
