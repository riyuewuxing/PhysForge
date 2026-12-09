# M09 zero-tangent classroom contact: native-input audit candidate (R507 base)

## Exact source checkpoint and ownership
- Repository: `riyuewuxing/PhysForge`.
- Isolated branch: `cloud/v4-direct-dot-m09-zero-tangent-r507`.
- Exact base: `1b27a137e0a96fcbb79ed1110f72d3a832d740f0` (canonical R507).
- At that base the direct preset ledger blob was `c7254e2ada31d7924090fb76fa97c2bc19a3890b`; the exact `spring-zero-tangent` row is `NOT_RUN / NOT_RUN`. The model row was `mech-spring-separation 6 2 2 0 OPEN` in model-ledger blob `fee6c383a8b900d05207f468bfca3f3bb326ad02`.
- Added only `scripts/audit-dot-direct-m09-zero-tangent.mjs` and this receipt. No product, shared UI, formal/canonical ledger, tests, workflow, or Actions files were changed.

The selected stock is the ideal classroom pair on a smooth 30° incline, no applied external force. The chosen edit remains constrained contact for its entire ideal oscillation; it is not a free-flight/projectile case, hard impact, apparatus construction, or real-load advice.

## Nonduplication
The already paired stocks remain untouched: `horizontal-natural-length-sep` (run `48171564836`) and `incline-spring-sep` (run `48018541624`). The separate `spring-zero-tangent` row is the one still NOT_RUN in the direct ledger. The general M08 source audit contains a playback scenario for this stock, but this candidate does not replay that timeline: it addresses the unpaired native direct-input/contact/energy scope only.

## What the candidate will test when run
On both the public Web host and a genuinely disconnected `file://` SingleFile export at 1440×900:
1. Select exact authored `spring-zero-tangent` stock (`m₁=1 kg, m₂=2 kg, k=30 N/m, θ=30°, x₀=0.98 m, F=0`) and read its actual rendered initial-contact state.
2. Use a trusted browser pointer drag on the existing `initial-compression` block-face geometry handle, not an injected parameter/store mutation or a generic property editor, to set the initial compression to `0.80 m`. Trace target, pointer trust, capture, release, and native input synchronization.
3. Independently check the resulting actual t=0 state and visible contact/energy readouts while requiring the other authored inputs unchanged and no time advance.

The independent oracle derives (N=(-m_2ks_0-m_1F)/(m_1+m_2)), the two constrained accelerations, and (E=K+U_s+U_g) directly from the edited initial position. For the edited classroom values, expected—not yet observed—values are (N=16.0,N), (a_1=a_2=3.1,m/s^2), (K=0), (U_s=9.60,J), (U_g=-11.76,J), (E=-2.16,J), (W_{ext}=0), and zero initial energy residual. The independent closed-form turning coordinate is (s_{max}=-0.18,m), with minimum contact force (3.6,N>0), so this variant stays compressed and does not enter a free phase. It tests the actual direct edit at t=0; the complete edited time evolution is deliberately not replayed here.

The script preflights exact source blobs for the M09 presets, plugin/handle, engine, diagram/spec, Web and SingleFile host, exporter, shared viewport/control mapping, classroom gravity, and visual-audit helper. It also refuses to run if the target row is no longer NOT_RUN.

## Actual validation status
- GitHub readback of script: blob `37d303a503fe3dff4e28c311a0538ed53da3c8db`.
- `node --input-type=module --check` on the exact GitHub readback: **PASS**.
- Web build/typecheck, Web runtime, file export/runtime, trusted gesture, screenshots/hash artifact, public runner/Actions, and hardware tests: **NOT_RUN** by this candidate worker.
- Thus no browser PASS, test artifact, or new acceptance evidence exists yet. Do not update the ledger or count this as paired until the authorized root runner verifies actual Web and file outputs.
