# PhysForge V4 — 2026-12-05 夜间 Luna 连续施工队列（Dot 仅总控）

## 最新授权和目的
用户要求仅利用夜间闲置时间和 Luna 容量，白天由 Sol 恢复复杂科研、工程施工及最终质量仲裁。此次**不等于全权接管**；覆盖旧 docs/V4_DOT_UNIFIED_RESUME_MISSION.md 中要求 Dot 自行实质施工/统一封板的安排，仅对本次夜间任务适用。Dot 只做真实支持的子代理创建、状态检查、任务领取、冲突防控、证据清点、返工调度和可恢复交接；全部实质施工由 Luna 完成。普通 Chat 固定 Turn 不应用于夜间 Dot。不得承诺未来时间、额度或一定完工。六条是逻辑队列/建议并发上限，不假定平台可开6个指定模型；先核实可用能力，能开多少开多少，有限并发时按独立任务轮转，禁止冒充启动或暗换模型。使用 Luna 可用最高常规思考档（如支持 Max），不启用1.5×加速。

只允许公开仓 riyuewuxing/PhysForge，AGENTS.md §8–11、docs/V4_AGENT_EXECUTION_STATUS_PROTOCOL.md 生效。严禁私有仓 runner、MCP/用户设备、交互授权/凭据、main merge、部署、发布、标签、扩大公开范围。开工及可能触发工作流的推送前核实 public、触发器、runner、源SHA。旧运行线的真实进程如果不可观察只标 UNKNOWN，不创建重复施工会话，不擅自停止。新任务必须独立分支、独立脚本/报告/状态文件，不覆盖旧线。Dot没有直接管理外部Codex进程能力时只按GitHub交付协议观察，继续其他独立队列；用户已经启动的外部任务不复制。新任务须真实观察原任务 STOPPED/交付后领取。无权限不伪造。

## 基线及排除
- 台账快照 c65e9bf2b146eeff73cc0589f1afcf5c2a000e8a；43模型/259行，1项历史 OUT_OF_SCOPE，258适用；155严格、103待签，历史定向255/258。不要以快照覆盖更新的可信远端。计算实际交集并维护唯一任务所有权。
- 已验证 Sol 产品 ffe5306a81e191f675165b313a7c6b5c41eb90fd；包含CL1的独立集成候选453365a4279b215a0aac2802737f8b9ba1d49522 (cloud/v4-c010-t04-cl1-integration) 尚未验收。新夜间分支从实际核实的该候选派生，明确未验证身份；CL1证据任务优先取得一次可复用公开构建。若基线有确定失败，独立记录并切换不依赖失败的可执行事项，不擅改共享代码。不同产品源不可冒用同一dist。
- 原CL1 STOPPED a5f9b211f42a3aea17f0ad629d0dd1290865f037；新集成证据分支最后核查尚不存在。CL2、CL3 最新自报RUNNING，状态文件较 HEAD 旧；实际进程未知，以最新状态核对。
- Sol 独占 N03（4）与 S02（6）全部余项，以及所有模型的高难科学/引擎、共享宿主/SDK/渲染/全局CSS、架构设计、严格签收、最终集成与 L3、真实设备/BYOK。不得将这些转派为夜间修复；夜间遇问题提供可复现报告、实际证据和建议，不改这些域。核/磁约束只做非操作性教育显示和已有科学证据记录，不扩展危险用途。任何既有排除项保持排除。
- 本次夜间扩量：原三条11模型任务收口 + 93个待签预设的低风险机械证据/明确局部视觉缺陷；其中CL1原15待签预设包含在93内，不重复统计。93不是预计完成量、不是新strict数。既签模型仅已有变更的影响域和真实缺口复验，不从零全量重做。

## 六条逻辑线与顺序
### Luna 1 — 26 个待签预设
CL1 已 STOPPED；先执行 docs/V4_CL1_INTEGRATED_EVIDENCE_FOLLOWUP_20261205.md，核验其已集成的 N01/N02/O01/S01 四模型（26个适用预设，15个待签、11个既签 O01）。
N01/N02/S01 先补可移交原图/报告与真实交互；O01只做新改动影响域复验。随后 X02 仪表/刻度/接线/实操采证，T02 P–V 图与真实 MD/循环时序采证。复杂科学判定交 Sol。
- modern-photoelectric-compton（9）：photoelectric-sodium-violet、photoelectric-red-below-cutoff、compton-molybdenum-90deg、photoelectric-shutter-closed、photoelectric-same-frequency-bright、photoelectric-high-energy-stopped、compton-forward-zero、compton-backscatter、compton-short-xray
- modern-rutherford-bohr（3）：rutherford-gold-foil-scatter、bohr-balmer-ensemble-vs-single、bohr-photon-vs-electron-excitation
- stse-tokamak-magnetic-mirror（3）：mirror-trapped-bounce、mirror-loss-cone-escape、tokamak-helical-confinement
- exp-electrical-error-lab（4）：emf-voltmeter-across-source、half-bias-rg-bias、bulb-divider-vs-limit、caliper-micrometer-drill
- thermo-cycles-kinetic-md（7）：kinetic-md-300-maxwell、carnot-ideal-cycle、rect-pv-thermo-cycle、md-400-pollen、md-fast-sample、carnot-crossed-reservoirs、rect-pv-wide

### Luna 2 — 15 个待签预设
CL2 原任务 W01/W02/E07/E08 继续至真实 STOPPED；最新可见 HEAD 6bc75b61e21af5726453b5b9f5bf61da87ca6563，旧状态 RUNNING。不要重启或覆盖。
先原任务最后矩阵/真实产物；之后导体转动、电磁感应图层与原生轨迹、示波读数/坐标、字体和控制交互的机械复核。复杂物理边界、求解器修改仅报告。
- em-wireframe-rotation（8）：dual-opposite-field-2x-emf、triangle-loop-linear-emf、rotating-rod-cutting、faraday-copper-disk、wireframe-offgrid-flux、disk-driven-power、disk-reverse-drive、circle-gradient-flux
- em-eddy-vortex-field（7）：betatron-vortex-acceleration、eddy-solid-vs-slotted-pendulum、outer-region-1overr-decay、vortex-negative-charge、vortex-neutral-crossing、vortex-zero-ramp、eddy-zero-damping

### Luna 3 — 12 个待签预设
CL3 原任务 M02/M03/M07 继续至真实 STOPPED；最新可见 HEAD 22c9aee5bc8d23e47f852c74ac250d22b79378e5，旧状态 RUNNING。
先原任务公式滚动/移动构图/镜头/分镜验收；随后碰撞与滚动的教学几何、接触前后真实时间轴、普通守恒读数及可移交证据。只限非操作性教科书力学示意，不扩展武器场景或性能。高难度边界根因交 Sol。
- mech-collision-recoil（9）：oblique-equal-mass-elastic、elastic-1d-heavy-hits-light、bullet-hits-block、boat-person-recoil、oblique-miss、oblique-grazing、bullet-exit、block-force-pair、boat-zero-speed
- comp-rigid-rolling-slip（3）：solid-sphere-slip-to-roll、bowling-backspin-return、four-rigid-bodies-incline-race

### Luna 4 — 14 个待签预设
新开独立线，从共同候选派生，不等旧线完成。
静电场/电势和电容/油滴实验；逐预设工作台、全屏、Story、正负号与控制器同步、主图净空、静态或真实时间事件；只修模型局部低风险视觉问题。既签3预设只按实际影响域复验。
- em-electrostatic-field（8）：equal-same-sign-charges、uniform-three-point-trisection、deflection-capacitor-tube、uniform-reordered-potential、uniform-equal-potential、deflection-plate-contact、deflection-negative-charge、deflection-neutral
- em-capacitor-millikan（6）：millikan-oil-drop-balance、top-plate-grounded-potential、millikan-free-fall、millikan-rise-contact、capacitor-reversed-polarity、capacitor-reference-double-gap

### Luna 5 — 14 个待签预设
新开独立线，从共同候选派生，不等旧线完成。
3D 场/轨迹与复合场的原生图层、相机所有权、真实几何、跨视口及离线证据；复杂物理解算、公共3D宿主、约束判定一律不改。
- em-3d-magnetic-fields（9）：helmholtz-uniform-core-3d、single-loop-biot-savart、finite-solenoid-3d、uniform-3d-helical-pitch、uniform-negative-charge、uniform-negative-field、uniform-zero-field、uniform-parallel-only、finite-wire-reverse
- builder-composite-em-field（5）：circle-magnetic-focusing、halfspace-rotating-circles、circle-scaling-circles、crossed-eb-cycloid、misconception-lorentz-work

### Luna 6 — 12 个待签预设
新开独立线，从共同候选派生，不等旧线完成。
自由ODE/混沌/相对论量子教学图和真实浏览器时序、坐标轴、公式、参数/导出检查；S04仅民用再生制动2预设，排除项保持排除。不得改数学解析器、求解器、稳定性策略或高风险科学逻辑。
- builder-custom-ode-lab（4）：harmonic-undamped、nonlinear-duffing-expr、kepler-elliptical-orbit、lagrangian-driven-pendulum
- comp-chaos-normal-coriolis（3）：chaos-double-pendulum、coupled-normal-modes-beat、coriolis-rotating-disk
- comp-relativity-quantum-tunneling（3）：tdse-sub-barrier-tunneling、tdse-double-barrier-resonance、minkowski-lorentz-twins
- stse-em-launch-regen-brake（2）：ev-pure-em-regen-brake、ev-blended-regen-mech

## 领取与验收
1. 首次派工提示词至少给出队列文件、唯一任务ID、当前产品SHA、所属模型及旧证据位置。每个模型完成后及时推送并更新独立状态文件；同一模型只能有一条写线。状态文件沿用协议，真实 STOPPED 才能转派；也可让同一已授权夜间代理连续领取其预先分配队列的后续模型，无须等待用户逐项确认。若一个代理先完成，Dot从仍无人领取的队列调配独立模型包，避免重复/抢写正在施工目录。
2. 先查 docs/V4_DOT_MODEL_VISUAL_CONTRACTS.md、docs/V4_DOT_REMAINING_MASTER_TASK.md、docs/v4-visual-qualification-ledger.tsv、CHAT_SESSION_HANDOFF.md、docs/V4_CHAT_REMAINING_PROGRESS.md、现有 receipts 与产品 diff。为每一模型形成 A–G 证据缺口表（仅缺项，真实 SHA 与依赖闭包复用）。不得用旧源截图冒充当前产品，不把CI绿色当最终视觉签收。
3. 机械任务：实际预设/模式、1280×720、1920×1080、2560×1440、3840×2160，紧凑1024×571、390×844 DPR2、两主题的适用矩阵；工作台、直接演说、Story、真实运行/暂停/重置/单步/镜头/图层/参数以及适用真实SVG下载、file:// 单文件；原分辨率检查图文遮挡、主体取景、KaTeX/LaTeX、公式尾部滚动、语义色、轴及单位。保留实际时间和事件边界；静态/无效状态正确拒绝运行。仅修确证模型局部字体、标记、排版、标签净空、响应式等低风险缺陷，不改物理、初始条件、比例、参数语义、门禁、共享宿主。复杂科学或框架问题记录精确复现并交 Sol。不可将工具截图或模拟数据冒充真实浏览器证据。
4. 一份源构建多审计分片，尽量复用精确dist与旧有效证据。公共Actions用 branch-specific workflow、最小权限、公共标准runner；原始PNG/视频/JSON/SVG/HTML与 SHA256、产品SHA、环境、run/artifact ID 持久化为可独立获取的证据。不得提交大量生成物，不把仅留临时工作区的证据当可移交完成。优先定向L1/L2验证，不能为每张图或每个纯文档提交全仓重建。遇失败定位根因、有限重试，保留失败，切换独立工作。
5. 所有队列跑完仍有额度：按需对已签155项的证据索引做机械可访问性/哈希/来源/依赖闭包稽核，优先受CL1/CL2/CL3改动影响的历史签收模型、四旗舰金图、当前基线可复现的已知缺口；仅补真实缺项、制作原图对比和缺陷复现，不重复有效证据、不改高风险文件。没有有价值独立工作就停止，不为消耗额度制造工作。
6. Dot只负责状态和客观验收材料检查。缺证据、失败或不符合任务边界打回原代理；不做最终科学仲裁、不更新原严格ledger、不合并分支、不宣布全项目竣工。可生成单独候选证据汇总、路径冲突清单和建议集成次序。停机/额度耗尽/用户要求结束时，尽可能让各线增量推送；未观察到实际停止标UNKNOWN，不能假装停机。
7. 最终交接 docs/ui-reference-replica/DOT_OVERNIGHT_LUNA_HANDOFF_20261205.md：逐线实际任务ID/HEAD/状态、每模型已完成/未通过/阻塞、实际SHA/run/artifact/hash、修改文件清单、科学/视觉疑点、未签 A–G、剩余队列、白天 Sol 下一步骤。仅客观 scoped pass，不得擅改155/258的历史签收数；Sol白天执行独立复核、集成和严格仲裁。

## 夜间总控启动提示词
读取本文件，按六条逻辑任务队列连续调度 Luna。先核实既有三条外部会话是否实际停止，保留它们成果和原任务，不重复派工；CL1的下一任务按已提交任务书，CL2/3等可靠STOPPED后领取扩展任务。新开的4/5/6线直接从候选独立施工。你只负责调度、证据完整性检查、返工、合理再分配和持久化交接，不亲自施工，也不接管Sol复杂任务。充分利用有效夜间容量，完成一包就领下一包，遇到真正能力/授权/额度限制记录并继续其他可执行项；不启动私库构建、不覆盖代码、不签最终strict、不部署。所有成果应能由白天Sol直接恢复。严格遵守上述全部边界。
