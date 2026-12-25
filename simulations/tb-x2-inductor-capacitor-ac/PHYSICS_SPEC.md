# 电感与电容对交变电流的作用 (`tb-x2-inductor-capacitor-ac`) 物理规格

## 1. 参数保护与电源模式
- 参数下界：$U \ge 1\text{ V}$，$R \ge 2\text{ }\Omega$，$L \ge 1\text{ mH}$，$C \ge 1\text{ }\mu\text{F}$，$f \ge 1\text{ Hz}$。
- 两种模式：`dc`（直流稳态：电感 $X_L = 0$，电容开路近似 $X_C = 10^6\text{ }\Omega$）与 `ac`（正弦交流稳态）。

## 2. 核心解析方程
- **直流模式**：$I_R = I_L = U/R$，$I_C = 0$。
- **交流模式**（角频率 $\omega = 2\pi f$）：
  $$X_L = \omega L,\quad X_C = \frac{1}{\omega C},\quad I_R = \frac{U}{R},\quad I_L = \frac{U}{\sqrt{R^2 + X_L^2}},\quad I_C = \frac{U}{\sqrt{R^2 + X_C^2}}$$
- 瞬时波形采用慢放角频率 $\omega_{\text{vis}} = 2\pi(0.4 + 0.45\log_{10}f)$ 以清晰展示电感滞后（$\phi_L = \operatorname{atan2}(X_L, R)$）与电容超前（$\phi_C = \operatorname{atan2}(X_C, R)$）。

## 3. 特例与边界
- 高频 $f \to \infty$ 时 $X_L$ 增大（阻高频）、$X_C$ 减小（通高频）。
- `dt <= 0` 不推进时间。

## 4. 不变量与误差预算
- 直流：$|(I_L - I_R)| + |I_C| < 10^{-6}\text{ A}$。
- 交流：$|I_L - U/Z_L| < 10^{-6}\text{ A}$，$|I_C - U/Z_C| < 10^{-6}\text{ A}$。
