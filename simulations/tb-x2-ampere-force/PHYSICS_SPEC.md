# 安培力与磁电式电流表 (`tb-x2-ampere-force`) 物理规格

## 1. 模式与常数
- 两种模式：`wire-rail`（通电导体棒在导轨上受安培力运动）与 `galvanometer`（磁电式电流表辐向均匀磁场均匀刻度）。
- 电流表线圈面积 $S = 4.0 \times 10^{-4}\text{ m}^2$；游丝扭转劲度系数 $k_s = 0.08\text{ mN}\cdot\text{m/deg}$。

## 2. 核心方程
- 安培力与加速度：$F = BIL\sin\theta$，$a = F / \max(0.02, m)$。
- 导体棒导轨区间限位 $x \in [-1.35, 1.35]\text{ m}$（触碰限位时 $v = 0$）。
- 电流表磁力矩（内部量程折算 $I_{\text{coil}} = 0.01 I$）：$M = NBI_{\text{coil}}S$，平衡偏角 $\alpha_{\text{eq}} = \text{clamp}(M/k_s, -65^\circ, 65^\circ)$，指针按一阶阻尼 $\min(1, 10\Delta t)$ 逼近。

## 3. 特例与边界
- $\theta = 0^\circ$ 或 $180^\circ$（平行磁场）时 $F = 0$。
- 电流反向时安培力与偏角同步反号；`dt <= 0` 不推进状态。

## 4. 不变量与误差预算
- $|F - BIL\sin\theta| < 10^{-6}\text{ N}$；$|M - NBI_{\text{coil}}S| < 10^{-6}\text{ mN}\cdot\text{m}$。
