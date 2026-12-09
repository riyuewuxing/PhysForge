# M10 binary-lagrange-roche static direct audit candidate (R512)

Status: **candidate harness only; NOT_RUN; no acceptance result**.

## Exact baseline and open scope

- Public repo: `riyuewuxing/PhysForge`
- Candidate branch: `cloud/v4-direct-dot-m10-binary-static-r512`
- Candidate base: canonical R512 `d64d4d172bdf3b977a8013cd78ed5d653257fa71` (M06 file/camera owner and bounded-contact proof)
- Harness commit: `cfc95732fed04959b15a1c88092031d276cbbdc4`
- Harness path: `scripts/audit-dot-direct-m10-binary-static-r512.mjs`
- Harness blob: `9c7dc5012b2fdd55e5c09541f491c294abbb19c2`
- Current R512 model ledger blob: `dea72a0740835c40083d02d4bd2098c3e0f1ab0e`; M10 remains `astro-orbital-mechanics 4 2 2 0 OPEN`.
- Current R512 preset ledger blob: `5d85c6babeccda5aa6adabdacbd246dcd1429969`; `binary-lagrange-roche` remains Web `NOT_RUN`, file `NOT_RUN`. Existing Kepler and safe solar-escape paired runs are reused, not repeated.
- No product, shared UI, test workflow, official ledger, or Actions file was edited. No Actions/workflow was dispatched.

The audit is narrowly restricted to the authored abstract normalized binary stock, its actual object-local `q` and `r1Ratio` fields, and its static painted L1–L5 points / Roche-layer drawing at the authored (t=0). It does not start or advance time. It does not test Hohmann/GEO or any transfer, navigation, guidance, spacecraft, route, actual trajectory, S03, hardware, or whole-model acceptance.

## Candidate checks to be run by the parent on the public runner

The script guards the exact model/host/UI source blobs, requires this row to remain unpaired and M10 still OPEN, then:

1. Opens exactly `binary-lagrange-roche` on Web and builds/opens a true disconnected `file://` SingleFile export.
2. Checks the actual object-local numeric inputs (not an injected store): q has native min/max/step `0.01/0.4/0.01`; r1Ratio has `0.5/2/0.1`. Keeps the authored `solar-au` regime.
3. Observes real CanvasRenderingContext2D arcs/text on the two actual rendered canvases, extracting the five equal-radius L-marker centers and actual primary centers from the source draw order. The screen geometry is normalized by the measured primary separation, so auto-fit/canvas scale does not masquerade as a physics change.
4. Compares those five observed points for the stock (q=0.03) and the native edit (q=0.12) to an independently coded point-mass force-balance oracle. For L1–L3 it bisects
   [
   f(x)=x-(1-q)\frac{x+q}{|x+q|^3}-q\frac{x-(1-q)}{|x-(1-q)|^3}=0,
   ]
   with primary centers (-q) and (1-q); L4/L5 use the exact ((0.5-q,\pm\sqrt3/2)) geometry. The selected collinear roots are at least 0.02 normalized units from either primary, outside the model’s 0.001 softened core.
5. Applies the real local r1Ratio value 1.2 and checks that normalized L-point geometry remains invariant. On Web only, the actual rendered readback must independently satisfy `rSI/rNorm = r1Ratio × AU`; the offline app has no M10 rendered-state dataset, so the script does not claim an offline dimensional-output measurement.
6. Records screenshots and hashes plus page/console/network errors. All actions remain static; the model’s authored single L4-near test point may remain visible at (t=0), but no path is generated or advanced.

A mismatch, stale source, missing native control, missing exact ledger row, or already-paired result must fail/hold rather than silently broaden or duplicate this scope.

## Preparation checks and actual execution

- Source pins were read at the R512 baseline and are embedded in the script.
- The current ledger rows were read back from GitHub and independently confirmed OPEN/NOT_RUN before creating the candidate.
- The independent root formula was numerically evaluated for q=0.03 and q=0.12; this checks the brackets/signs only, not the product or rendered output.
- A V8 syntax parse passed after removing ESM import declarations and substituting `import.meta.url`. This is not a Node build or `node --check`.
- **NOT_RUN:** Node project build/typecheck, exporter build, browser Web interaction, file-origin interaction, screenshot generation, canvas oracle execution, cloud runner, and any acceptance update. No browser artifacts or test run IDs exist yet.

This note is not a receipt for a PASS and must not be counted in the formal/whole-M10 acceptance ledger until the parent actually runs and verifies the public browser artifacts.
