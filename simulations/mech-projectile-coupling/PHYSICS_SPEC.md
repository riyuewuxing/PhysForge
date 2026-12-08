# M04 抛体运动与斜面/曲面耦合（`mech-projectile-coupling`）物理建模规范

- **微分方程**：
  - 真空平抛/斜抛：$\ddot{x}=0,\; \ddot{y}=-g$；
  - 二次空气阻力：$\ddot{\mathbf{r}} = \mathbf{g} - \frac{c_d}{m}\|\mathbf{v}\|\mathbf{v}$，由 RK4 高阶推进。
- **边界事件捕获**：`bisectEvent`（$|\Delta t| \le 10^{-8}\text{ s}$）精确捕获落入倾角为 $\theta$ 斜面 $y + x\tan\theta = 0$ 或半圆槽 $(x-R)^2 + y^2 - R^2 = 0$（仅下半圆） 的碰撞时刻与位置。
- **解析验证特征**：
  - 真空平抛落斜面飞行时间 $t_{\text{fly}} = \frac{2v_0\tan\theta}{g}$；
  - 任意发射角斜抛包络线（安全抛物线）$y_{\text{env}}(x) = \frac{v_0^2}{2g} - \frac{g}{2v_0^2}x^2$；
  - 速度反向延长线交于水平位移中点（平抛特性）。

## H20 物理边界、离散时间与适用域
发射点是左端原点；半圆槽圆心 (R,0)，有效槽壁仅为 x∈[0,2R]、y=−√[x(2R−x)] 的下半圆。上半圆不存在，不得捕获伪碰撞；从右槽口上方飞出时记录 escaped 而非 impact，不再模拟未定义区域。平地安全包络模式从地面水平发射时自由飞行时长为零。倾斜面或半圆槽的发射根 t=0 与后续回返根严格区分；先用不超过 1/240 s 的物理子步建立有效侧，必要时在首步寻找有效内点，再二分至 1e−9 s。无阻力采用解析位置和速度，有阻力 RK4 同一子步上限。终止返回 halt、实际 advancedTime 和唯一事件，保留撞前瞬时速度；再步进时间、状态、事件不变。虚线真空对照按同一时刻解析采样，不宣称其也发生相同的碰撞。此轮只改引擎和测试，图解、取景与导出另验。

## H21 课堂几何图解与读数
Canvas、SVG/TikZ 的 DiagramIR 共用同一物理坐标几何源：真实下半圆、斜面、真空安全包络、实际轨迹、同刻真空对照。水平真空发射且 t>0 时，速度反向延长至发射水平线的截点 x/2（用当前真实 x,y）；有阻力或非水平发射时不宣称中点性质。真空平抛到斜面，法向 n=(sinθ,cosθ)，d=x sinθ+y cosθ；t*=v₀tanθ/g，P*=(v₀t*,−gt*²/2)，足点 Q=P*−d_max n；最远点速度平行斜面、PQ 与斜面垂直。构造 P* 明确为理论点，不冒充当前质点。安全包络只画地面以上的 x∈[0,v₀²/g] 段，标为真空包络而非当前轨迹。实际速度箭头和初始速度箭头同帧比例，非真实长度；终止圈及事件标注明确撞击/飞出，保留撞前速度。当前仍采用模型既有 RK4 并限制子步（V2 总规格的 RK45 升级仍待专项验证，不能以 RK4 冒充）。

在线自动取景依据全真空名义域及实际采样扩展、实测右面板/底部示波器安全矩形；不覆盖手动平移、缩放或分镜/随动参考系。初始速度手柄与共享箭头端点同坐标，只在初始状态编辑；当前速度不能被误作初始速度输入。暂停、终止后同步真实画布、顶栏、末曲线样本。

V4 取景修正：真空半圆槽以 $t_{\max}=\min(v_{0y}/g,2R/v_{0x})$（$v_{0x}>0$）给出右槽口以内的保守最大高度；若更早撞击仍包住所有真实轨迹及完整下半圆。存在阻力时保留原真空顶点上界。相机/导出统一等比例坐标，不延伸到出界后未建模轨迹，不改事件积分或速度。


## H24 classroom direct-manipulation candidate (M04)

- Scope is deliberately limited to the horizontal classroom throw onto an incline (`mode='incline-flat'`) and the horizontal, zero-launch-angle semicircle-trough case (`mode='semicircle-trough' && launchAngleDeg===0`). The initial-velocity arrow edits only its schema-lattice speed and cannot introduce a new angle by vertical pointer motion.
- In incline mode, the directly hit `surface` segment maps its slope to `inclineDeg` (15°–60°, 1° step); the same drawn segment is the hit target. In the trough case, the real right-rim point maps radius from the actual center to the schema range and 0.5 m step. The incline scalar group exposes mass and quadratic drag; the trough scalar group exposes mass. These are labelled controls at the initial particle anchor, not changes inferred from apparent particle size.
- Initial-condition handles are returned only at finite t=0 and require their real visible layer (`construction` for the initial velocity arrow, `surface` for slope/radius). The host scalar controls are initial-frame-only. Non-finite pointer coordinates return the current valid input instead of NaN.
- `safety-envelope` and non-horizontal trough presets remain `HOLD_DIRECT_MANIPULATION_NOT_AUDITED`: this candidate adds no direct controls to those rows and does not claim their direct-interaction acceptance. No engine equations, event contract, output readouts, DiagramIR or rendering geometry changed.
- This is a source/test candidate only. Scoped tests, browser interactions, screenshots, offline file:// exercise and strict A–G gates remain pending; no acceptance or formal ledger change is implied.
