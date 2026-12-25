# 开普勒定律与人造卫星 (`tb-b2-kepler-satellites`) 物理规格

## 1. 坐标系与假设
- 二体中心力无量纲尺度（$GM = 1$，长度以地球半径 $R_E$ 计）：
  - 地表理论基准（$r = 1.00\,R_E$）：第一宇宙速度 $v_1 = 7.91\text{ km/s}$，理论圆轨道周期 $T_1 = 2\pi \sqrt{R_E^3 / (GM)} = 84.4\text{ min}$。
  - 近地圆轨道（`LEO_R = 1.05 R_E`）：$v_{\text{LEO}} = v_1 / \sqrt{1.05} \approx 7.72\text{ km/s}$，$T_{\text{LEO}} = T_1 \times 1.05^{3/2} \approx 90.8\text{ min}$（消除旧版文档 84.4 min 与面板硬编码 88 min 的混用）。
  - 地球同步轨道（`GEO_R = 6.62 R_E`）：$v_{\text{GEO}} = v_1 / \sqrt{6.62} \approx 3.07\text{ km/s}$，$T_{\text{GEO}} = T_1 \times 6.62^{3/2} \approx 1437.5\text{ min} \approx 24.0\text{ h}$。
- 时间单位：无量纲约化时间 $t^*$（$GM = 1, R_E = 1$），示波器与回放时间显式标注 `t*`，避免与秒（s）混淆。
- **点质量中心天体教学假设**：`kepler-area` 模式以中心恒星/引力源为**点质量**（无实体半径碰撞）。当第二定律预设取 $a = 2.0\,R_E, e = 0.55$ 时，近日距 $r_p = a(1-e) = 0.90\,R_E$，仅作等时扇形面积教学演示，不与地球实体表面混淆。

## 2. 两种模式与统一物理状态绑定
- **`kepler-area`（椭圆轨道模式）**：
  - 跟踪对象：椭圆轨道行星。
  - 状态向量 `(x, y, vx, vy, r, speedSim, angMom, energySim)` 由 Velocity-Verlet（最大子步长 `0.002`）积分演化。
  - 初始条件（近日点）：$r_p = a(1-e)$，$v_p = \sqrt{\frac{1+e}{a(1-e)}}$，理论无量纲周期 $T = 2\pi a^{3/2}$。
  - 扇形面积累计：$\Delta A = \frac{1}{2}|x_k y_{k+1} - y_k x_{k+1}|$，取近日点与远日点各 `0.08 T` 区间对比。
  - 仅暴露参数 `mode`、`eccentricity`、`semiMajorA`（隐藏 `customOrbitR`，避免无关参数串入）。
- **`multi-satellite`（多卫星圆轨道竞速模式）**：
  - 跟踪对象：**自定义圆轨道卫星**（半径 `customOrbitR`，同屏另绘 LEO `1.05 R_E` 与 GEO `6.62 R_E` 作角速度对照）。
  - 状态向量直接取自该自定义圆轨道卫星：`r = customOrbitR`，`speedSim = 1 / √r`，`angMom = √r`，`energySim = -1 / (2r)`，`periodSim = 2π r^(3/2)`，`(x, y)` 与 `(vx, vy)` 严格沿圆周运动更新。**严禁串入隐藏的椭圆轨道参数 `semiMajorA` / `eccentricity`！**
  - 仅暴露参数 `mode`、`customOrbitR`。
  - 示波器、仪表盘、公式卡、画布标注与黑白导出 IR 全部读取同一自定义圆轨道状态。

## 3. 解析特例与边界
- 开普勒第二定律：等时间间隔内近地点扇形面积与远地点扇形面积严格相等（$S_1 = S_2$）。
- 开普勒第三定律：不同半径圆轨道满足 $T^2 / r^3 = \text{const}$，$v = \sqrt{GM/r} = v_1 / \sqrt{r/R_E}$，$a_n = g_0 / (r/R_E)^2$，高轨慢、低轨快。
- $e = 0$ 退化为严格圆轨道，速率恒定且角动量 $L = r v$ 与机械能 $E = -1/(2a)$ 守恒。
- 边界：`r` 加 `1e-6` 下界保护避免奇点，`dt <= 0` 不推进；`customOrbitR ∈ [1.1, 6.6]`。

## 4. 误差预算与验收
- 角动量守恒相对误差 $< 10^{-6}$；机械能相对误差 $< 10^{-4}$；等时扇形面积相对误差 $< 10^{-3}$。
- `multi-satellite` 模式下，`r`、`v`、`T`、`L`、`E` 在整个运行过程中保持恒定并与解析式误差 $< 10^{-6}$。
