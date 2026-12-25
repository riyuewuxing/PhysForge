# 直流/含容惠斯通电桥 (`gk-em-dynamic-circuit-bridge`) 物理规格

## 1. 模式与参数
- 模式 `mode`: `'rc-bridge'` | `'wheatstone'`
- 输入参数：`emfV` (V, ≥1), `internalROhm` (Ω, ≥0.1), `r1Ohm`/`r2Ohm`/`r3Ohm`/`r4Ohm` (Ω, ≥1), `capUf` (μF)

## 2. 状态向量与稳态方程
- 状态：`t`, `iLeftA`, `iRightA`, `uBridgeV`, `capChargeUc`, `balanceDelta`, `terminalV`
- 稳态下电容支路开路：
  - $R_{\text{left}} = R_1 + R_2,\ R_{\text{right}} = R_3 + R_4$
  - $R_{\parallel} = \frac{R_{\text{left}} R_{\text{right}}}{R_{\text{left}} + R_{\text{right}}},\ I_{\text{total}} = \frac{E}{R_{\parallel} + r},\ U_{\text{ext}} = I_{\text{total}} R_{\parallel}$
  - $I_{\text{left}} = U_{\text{ext}} / R_{\text{left}},\ I_{\text{right}} = U_{\text{ext}} / R_{\text{right}}$
  - 电源负极电势为 0：$\phi_A = I_{\text{left}} R_2,\ \phi_B = I_{\text{right}} R_4,\ U_{AB} = \phi_A - \phi_B,\ Q = C U_{AB}$
  - 平衡判据：$\Delta = R_1 R_4 - R_2 R_3$

## 3. 解析特例与边界
- 平衡电桥：$R_1 R_4 = R_2 R_3 \Rightarrow U_{AB} = 0,\ Q = 0$。
- 电容极性随 $R_1 R_4 - R_2 R_3$ 符号翻转。
- 参数下限钳位防止除零或非有限输出。

## 4. 验证
- 见同目录 `engine.test.ts` 与 `simulations/catalog.test.ts`。
