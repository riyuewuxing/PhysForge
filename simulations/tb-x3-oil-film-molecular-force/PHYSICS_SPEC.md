# 油膜法测分子直径与分子间作用力 (`tb-x3-oil-film-molecular-force`) 物理规格

## 1. 模式与单位换算
- 两种模式：`oil-film`（单分子油膜法测油酸分子直径）与 `molecular-force`（Lennard-Jones 分子力与分子势能曲线）。
- 每方格面积 $1\text{ cm}^2 = 10^{-4}\text{ m}^2$；$1\text{ mL} = 10^{-6}\text{ m}^3$。
- 下界保护：浓度 $c/100 \ge 10^{-4}$，滴数 $\ge 1$，格数 $\ge 1$，间距比 $r/r_0 \ge 0.5$。

## 2. 核心公式
- **油膜法**：$V_{\text{drop}} = 10^{-6}/N_{\text{drop}}$，$V_{\text{纯}} = V_{\text{drop}} \cdot (c/100)$，$S = n \times 10^{-4}\text{ m}^2$，$d = V_{\text{纯}} / S$。
- **归一化 Lennard-Jones 势与力**（令 $\tilde{r} = r/r_0$）：
  $$\frac{E_p}{\varepsilon} = \tilde{r}^{-12} - 2\tilde{r}^{-6},\quad F_{\text{斥}} = 12\tilde{r}^{-13},\quad F_{\text{引}} = -12\tilde{r}^{-7},\quad F = F_{\text{斥}} + F_{\text{引}}$$
- 平衡位置判定：$|\tilde{r} - 1| < 0.025$ 为平衡，`r < 1` 斥力主导，`r > 1` 引力主导。

## 3. 边界与误差预算
- 油膜直径残差 $|d - V_{\text{纯}}/S| < 10^{-14}\text{ m}$。
- $\tilde{r} = 1$ 处 $|F| < 10^{-9}$、$|E_p/\varepsilon + 1| < 10^{-9}$ 且严格低于 $\tilde{r} = 0.95, 1.05$。
- 合力叠加 $|F - (F_{\text{斥}} + F_{\text{引}})| < 10^{-9}$。
