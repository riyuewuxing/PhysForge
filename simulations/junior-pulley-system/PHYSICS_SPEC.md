# 滑轮组省力与绳端位移关系 (`junior-pulley-system`) 物理规格

## 1. 坐标系与物理关系（复用 `@physforge/physics-core#evaluatePulleySystem`）
- 竖直向上为正；固定天花板位于 $y = 1.0\text{ m}$。
- 承重绳股数 $n \in \{1, 2, 3, 4\}$（`supportingStrands`）；重物重量 $G$（N）；动滑轮自重 $G_{\text{动}}$（N，仅 $n \ge 2$ 计入）；提升高度 $h$（m）。
- 不计绳重与轮轴摩擦：
  - 绳端拉力：$F = \frac{G + G_{\text{动}}}{n}$
  - 绳端拉绳距离：$s = n h$
  - 有用功 $W_{\text{有}} = G h$，总功 $W_{\text{总}} = F s$，机械效率 $\eta = W_{\text{有}} / W_{\text{总}}$。

## 2. 解析特例与边界
- 特例 1：理想两股（$n=2, G_{\text{动}}=0$）提 $G=100\text{ N}$，$F = 50\text{ N}$；提升 $h=0.20\text{ m}$ 拉绳 $s=0.40\text{ m}$，$\eta = 100\%$。
- 特例 2：加入 $G_{\text{动}}=20\text{ N}$ 后 $F = 60\text{ N}$，$\eta = 100/120 \approx 83.3\%$。
- 特例 3：定滑轮（$n=1$）不省力不费距离，$F = G, s = h$。
