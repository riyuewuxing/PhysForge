# 通电与断电自感现象 (`tb-x2-self-inductance`) 物理规格

## 1. 参数下界与模式
- 参数保护：$E \ge 1\text{ V}$，$L \ge 0.1\text{ H}$，$R_L \ge 1\text{ }\Omega$，$R_A \ge 2\text{ }\Omega$。
- 时间循环周期 $4.5\text{ s}$；两种模式：`power-on`（通电自感）与 `power-off`（断电自感与闪亮判定）。

## 2. 核心解析解
- **通电自感**（$A_1$ 串线圈 $L$，$A_2$ 串匹配电阻 $R_L$）：
  $$I_{\infty} = \frac{E}{R_A + R_L},\quad \tau = \frac{L}{R_A + R_L},\quad I_L(t) = I_{A1}(t) = I_\infty(1 - e^{-t/\tau}),\quad E_{\text{自}}(t) = -E e^{-t/\tau}$$
  对照支路 $I_{A2} = I_\infty$ 瞬时达稳态。
- **断电自感**：$t < t_{\text{off}}$ 时 $I_{L0} = E/R_L$、$I_{A0} = E/R_A$；$t \ge t_{\text{off}}$ 开关断开后线圈维持电流反向流过 $A$：
  $$I_L(t) = I_{L0} e^{-(t - t_{\text{off}})/\tau},\quad I_A = -I_L,\quad E_{\text{自}} = I_L(R_L + R_A),\quad \text{flashRatio} = \left(\frac{|I_A|}{I_{A0}}\right)^2$$

## 3. 特例与边界
- 断电闪亮条件：$R_L < R_A \implies I_{L0} > I_{A0} \implies \text{flashRatio} > 1$。
- `dt <= 0` 不推进时间。

## 4. 不变量与误差预算
- 时间常数误差：$|\tau - L/(R_L + R_A)| < 10^{-6}\text{ s}$。
- 回路 KVL 残差 $< 10^{-5}\text{ V}$。
