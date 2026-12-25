# 液体压强与深度关系 (`junior-liquid-pressure`) 物理规格

## 1. 坐标系与物理方程（复用 `@physforge/physics-core#evaluateHydrostaticPressure`）
- 开口静止不可压缩均匀液体；自由液面处 $h = 0$，表压 $p_{\text{gauge}} = 0\text{ Pa}$（明确不含大气压 $p_0$）。
- 任意深度 $h \ge 0$ 处表压：$p = \rho g h$（教学重力常数 $g = 9.8\text{ m/s}^2$）。
- 支持容器构型：`cylinder`（柱形容器）、`flared`（上宽下窄）、`narrow`（上窄下宽）、`communicating`（连通器），同种静止液体同一深度表压严格与容器形状无关；连通器各支管自由液面等高。

## 2. 解析特例与边界
- 特例 1：水（$\rho = 1000\text{ kg/m}^3$）、$h = 0.20\text{ m}$、$g = 9.8\text{ m/s}^2 \implies p = 1960\text{ Pa}$。
- 特例 2：自由液面 $h = 0 \implies p = 0\text{ Pa}$。
