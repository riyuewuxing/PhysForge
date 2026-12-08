# E07 half-wave direct-input — isolated R458 candidate

## Status and ownership

This is an **isolated test candidate only**, not a product change or acceptance result.

- Base: R458 `6c94e1747577198ddc722dc083593947ad21d0d6`
- Branch: `cloud/v4-direct-dot-e07-half-wave-r458`
- Audit script commit: `4c21401d3b26a1d79cf218bbdbeeb5951d9d6791`
- No simulator, shared UI, workflow, or progress-ledger files were changed.
- Exact script GitHub-readback blob: `ee73df9792d1942c0bdc0aa34511ebf6a02e6f21`. Node ESM syntax check rerun against that exact readback passed (exit 0). `git compare` from the base confirms exactly these two new files (audit script and receipt), with no product/workflow changes.
- Independent static oracle arithmetic for B=0.6 T gives Eₘ=15.0796447372 V, Uᵣₘₛ=7.5398223686 V, Pavg=5.6848921350 W, and Q at t=0.125/0.375 s = 1.4212230338/2.8424460675 J. This checks only the analytic oracle, not actual simulator runtime.
- Actual Web/file runtime, screenshots, public run, artifacts and runner evidence: **NOT_RUN** by this worker. Root must integrate/run this script before any runtime claim.

## Exact R458 ledger reconciliation

At R458, E07 `em-ac-generator-rms` has six authored stock rows and remains OPEN with 2/6 paired scoped rows:

- `duty-square-wave-rms`: already SCOPED_PASS on Web/file (runs `48021466903,48022858306`); retain and do not replay.
- `full-wave-rectifier-rms`: already SCOPED_PASS on Web/file (R418; run listed as `48173310293`), including the source-group frequency keyboard edit 2→0.5 Hz and signed source versus rectified-load proof; retain and do not replay.
- `sine-ac-neutral-plane`, `half-wave-rectifier-rms`, `dc-ac-superposition`, and `sawtooth-wave-rms`: NOT_RUN on both hosts at R458.

I selected only the ordinary ideal classroom `half-wave-rectifier-rms` stock. It is a genuine missing preset row and a distinct waveform from both already-passed scopes. The R458 TSV records this row's local `generator-source` group and both hosts as NOT_RUN. I did not change or update the canonical ledger.

## Candidate gate

Run from the exact R458 product dependency set using the already-built public Web distribution:

```sh
node scripts/audit-dot-direct-e07-half-wave-r458.mjs both
```

The script verifies exact product-source Git blobs and creates its disconnected `file://` stock through the official single-file exporter. It neither builds the Web app nor dispatches Actions.

For Web and standalone file independently, it is designed to:

1. Load the authored half-wave stock at (t=0), checking (N=10), (B=0.5,T), (S=0.2,m^2), (f=2,Hz), (R=10,Omega), and the genuine half-wave mode.
2. Open the real `发电机输入` local scalar group; record its measured box and hit-test the actual center to the exact native button. Exercise only `magneticB), 0.5→0.6 T, with source-schema min/max/step, native off-step rejection (0.55 T) and a real `应用` submit. Record trusted browser pointer/click/input events and actual inspector readback.
3. Verify the real t=0 renderer output against independent equations: (E_m=NBS(2pi f)), (U_{rms}=E_m/2), (P_{avg}=U_{rms}^2/R), (u(0)=e(0)=0), and (Phi(0)=BS, NPhi(0)). The direct edit must reset/reinitialize at (t=0) and preserve all other stock inputs.
4. Advance the actual model with the fixed parameters and sample near phase 1/4 and 3/4. Compare the independent signed source (e=E_msin(2piphi)), ideal half-wave load (u=max(0,e)), (i=u/R), (p=u^2/R), RMS/power, (Phi=BScos(2piphi)), and piecewise analytic accumulated heat. The negative source phase must remain negative while the load/current/power are zero.
5. Capture screenshots with SHA-256, browser errors, failed requests, external HTTP requests, and Web/file readout parity.

All run output is written below `artifacts/dot-direct-e07-half-wave-r458/` by the public runner.

## Exact R458 source contract

The candidate checks these exact Git blobs before running:

| File | R458 blob |
|---|---|
| `simulations/em-ac-generator-rms/plugin.ts` | `9134c45cbdd0a3d96729d7372e03fd66fd4b578a` |
| `simulations/em-ac-generator-rms/engine.ts` | `2d6b0aa7978e2771bdfdfd907e221f897334e06c` |
| `simulations/em-ac-generator-rms/presets.ts` | `c16231567d1f286e0eee37d9dfa9f8d10853b942` |
| `apps/web/src/components/SimulationStage.tsx` | `8f6f0c4ab4693862befe564236cf733295c02d83` |
| `apps/web/src/components/DirectScalarControls.tsx` | `ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8` |
| `apps/singlefile-exporter/src/SingleFileApp.tsx` | `61c3b962cc10f0b5bacf73eb25a4c34b05448349` |

The model contract is an ideal rectifier with no diode drop or storage; this is a classroom mathematical waveform simulator, not a real-device test. The direct group is `generator-source`, bound to the visible `coil3d` layer and the real source inputs `turnsN`, `magneticB`, `coilAreaS), and `freqHz`. The physics source and telemetry keep signed reference-coil (e(t)) distinct from the nonnegative half-wave load (u(t)).

## Explicit limits

A future pass will close only this half-wave source-input and waveform-specific scoped gate. It does **not** close the other four untested E07 stocks, E07 as a whole, all A–G direct-specialty criteria, camera/viewport or touch/device gates, real electrical apparatus, or the formal PhysForge acceptance ledger. No runtime pass is claimed here.
