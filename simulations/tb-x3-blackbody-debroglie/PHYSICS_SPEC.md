# 黑体辐射与德布罗意物质波 (`tb-x3-blackbody-debroglie`) 物理规格

## 1. 物理常数与模式
- CODATA 精确常数：$h = 6.62607015\times 10^{-34}\text{ J}\cdot\text{s}$，$c = 2.99792458\times 10^8\text{ m/s}$，$k_B = 1.380649\times 10^{-23}\text{ J/K}$，$e = 1.602176634\times 10^{-19}\text{ C}$，$b = 2.897771955\times 10^{-3}\text{ m}\cdot\text{K}$。
- 粒子质量：$m_e = 9.1093837\times 10^{-31}\text{ kg}$，$m_p = 1.67262192\times 10^{-27}\text{ kg}$，宏观篮球 `0.6 kg`。

## 2. 核心公式
- **普朗克辐射谱**（指数 $>700$ 时下溢返回 0 防溢出）：$B_\lambda(T) = \frac{2hc^2}{\lambda^5(e^{hc/(\lambda k_B T)} - 1)}$；对照经典瑞利-金斯谱 $B_{\text{RJ}} = \frac{2ck_B T}{\lambda^4}$。
- **维恩位移与斯特藩-玻尔兹曼标度**：$\lambda_{\max} = b / T$；相对太阳（$5800\text{ K}$）总功率比 $(T/5800)^4$。
- **德布罗意波长**（非相对论近似）：$p = \sqrt{2mE_k}$，$\lambda = h / p$。

## 3. 边界与误差预算
- 参数下界：$T \ge 500\text{ K}$，$E_k \ge 0.1\text{ eV}$；`dt <= 0` 原态返回。
- 维恩常数残差 $|\lambda_{\max} T - b| < 10^{-6}\text{ mm}\cdot\text{K}$；短波 100 nm 处普朗克谱有限且低于峰值；德布罗意波长相对误差 $< 10^{-9}$。
