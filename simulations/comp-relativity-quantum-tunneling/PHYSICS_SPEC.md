# C03 狭义相对论时空图与一维量子波包隧穿（comp-relativity-quantum-tunneling）

## Direct manipulation boundary

The TDSE mode exposes independent initial wave-packet inputs (`waveMomentumK0`, `packetSigma`) and potential topology/width (`potentialShape`, `barrierWidth`) at the initial state. The existing potential-height point handle remains the sole direct graphical editor for `barrierHeightV0`. Its handle is withheld whenever the wavefunction is evolving or its state key no longer matches the selected inputs; the host's initial-frame direct scalar controls remain the only scalar route for those initial-state inputs. The Minkowski diagram exposes `lorentzBeta` on the displayed `ct′` observer axis and retains the event point for `eventX`/`eventCt`. This remains a static analytic comparison, never a simulated clock or flight.

Only the visible `main` layer enables these controls.

## 1. 狭义相对论时空图（`mode = 'minkowski-relativity'`）
- 洛伦兹变换：$(x', ct') = \gamma(x - \beta c t,\ c t - \beta x)$，严格校验固有时空间隔不变量 $\Delta s^2 = (ct)^2 - x^2$ 跨参考系相对误差 $< 10^{-10}$。
- 同屏可视化光锥 $|x|=ct$、类时/类空不变双曲线、同时线倾斜与双生子佯谬世界线固有时对比。

## 2. 一维含时薛定谔方程 Crank-Nicolson 隐式求解器（`mode = 'tdse-tunneling'`）
- 512 格空间网格（$x \in [-50, 50]$），$\hbar=1, m=1$：
  $$\left(I + \frac{i \Delta t}{2} H\right)\psi^{n+1} = \left(I - \frac{i \Delta t}{2} H\right)\psi^n$$
  以复数三对角 Thomas 算法严格求解，凯莱幺正算子 $(I+iK)^{-1}(I-iK)$ 保证 **1000 步总概率归一化漂移 $< 10^{-10}$**。
- 支持单势垒、双势垒共振隧穿与方势阱，实时积分左侧反射率 $R(t)$ 与右侧透射率 $T(t)$；满足 $E_0 < V_0$ 时 $T > 0$ 且随势垒厚度增加指数衰减。

## F12 待施工：独立复核契约（未运行，不代表已修复）
- 量子：有限域零值 ghost-cell / 反射边界的离散 Hamiltonian；归一化不等于正确散射。核对独立离散能量期望、空间步长、步进精度、初始波包动量展宽。明确中心能量与完整能谱，不能说有限宽波包所有分量均低于势垒。有限盒长期反射后不得称渐近散射系数。
- 概率：以实际离散 V 非零支持域两端为界，左、中（双势垒间腔也在其中）、右概率在初始化与步进必须同一口径并闭合。左/右占据概率在入射、散射重叠、边界返回期间不等于 R/T；保留兼容数值字段时明确 UI 语义。不存在势垒时另定义区域；不能直接据左区概率判定已经反射。
- 时空：用等单位 x 与 ct，光锥斜率 ±1；x' 轴 ct=βx，ct' 轴 x=βct；有向 β、反变换、类时/类空/类光与实际事件和坐标投影统一。双生子比较必须明确折返同一出发/重逢事件（或仅展示匀速段固有时间，不冒充完整重逢）；普通平移参考系不等于洛伦兹变换。
- 视觉：两种模式各自真实参数、公式、数据、共用 Canvas/DiagramIR 几何，势能与概率密度使用分别标定坐标或独立面板，图中物理单位与无量纲假设可读。不得从固定截断幅度或抽样漏峰误导。
- 已准备十项独立测试（预备性、未执行）；下一轮在 F11 同 SHA 验收闭环后重基，先跑 red，再做最小实现。预计其中分区、导出、模式过滤为真实旧缺陷；能量/洛伦兹反变换为阳性对照，不能将预期当结果。

- F12 H63 补充阳性离散本征态 Cayley 相位独立对照（零势极限、零值虚网格）；相对论固定事件是 static-analytic 参数比较，不伪造物理飞行时钟，双生子仅明确理想折返路径或匀速段解释。


## H63 F12 纠偏契约（覆盖早期 R/T、移动时钟等不准确措辞）

- TDSE 为约化单位、512 节点有限反射盒，CN Cayley 离散幺正推进，步长不大于 0.05；以实际离散势能非零支持区划分左/中/右，占据概率不是即时散射系数。零势时按 x=0 分区。边界区占据及历史峰值提示有限盒反射影响。独立重算离散能量、范数与分区闭合。
- 洛伦兹事件与双生子比较为静态解析调参，运行时钟停止；x、ct 同比例，光锥和四轴、事件、投影采用同一坐标。理想折返点 A=(5β,5)，重逢 B=(0,10)，留守固有时 10，旅行固有时 10/γ；不是恒速无折返旅行。
- TDSE 密度、Re/Im 波函数、离散势场独立纵轴共享横坐标，导出保留全部节点；时空图使用同一几何。模型筛选参数、遥测和公式；禁止将普通平移参考系当洛伦兹变换。
- 红灯 fd5c5d1：958 项中 7 项失败（F12 13 项中 7 项失败），CI 45942527123；保留阳性离散 Cayley、本征态相位、Lorentz 逆变换证据，不降低原断言。
