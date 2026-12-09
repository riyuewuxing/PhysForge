# C03 read-only beta-owner / ct′ axis audit candidate (Round 8)

## Scope and decision

This isolated candidate checks one presentation subgate for the benign static Minkowski teaching preset only: whether the actual visible model-local “参考系速度 β” control is reachable and remains near the painted ct′ axis in a normal Web Stage and an exported file:// lesson. It does not click the control, alter any value, move the event, advance time, enter TDSE/quantum mode, run a trajectory, or change product code.

This is not a C03 whole-model sign-off and does not change any progress ledger. The independent physics/event/β readbacks already exist; do not repeat them.

## Reused evidence

- Canonical starting point: cloud/v4-direct-manipulation-dot R577, b5430d8dcb8c5d7b883b23cd182452405b69075c.
- Existing paired C03 stock row in docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv: minkowski-lorentz-twins, run 48024875442, Web and file SCOPED_PASS, described as native event geometry and β with independent Lorentz coordinates/invariant interval.
- The public R49 run 48024875442 is completed/success, source 3c9d9e38c61b9979b101f403363941cc32b06ac2. Its artifact 16150927898 (dot-direct-compound-space-evidence) is present, not expired, 5,084,966 bytes, digest sha256:4716657e0afed02646c520cf40ff63473f801bca369144cfc7fe47d7b34dcf1b.
- The source audit scripts/audit-dot-direct-compound-space.mjs already tests Web + standalone file: static mode/time, event drag, native model-local β edit, independent γ, x′, ct′, s² and proper-time values, readout change, and disabled play/step. This candidate intentionally tests only the owner’s actual visible placement/hit-target geometry, which that audit does not measure.
- Between R49 and R577, C03 plugin.ts, geometry.ts, engine.ts, and shared visualKit.ts have identical Git blobs:
  - 734bab0d613524a3940412933e70841c79c203c0
  - f03629853373fce11ee15f174727d898da864c24
  - bab0d4ed57de92d690c59b7554b605b910518e0d
  - fd2964fd757e77b2473f167a4df79a81a3540832
- Host files have changed for other models since R49. At R577, SingleFile’s C03 static-mode predicate and Minkowski slice enablement remain present; the additional classroomCanvasModeAllowed predicate does not exclude C03. The Web shared owner-placement call path is unchanged in the relevant draw loop. No demonstrated C03 host regression was found.
- Source geometry has the β group at (x,y)=(-2.1+2β, 2). The painted ct′ axis is sx(-βL,-L) → sx(βL,L), where sx(x,ct)=(-2.1+0.225x,0.225ct), L=8.7. Thus the group anchor lies on the same axis extension; at β=0.6 its anchor is only 0.0425 world units beyond the painted segment endpoint. Source inspection shows no physics or axis-formula defect.

## Candidate and validation status

- Isolated branch: cloud/v4-direct-dot-c03-owner-audit-r8, created directly from R577.
- Script: scripts/audit-dot-direct-c03-owner-axis.mjs, first candidate commit f5ee4d8eedaf3c592e154e1321ad624f89fbc65f; blob 3b689586c07f21f27b7a06bd779f7f7e490adfb4.
- The script is read-only with respect to model inputs and physics. It checks the same authored stock (β=0.6, E=(3,5), t=0), the actual visible β owner button, its real hit target, measured canvas viewport and bounding box, and distance from the button center/declared anchor to the mapped painted axis. It records per-host full-screen screenshot SHA-256 and stable no-edit readback.
- node --input-type=module --check passed on the exact script text.
- Browser runner, Web build, file export/browser, and screenshot capture have not been run for this candidate. Root-owned public runner is still required; until then this subgate is NOT_RUN. No GitHub Actions workflow was launched by this worker.
- No production, physics, shared UI, acceptance ledger, workflow, or main-branch files were modified.
