# S04 局部二体掠飞与圆轨相位比较（教学近似）

Direct manipulation is limited to model inputs at the initial-state boundary: the signed impact-parameter marker edits the existing `impactParam`/`flybySide` inputs; the velocity-vector endpoint edits only the tangential `deltaVFraction` and projects away radial pointer motion. Numeric controls expose independent local parameters without duplicating those graphical variables. The direct handle and scalar-group anchors remain in absolute model-world coordinates. The confirmed `SimulationStage.computeEffectiveViewport` applies the same frame translation to the painted body, craft, trajectory, and these controls; do not subtract the origin a second time. At the initial flyby state, the planet-frame screen coordinates are therefore exactly `(-3.2, ±b)` relative to the painted planet marker at `(0, 0)`. Handles are removed after time advances, and all controls require the visible `orbit` layer. The phase-comparison mode remains explicitly **not an actual rendezvous or docking simulation**.

- 掠飞：行星按局部匀速平移，忽略太阳引力及潮汐；在行星平移系积分二体中心力。不是完整三体动力学。有限距离瞬时速度随位置变化；现有历史等效速率残差是换算至初始半径后的能量诊断，不是无穷远实测速率。局部惯性系能量显示为比动能。
- 相位比较：中心体归一化引力参数为1，目标初相在坐标及角度中一致；追踪舱连续相角按积分样本累加；首个目标周期的角差取该时刻真实样本。仅用于周期与参考系教学，不是实际交会对接方案。

## H53 F07 独立复现验收（待运行）
- 交会教学模式的目标初相必须在位置、速度与相角中一致；首个目标轨道周期的相角差是角度，不是向量叉积。仅用于说明开普勒周期关系，不声称已经实现对接或任务规划。
- 掠飞模式实际为局部二体近似、平移行星参考系；有限半径瞬时速率与无穷远渐近速率不能混称。日心量只是局部惯性系的比动能变化，不能冒充完整三体轨道比机械能。
- 模式参数、公式和参考系坐标一致；不得将未使用的参数展示为有效控件。

### 课堂画面的实测轨迹历史

轨迹样本仅供渲染、镜头和示意图导出，不参与力、速度或积分传播。保留间距至少约 0.04 约化时间、容量 420 的实测点（细步长下约 17 个约化时间），再绘制当前真实端点；长时间运行只显示有界历史。行星平移系中每个点减去该点所属时刻的行星坐标，不用当前行星位置替代历史。速度箭头采用固定约化时间系数 0.42，与所选参考系速度同向且同比例；很短箭头不绘。行星及探测器标记是符号，不是天体或飞行器真实尺寸。
