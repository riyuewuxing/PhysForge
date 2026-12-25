# 杠杆平衡条件探究 (`junior-lever-balance`) 物理规格

## 1. 坐标系与假设
- 二维竖直平面，$x$ 向右、$y$ 向上；轻质刚性直杆总长 $L = 1.00\text{ m}$（坐标 $[-0.50, 0.50]\text{ m}$），忽略杆重与转轴摩擦。
- 支点位置 `fulcrumX` $\in [-0.30, 0.30]\text{ m}$；左、右挂点相对支点力臂坐标 $r_L = -\text{leftArmM}$, $r_R = +\text{rightArmM}$。
- 施力方向相对**竖直向下**的偏角 $\theta_L, \theta_R$（$0^\circ$ 为垂直向下；$90^\circ$ 为沿杆水平向右，转矩严格为零）。

## 2. 力矩方程与动力学
- 垂直有效力臂：$d_L = |r_L \cos\theta_L|$, $d_R = |r_R \cos\theta_R|$。
- 二维力矩（逆时针为正）：$\tau_L = \text{leftForceN} \cdot \text{leftArmM} \cdot \cos\theta_L$, $\tau_R = -\text{rightForceN} \cdot \text{rightArmM} \cdot \cos\theta_R$，净力矩 $\tau = \tau_L + \tau_R$。
- 倾转角度 $\phi$ 按过阻尼角动力学演化并限幅至 $\pm 22^\circ$（$\tau = 0$ 时保持水平平衡 $\phi = 0$）。

## 3. 解析特例与边界
- 特例 1：`leftForceN = 2 N`, `leftArmM = 0.30 m`, `rightForceN = 3 N`, `rightArmM = 0.20 m`, $\theta_L = \theta_R = 0^\circ \implies \tau_L = +0.60\text{ N}\cdot\text{m}$, $\tau_R = -0.60\text{ N}\cdot\text{m}$, $\tau = 0$。
- 特例 2：沿杆施力（$\theta = 90^\circ$）时有效力臂与转矩均为 $0$。
- 特例 3：移动支点改变左右力臂后，倾斜方向严格与净力矩符号一致。
