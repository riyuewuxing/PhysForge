# V4 Chat sub-lane dispatch — 2026-12-04
User authorized one Hydrogen and one Luna agent in parallel with Sol, without changing the existing Dot allocation. This is a dispatch, not a completion or strict qualification record.
## Verified starting state
- Common product baseline for all three sub-lanes: feda85a67e6a2f5f5c92211faed57b9be4e23cee (Chat branch, includes T1 handoff; final T1 production candidate a94679eba7ce724623e9b5cc6a8072b8ad70ba2f).
- Dot branch cloud/v4-visual-requalification-t02-dot observed at 3511d6d1702769a0a20fc28c12f5df1926d05435; do not change it or its work allocation.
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
Sol continues cloud/v4-visual-requalification-chat; Hydrogen creates cloud/v4-chat-hydrogen from pinned baseline; Luna creates cloud/v4-chat-luna from same pinned baseline. Verify existing branches before creating; do not overwrite, reset or force-push. Local agents may edit their independent worktrees but authoritative build and browser evidence must use GitHub cloud resources, not the user's local environment. Do not wait for the other two agents. No Work, main merge, release, tag, deployment, or Dot branch edits. Only necessary public code; no private data, secrets, BYOK. No changes to shared components/workflows/ledger by delegated agents without Sol coordination: use model-local implementation, separate scoped workflow and scripts; record necessary shared changes as proposed patch and impacted models. Unique files: docs/V4_CHAT_HYDROGEN_HANDOFF.md, docs/V4_CHAT_LUNA_HANDOFF.md. Sol owns final common integration and qualification ledger. Each batch commit/push with exact source SHA, run ID, artifact IDs, evidence and checkpoint. If quota interruption, preserve checkpoint; no silent reassignment.
## Hydrogen (10 presets)
First constrained-velocity (4): rope length, ladder/rod/contact geometry, asymmetric constraints, singularity and exact terminal locks; then conical-turntable (6): rest/steady cycles, friction reversal, breakout/edge and force signs. Focus on difficult mechanics/geometry/visual synchronization. Reuse ledger's verified physics evidence for unchanged code. Finish actual visual fixes, complete dynamic behavior and parameter/interaction coverage, not solely analysis.
## Luna (19 presets)
Order: dynamic equilibrium (6), kinematics chase (3), spring separation (6), projectile coupling (4). Batch visual audit from originals and actual playback; retain prior verified physics oracles. Dynamic equilibrium: static solution/force branches, drag/parameter updates and readout alignment. Chase: braking, minimum distance/catch-up and lock. Spring: separation/recontact, initial release/tangency, contact geometry and arrows. Projectile: contact/boundary trajectory, terminal lock, envelope, no fake interpolation. If a genuine new physics ambiguity or necessary shared edit arises, record exact reproducible evidence and continue independent work; no guess or cross-branch modifications.
## Common acceptance
Use existing model-specific contracts and actual evidence. One production build per candidate shared among targeted browser jobs, targeted tests only, exact SHA and hashes, watch jobs with bounded intervals/timeout, no unnecessary repetition of valid oracles, no blanket rerun of full repo. Check all assigned presets in 720p/1080p/2560x1440/4K CSS viewports, both themes, workbench/fullscreen; actual dynamic event intervals or applicable parameter interaction for static models, zoom/pan/reset, relevant layers/FBD/readout/measurement, stable camera and labels, no clipping/overlap; inspect original screenshots and actual video frames, not just automatic geometry/contact sheets. Follow more stringent existing contract wherever applicable. Distinguish CSS emulation from hardware. Do not fake proof, change physics for visuals, mark strict on partial evidence, or overclaim. Keep per-preset gaps with exact reproduction, owner and next action. No new dependency unless essential and approved. Final delegated handoff includes file scope, shared proposals, commits, run and artifact IDs, verified and open items; Sol reviews incrementally, actually implements own models and reconciles common changes. No agent waits for Sol acceptance to proceed on its own next model.
