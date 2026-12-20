# gk-mech-collision-spring-energy — 物理建模规格书

## 1. 一维光滑轨道双滑块—轻弹簧系统
- 滑块 A 质量 $m_1$、初速 $v_{10}$，滑块 B 质量 $m_2$、初速 $v_{20}$，轻弹簧劲度系数 $k$、原长 $L_0 = 1.6\text{ m}$。
- 四个教学模式：
  1. `elastic-free`：自由光滑轨道弹性碰撞弹簧，精确检验动量与机械能双守恒及共速最大弹性势能 $E_{p,\max} = \frac{1}{2}\frac{m_1 m_2}{m_1+m_2}(v_{10}-v_{20})^2$。
  2. `wall-spring-rebound`：滑块 B 初始靠右侧刚性墙；弹簧被压缩至最长后恢复原长时拉动 B 离墙，离墙前墙提供冲量（动量不守恒），离墙后系统动量严格守恒，全过程机械能守恒。
  3. `inelastic-stick`：共速最大压缩瞬间发生完全非弹性锁扣粘连，对照弹性碰撞量化机械能损失 $\Delta E_k$。
  4. `mass-ratio-rebound`：小质量撞大质量（$m_1 < m_2$），展示碰后 A 反向弹回现象。

## 2. 数值积分与四大临界事件
- 采用 `stepVelocityVerlet` 保守辛积分器，结合 `bisectEvent`（$|\Delta t| \le 10^{-7}\text{ s}$）精确捕获：
  1. `spring-contact`（碰触弹簧）
  2. `max-compression`（共速最大压缩）
  3. `leave-wall`（离墙脱离）
  4. `spring-separate`（恢复原长分离）
