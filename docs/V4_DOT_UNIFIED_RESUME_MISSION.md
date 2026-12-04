# PhysForge V4 · Dot 全部剩余工程统一接管任务书（2026-12-04 UTC）

## 0. 最新授权与恢复入口

用户已明确告知 Dot 额度恢复，将 PhysForge 剩余工程全部交给 Dot。此文件是当前权威接管入口，优先于此前冻结/九模型排除/Chat 等待与分工条款。继承原总任务书的目标、A–G 验收标准及安全限制；**九模型不再排除，全部剩余项目由 Dot 连续推进。** 不创建 Work 或额外独立 Chat/Codex 会话；**必须使用 Dot 内部子代理能力创建两个 GPT-6 Luna 子代理（Luna-A、Luna-B），与 Dot 总控三线并行施工。** 两个子代理均使用云端资源，不依赖用户本机或旧本地代理，不等待 Chat 逐项审批。若当前产品环境无法创建指定数量或模型的子代理，记录实际限制，Dot 继续可执行工作，不伪造启动或静默换模型。普通 Chat 的 Turn 编号、固定施工时长不适用于 Dot。每个可独立工作包即时提交及更新证据台账；额度/权限真实阻塞才停止，保存恢复点。最终独立审查及发布授权不因交接自动通过。

继续原分支 `cloud/v4-visual-requalification-t02-dot`、草稿 PR [#237](https://github.com/riyuewuxing/PhysForge/pull/237)。已核实原 Dot SHA `3511d6d1702769a0a20fc28c12f5df1926d05435` 是 Sol 最新 SHA `469fa4f582645681fb6b7d9efd1b95d36a3ba206` 的祖先（118 提交、behind 0）。统一接管提交以 Sol 检查点为父提交，将原 Dot 分支非强制快进；不回退既有成果。历史 Sol/Luna/Hydrogen 分支原样保留。不要从 main 或原 Dot 旧 SHA 重做，不强推，不合并 main、不部署、不发布、不打标签、不触及密钥或私有数据。旧排除项仍保留，除非用户另行授权。

## 0.1 三线并行执行协议（最新用户追加授权）

- Dot 首先核实最新 HEAD、原交付、实际子代理能力及任务边界；创建恰好两个 Luna 子代理，优先 Max 思考档（如实际支持），不启用 1.5× 加速。只允许这两个内部子代理，不额外创建第三个或独立 Work/Chat。
- Dot 总控自身承担实质施工：优先 P0/S04、共享宿主及公共渲染、M10 Hydrogen 集成、M07 难点、M08 共享接口审查、旗舰金图和最终 L3；不能退化成只派任务和等待验收。总控独占共享文件、最终集成分支和全局验收台账。
- Luna-A 初始负责 M01/M02/M03/M08 的模型局部剩余项，以及其余力学/热学/波动/光学模型的可独立视觉、动画、交互整改和验证（不含 Dot 正在独占的工作包）；Luna-B 初始负责电磁/电路、近代/综合/实验/自由建模的可独立工作包。两线均要完成所领模型的全部适用 A–G，而非仅写脚本或生成截图。此为初始任务域，可依据实际耗时和依赖动态重新划分；跨域调整前明确交接和文件所有权。未领任务仍由总控维护统一待办，不遗漏。
- 两个子代理各自使用由当前统一基线派生的独立分支或隔离工作区；建议 cloud/v4-dot-luna-a、cloud/v4-dot-luna-b（先检查是否已有同名分支，避免覆盖）。共享组件需要修改时先提交复现、影响域与建议补丁，由 Dot 实际处理；不得同时修改共享文件、同一模型或全局台账。禁止子代理相互盲目合并。
- 各子代理每完成独立工作包立即保存提交、测试和产物索引，并向 Dot 回报实际状态、SHA、A–G 证据、未完成项；总控增量审查、集成、补测及更新唯一台账。未确认上一工作包停止/交付前不得重复派发；已完成后立即领取下一个独立任务，禁止无意义空等。等待外部 CI 时继续无冲突任务。总控根据实际剩余工作主动平衡负载，直到三线共同完成所有适用目标。
- **共同完成标准不是两个 Luna 各自结束，而是 43 模型、258 个适用预设逐项闭环（原 259 行含 1 排除项），全部已知缺陷、并行成果整合、旗舰金图和最终适用 L3 验收完成。** 对无法获取的硬件/BYOK 等真实证据明确 NOT_RUN/BLOCKED，继续其他可做项；不得以候选通过或额度中断冒充全部完工。最终仍不擅自发布。

## 1. 当前真实状态

| 来源 | 已推送检查点 | 处理 |
|---|---|---|
| Dot 原线 | 3511d6d1702769a0a20fc28c12f5df1926d05435 | 已包含于 Sol 检查点，保留原证据 |
| Sol | 469fa4f582645681fb6b7d9efd1b95d36a3ba206 | 直接后继基线，最新产品 988cefccfd86c8456f0ef1db09c98e33935450c5；M07最新采证 0ddde94c |
| Luna | 73e20db646eabf94772c09c40943e3e6d69bc5cf | 已推送 M04 最后一轮；CI success；未发现 STOPPED 回执，用户已要求停止扩展并交付；未推送的独立云工作区内容不可观察 |
| Hydrogen | 98877a1e5e8ba93ab5dda05684fb10523201ca8a | 正式 STOPPED，任务全部完成、自报交付；需独立审查及集成 M10 |

权威台账 259 行，1 OUT_OF_SCOPE，258 适用；已签收 55/258 (21.32%)，剩余 203，包含原 Chat 九模型中的 29 项待签收。此前 Dot 41/258 已包含在 55 内；不能把各分支候选 PASS 直接相加。旧基础 258/258、定向 243/258、限定证据 248/258 是原 Dot 时点口径，不冒称最终候选同源全覆盖。集成改变依赖时重新检验受影响门禁，保留历史证明。

- [原总任务书（A–G、T02–T08）](V4_DOT_REMAINING_MASTER_TASK.md)
- [Dot 历史滚动进度](V4_DOT_REMAINING_PROGRESS.md)
- [Sol 最新详细滚动交接](https://github.com/riyuewuxing/PhysForge/blob/469fa4f582645681fb6b7d9efd1b95d36a3ba206/docs/V4_CHAT_REMAINING_PROGRESS.md)
- [Sol 会话交接](https://github.com/riyuewuxing/PhysForge/blob/469fa4f582645681fb6b7d9efd1b95d36a3ba206/CHAT_SESSION_HANDOFF.md)
- [台账](v4-visual-qualification-ledger.tsv)
- [M04 / M05 / M06 严格证据](v4-m04-strict-cloud-closure.json)、[M05](v4-m05-strict-cloud-closure.json)、[M06](v4-m06-strict-cloud-closure.json)
- AGENTS.md、四张金图、各模型 PHYSICS_SPEC/已有测试。原 Chat 专用分派记录仅作历史证据，不限制 Dot 当前任务。

## 2. 优先整合交付，禁止盲目合并

### Hydrogen M10：四预设候选，优先独立复核
- [正式报告](https://github.com/riyuewuxing/PhysForge/blob/98877a1e5e8ba93ab5dda05684fb10523201ca8a/docs/V4_CHAT_HYDROGEN_M10_STRICT_HANDOFF.md)、[STOPPED](https://github.com/riyuewuxing/PhysForge/blob/98877a1e5e8ba93ab5dda05684fb10523201ca8a/HYDROGEN_RUN_STATE.json)；产品 5b299247423d788fc242d8c432b4387d52e018c6，验证 5e3e3651946e3a2df37aed395dd803f9fce91e73，[run 47365926469](https://github.com/riyuewuxing/PhysForge/actions/runs/47365926469) 实查 completed/success，报告 7/7 jobs。
- 分叉基线 ac561dc7；相对分叉点六路径：M10 plugin.ts、rocheFraming.test.ts、专项 script/workflow、handoff、状态文件。按三方 diff 只移植必要变更（公式数值裁切修复、霍曼 Δv₂ 与 F_g 标签避障），保留当前 Sol 的共享宿主/导出修复。核实实际 8 产物：15854909541、15856197732、15856754247、15857206546、15857206074、15858220020、15858015651、15857550464。
- 复用未变物理与 S3 证据；独立检查 A–G、真实图片/视频、物理周期、3D、Story、测量单位、singlefile 隔离；在集成候选按依赖闭包补测，避免旧分支 CI 直接冒充集成通过。验收后才能增加四项。

### Luna：M01/M02/M08/M04
- [最后可见交付报告](https://github.com/riyuewuxing/PhysForge/blob/73e20db646eabf94772c09c40943e3e6d69bc5cf/docs/V4_CHAT_LUNA_HANDOFF.md)。报告尚未更新 M04 尾轮，但远端已推送 `73e20db646eabf94772c09c40943e3e6d69bc5cf`，[M04 run 47367519985](https://github.com/riyuewuxing/PhysForge/actions/runs/47367519985) 实查 completed/success，artifact 15858990191（43,694,756 bytes）。早期失败保留：47363487308、47365117365、47366594302；最后修正报告计数。**M04 已由 Sol 签四项，禁止重复计数或覆盖 Sol 产品。** 若 Luna 后续补交文档/提交，核查真实远端差异，勿等待其再开始工作。
- M01 三预设候选 57494ed9，run 47326129575，artifact 15836198579；M02 六预设候选 649d4023，run 47320961177，artifact 15832553266。两模型早已由 Sol 集成并继续修改；Luna 的旧基线候选结论不是当前集成严格通过。复用其真实录像、原图和事件证据，逐项补齐当前候选 A–G，避免回滚 Sol 的杆力净空/手柄/单步修复。
- M08 六预设候选 15629b0d，run 47357439762，artifact 15852603385。Luna 下载失败；Sol 已实际取回并核验 ZIP CRC、123 PNG、force on/off 初审。需要核查 Luna 的受力作用点/标签锚点方案：packages/sim-sdk/src/index.ts、apps/web/src/stage/AutoFbdOverlay.tsx、M08 diagram.ts/diagram.test.ts（及适用测试）。不能直接替换共享文件，须保留 Sol 的现有接触/真实身份/取景/长间隙修复。共用接口变更明确影响域，其他受力模型回归；完成原图、实际动态、交互及严格闭环。
- Luna 分支从 feda85a6 派生，47 commits 独立于 Sol 最新基线；不整体合并、不覆盖已集成路径。当前未可靠确认其实际进程停止，用户已要求结束该线，不再给它派任务。未观测的未推送内容不计作已保存；本地 MCP 根目录未检出 cloud/v4-chat-luna 的工作树，不能假装已推送其独立云工作区文件。

## 3. 完成原 Sol 范围的剩余严格项（29/43）

- M07 六项：最高优先完成 4K 主图语义标记/手柄尺寸和命中区、对应标签避障，检查实际 Canvas 字号而不是外窗尺寸，+20px hover，紧凑/4K原图。当前 [run 47365360322](https://github.com/riyuewuxing/PhysForge/actions/runs/47365360322) 7/7、18/18，96矩阵、198PNG、6WebM、770实际物理状态，六手柄、24图层（21适用变化、3不适用）及恢复通过。真实录像包含启动/默认画面，补干净完整周期或同等严格证据；核实 Stock Story 存在性/适用路径、真实物体投影与必要测量，保留既有物理/随动/单步，不重复全部构建。当前未签 strict。
- M03 四项：读取 Sol 的 M03 四预设语义避障、真实结构线、独立物理与随动原生证据；完整 A–G 缺口闭合，禁止重做已有证据。
- M10 四项、M01 三项、M02 六项、M08 六项：按 §2。
- M04 4、M05 4、M06 6：已签，保留原有 14 项，仅在实际依赖或产品修改时针对性回归。已签不是最终 L3 免检。

## 4. 原 Dot 范围剩余与全部交付清单

逐模型读取原滚动进度与原 master（尤其 E04、B4、M11、O01、W01、W02、S04 及其余电磁、热学、光学、近代、综合实验）。先处理 P0/S04 与共享缺陷、近闭环模型和定向物理缺项；四旗舰 E04/B2/B3/E10 做实际同状态金图对照。按真实依赖、风险和可并行性动态排序，不固定工作包时长。以下是 Sol 检查点的真实台账逐模型计数，不是新候选承诺。

| 模型 ID | 适用预设 | 已严格 | 待签 |
|---|---:|---:|---:|
| astro-orbital-mechanics | 4 | 0 | 4 |
| builder-circuit-mna | 9 | 9 | 0 |
| builder-composite-em-field | 5 | 0 | 5 |
| builder-custom-ode-lab | 4 | 0 | 4 |
| builder-mechanics-lab | 6 | 1 | 5 |
| builder-optics-ray | 6 | 6 | 0 |
| comp-chaos-normal-coriolis | 3 | 0 | 3 |
| comp-relativity-quantum-tunneling | 3 | 0 | 3 |
| comp-rigid-rolling-slip | 3 | 0 | 3 |
| em-3d-magnetic-fields | 9 | 0 | 9 |
| em-ac-field-oscilloscope | 9 | 9 | 0 |
| em-ac-generator-rms | 6 | 0 | 6 |
| em-capacitor-millikan | 8 | 0 | 8 |
| em-eddy-vortex-field | 7 | 0 | 7 |
| em-electrostatic-field | 9 | 0 | 9 |
| em-induction-double-rod | 6 | 0 | 6 |
| em-lc-rlc-oscillation | 9 | 0 | 9 |
| em-transformer-grid | 7 | 7 | 0 |
| em-wireframe-rotation | 8 | 0 | 8 |
| exp-electrical-error-lab | 4 | 0 | 4 |
| exp-mechanics-error-lab | 4 | 0 | 4 |
| mech-block-conveyor | 4 | 4 | 0 |
| mech-collision-recoil | 9 | 0 | 9 |
| mech-conical-turntable | 6 | 0 | 6 |
| mech-constrained-velocity | 4 | 0 | 4 |
| mech-dynamic-equilibrium | 6 | 0 | 6 |
| mech-kinematics-chase | 3 | 0 | 3 |
| mech-projectile-coupling | 4 | 4 | 0 |
| mech-shm-resonance | 6 | 1 | 5 |
| mech-spring-separation | 6 | 0 | 6 |
| mech-vertical-circular | 6 | 6 | 0 |
| modern-nuclear-recoil-decay | 4 | 0 | 4 |
| modern-photoelectric-compton | 9 | 0 | 9 |
| modern-rutherford-bohr | 3 | 0 | 3 |
| optics-wave-interference | 11 | 0 | 11 |
| stse-em-devices-suite | 6 | 0 | 6 |
| stse-em-launch-regen-brake | 2 | 0 | 2 |
| stse-gravity-assist-rendezvous | 3 | 0 | 3 |
| stse-tokamak-magnetic-mirror | 3 | 0 | 3 |
| thermo-cycles-kinetic-md | 7 | 0 | 7 |
| thermo-piston-gas-laws | 8 | 8 | 0 |
| wave-2d-ripple-fdtd | 6 | 0 | 6 |
| wave-vibration-coupling | 13 | 0 | 13 |
| 合计 | 258 | 55 | 203 |

原始 registry 43 模型/259 预设的唯一排除项保留原授权及理由；不偷偷扩大排除。已完成的基础、物理或视觉证明以 exact SHA / build hash / dependency equality 复用，不能按成功 workflow 数量认定验收。关键图与视频真正打开，保留必要的原分辨率及真实运动，不把绿色 CI 当视觉质量。

## 5. 高效率执行及最后门禁
- 每项明确 A–G、源 SHA、实际测试发现、产物、剩余缺口；一次共享构建、多预设定向分片，失败保留并修复，避免大规模重复构建。每完成可独立包即 push、更新同一 ledger 和 progress；不要只在最后保存。检查原 Chat 专用 workflow 分支触发器，按实际路径最小适配 Dot 分支，避免重复触发或跳过必要验证。
- 维持固定步长、精确事件、独立解析/守恒、真实尺度、相机手动所有权、离线、性能及许可证；不降低断言或假造动画，不靠硬 clamp 遮物理错误。
- 最终固定源码 SHA 执行 AGENTS L3：全仓 typecheck/test、packs/scenes/vault、build、根及子路径、在线/离线、单文件导出与包体、43×8 矩阵、四旗舰金图、全适用模型/预设动画和操作证据。实体 iPad/GPU/投影、真实 BYOK、无系统 CJK 环境等未实测项真实标 NOT_RUN/BLOCKED，禁止假签；不擅自新增发布许可。
- 最终交付 docs/V4_DOT_FINAL_HANDOFF.md 与持续更新的台账：候选 SHA、draft PR、逐项通过/未通过证据、剩余问题、必要人类独立复核与正式发布前条件。用户未授权实际发布。额度耗尽时停在最后可恢复提交，不能虚报进展。
- Sol 本次负责统一转交，而非继续并行施工；Hydrogen 已 STOPPED，Luna 收尾请求已下达，Dot 是唯一总控，两个新 Luna 子代理为其内部并行施工线（与历史本地 Luna 不是同一执行线）。不需要等 Sol 逐项审批，遇真正阻塞转做独立任务。

**立即从当前 Dot 分支最新统一交接提交恢复施工，直到全部可执行的剩余目标完成或出现真实阻塞。**
