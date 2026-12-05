# B5 通用方程与拉格朗日实验室

- 单一确定性白名单 AST：256 字符、80 节点，显式乘法，科学计数法、幂右结合且优先于一元负号；不执行用户代码。变量 x,v,vx(=v),theta(=x),omega(=v),t,k,m,g,A,w,gamma,mu(=k),pi,e。禁止未提供的二维 y/vy；缺失变量、除零、非有限中间量均报告错误。原 mathjs 动态预加载仅保留独立参考测试兼容入口，不决定运行语义；生产内核不加载它。
- 自定义方程为一维加速度 a(x,v,t)，不推断机械势能/角动量，只提供平动动能。错误保持最后有效状态，真实时间不前进，发出单次停止事件；无头验收不得通过。未声称能预知所有连续时间奇点或自动判定刚性。
- 受驱线性振子 m x''=-kx-γv+A cos(wt)；摆 θ''=−g/L sinθ−γω+A cos(wt)，L=max(.3,.1k) m（沿用旧参数映射）；机械能为 .5mL²ω²+mgL(1−cosθ)。只在无驱无阻尼时检查机械能守恒。
- Kepler 保留原 .2m 有限核心；外部点质量反平方引力，内部均匀球引力 a=−μr/R³，势能 U=m[−μ/R+μ(r²−R²)/(2R³)]，边界力/势能连续。零切向初速是真实合法输入；初半径=max(.4,|initialPos|)。机械能、角动量均为总量 SI（非单位质量量）。固定参数子步界、有限工作量；不宣称任意步长或近点都有 1e−6 能量精度。

- 在线/离线共享模式展示字段与真实通道；自定义输入显式应用，不按键自动运行，不被枚举回退替换。任意表达式的量纲由建模者负责。相图坐标是 x-v 或 θ-ω，禁止把速度坐标当作实际空间力的纵坐标；初值手柄与相点重合，只在初始态可编辑。轨道核心、相图坐标标注与 DiagramIR 一致。

- 有限核心近点步长上限为 min(1/240, 0.005 sqrt(R³/μ))，参数固定时子步规则确定；零角动量穿核 1 秒、μ=1/6/40 的能量偏差测试阈值 1e-4。该有限范围测试不构成对任意轨迹的精度保证。

- V4 B5 display contract: chart ordinate is v/f or ω/f with fixed positive f=√(k/m) for scalar templates (display reference only for arbitrary expressions), f=√(g/L) for pendulum, and f=1 for Kepler. Raw state, telemetry and integrator are unchanged; numeric ticks retain actual velocity/angular-velocity units. Initial-condition handle inverts this transform; DiagramIR applies the same chart transform and original-unit ticks. Kepler x-y coordinates, core radius and force geometry remain isotropic.
