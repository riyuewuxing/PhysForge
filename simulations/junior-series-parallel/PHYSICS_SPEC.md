# 串并联电路电流与电压规律 (`junior-series-parallel`) 物理规格

## 1. 电路模型与假设
- 理想直流电源（内阻 $r = 0$，电动势 $E \in [1, 12]\text{ V}$），两只纯电阻负载 $R_1, R_2 \in [1, 20]\text{ }\Omega$。
- 开关 $S$ 控制干路通断（`switchClosed`）；故障开关 `shortFault` 模拟理想电源零欧姆短路（严禁输出伪造有限大电流）。

## 2. 核心解析方程
- **断开（`!switchClosed`）**：$I_{\text{总}} = I_1 = I_2 = 0$，$U_1 = U_2 = 0$，状态 `open`。
- **短路（`shortFault`）**：理想电源零欧姆短路无有限解，置 `shortCircuit = true`，读数显示显式短路告警（数值电流置 0 且标识不可用）。
- **串联（`topology = 'series'`）**：
  $$R_{\text{eq}} = R_1 + R_2,\quad I_{\text{总}} = I_1 = I_2 = \frac{E}{R_{\text{eq}}},\quad U_1 = I_{\text{总}} R_1,\quad U_2 = I_{\text{总}} R_2$$
- **并联（`topology = 'parallel'`）**：
  $$R_{\text{eq}} = \frac{R_1 R_2}{R_1 + R_2},\quad U_1 = U_2 = E,\quad I_1 = \frac{E}{R_1},\quad I_2 = \frac{E}{R_2},\quad I_{\text{总}} = I_1 + I_2$$

## 3. 解析特例与验收
- 串联 `6 V, 6 Ω + 6 Ω`：$R_{\text{eq}} = 12\text{ }\Omega$，$I_{\text{总}} = 0.50\text{ A}$，$U_1 = U_2 = 3.00\text{ V}$。
- 并联 `6 V, 6 Ω || 6 Ω`：$R_{\text{eq}} = 3\text{ }\Omega$，$I_{\text{总}} = 2.00\text{ A}$，$I_1 = I_2 = 1.00\text{ A}$。
- KCL/KVL 残差 $< 10^{-12}$。
