# E06 neutral-crossing audit candidate — R496

## Decision and scope

Pinned public canonical branch cloud/v4-direct-manipulation-dot at R496 commit 29277070d62fabcf175d188a6cc4ff1a66399084 (the candidate branch was created from this exact ref). The R496 handoff and direct ledgers report E06 em-eddy-vortex-field as **4/7 paired Web/file, 0 safety holds, whole-model OPEN**. Three authored rows remain NOT_RUN: vortex-negative-charge, vortex-neutral-crossing, and vortex-zero-ramp.

This candidate selects only vortex-neutral-crossing: an ideal classroom field model with authored particleChargeRatio=0. That makes the scope a single neutral point crossing an abstract vortex field, not a charged-particle beam, aiming/targeting task, hardware operation, or apparatus engineering. No other E06 preset is exercised, and no product, UI, test workflow, progress ledger, or formal acceptance file is changed.

## Candidate harness

scripts/audit-dot-direct-e06-neutral-crossing.mjs is an isolated Web and disconnected file:// browser audit candidate. It requires the actual authored preset and zero-charge state, uses the model’s native field-rate scalar with the HTML schema’s actual valid grid, checks invalid-range rejection and exact readback, verifies the initial-only editor lock/reset behavior, and independently checks:

- the ideal Faraday vortex-field relation at the actual rendered position;
- zero electric and magnetic force per mass for q/m=0, even with a nonzero induced field;
- straight, constant-velocity neutral motion and constant specific kinetic energy;
- the same authored and edited t=0 readbacks on Web and disconnected file hosts.

The harness records screenshots, the disconnected fixture hash, page errors, external requests, and failures when run by the parent’s public evidence runner. These are intended checks only, not evidence already collected.

## Exact source and prior evidence pins

- Canonical R496 source commit: 29277070d62fabcf175d188a6cc4ff1a66399084.
- Current branch HANDOFF.md blob: 9716c14c58133fae021a2f752e9e24578d3eda0e.
- Current PRESET_DIRECT_PROGRESS.tsv blob: b1bfad6f7cf9894a9978152d44de8666fefb82d6.
- Current MODEL_DIRECT_PROGRESS.tsv blob: 68869fadf73a986ad30f924cdd60235806af75d0.
- Existing E06 damping receipt R432_DAMPING_DETUNING_INDUCTION_SCOPED_RECEIPT.md blob: c3fd23b19b14b0591eab4f6449eaf50a4352246c; it records solid-board damping on both hosts at run 48175950594 and specifically says reset preserves the user’s edit. This candidate therefore expects reset to return to t=0 while preserving the edited bDotRate, not to restore the authored value.
- Earlier E06 field audit script scripts/audit-dot-direct-eddy.mjs blob: cc76c0758baf82c3533a917cd9c10e439cad197a; its already-paired scopes are the inside-core and outside 1/r Faraday-field cases. This candidate does not repeat them.
- New harness blob on this candidate branch after adding a rendered-model no-op assertion for an invalid native value: f8637878457bfdfc7eb3c20599625fa59d0e516e. That correction is in commit bf51de3199ba8ff2eef3fb67d6477ca04259a7f8.

## Verification status

- node --input-type=module --check on the exact harness source: **PASS** (syntax-only; read from standard input, no workspace write).
- Exact GitHub readback matched the syntax-checked source byte-for-byte.
- Browser/Web run: **NOT_RUN**.
- Disconnected file:// run: **NOT_RUN**.
- Public runner, build, screenshots, artifact, runtime hashes and physical readbacks: **NOT_RUN**.
- E06 ledger counts remain unchanged at 4/7 paired and whole-model OPEN. This candidate is not a PASS, not an acceptance, and does not alter formal admission.

## Safety and ownership

Only this candidate script and receipt are added on isolated branch cloud/v4-direct-dot-e06-neutral-crossing-r496, based at canonical R496. No Actions/workflow, UI/shared component, physics product code, ledger, main branch, private runner, local user device, charged-particle beam, trajectory targeting, real apparatus, or hardware was accessed or changed.
