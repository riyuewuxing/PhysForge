# V4 visual requalification — T01 baseline
User-authorized cloud-only remediation after real screenshots showed tiny objects, overlapping presentation HUD, an almost empty S04 and M05 detached from the drawn belt. Do not treat historical green CI as visual acceptance.

## Sources / ownership
- Frozen functional candidate: dedad9454d23edf5e39d0a027a8818a8d517a121, PR #227; existing web dist run 46857967477 / artifact 15592816364, verify source + index hash. No rebuild for this unchanged baseline.
- Main 30a8787454967049c373d80c4e18064dbbe1978e; public deployment identity not established. Compare public entry bytes to frozen dist, not just branch names.
- PR #231 126aeef: separate compact inspector experiment; not integrated (independent presentation regression evidence remains). Preserve it.
- New branch audit/v4-visual-requalification-t01; no production source edits, merge, tag or deployment in T01.

## Eight-turn approach
1. Freeze and inventory actual catalog + runtime preset options; capture default state and running/terminal + fullscreen on all 43 at 1920x1080; user cases also 3840x2160; compare live and frozen. Read actual screenshot bytes, not merely run status.
2. Extend existing camera/safe-area/mapper policy, preserving physics, manual navigation and model-specific valid geometry.
3. Shared UI/presentation tokens, scale, HUD avoidance, controls; retain original gold-reference intent and small-screen access. Do not mechanically enlarge every item.
4–7. All models by family, actual failure-driven fixes; reuse existing model-specific physics tests, viewport fit and render telemetry. Require every valid preset / physically distinct mode, events and continuous dynamics under applicable viewport and presentation paths; no arbitrary full Cartesian repeats. Review every model, expand failing cases, retain original-resolution screenshots.
8. Fixed final SHA complete L3 gates, actual image review, deployment only upon authorization; real device/GPU/BYOK distinct NOT_RUN when unavailable.
T01 capture status is NOT a physics or visual PASS. Target time not reached is separate for static/terminal cases and needs model-specific classification. No final pass from screenshot hash, pixel count, or workflow green. Record model/preset/phase/viewport/source SHA, defects, fixes, physical oracle, visual review and dependency closure.
Existing AGENTS §7/8 applies: true wall clock (~20 min), watchdog IDs/check deadline, numbered turns; no artificial wait, incomplete turn stays open.

## T01 actual evidence (first capture; all 43 default scenes visually screened)

- Audit head 4ee9a0383441c291f25f6acf754294cae104d82e, immutable Actions run [46917112172](https://github.com/riyuewuxing/PhysForge/actions/runs/46917112172), 7/7 jobs successful. Browser 158.0.8127.36 on all shards. Source dist dedad945.
- Candidate 43/43 distinct model default scenes, 259 actual enabled preset options inventoried; 45 viewport rows, 135 screenshot files. Live 4 rows/12 screenshot files. All 135 candidate screenshot hashes verified against report; screenshots personally screened as contact sheets, not full visual certification. E10/S01 initial images were loading placeholders and are invalid as initial-frame evidence. No full model/preset acceptance yet.
- Original report artifacts: shard 0 15625606715, shard 1 15626560932, shard 2 15624388784, shard 3 15623384619, shard 4 15625761883, shard 5 15626495149, live 15626265767. Runtime exact preset inventory in docs/v4-visual-preset-inventory.tsv; 43 rows, 259 entries. Do not infer all preset animations tested.
- Public entry /PhysForge/assets/index-DlU859iV.js (asset sha256 8396e5df1def94d6e1dd896fbca564bc481692558bba1abe194417f137422e1a); frozen /PhysForge/assets/index-KAzB8LWn.js (sha256 4edda0d0d3354fbfefe698e332481b9e079de51c72921a417380782bc3111982). Public entry name matches successful main deploy workflow 45420910020 on 30a8787454967049c373d80c4e18064dbbe1978e (build job 138539842104); no exact historical main asset bytes retrieved. Public M05 and S04 reproduce user screenshots, including title/HUD overlap; frozen M05 no detach in tested infinite support model, S04 still weak.
- All 43 workbench inspectors report width 272 CSS px at 1920x1080. Large/4K UI sizing, Canvas labels and full-screen typographic hierarchy are shared defects; fixed-size benchmark baseline must not preclude larger desktop/presentation tokens. No DOM full-screen card/card overlaps measured in candidate default frames; not proof of Canvas HUD overlap freedom.
- 34/43 reached requested generic clock; 4 intended static defaults disabled play; M04 reached physical terminal early (t=0.922719244658945, terminal=1); T02/C03/N02/S04 did evolve but generic clock regex was wrong for normalized or demo time. E10/S01 initial WebGL evidence not ready. Supplemental script fixes only six affected models; matrix on PR synchronize runs two targeted shards, not the full baseline again.
- Gold captures artifact 15591899982 from frozen run: personally compared with four original reference PNGs at exact GitHub source. E04 rail composition and dynamic labels still less generous; B3 ray geometry and contrast improved but larger labels/ray scale required; B2 current topology and values must not be forced to match different concept state; E10 coil visual style retained, docked formula and secondary legends compress central subject. Keep valid engineering and physical proofs, not strict visual signoff.

| Model ID | Presets | Initial visual triage / next model-specific work (shared UI defects apply to every row) |
|---|---:|---|
| astro-orbital-mechanics | 4 | 轨道可见，偏小；扩大轨道与面积扇形，维持焦点与开普勒比例。 |
| builder-circuit-mna | 9 | 电路占区较好；保留拓扑和发光，检查右卡首屏可达及全屏顶部标注。 |
| builder-composite-em-field | 5 | 晚期轨迹靠近/进入示波器区域；分段包围盒、图例及下方安全区。 |
| builder-custom-ode-lab | 4 | 初态几乎仅小点；相图细长，轴与单位标签需要增强，保持相空间坐标真实。 |
| builder-mechanics-lab | 6 | 台架可见；重点改善刚体标签和多参数时碰撞边界。 |
| builder-optics-ray | 6 | 折反射状态可辨，保留效果；基准图的射线长度与标签/控制比例仍有差距。 |
| comp-chaos-normal-coriolis | 3 | 双摆及空相图在早期较稀疏；按事件/截面采样复核长时轨迹，不把早期空图误判。 |
| comp-relativity-quantum-tunneling | 3 | 三图可见、字小；约化时钟解析遗漏，补采；核对隧穿关键事件。 |
| comp-rigid-rolling-slip | 3 | 滚动物体小、标尺和速度轨道细；保留能量与相对速度关系。 |
| em-3d-magnetic-fields | 9 | 初帧为加载提示（证据无效），晚期线圈可见但主体比例不足；补采并复核三维图例。 |
| em-ac-field-oscilloscope | 9 | 四相粒子道可见，文字与标记过小；提高对比与识读。 |
| em-ac-generator-rms | 6 | 磁极/线圈/曲线清楚，文字与坐标轴细；检查中性面及完整周期。 |
| em-capacitor-millikan | 8 | 极板占区较好，电压表刻度、粒子标记和密集参数卡需要大屏检查。 |
| em-eddy-vortex-field | 7 | 场圆及粒子偏小；可见轨迹、场边界和方向箭头。 |
| em-electrostatic-field | 9 | 场域占区较好；左上图卡与场线可能叠盖，核对必要教学对象不被遮挡。 |
| em-induction-double-rod | 6 | 轨道横向较长，后期左杆接近边界；纵向留白与标签比例待调。 |
| em-lc-rlc-oscillation | 9 | 电路及能量柱可辨；轴、标签、动态电流方向和峰值复核。 |
| em-transformer-grid | 7 | 稳态图，播放禁用是设计；线条及读数细，改为参数/负载状态验收。 |
| em-wireframe-rotation | 8 | 线圈穿过场区可见，晚期图形及磁场标签偏小；核对过边界与换向。 |
| exp-electrical-error-lab | 4 | 电路/拟合图可辨但较小、细线；刻度/表头及真实参数操作验收。 |
| exp-mechanics-error-lab | 4 | 纸带与拟合图偏小；扩大有效显示区，检查数据标记及刻度。 |
| mech-block-conveyor | 4 | 线上漂出已复现；冻结版连续带面、滑块接触正常；重点提高构图及可读性，勿恢复旧有限带渲染。 |
| mech-collision-recoil | 9 | 球与矢量图可辨，晚期尺度随运动收缩；检查碰撞时刻、接触和边缘。 |
| mech-conical-turntable | 6 | 转盘/曲线占区较好；标签小，核对摩擦切换和临界失稳。 |
| mech-constrained-velocity | 4 | 船绳和速度三角形偏小，留白大；共用语义布局与标记尺度。 |
| mech-dynamic-equilibrium | 6 | 绳结和矢量三角形偏小；扩大并维持力矢量比例。 |
| mech-kinematics-chase | 3 | 小车/标签很小，单轴纵向留白大；增加语义标记尺寸，不篡改位移刻度。 |
| mech-projectile-coupling | 4 | 落地终止已在 t≈0.92271924、terminal=1 实测；不要硬推进到 1.2，复核终态标记与比例。 |
| mech-shm-resonance | 6 | 摆及相位图显著偏小；提高主体利用率，保持摆长、角度比例和周期。 |
| mech-spring-separation | 6 | 初态尚可，晚期横向范围拉长造成主体缩小；跟随/事件包围盒。 |
| mech-vertical-circular | 6 | 圆弧及粒子主体偏小；顶/底事件及脱离方向复验。 |
| modern-nuclear-recoil-decay | 4 | 初始云室模型为静态，播放禁用符合设计；轨迹与标记偏小，其他动态预设另验。 |
| modern-photoelectric-compton | 9 | 默认光电静态，播放禁用符合设计；装置/曲线与文字细，动态康普顿另验。 |
| modern-rutherford-bohr | 3 | 散射轨迹可见，演示时钟解析遗漏，补采；放大轨道与探针。 |
| optics-wave-interference | 11 | 静态条纹可见；条纹/强度图偏小，改参数状态及边界采样。 |
| stse-em-devices-suite | 6 | 回旋加速器较小；核对整周期、间隙、轨迹与能量数据。 |
| stse-em-launch-regen-brake | 3 | 轨道与能量条可见但纵向留白大；标记增强，制动模式另验。 |
| stse-gravity-assist-rendezvous | 3 | P0：线上主图空白；冻结版 t*≈14.246 只见分散的探测器、行星及控制点，轨迹教学表达仍不合格；补采 t*≈10.68，重点修复。 |
| stse-tokamak-magnetic-mirror | 3 | 初帧为加载提示（证据无效），后期镜场可辨；补采并保留有效旧磁镜物理验收。 |
| thermo-cycles-kinetic-md | 7 | 粒子与直方图可见；约化时钟解析遗漏，补采；提高图轴与粒子/温度信息读性。 |
| thermo-piston-gas-laws | 8 | 汽缸/PV 曲线偏小；扩大教学对象，核对卡销和边界事件。 |
| wave-2d-ripple-fdtd | 6 | 波场区域可见，1.4s 尚未到双缝远场关键状态；需事件驱动/传播时长采样。 |
| wave-vibration-coupling | 13 | 两图占区较好；波形、相位和探针标签小；保留已有因果波前专项断言。 |

## Supplemental gate and handoff
Do not repeat full captures merely because of an audit clock/parser or readiness bug. Check the six targeted rows; store run and artifacts in PR #236 evidence comment. All final states remain NOT_RUN under the new contract. Each later Turn updates per-preset event and visual ledger only for actually tested dependency closure. No deployment before release gate and authorization.
