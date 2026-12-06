# PhysForge V4 · Luna 最后一批固定全量施工任务书 Q01–Q06（2026-12-06）
状态：PLANNED / NOT_STARTED。本文件取代已完成的固定批次01；不授权夜间自主调度或额外代理。用户决定启动。一次启动六个独立 GPT-6 Luna 云端工作区（如可选用 Max 思考，禁止1.5倍加速）；每人连续完成其全部固定模型包，不逐模型等待指令。Dot若作为总控，只实际创建、核查状态、汇总，不亲自施工、不重新规划、不追加/换任务；如没有真实创建能力，报告 NOT_STARTED，不伪称启动，不自动替代为其他模型或外部会话。可由用户直接在云端Codex启动各任务ID。
## 精确基线与全量清点
- 产品基线 5bcb02b5e8deba05eeeb9695e6283d8534f5cabc（cloud/v4-c011-t01-fixed-luna-integration），已验 run47610270573 / artifact15971550758；168/168 tests；上一批五个代理已STOPPED并集成。文档与台账冻结基线 848ab0c1949b7070136aa2d3128ef063e465d0c1（不得作为产品 checkout）。
- 台账259行预设：155历史严格通过、103未签、1历史排除（不访问、不执行、不纳入）。本批覆盖84个未签预设、16套模型；Sol保留19个未签预设、3套模型，外加历史已签E07/E08的当前手机整改、所有共享宿主、科学仲裁与最终封板。84项是证据/整改责任，不预告严格通过数。
- 六组模型目录互斥。所有任务从同一产品SHA创建新分支 assist/v4-final-20261206-q01 至 q06。若同名存在，先核实任务ID及祖先；禁止重复启动或强推。不要把分支互相合并；Sol负责集成。
- 必读：AGENTS.md（特别§8–11及新版连续施工规则）、docs/V4_AGENT_EXECUTION_STATUS_PROTOCOL.md、docs/V4_DOT_MODEL_VISUAL_CONTRACTS.md、docs/V4_VISUAL_REQUALIFICATION.md、docs/v4-c011-t01-final-receipt.json、docs/v4-visual-qualification-ledger.tsv、CHAT_SESSION_HANDOFF.md（文档以冻结文档SHA为准），以及各任务行原证据链接和相关旧报告。按模型查旧证据，先核实真实缺口，不机械重跑。
## 每个子代理的完整交付标准
1. 对所有分配预设逐个建立A–G矩阵：A独立物理公式/守恒/事件oracle；B真实原图、教学主体包络和字形可读性（工作台/直讲/适用分镜、黑板/投影及实际有风险视口）；C真实Canvas/3D/DOM绘制坐标与物理读数一致；D真实动态完整代表周期或物理终点、运行暂停/单步/复位（静态模型按真实调参边界和恢复，不伪造时间）；E实际SVG/打印/适用导出，动态模型相关晚态；F真实控件命中、拖动、图层、相机/复位/分镜、物理状态保持；G实际file://离线运行、无外联、包体和真实资源。适用性按模型契约和既有严格闭包示例核对；N/A须说明原因，NOT_RUN/HOLD不可当PASS。
2. 对已存在且依赖闭包等价的有效证据，记录原SHA、run/artifact、具体成员和等价依据后复用；不能只引用历史CI或缩略图。不强制无意义全笛卡尔积；至少检查适用1280×720、1920×1080、2560×1440、3840×2160、1024×571、390×844 DPR2等实际风险视口及两主题，记录缺项。真正读取有风险原始截图，测真实CSS字形、关键图元与遮挡，不能以Canvas外框、联系表或阈值通过冒充完整视觉。使用现有实际浏览器/物理审计脚本的独立断言，保留所有旧红证据。
3. 若发现局部可修复缺陷，允许在本组明确模型目录内改渲染、局部布局、测试；仅必要最小改动，保留物理含义、公式LaTeX、完整标签、数值、单位和相机归属。禁止修改engine.ts、presets.ts、物理规格、共享SDK/host/App/CSS/3D公共层、其他模型、严格总账、main、部署、tag。不能靠删字、缩字号、硬裁切、降低阈值、跳测、伪造运动或数据消红。所有共享/科学根因提交精确复现、实际原图/JSON、代码位置、建议最小补丁、独立回归方案，标HOLD由Sol处理；本包剩余独立任务继续。对于包含范围外模式的混合目录，只允许明确安全课堂/民用白名单路由取证，不访问其他模式，不做跨模式源改。
4. 同模型批量处理后按影响域运行直接测试、逐文件发现与非零断言核查、必要web typecheck及一次精确构建；真实浏览器复验变更和相邻已通过预设。旧证据可复用不等于新SHA验证；新产品必须精确source/manifest。仅公开仓 riyuewuxing/PhysForge，实时核实visibility=public、标准公开runner、分支和paths触发器；禁止私库Actions、本地MCP/用户设备/浏览器身份授权、密钥、外部发布。尽可能每组共享一次构建供审计，勿逐预设重建，失败定位后有限重试。禁止把旧dist当新源码构建。工作只限非操作性教科书仿真和明确民用场景，不触及历史排除或其他危险用途。
5. 每个任务唯一目录 docs/ui-reference-replica/final-luna-20261206/，文件 Q0x-state.json、Q0x-handoff.md、Q0x-ag-matrix.tsv（每个白名单预设一行，A–G、证据SHA/实际缺陷/归属/下一步）。分支限定审计脚本/workflow文件名用ID。实际原图、视频、HTML、报告等保存在公开Actions artifact，记录精确source、run、artifact、ZIP/member SHA256、真实原图位置及测试发现，不大批提交二进制。按状态协议在正常增量提交更新RUNNING；全部固定清单处置后真实STOPPED，all_assigned_tasks_done仅在固定范围确实完成时为true；红/阻塞保留，明确是否局部任务未完成。STOPPED不代表strict，禁止修改主台账或自行签严格通过。任务结束，不领取别组、不追加会话。
## 六个固定包（完整白名单）

### Q01 · 电场、电容器与油滴（14预设；2模型）
分支 `assist/v4-final-20261206-q01`。E01保留场线与等势线区分、符号/电势零点/偏转接触；E02保持Q/U、油滴平衡/触板、上下板符号、仪表刻度及小画布导出；已严格通过的同模型3项只做真实影响域防回归，不重签。

| 模型ID | 预设ID | 历史物理证据状态 |
|---|---|---|
| em-capacitor-millikan | millikan-oil-drop-balance | FOCUSED_CAPACITOR_GAUGE_AND_DAMPED_DROPLET_CONTACT_PASS |
| em-capacitor-millikan | top-plate-grounded-potential | FOCUSED_CAPACITOR_GAUGE_AND_DAMPED_DROPLET_CONTACT_PASS |
| em-capacitor-millikan | millikan-free-fall | FOCUSED_CAPACITOR_GAUGE_AND_DAMPED_DROPLET_CONTACT_PASS |
| em-capacitor-millikan | millikan-rise-contact | FOCUSED_CAPACITOR_GAUGE_AND_DAMPED_DROPLET_CONTACT_PASS |
| em-capacitor-millikan | capacitor-reversed-polarity | FOCUSED_CAPACITOR_GAUGE_AND_DAMPED_DROPLET_CONTACT_PASS |
| em-capacitor-millikan | capacitor-reference-double-gap | FOCUSED_CAPACITOR_GAUGE_AND_DAMPED_DROPLET_CONTACT_PASS |
| em-electrostatic-field | equal-same-sign-charges | FOCUSED_ELECTROSTATIC_FIELD_AND_PHASE_BRACKETS_PASS |
| em-electrostatic-field | uniform-three-point-trisection | FOCUSED_ELECTROSTATIC_FIELD_AND_PHASE_BRACKETS_PASS |
| em-electrostatic-field | deflection-capacitor-tube | FOCUSED_ELECTROSTATIC_FIELD_AND_PHASE_BRACKETS_PASS |
| em-electrostatic-field | uniform-reordered-potential | FOCUSED_ELECTROSTATIC_FIELD_AND_PHASE_BRACKETS_PASS |
| em-electrostatic-field | uniform-equal-potential | FOCUSED_ELECTROSTATIC_FIELD_AND_PHASE_BRACKETS_PASS |
| em-electrostatic-field | deflection-plate-contact | FOCUSED_ELECTROSTATIC_FIELD_AND_PHASE_BRACKETS_PASS |
| em-electrostatic-field | deflection-negative-charge | FOCUSED_ELECTROSTATIC_FIELD_AND_PHASE_BRACKETS_PASS |
| em-electrostatic-field | deflection-neutral | FOCUSED_ELECTROSTATIC_FIELD_AND_PHASE_BRACKETS_PASS |
原证据逐行读取冻结台账对应 evidence 字段；仅复验真实缺口。完整A–G矩阵必须有 14 个唯一白名单预设。

### Q02 · 电磁感应与涡旋场（15预设；2模型）
分支 `assist/v4-final-20261206-q02`。场区内外与进出边界、通量/感应符号、圆盘与闭合回路、阻尼与能量关系、跟随镜头、晚态轨迹可读；补台账标记FULL_TIMELINE_PENDING的四项真实连续时序证据。

| 模型ID | 预设ID | 历史物理证据状态 |
|---|---|---|
| em-eddy-vortex-field | betatron-vortex-acceleration | FOCUSED_VORTEX_WORK_AND_DAMPED_PHASE_TRACES_PASS |
| em-eddy-vortex-field | eddy-solid-vs-slotted-pendulum | FOCUSED_VORTEX_WORK_AND_DAMPED_PHASE_TRACES_PASS |
| em-eddy-vortex-field | outer-region-1overr-decay | FOCUSED_FIELD_BOUNDARY_PHYSICS_PASS_FULL_TIMELINE_PENDING |
| em-eddy-vortex-field | vortex-negative-charge | FOCUSED_VORTEX_WORK_AND_DAMPED_PHASE_TRACES_PASS |
| em-eddy-vortex-field | vortex-neutral-crossing | FOCUSED_FIELD_BOUNDARY_PHYSICS_PASS_FULL_TIMELINE_PENDING |
| em-eddy-vortex-field | vortex-zero-ramp | FOCUSED_VORTEX_WORK_AND_DAMPED_PHASE_TRACES_PASS |
| em-eddy-vortex-field | eddy-zero-damping | FOCUSED_VORTEX_WORK_AND_DAMPED_PHASE_TRACES_PASS |
| em-wireframe-rotation | dual-opposite-field-2x-emf | FOCUSED_FLUX_PHASES_PHYSICS_PASS_FULL_TIMELINE_PENDING |
| em-wireframe-rotation | triangle-loop-linear-emf | FOCUSED_WIREFRAME_FALL_AND_FULL_ROTATION_PASS |
| em-wireframe-rotation | rotating-rod-cutting | FOCUSED_WIREFRAME_FALL_AND_FULL_ROTATION_PASS |
| em-wireframe-rotation | faraday-copper-disk | FOCUSED_WIREFRAME_FALL_AND_FULL_ROTATION_PASS |
| em-wireframe-rotation | wireframe-offgrid-flux | FOCUSED_WIREFRAME_FALL_AND_FULL_ROTATION_PASS |
| em-wireframe-rotation | disk-driven-power | FOCUSED_WIREFRAME_FALL_AND_FULL_ROTATION_PASS |
| em-wireframe-rotation | disk-reverse-drive | FOCUSED_WIREFRAME_FALL_AND_FULL_ROTATION_PASS |
| em-wireframe-rotation | circle-gradient-flux | FOCUSED_FLUX_PHASES_PHYSICS_PASS_FULL_TIMELINE_PENDING |
原证据逐行读取冻结台账对应 evidence 字段；仅复验真实缺口。完整A–G矩阵必须有 15 个唯一白名单预设。

### Q03 · 复合电磁场与三维磁场（14预设；2模型）
分支 `assist/v4-final-20261206-q03`。仅现有教科书理想场/带电粒子演示。B1三项FULL_TIMELINE_PENDING补真实边界与时序；E10九预设验证WebGL ready、主图真实包络、图例、不同视角、零场及符号，非加载占位；禁止改变共享3D层或物理模型。

| 模型ID | 预设ID | 历史物理证据状态 |
|---|---|---|
| builder-composite-em-field | circle-magnetic-focusing | FOCUSED_MAGNETIC_FIVE_ARRIVALS_AND_CYCLOID_CUSP_PASS |
| builder-composite-em-field | halfspace-rotating-circles | FOCUSED_BOUNDED_FIELD_PHYSICS_PASS_FULL_TIMELINE_PENDING |
| builder-composite-em-field | circle-scaling-circles | FOCUSED_BOUNDED_FIELD_PHYSICS_PASS_FULL_TIMELINE_PENDING |
| builder-composite-em-field | crossed-eb-cycloid | FOCUSED_MAGNETIC_FIVE_ARRIVALS_AND_CYCLOID_CUSP_PASS |
| builder-composite-em-field | misconception-lorentz-work | FOCUSED_BOUNDED_FIELD_PHYSICS_PASS_FULL_TIMELINE_PENDING |
| em-3d-magnetic-fields | helmholtz-uniform-core-3d | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
| em-3d-magnetic-fields | single-loop-biot-savart | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
| em-3d-magnetic-fields | finite-solenoid-3d | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
| em-3d-magnetic-fields | uniform-3d-helical-pitch | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
| em-3d-magnetic-fields | uniform-negative-charge | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
| em-3d-magnetic-fields | uniform-negative-field | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
| em-3d-magnetic-fields | uniform-zero-field | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
| em-3d-magnetic-fields | uniform-parallel-only | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
| em-3d-magnetic-fields | finite-wire-reverse | FOCUSED_3D_FIELD_INTEGRALS_AND_HELIX_TRACES_PASS |
原证据逐行读取冻结台账对应 evidence 字段；仅复验真实缺口。完整A–G矩阵必须有 14 个唯一白名单预设。

### Q04 · ODE、复杂力学与热学（14预设；3模型）
分支 `assist/v4-final-20261206-q04`。ODE初态取景、物理量纲与相图、非法表达式既有拒绝；复杂力学长态不把有限时混沌等同数值发散；热力学循环方向、PV面积、功热符号、MD真实统计窗口与速度直方图。保留已有物理oracle。

| 模型ID | 预设ID | 历史物理证据状态 |
|---|---|---|
| builder-custom-ode-lab | harmonic-undamped | FOCUSED_ODE_DYNAMIC_FOUR_PRESET_ORACLES_PASS |
| builder-custom-ode-lab | nonlinear-duffing-expr | FOCUSED_ODE_DYNAMIC_FOUR_PRESET_ORACLES_PASS |
| builder-custom-ode-lab | kepler-elliptical-orbit | FOCUSED_ODE_DYNAMIC_FOUR_PRESET_ORACLES_PASS |
| builder-custom-ode-lab | lagrangian-driven-pendulum | FOCUSED_ODE_DYNAMIC_FOUR_PRESET_ORACLES_PASS |
| comp-chaos-normal-coriolis | chaos-double-pendulum | FOCUSED_LONG_DEFAULT_MECHANICS_PHYSICS_PASS |
| comp-chaos-normal-coriolis | coupled-normal-modes-beat | FOCUSED_LONG_DEFAULT_MECHANICS_PHYSICS_PASS |
| comp-chaos-normal-coriolis | coriolis-rotating-disk | FOCUSED_LONG_DEFAULT_MECHANICS_PHYSICS_PASS |
| thermo-cycles-kinetic-md | kinetic-md-300-maxwell | FOCUSED_CYCLE_GEOMETRY_MD_WINDOWS_PASS |
| thermo-cycles-kinetic-md | carnot-ideal-cycle | FOCUSED_CYCLE_GEOMETRY_MD_WINDOWS_PASS |
| thermo-cycles-kinetic-md | rect-pv-thermo-cycle | FOCUSED_CYCLE_GEOMETRY_MD_WINDOWS_PASS |
| thermo-cycles-kinetic-md | md-400-pollen | FOCUSED_CYCLE_GEOMETRY_MD_WINDOWS_PASS |
| thermo-cycles-kinetic-md | md-fast-sample | FOCUSED_CYCLE_GEOMETRY_MD_WINDOWS_PASS |
| thermo-cycles-kinetic-md | carnot-crossed-reservoirs | FOCUSED_CYCLE_GEOMETRY_MD_WINDOWS_PASS |
| thermo-cycles-kinetic-md | rect-pv-wide | FOCUSED_CYCLE_GEOMETRY_MD_WINDOWS_PASS |
原证据逐行读取冻结台账对应 evidence 字段；仅复验真实缺口。完整A–G矩阵必须有 14 个唯一白名单预设。

### Q05 · 近代光学实验与电学测量（13预设；2模型）
分支 `assist/v4-final-20261206-q05`。已集成N01与X02固定任务补丁，不重做。检查光电管、伏安曲线、散射动量图、大小屏字号及同帧锚点；X02四预设仪器尺度、测量真值、真实拖拽和校准/stock恢复区分。若宿主遮挡只提交定位及建议。

| 模型ID | 预设ID | 历史物理证据状态 |
|---|---|---|
| exp-electrical-error-lab | emf-voltmeter-across-source | FOCUSED_MEASUREMENT_ERROR_CONTROLS_PASS |
| exp-electrical-error-lab | half-bias-rg-bias | FOCUSED_MEASUREMENT_ERROR_CONTROLS_PASS |
| exp-electrical-error-lab | bulb-divider-vs-limit | FOCUSED_MEASUREMENT_ERROR_CONTROLS_PASS |
| exp-electrical-error-lab | caliper-micrometer-drill | FOCUSED_MEASUREMENT_ERROR_CONTROLS_PASS |
| modern-photoelectric-compton | photoelectric-sodium-violet | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
| modern-photoelectric-compton | photoelectric-red-below-cutoff | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
| modern-photoelectric-compton | compton-molybdenum-90deg | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
| modern-photoelectric-compton | photoelectric-shutter-closed | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
| modern-photoelectric-compton | photoelectric-same-frequency-bright | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
| modern-photoelectric-compton | photoelectric-high-energy-stopped | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
| modern-photoelectric-compton | compton-forward-zero | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
| modern-photoelectric-compton | compton-backscatter | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
| modern-photoelectric-compton | compton-short-xray | FOCUSED_OPTICAL_THRESHOLDS_MOMENTUM_PASS |
原证据逐行读取冻结台账对应 evidence 字段；仅复验真实缺口。完整A–G矩阵必须有 13 个唯一白名单预设。

### Q06 · 滚动、相对论、原子与民用/课堂模型（14预设；5模型）
分支 `assist/v4-final-20261206-q06`。C01/C03保留已集成局部补丁，补真实运动/物理标注与完整构图；TDSE有限盒概率不称即时透反率，闵氏图静态。N02既有课堂散射/能级图，仅物理oracle与可读性。民用车辆制动仅两个明确白名单预设，禁止访问/运行其他模式，禁止改该混合模型共用源文件；课堂磁镜/环形磁场仅既有非操作性示意和可视化取证，禁止设施设计、优化、工艺、工程参数探索或任何实物实施；三项NOT_QUALIFIED交Sol独立科学复核，不伪签。

| 模型ID | 预设ID | 历史物理证据状态 |
|---|---|---|
| comp-relativity-quantum-tunneling | tdse-sub-barrier-tunneling | FOCUSED_WAVEPACKET_OR_LORENTZ_PHYSICS_PASS |
| comp-relativity-quantum-tunneling | tdse-double-barrier-resonance | FOCUSED_WAVEPACKET_OR_LORENTZ_PHYSICS_PASS |
| comp-relativity-quantum-tunneling | minkowski-lorentz-twins | FOCUSED_WAVEPACKET_OR_LORENTZ_PHYSICS_PASS |
| comp-rigid-rolling-slip | solid-sphere-slip-to-roll | FOCUSED_ROLLING_TRANSITION_RACE_PHYSICS_PASS |
| comp-rigid-rolling-slip | bowling-backspin-return | FOCUSED_ROLLING_TRANSITION_RACE_PHYSICS_PASS |
| comp-rigid-rolling-slip | four-rigid-bodies-incline-race | FOCUSED_ROLLING_TRANSITION_RACE_PHYSICS_PASS |
| modern-rutherford-bohr | rutherford-gold-foil-scatter | OBSERVED_ASSERTIONS_EVENT_PENDING |
| modern-rutherford-bohr | bohr-balmer-ensemble-vs-single | FOCUSED_BOHR_VISIBLE_RAIL_AND_POPULATION_BROWSER_PASS |
| modern-rutherford-bohr | bohr-photon-vs-electron-excitation | FOCUSED_BOHR_PROBE_ENERGY_CHANNEL_BROWSER_PASS |
| stse-em-launch-regen-brake | ev-pure-em-regen-brake | FOCUSED_F06_CIVILIAN_REGEN_ENERGY_ORACLE_PASS_FULL_TIMELINE_PENDING |
| stse-em-launch-regen-brake | ev-blended-regen-mech | FOCUSED_F06_CIVILIAN_REGEN_ENERGY_ORACLE_PASS_FULL_TIMELINE_PENDING |
| stse-tokamak-magnetic-mirror | mirror-trapped-bounce | NOT_QUALIFIED |
| stse-tokamak-magnetic-mirror | mirror-loss-cone-escape | NOT_QUALIFIED |
| stse-tokamak-magnetic-mirror | tokamak-helical-confinement | NOT_QUALIFIED |
原证据逐行读取冻结台账对应 evidence 字段；仅复验真实缺口。完整A–G矩阵必须有 14 个唯一白名单预设。

## Sol独占保留范围
- mech-collision-recoil：9 个未签预设（仅安全适用范围，历史排除不扩大；混合碰撞模型不在Luna授权中）。
- modern-nuclear-recoil-decay：4 个未签预设（仅安全适用范围，历史排除不扩大；混合碰撞模型不在Luna授权中）。
- stse-em-devices-suite：6 个未签预设（仅安全适用范围，历史排除不扩大；混合碰撞模型不在Luna授权中）。
另有E07/E08当前手机局部候选与共享host整改，Sol负责。科学复核包括Q06三项NOT_QUALIFIED，不能以Luna采证替代。所有103项按实际可验范围处理，不保证全部可签；历史排除不纳入分母。
## Dot总控固定动作
实际创建Q01–Q06六个独立子代理，逐一传入本文件、任务ID、产品基线、所有权；确认实际创建数、代理标识（若可见）与真实状态。每人一次任务覆盖整个固定包，不拆成需要后续指令的批次。只收集各任务STOPPED/真实终态、产品SHA、证据、矩阵覆盖、HOLD，汇总后结束；若平台无创建权限或额度中断，明确未启动/未完成ID，不伪造、不自行改任务。Sol在Chat继续独立施工，不把代理提交当strict。
