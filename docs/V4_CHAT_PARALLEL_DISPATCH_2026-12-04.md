# V4 Chat sub-lane dispatch — 2026-12-04
User authorized exactly three active lanes: Sol, Hydrogen, and Luna. Dot has exhausted its quota and is stopped; it is not an active worker, reviewer, dependency, or recipient of remaining work. Do not auto-resume Dot. This dispatch retains the nine-model Chat scope; previously Dot-owned unfinished work is frozen outside this batch, not silently counted as complete or reassigned. This is a dispatch, not a completion or strict qualification record.
## Verified starting state
- Common product baseline for all three sub-lanes: feda85a67e6a2f5f5c92211faed57b9be4e23cee (Chat branch, includes T1 handoff; final T1 production candidate a94679eba7ce724623e9b5cc6a8072b8ad70ba2f).
- Dot branch cloud/v4-visual-requalification-t02-dot observed at 3511d6d1702769a0a20fc28c12f5df1926d05435; read-only historical baseline; do not modify or resume it.
- T1 M05 targeted pass only, strict OPEN. Read docs/V4_CHAT_REMAINING_PROGRESS.md, AGENTS.md, docs/V4_DOT_REMAINING_PROGRESS.md, docs/v4-visual-qualification-ledger.tsv and applicable project rules.
## Exclusive model ownership
| Owner | Model | Presets |
|---|---|---:|
| Sol | mech-block-conveyor (residual) | 4 existing |
| Sol | mech-vertical-circular | 6 |
| Sol | astro-orbital-mechanics | 4 |
| Hydrogen | mech-constrained-velocity | 4 |
| Hydrogen | mech-conical-turntable | 6 |
| Luna | mech-spring-separation | 6 |
| Luna | mech-dynamic-equilibrium | 6 |
| Luna | mech-kinematics-chase | 3 |
| Luna | mech-projectile-coupling | 4 |
Total 39 new presets plus M05 residual; no strict status inferred from allocation.
## Branch and concurrency
Sol continues cloud/v4-visual-requalification-chat; Hydrogen creates cloud/v4-chat-hydrogen from pinned baseline; Luna creates cloud/v4-chat-luna from same pinned baseline. Verify existing branches before creating; do not overwrite, reset or force-push. Local agents may edit their independent worktrees but authoritative build and browser evidence must use GitHub cloud resources, not the user's local environment. Do not wait for the other two agents. No Work, main merge, release, tag, deployment, or Dot branch edits. Only necessary public code; no private data, secrets, BYOK. No changes to shared components/workflows/ledger by delegated agents without Sol coordination: use model-local implementation, separate scoped workflow and scripts; record necessary shared changes as proposed patch and impacted models. Unique files: docs/V4_CHAT_HYDROGEN_HANDOFF.md, docs/V4_CHAT_LUNA_HANDOFF.md. Sol owns final common integration and qualification ledger, and closes this nine-model batch with Hydrogen and Luna. No handoff to Dot; any unfinished items remain explicitly recorded for user-directed allocation. Each batch commit/push with exact source SHA, run ID, artifact IDs, evidence and checkpoint. If quota interruption, preserve checkpoint; no silent reassignment. Do not wait for or depend on Dot.
## Hydrogen (10 presets)
First constrained-velocity (4): rope length, ladder/rod/contact geometry, asymmetric constraints, singularity and exact terminal locks; then conical-turntable (6): rest/steady cycles, friction reversal, breakout/edge and force signs. Focus on difficult mechanics/geometry/visual synchronization. Reuse ledger's verified physics evidence for unchanged code. Finish actual visual fixes, complete dynamic behavior and parameter/interaction coverage, not solely analysis.
## Luna (19 presets)
Order: dynamic equilibrium (6), kinematics chase (3), spring separation (6), projectile coupling (4). Batch visual audit from originals and actual playback; retain prior verified physics oracles. Dynamic equilibrium: static solution/force branches, drag/parameter updates and readout alignment. Chase: braking, minimum distance/catch-up and lock. Spring: separation/recontact, initial release/tangency, contact geometry and arrows. Projectile: contact/boundary trajectory, terminal lock, envelope, no fake interpolation. If a genuine new physics ambiguity or necessary shared edit arises, record exact reproducible evidence and continue independent work; no guess or cross-branch modifications.
## Common acceptance
Use existing model-specific contracts and actual evidence. One production build per candidate shared among targeted browser jobs, targeted tests only, exact SHA and hashes, watch jobs with bounded intervals/timeout, no unnecessary repetition of valid oracles, no blanket rerun of full repo. Check all assigned presets in 720p/1080p/2560x1440/4K CSS viewports, both themes, workbench/fullscreen; actual dynamic event intervals or applicable parameter interaction for static models, zoom/pan/reset, relevant layers/FBD/readout/measurement, stable camera and labels, no clipping/overlap; inspect original screenshots and actual video frames, not just automatic geometry/contact sheets. Follow more stringent existing contract wherever applicable. Distinguish CSS emulation from hardware. Do not fake proof, change physics for visuals, mark strict on partial evidence, or overclaim. Keep per-preset gaps with exact reproduction, owner and next action. No new dependency unless essential and approved. Final delegated handoff includes file scope, shared proposals, commits, run and artifact IDs, verified and open items; Sol reviews incrementally, actually implements own models and reconciles common changes. No agent waits for Sol acceptance to proceed on its own next model. Sol's own plan: T2 M05 residual and vertical circular; T3 vertical circular closure; T4 orbital mechanics; T5 residual fixes and incremental integration; T6 conditional final evidence and three-lane closure. This is an estimate, not a guaranteed turn count.

## 2026-12-04 Turn 3 后增量派工（优先于上文旧分工/轮次安排）
- 原 Hydrogen M03/M07 已交付且用户确认停止；旧分支保留，Sol 独占集成及两项共享舞台问题。新 Hydrogen 任务 PF-V4-H-M10-02 只接手 M10 四预设剩余交互、参数与严格证据，详见 [任务书](V4_HYDROGEN_M10_FOLLOWUP.md)，新分支 cloud/v4-chat-hydrogen-m10；M10 原有定向证据保留，Sol 不同时改 M10 模型。该转移不扩大九模型范围。
- Luna 19 预设原分工不变，不因阶段提交打断；尚无可靠停工确认。每条线采用 [状态协议](V4_AGENT_EXECUTION_STATUS_PROTOCOL.md)，Sol 的固定交接入口 [CHAT_SESSION_HANDOFF.md](../CHAT_SESSION_HANDOFF.md)。Dot 仍冻结，不恢复或分派。
- Sol 下一轮优先 M03/M07 增量集成、M07 重复 FBD/初始手柄残余、M05/M06 严格剩余与共享回归，独立推进。收到 Agent 正式交付后再增量核验，最终总控集成与完整门禁不变。

## 2026-12-04 簇002 Turn1 增量派工（最新）
- Hydrogen PF-V4-H-M10-02 已可靠 STOPPED（状态文件 10:51:16 UTC，HEAD 2748ae775597ce0d37e5386c7f54954e3b4765ae）；M10 五个模型文件和定向脚本已由 Sol 集成，S1/S2 已实现，集成候选 89f886a38d86361aca8ef7d96cd083de18de2e15，M07 strict TS 测试参数修正 1d30bfa22e8dad8ebbee0a786d1d765b862e7213。
- 新任务 PF-V4-H-M10-S3-03，独立分支 cloud/v4-chat-hydrogen-m10-s3，详见 [S3 任务书](V4_HYDROGEN_M10_S3_FOLLOWUP.md)。仅剩余闭合轨道取景、时间口径及单文件导出根因诊断；状态待用户发送/启动确认，不预报 RUNNING。该任务书是明确授权的有限共享文件 M10 专属例外，仍禁止与其他线重叠。Sol 继续其他模型严格验收及独立缺口，避开分配给 Hydrogen 的 S3 共享路径；Luna 原分工不变，Dot 冻结。

## 簇002 Turn4 中断恢复 — 最新分工
- 用户明确确认 Luna 暂时因额度耗尽停止；远端 HEAD 2bc227a3272880b9c6357d19d2edbe69fb5bf164，M01/M02 正式阶段成果、M08初态证据，M04未施工。保留原分支；本九模型范围内未完成任务由Sol/M04专线接管，Luna恢复额度后不并行重复施工，须先核实新分工。未推送本地成果不可观察。
- Hydrogen S3 STOPPED，独立交付db728eeb，最终Sol产品70d3809e800b00bfe41714dc42a878e010803d99，run47337797534、47337797447、47337797461、47337797483 共26/26 jobs；S3与导出修复验收完成定向项。
- Hydrogen 新任务 PF-V4-H-M04-04（四预设），独立分支 cloud/v4-chat-hydrogen-m04，详见 [任务书](V4_HYDROGEN_M04_FOLLOWUP.md)，待用户发送/启动确认。Sol接受M01/M02已提交成果并复核集成，独占M08六预设及其余五个已接管模型的严格缺口。Dot与Luna暂停，不自行复工。

## 簇003 Turn1 增量更新
- Hydrogen PF-V4-H-M04-04已可靠STOPPED（73c9eb200ab813b5f69a7f377e698de6213c412f），产品7f2d4493/run47344925031独立证据已核验。M04所有权回到Sol，集成候选ac561dc7；共享宿主限定M04修复，待最终回归。不重复分派M04，暂保留H空闲，优先完整Sol集成。
- Luna用户暂停；远端321a2091采证更新，实际进程UNKNOWN，不自行恢复或派发。Dot冻结。九模型剩余整体验收由Sol保留，严格数量未增加。

- 簇003 Turn1：M04 Sol集成ac561dc7，42/42 CI及75/75定向测试、4预设独立证据核验完成。Hydrogen后续独立任务 PF-V4-H-M10-STRICT-05（M10四预设严格A–G剩余），[任务书](V4_HYDROGEN_M10_STRICT_FOLLOWUP.md)，基线ac561dc7，待用户发送/启动确认；Sol不并行修改M10模型，保留共享宿主集成权。Luna/Dot不恢复。

## 簇003 Turn2 用户恢复授权（当前）
- 用户明确告知 Luna 额度恢复、原任务正在继续；不再按旧暂停状态禁止其继续。远端已观察300c05aa阶段提交（M08独立采证脚本），尚无STOPPED回执，保留其原任务与分支、不重派；Sol不覆盖Luna阶段工作，M04已集成后由Sol负责产品与严格验收，待Luna原任务正式交付再增量协调。用户确认 Hydrogen PF-V4-H-M10-STRICT-05已开始，远端新分支尚未推送；不将未知本地状态视为空闲，不重复派工，Sol避开M10独占模型路径。Dot仍冻结。

## 簇003 Turn4 并行观察与已完成域提醒
- Sol M04四预设已在b1b1ef6e严格签收、M05四预设5b617d84严格签收、M06六预设本轮严格签收。Luna原任务分支283ccc2b已着手旧基线M04采证；不再扩大M04重复工作，不重复计入strict或将其阶段提交覆盖Sol产品。
- Luna M08候选15629b0d，run47357439762 PASS，原交接的artifact15852603385下载失败已由Sol实际成功取回：ZIP SHA b956bb27d8a1c6635805875fe9176660c852ba26a073af83efb8b17c68562006、CRC/123PNG匹配，force on/off联系表初审。仍未独立观察到STOPPED（LUNA_RUN_STATE.json 404）；保留分支，不派下一任务，不擅自结束进程。正式交付后需针对当前Sol候选审查共享sim-sdk与AutoFbd、M08图示差异，增量适配与真实回归，不覆盖Sol已经完成的M08接触/身份/取景修复。
- Hydrogen M10 strict仍待新分支和状态回执；用户确认已启动，不误判空闲。Dot冻结。

## 簇004 Turn1 收尾观察
- Sol M07六预设新增同源全周期及紧凑交互证据（run47365360322 7/7、18/18），4K阅读性仍OPEN；不签strict，下一Turn继续独占M07。Hydrogen M10 strict新分支HEAD5e3e3651，最后自报RUNNING，未确认STOPPED；Luna HEAD32574d82，状态404/UNKNOWN，无新分派，M04旧基线重复工作不覆盖Sol已签收成果。Dot冻结。
