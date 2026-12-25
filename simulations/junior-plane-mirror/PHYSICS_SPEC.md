# 平面镜成像 (`junior-plane-mirror`) 物理规格

## 1. 坐标系与几何定义
- 二维水平俯视平面，单位：米 ($\text{m}$)。
- 有限平面镜中心在原点 $(0, 0)$，镜面半长 $L_m = \text{mirrorHalfLength}$，镜面倾角 $\alpha = \text{mirrorAngleDeg}$。
- 镜面切向单位向量 $\hat{t} = (-\sin\alpha, \cos\alpha)$，法向单位向量 $\hat{n} = (\cos\alpha, \sin\alpha)$（默认 $\alpha = 0$ 时镜面沿 $y$ 轴竖直放置，法线沿 $x$ 轴）。

## 2. 像点对称性与反射定律
- 物体位置 $\mathbf{P} = (x_o, y_o)$，到镜面有向距离 $d = \mathbf{P} \cdot \hat{n}$，垂足 $\mathbf{H} = \mathbf{P} - d\hat{n}$。
- 虚像位置 $\mathbf{P}' = \mathbf{P} - 2d\hat{n}$，满足 $|\mathbf{P}' - \mathbf{H}| = |\mathbf{P} - \mathbf{H}| = |d|$ 且 $|\mathbf{P}' - \mathbf{P}| = 2|d|$。
- 观察眼位置 $\mathbf{E} = (x_e, y_e)$；视线 $\overline{\mathbf{E}\mathbf{P}'}$ 与无限镜面交点为 $\mathbf{R}$。当物、眼在镜面同侧且交点落在有限镜面范围 $|(\mathbf{R})\cdot\hat{t}| \le L_m$ 内时，像处于可见范围；否则区分“虚像存在但不在有限镜面可见视野内”。

## 3. 解析特例与边界
- 特例 1：$\alpha = 0$, $\mathbf{P} = (-0.30, 0)\text{ m} \implies d_{\text{物}} = 0.30\text{ m}$, $d_{\text{像}} = 0.30\text{ m}$, 物像距 $0.60\text{ m}$。
- 特例 2：任意旋转 $\alpha$，像点仍严格关于镜面对称（$(\mathbf{P}'-\mathbf{P})\cdot\hat{t} = 0$ 且 $d_{\text{像}} = d_{\text{物}}$）。
- 边界：物体与镜面重合 $d = 0$、观察眼位于镜背侧、有限镜面极短时无 `NaN`/`Infinity`。
