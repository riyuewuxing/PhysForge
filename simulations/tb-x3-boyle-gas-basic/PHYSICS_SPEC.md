# 玻意耳定律与等温曲线 (`tb-x3-boyle-gas-basic`) 物理规格

## 1. 理想气体参数域
- 气体常数 $R = 8.3144626\text{ J/(mol}\cdot\text{K)}$；标准注射器采样体积 $V \in \{15, 20, 25, 30, 40, 50\}\text{ mL}$。
- 参数保护：$V \ge 5\text{ mL}$，$T \ge 100\text{ K}$，$n \ge 10^{-4}\text{ mol}$。

## 2. 核心解析方程
- 等温常量：$C = PV = 1000\,nRT\text{ (kPa}\cdot\text{mL)}$；压强 $P = C / V$；体积倒数 $1/V = 1000 / V_{\text{mL}}\text{ (L}^{-1}\text{)}$。
- 高温对照等温线：$T_{\text{hot}} = T + 80\text{ K}$，$P_{\text{hot}} = 1000\,nRT_{\text{hot}}/V$。
- 热运动速率标度：$\sqrt{T / 300}$。

## 3. 特例与边界
- $P\text{-}(1/V)$ 图线为过原点直线，斜率为 $nRT$（单位 J）。
- 同体积下高温等温线严格位于低温线上方；`dt <= 0` 原态返回。

## 4. 不变量与误差预算
- 等温乘积守恒：$|PV - nRT| < 10^{-5}\text{ kPa}\cdot\text{mL}$。
- $P/(1/V)$ 斜率一致误差 $< 10^{-6}\text{ J}$。
