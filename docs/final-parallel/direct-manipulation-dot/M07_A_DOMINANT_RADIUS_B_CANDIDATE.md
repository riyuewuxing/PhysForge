# M07 turntable-a-dominant radius-B candidate

**Status: audit candidate only; browser/build/Actions NOT_RUN by this worker. No model acceptance or ledger promotion is claimed.**

## Exact baseline and ownership

- Canonical source branch was refreshed and verified identical to R398 5bdc2bc6d883497dc5cec4963dd568a05591b233.
- Isolated worker branch: cloud/v4-direct-dot-m07-turntable-frictionflip-r398.
- Added only scripts/audit-dot-direct-m07-a-dominant-radius-b.mjs and this handoff. No M07 product code, shared UI, progress ledger, workflow, Actions, or main change. Root owns integration and public runner dispatch.
- Scope is only the safe classroom stock turntable-a-dominant, edited through the native scene geometry handle radius-b; no other preset/mode is touched.

## Existing evidence reviewed and reused

- R398 preset ledger: only conical-pendulum-steady is SCOPED_PASS on Web and disconnected file; all five remaining M07 rows are NOT_RUN.
- Exact historical receipt: RECEIPT_R39_R40.md, blob 0474e6e32fde6346e39d57e1d33f5d930d9f06a2; run 48022858306, artifact 16150940948, source 69ebe1fd6cbd9fd84a6a52328e6692cbf6ba8f51, archive SHA-256 e92c5c1f4e8563dd40b82a75d6887da7ea302341a58d1793414f8359a93c4528. It proves the existing conical-pendulum length 1.5→1.8 m, measured angle/tension/period and time guard; that work is explicitly not repeated.
- The existing R39 run does not cover the dual-block turntable-a-dominant stock or radius-B geometry handle. The radius-B source contract is initial-only, has requiredLayer: construction, and snaps to the declared 0.1 m grid.

## Narrow gate implemented

On each host independently (Web and exact disconnected file export), the harness selects the exact stock, verifies authored numeric inputs and both the turntable and construction layers are visible, then uses trusted browser mouse input to drag the actual B radial geometry handle from rB=1.5 m to 2.2 m. It records measured CSS coordinates, canvas element hit-test, real hover cursor, trusted pointer trace and before/after screenshot hashes. It never assigns slider values or dispatches synthetic DOM input events.

The independent static-friction oracle is:

    qA=mA*omega^2*rA, qB=mB*omega^2*rB
    Tmin=max(0,qA-mu*mA*g,qB-mu*mB*g)
    Tmax=min(qA+mu*mA*g,qB+mu*mB*g)
    fA,in=qA-T; fB,in=qB-T; |fi,in|<=mu*mi*g

For the authored (mA,mB,rA,rB,omega,mu)=(5,0.5,1.2,1.5,1.72,0.3), the source model predicts T=3.0504 N, fA,in=+14.7 N, fB,in=-0.8316 N, and rope/separation 2.7 m. After the native radius drag to rB=2.2 m, it predicts qB=3.25424 N, the same T=3.0504 N, fA,in=+14.7 N, fB,in=+0.20384 N, and rope/separation 3.4 m. B's signed friction reverses at rB=T/(mB*omega^2)=2.0621957815 m. The audit independently checks positions, actual separation, selected tension, static interval, both signed friction readouts, both radial balances, both Coulomb limits and no-slip/energy state.

The harness then clicks the real single-step UI once, checks exact rigid co-rotation A=(-rA*cos(phi),-rA*sin(phi)), B=(rB*cos(phi),rB*sin(phi)), phi=omega*t, against the actual displayed t, and confirms the initial-only handle is unavailable after time advances. An actual reset must restore t=0, preserve the edited rB=2.2 m, and re-enable the geometry handle.

## Run instructions for root

Build the public Web bundle and an exact standalone export for turntable-a-dominant from the integrated checkout; set PF_M07_SOURCE_SHA and PF_M07_PRODUCT_SHA to exact SHAs.

- Web: node scripts/audit-dot-direct-m07-a-dominant-radius-b.mjs web
- Disconnected export: PF_M07_FILE_HTML=/absolute/path/to/mech-conical-turntable.html node scripts/audit-dot-direct-m07-a-dominant-radius-b.mjs offline

Outputs/reports/screenshots go to artifacts/dot-direct-m07-a-dominant-radius-b/{web,offline}/. These two hosts must be run and archived separately.

## Honest checks and remaining limits

- V8 parser check after stripping the Node import/shebang wrapper: PASS.
- Node syntax/runtime, build/export, browser tests, actual screenshots, workflow run: NOT_RUN by this worker. No workflow or Action was dispatched.
- Physical touch hardware, five other M07 stock rows, conical-pendulum resting/transition mode, full-model direct qualification, full L3/A–G, and formal V4 acceptance: NOT_RUN.
- The harness can return only PASS_SCOPED_ONLY_FOR_A_DOMINANT_RADIUS_B_STATIC_FORCE_AND_ONE_STEP, not whole-model completion.

Root corrected candidate provenance variable and pinned current standalone host after its O01-only camera change. No M07 product source change.
