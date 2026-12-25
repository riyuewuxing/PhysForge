# PhysForge V6 第十八轮验收与下一批施工单

在 local/v4-a07-final-acceptance 实际施工树执行，先读 AGENTS.md、[总控交接](CODEX_CONTROL_HANDOFF.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)。保留未提交工作树、writer-r17-20261223-1311、codex-r18-20261223-1350 及更早证据，另建批次。继承[第十七轮](R17_WRITER_EXECUTION.md)有效约束。总控[差异清单](../../artifacts/v6/codex-r18-20261223-1350/control-delta.json)含两处小修哈希和下一批 ID。

**接收新增 11 件、74 预设，三段场端点、摆线、磁镜 HUD 及上轮五处图面修正通过本轮定向复核。** 继续 S4/S5，目标 83→93 件正式离线交付、399→457 个预设。先完成共享宿主与静态舞台修正，再以同一源码批量导出。独立工作并行，不等待 S6。

## A · 正式交付最后 10 件

总控已完成[预检](../../artifacts/v6/codex-r18-20261223-1350/next-scope.json)、[无头检查](../../artifacts/v6/codex-r18-20261223-1350/next-physics.json)及[断网试跑](../../artifacts/v6/codex-r18-20261223-1350/trialLive18.json)。试包不计正式交付。按实际课堂操作验证下表，清单需与目录精确对齐。

| 模型 | 预设 | 定向验证 |
|---|---:|---|
| wave-vibration-coupling、wave-2d-ripple-fdtd | 13+6 | 追踪质点与波形、传播相位、折射和干涉。检查大屏开关、曲线与面板恢复。fdtd-overlap-invalid 为故意重叠双缝，须明确解释并拒绝推进，换回合法预设可运行 |
| builder-mechanics-lab、builder-custom-ode-lab | 6+4 | B4 前四项无头记录为 wasm-async-pending，实测离线冷启、就绪、碰撞前后动量与复位，另核解析约束及弹簧。B5 验证合法方程、边界输入和拒绝路径。仅相应模型加载必要依赖 |
| thermo-piston-gas-laws、thermo-cycles-kinetic-md、gk-thermo-pv-cycle-work | 8+7+4 | 压强与体积约束、汞溢出和抽气边界、循环方向与功热符号、粒子统计。区分稳态求解与可运行过程，逐预设往返切换 |
| modern-rutherford-bohr、stse-gravity-assist-rendezvous、exp-mechanics-error-lab | 3+3+4 | 散射与能级、引力助推参考系及量纲、误差传播和有效数字，核对图、数、公式与导出 |

保留总控对 wave-pupil-projection.mjs 的 CRLF 归一化。[门禁](../../artifacts/v6/codex-r18-20261223-1350/wave-guard.json)须保证 LF、CRLF 输出一致，缺失或重复模板仍被拒绝。保留 verify-r17-new11-offline.mjs 对快照、零初态、可用按钮和单步推进的断言。把这两组反例纳入可重复回归。新脚本按实际静态、动态、非法输入和异步就绪判定，避免用同一时间判据覆盖全部模型。

## B · 静态舞台与读数

- [三视口双主题 642 条测量](../../artifacts/v6/codex-r18-20261223-1350/static18.json)和[实际播放分流](../../artifacts/v6/codex-r18-20261223-1350/semantic18.json)。1280×720 两主题下，thermo-piston-gas-laws 的 6 个静态预设可见约 83.47%–84.30%，thermo-cycles-kinetic-md 的 carnot-ideal-cycle、rect-pv-thermo-cycle、rect-pv-wide 约 83.49%，comp-relativity-quantum-tunneling 的 minkowski-lorentz-twins 约 83.68%。[热学截图](../../artifacts/ui-audit/v6/codex-r18-20261223-1350/waveAndHeat18.png)与[双生子截图](../../artifacts/ui-audit/v6/codex-r18-20261223-1350/fine18.png)。
- 保持 48 px 顶栏、48 px 轨、272 px 右卡和首屏核心参数。按实际可用高度整理次要读数与内部滚动，复测覆盖物并集，静态 ≥85%、动态 ≥72%。不能缩字号、藏必要读数、放宽阈值或改 index.css。mech-dynamic-equilibrium 五项已实测自动扫角与时间推进，按动态验收。
- v6-audit-all-models-browser 当前基于 STATIC_MODELS 和初始画面量面积。补按激活预设及真实运行语义的复核，核对预期、按钮和推进，混合模型切换后再量。保留上述反例，禁止靠改分类过关。
- [新增实图一](../../artifacts/ui-audit/v6/codex-r18-20261223-1350/review180.png)、[实图二](../../artifacts/ui-audit/v6/codex-r18-20261223-1350/review181.png)。顺带避让旋转线框、桥路电源、器件与再生制动胶囊，核对顶栏换行及大屏。按影响域实测极值、双主题和演说。

## C · 同源合流和证据

1. 本轮 23 件已[逐字节复现](../../artifacts/v6/codex-r18-20261223-1350/graphs17.jsonl)，另 60 件沿用历史产物。以末次共享修改后的同一输入重新生成 93 件，分批落盘，保留旧证据。逐件提供原始字节、SHA-256、模块图、来源、专用依赖及总量，执行既有严格预算。清单不可混入总控试包。断网冷启、逐预设、主题、复位与真实交互按规程留证。
2. [C02/C09 原脚本](../../artifacts/v6/codex-r18-20261223-1350/r17-c02-c09.json)主要核时间和标签。复用总控[定量](../../artifacts/v6/codex-r18-20261223-1350/quant18.json)、[独立 RK4](../../artifacts/v6/codex-r18-20261223-1350/ref18.json)、[2–3 先碰](../../artifacts/v6/codex-r18-20261223-1350/pair18.json)与[导出图元](../../artifacts/v6/codex-r18-20261223-1350/svgCompare18.json)对照，把实际读数、微扰与导出状态写入回归。C09 半径 0.14、等质量的细步参考为 0.68609639587954，R5 旧值仅作历史记录。补浏览器下载落盘、文件回读及错误图元负例。
3. 按差异清单 nextRefs 核查 22 条波动、热学参考，标明对应预设、重合范围、缺口、来源与许可。禁止复制外部源码。依 AGENTS §8 和验收规程执行类型、测试、内容、构建、无头、浏览器、预检、正反例和严格矩阵。分目录验证根路径与 /PhysForge/，补 PWA 冷启及升级证据。写手日志、进度账本列明入口、命令、退出码、缺口与复用范围。实机及 GPU 无实测记 NOT_RUN。严禁自行封板、提交、推送、合并或部署。
