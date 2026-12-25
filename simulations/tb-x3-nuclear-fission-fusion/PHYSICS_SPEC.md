# 比结合能、核裂变与核聚变 (`tb-x3-nuclear-fission-fusion`) 物理规格

## 1. 模式与物理常数
- 质能换算：$1\text{ u} = 931.494\text{ MeV}/c^2$。
- 三种模式：`binding-curve`（比结合能曲线）、`fission`（${}^{235}\text{U}+n \to {}^{141}\text{Ba}+{}^{92}\text{Kr}+3n$）、`fusion`（${}^{2}\text{H}+{}^{3}\text{H} \to {}^{4}\text{He}+n$）。

## 2. 半经验质量公式（SEMF）与实验锚点
- 轻核锚点：${}^2\text{H}=1.112$, ${}^3\text{H}=2.827$, ${}^4\text{He}=7.074\text{ MeV/核子}$；$4 < A < 12$ 采用含凹谷正弦修正过渡至 ${}^{12}\text{C}=7.68\text{ MeV}$。
- $A \ge 12$ 沿 $\beta$ 稳定谷 $Z \approx A/(2 + 0.0155 A^{2/3})$，采用 $a_v=15.8, a_s=17.8, a_c=0.711, a_{\text{sym}}=23.7\text{ MeV}$。
- 典型放能：聚变 `17.59 MeV`，裂变 `200.6 MeV`，对应质量亏损 $\Delta m = \Delta E / 931.494\text{ u}$。

## 3. 边界与守恒
- `probeMassA` 整数钳位于 $[2, 238]$；`dt <= 0` 原态返回。
- 质量数与电荷数前后差值严格为 0；$|\Delta m \cdot 931.494 - \Delta E| < 10^{-4}\text{ MeV}$；${}^{56}\text{Fe}$ 比结合能处于 $8.5\text{–}9.0\text{ MeV}$ 且高于 ${}^4\text{He}$ 与 ${}^{235}\text{U}$。
