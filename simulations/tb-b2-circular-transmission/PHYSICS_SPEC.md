# 圆周运动传动装置 (`tb-b2-circular-transmission`) 物理规格

## 1. 坐标系与假设
- 三种理想无打滑传动模式：`'belt'`（皮带传动，同向等边缘线速度）、`'gear'`（外啮合齿轮，反向等边缘线速度）、`'coaxial'`（同轴刚性连接，同向等角速度）。
- 参数下界：`radiusA >= 0.2 m`、`radiusB >= 0.2 m`、`omegaA >= 0.1 rad/s`。

## 2. 核心方程
- 主动轮 A：$v_A = \omega_A r_A$，$a_{nA} = \omega_A^2 r_A$，$T_A = 2\pi / \omega_A$。
- 从动轮 B：
  - `'coaxial'`：$\omega_B = \omega_A$；
  - `'gear'`：$\omega_B = -v_A / r_B$；
  - `'belt'`：$\omega_B = v_A / r_B$。
- $v_B = |\omega_B| r_B$，$a_{nB} = \omega_B^2 r_B$，$T_B = 2\pi / \max(0.05, |\omega_B|)$。
- 角位移推进：$\theta_A \mathrel{+}= \omega_A \Delta t$，$\theta_B \mathrel{+}= \omega_B \Delta t$。

## 3. 解析特例与边界
- `'belt'` / `'gear'` 任意半径比下恒满足 $v_A = v_B$、$\omega_B / \omega_A = \pm r_A / r_B$、$a_{nA} / a_{nB} = r_B / r_A$。
- `'coaxial'` 恒满足 $\omega_A = \omega_B$、$v_A / v_B = r_A / r_B$、$a_{nA} / a_{nB} = r_A / r_B$。
- 边界：`r_A = r_B` 时速度/角速度/向心加速度大小全等；`dt <= 0` 不推进，无除零。

## 4. 误差预算与验收
- `checkInvariants` 约束残差 $|v_A - v_B|$（或 $|\omega_A - \omega_B|$）$< 10^{-6}$；转向符号严格匹配模式。
