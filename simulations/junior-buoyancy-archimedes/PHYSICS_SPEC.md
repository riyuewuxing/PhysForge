# 阿基米德浮力与排水 (`junior-buoyancy-archimedes`) 物理规格

## 1. 坐标系与假设
- 竖直向上为正；溢水恒定液面位于 $y = 0$，容器底部位于 $y = -H_{\text{tank}}$（$H_{\text{tank}} = 0.60\text{ m}$）。
- 均匀、不可压缩静止液体；忽略表面张力与空气浮力；教学重力常数 $g = 9.8\text{ m/s}^2$（与 `evaluateArchimedesBuoyancy` 一致）。
- 物体视为均质立方体，物理边长 $h_{\text{obj}} = V^{1/3}$；体积输入单位为 $\text{cm}^3$（内部换算 $V = V_{\text{cm}^3} \times 10^{-6}\text{ m}^3$）。
- **唯一几何映射**（`geometry.ts`）：水面、槽底、物块中心与物块边长共用同一比例尺 `WORLD_PER_PHYS_M = 2.4`，零二次缩放或独立夹紧。

## 2. 状态向量与单边约束方程
- 参数：`mode` (`'measured'` 测力计控深 | `'free'` 自由浮沉), `liquidDensityKgM3` ($\ge 0$), `objectDensityKgM3` ($\ge 10$), `objectVolumeCm3` ($\ge 10$), `submergedFraction` ($[0,1]$), `depthM` ($\ge 0$, 初始绳端悬点深度)。
- 排开液体体积由中心位置 $y$ 与水面相交几何连续决定：$f_{\text{sub}} = \text{clamp}((h_{\text{obj}}/2 - y)/h_{\text{obj}}, 0, 1)$，$V_{\text{排}} = V \cdot f_{\text{sub}}$。
- 浮力与重力：$F_{\text{浮}} = \rho_{\text{液}} V_{\text{排}} g$，$G = \rho_{\text{物}} V g$。
- **单边吊绳约束（仅能受拉）**：
  - `measured` 模式下绳端悬点 `ropeHangY` 为绳拉紧时的最低中心位置。仅当 $y \le y_{\text{hang}}$、静止且 $F_{\text{浮}} \le G$ 时绳处于绷紧态（`isRopeSlack = false`），$F_{\text{示}} = G - F_{\text{浮}} \ge 0$，$\Sigma F = 0$。
  - 当 $F_{\text{浮}} > G$（如 $\rho_{\text{物}} = 200\text{ kg/m}^3$ 全浸没于水中）或物块高于悬点时，上吊绳**松弛**（`isRopeSlack = true`），$F_{\text{示}} = 0$，无虚假向下约束力，初始净力 $\Sigma F = F_{\text{浮}} - G > 0$，推进后按 RK4 自由上浮至漂浮平衡 $F_{\text{浮}} = G$。
  - `free` 模式未挂测力计：`isScaleAttached = false`、`scaleReadingN = 0`，观测输出/公式/矢量图不呈现测力计。
- **槽底接触与水阻**：自由或松弛运动时 $m\ddot{y} = F_{\text{浮}}(y) + F_{\text{支}} + F_{\text{阻}}(\dot{y}) - G$。触底（$y_{\text{bot}} = -H_{\text{tank}} + h_{\text{obj}}/2$）、上界及松弛转拉紧（下降回到 `ropeHangY`）均通过 `bisectEvent`（`timeTolerance = 1e-9 s`）定位。静止于槽底且 $F_{\text{浮}} < G$ 时 $F_{\text{支}} = G - F_{\text{浮}}$、$\Sigma F = 0$；当 $\rho_{\text{液}}$ 升高使 $F_{\text{浮}} > G$ 时 $F_{\text{支}} = 0$ 并自动离底上浮。

## 3. 解析特例与边界
- 特例 1：$\rho_{\text{液}} = 1000\text{ kg/m}^3$, $V_{\text{排}} = 100\text{ cm}^3$, $g = 9.8\text{ m/s}^2 \implies F_{\text{浮}} = 0.9800\text{ N}$。
- 特例 2：完全浸没（$f_{\text{sub}} = 1$）且 $F_{\text{浮}} \le G$ 时继续增大深度 $h$，$F_{\text{浮}}$ 严格恒定（$\partial F_{\text{浮}}/\partial h = 0$）。
- 特例 3：轻物体 $\rho_{\text{物}} = 200\text{ kg/m}^3$、$V = 100\text{ cm}^3$、全浸没 $h = 0.18\text{ m}$ 时，`measured` 模式在 $t=0$ 绳松弛、$F_{\text{示}} = 0$、$\Sigma F = +0.784\text{ N}$；运行 3 s 后上浮至 $f_{\text{sub}} = 0.20$、$F_{\text{浮}} = G = 0.196\text{ N}$。
- 特例 4：部分浸没跨越松弛点（$\rho_{\text{物}} = 600$）：$f_{\text{sub}} = 0.4$ 绷紧 ($F_{\text{示}} = 0.196\text{ N}$)，$f_{\text{sub}} = 0.6$ 临界 ($F_{\text{示}} = 0$)，$f_{\text{sub}} = 0.8$ 松弛 ($\Sigma F = +0.196\text{ N}$)。
- 几何特例：$V = 1000\text{ cm}^3$（边长 $0.10\text{ m}$）、$h = 0.18\text{ m}$ 时物块顶面位于 $y = -0.13\text{ m}$，严格低于水面 $y = 0$；沉底时底面严格贴合 $y = -0.60\text{ m}$。

## 4. 守恒不变量与验收
- `checkInvariants` 直接核验实际绘制/报告力矢量之和 $|F_{\text{浮}} + F_{\text{示}} + F_{\text{支}} + F_{\text{阻}} - G - \Sigma F| < 10^{-9}\text{ N}$，禁止使用 $\max(F_{\text{浮}}, G)$ 替代真实重力。
- 校验单边约束非负性：`scaleReadingN >= 0`、`normalForceN >= 0`、松弛与自由模式下 `scaleReadingN === 0`。
