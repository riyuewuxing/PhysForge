# 三段复合场：加速—偏转—有界磁场 (`gk-em-three-stage-combo-field`) 物理规格

## 1. 区域划分、有限极板与坐标约定
- 固定几何尺寸：`L1 = 1.6 m`（加速区 $[-L_1, 0)$），`L2 = 2.4 m`（偏转极板水平范围 $[0, L_2]$，极板间距 `D = 2.6 m`，即上/下极板位于 $y = \pm D/2 = \pm 1.3\text{ m}$ 且仅存在于 $x \in [0, L_2]$），有界磁场条带 $(L_2, L_2 + W_B]$（$W_B \in [0.8, 5.0]\text{ m}$，竖直方向按充分宽带处理，视图虚线框仅标核心观察区）。
- 开口、极板端点与板外无场区：
  - 偏转区开口位于左端 $(x = 0, |y| < D/2)$ 与右端 $(x = L_2, |y| < D/2)$；极板实壁为 $(x \in [0, L_2], y = \pm D/2)$（含右端点 $(L_2, \pm D/2)$）。
  - 所有板外区域（含 $x \in [0, L_2]$ 且 $|y| > D/2$、$x < -L_1$、$x > L_2 + W_B$）均为无场漂移区 `drift`（$E = 0, B = 0$）。
- 分区恒场分布：
  - 加速区 `accel`（$x \in [-L_1, 0), |y| < D/2$）：$E_x = \operatorname{sgn}(q)|U_1|/L_1$，$B = 0$。
  - 偏转区 `deflect`（$x \in [0, L_2], |y| < D/2$）：$E_y = -U_2/D$，$B = 0$。
  - 有界磁场区 `magnetic`（$x \in (L_2, L_2 + W_B]$）：$E = 0$，$B_z = -B$（`B > 0` 垂直纸面向里）。
  - 无场漂移区 `drift`：$E = 0, B = 0$。

## 2. 分区推进、再次入场与精确事件捕获
- 推进方法：按分区恒场切分入场与余步（严禁跨越场区突变边界做单次混场 Boris 步进）。
  - 每个子步内仅在当前所属恒场区推进：匀强电场区与漂移区使用 `stepBorisPusher`（常加速度精确），纯匀强磁场区使用精确回旋 Rodrigues 旋转（零相位滞后、能量与半径守恒到浮点精度）；最大子步 `1/480 s`。
  - 若当前子步跨越边界，按子步内最早事件时刻使用 `bisectEvent`（`timeTolerance = 1e-13 s`，在 `maxIterations = 64` 内稳定收敛且远严于 $|\Delta t| \le 10^{-7}\text{ s}$ 要求）精确定位边界并切换场区，余步在新恒场区内继续积分。
- 磁场向左折返至 $x = L_2$（$v_x < 0$）的三种互斥判定（禁止仅凭 $x$ 切回偏转电场，禁止无根时强制投影到极板面，亦不得直接将二分时间截断造成的数纳米 `y` 偏差与 $10^{-12}\text{ m}$ 对比）：
  1. 仍以 `bisectEvent` 定位回穿时刻 `t` 并保留最早事件、部分步耗时与停后幂等；
  2. 以当前纯磁场精确回旋不变量（圆心 $(C_x, C_y)$ 与半径 $R$）求解圆弧与竖直线 $x = L_2$ 的独立几何交点纵坐标 $y_{\text{arc}} = C_y \pm \sqrt{\max(0, R^2 - (L_2 - C_x)^2)}$；当 $|y_{\text{hit}} - y_{\text{arc}}| \le |v_y|\max(\text{timeTol}, \Delta t_{\text{bracket}}) + 10^{-12}\text{ m}$ 时确认两者属同一事件，以 $y_{\text{arc}}$ 与有限极板半间隙 $D/2$ 按 $\varepsilon_{\text{geo}} = 10^{-12}\text{ m}$ 互斥判别；
  3. $|y| < D/2 - \varepsilon_{\text{geo}}$（从开口进入）：切入 `deflect`，发 `return-deflect` 事件；
  4. $|y| > D/2 + \varepsilon_{\text{geo}}$（绕过极板端点）：切入无场 `drift`，发 `bypass-deflect-outside` 事件，后续继续检测是否撞击板面或再次入场；
  5. $||y| - D/2| \le \varepsilon_{\text{geo}}$（命中极板端点，含 `q=2, U₁=8, U₂=-1, B=3.25` 与 `q=1, U₁=16, U₂=18, B=4.16` 对应 $y_{\text{return}} = y_e + 2mv_x/(qB) = \pm 1.3\text{ m}$）：唯一停驻 `plate-hit`，发 `plate-hit` 事件并返回 `halt: true`，不得先发 `bypass-deflect-outside` 或 `return-deflect`。
- 无场 `drift` 区匀速直线漂移时仍检测子步内与以下有限边界的最早交点（$\varepsilon_{\text{geo}} = 10^{-12}\text{ m}$）：
  - 上/下有限极板面 $y = \pm D/2$ 且交点 $x \in [0, L_2]$（`plate-hit`，停驻）；
  - 偏转区右开口 $x = L_2$ 且 $|y| < D/2, v_x < 0$（切入 `deflect`）；
  - 偏转区左开口 $x = 0$ 且 $|y| < D/2, v_x > 0$（切入 `deflect`）；
  - 磁场左边界 $x = L_2$ 且 $v_x > 0$（切入 `magnetic`）；
  - 加速区右边界 $x = 0$ 且 $|y| < D/2, v_x < 0$（切入 `accel`）。
- 相切与穿出分离：
  - 仅在解析/几何严格判定 $x_{\max} = C_x + R \le L_2 + W_B + \varepsilon_{\text{tan}}$（$\varepsilon_{\text{tan}} = 10^{-9}\text{ m}$）时认为未穿出右边界；
  - 磁场内法向速度 $v_x$ 由正过零时，用 `bisectEvent` 定位 `max-penetration` 转折点（若 $|x_{\max} - (L_2 + W_B)| \le \varepsilon_{\text{tan}}$ 则标记为精确切触，不触发 `exit-bfield`）。
  - 仅当严格越界 $x_{\max} > L_2 + W_B + \varepsilon_{\text{tan}}$ 且在磁场内发生有向越界（$x_{\text{prev}} \le L_2 + W_B$ 且 $x_{\text{next}} > L_2 + W_B$）时触发 `exit-bfield` 并切入漂移区。
- 撞击极板或飞出观察边界时返回 `halt: true` 与真实部分步 `advancedTime = ps.t - state.t`；停驻后再调 `step` 返回 `advancedTime: 0, halt: true`。

## 3. 解析特征量、展示近似与边界
- 加速末速 $v_0 = \sqrt{2|q|U_1/m}$；偏转末速 $v_1 = \sqrt{v_0^2 + v_y^2}$；回旋半径 $R = mv_1/(|qB|)$。
- 右边界相切临界磁感应强度（全精度计算，不随控件步长舍入）：
  $$B_{\min} = \frac{mv_1(1 - \operatorname{sgn}(qB)\sin\theta)}{|q|W_B}$$
- `tangentStatus` 区分 `exact`（$|B - B_{\min}| \le 10^{-9}\max(1, B_{\min})$ 且未打板）、`returns`（$x_{\max} < L_2 + W_B - \varepsilon_{\text{tan}}$）与 `exits`（$x_{\max} > L_2 + W_B + \varepsilon_{\text{tan}}$）；不再使用 `0.08 m` 粗判据。
- UI 控件允许 `step = 0.01` 保留如 `2.91 T` 的预设输入，同时提供独立“恢复精确 $B_{\min}$”入口与偏离提示，展示近似与物理求解严格分离。
- $q = 0$、$U_1 = 0$、$B = 0$（退化直线漂移）、`B < 0`（反向偏转）与 `dt = 0` 均不产生 `NaN` / `Infinity`。

## 4. 守恒与误差预算
- 纯磁场阶段相对动能漂移 $\max|E_k - E_{k,\text{entry}}| / \max(1, E_{k,\text{entry}}) < 10^{-6}$。
- $1/240\text{ s}$、$1/480\text{ s}$、$1/960\text{ s}$ 三步长下临界事件唯一性、时刻（$\le 10^{-7}\text{ s}$）、位置与后续轨迹一致。
