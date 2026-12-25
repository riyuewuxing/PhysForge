# 力的合成与斜面正交分解 (`tb-b1-force-composition`) 物理规格

## 1. 坐标系与假设
- 静态解析平衡计算模块（不涉及刚体动力学时间演化，`step` 仅同步推进时钟 `state.t + dt` 供前端一致显示）。
- $F_1$ 沿 $+x$ 轴，$F_2$ 与 $+x$ 轴夹角 $\theta$（`angleDeg`）；斜面分解重力常数 $g = 9.8\text{ m/s}^2$，质量 $m \ge 0.5\text{ kg}$。

## 2. 核心方程
- `'composition'`（平行四边形定则）：
  - $F_x = F_1 + F_2\cos\theta$，$F_y = F_2\sin\theta$；
  - 合力大小 $F = \sqrt{F_x^2 + F_y^2}$；
  - 方向有效性：仅当 $F > 10^{-9}\text{ N}$ 时 `resultantDirectionDefined = true`，偏角 $\phi = \operatorname{atan2}(F_y, F_x)$；当 $F \le 10^{-9}\text{ N}$（零合力）时，**零向量无确定方向**，`resultantDirectionDefined = false`（观测字典保留有限数值 `0` 与 `resultantDirectionDefined = 0`，所有界面/公式/矢量标签必须显式显示“无定义”或“不适用”，严禁将零合力方向误标为 $0^\circ$）。
- `'incline-decompose'`（斜面正交分解）：
  - $G = mg$，沿斜面向下分力 $G_1 = G\sin\alpha$，垂直斜面分力 $G_2 = G\cos\alpha$。

## 3. 解析特例与边界
- $\theta = 0^\circ \implies F = F_1 + F_2$；$\theta = 180^\circ \implies F = |F_1 - F_2|$；$\theta = 90^\circ, F_1 = 3, F_2 = 4 \implies F = 5\text{ N}$。
- $\alpha = 0^\circ \implies G_1 = 0, G_2 = mg$；$\alpha = 90^\circ \implies G_1 = mg, G_2 = 0$。
- 任意夹角恒满足 $|F_1 - F_2| \le F \le F_1 + F_2$ 与 $\sqrt{G_1^2 + G_2^2} = mg$。
- 边界：$F_1 = F_2 = 0$ 或 `dt <= 0` 无 `NaN`/`Infinity`。

## 4. 误差预算与验收
- 余弦律与正交分解恒等式残差 $< 10^{-6}\text{ N}$（`checkInvariants` 双不变量门禁）。
