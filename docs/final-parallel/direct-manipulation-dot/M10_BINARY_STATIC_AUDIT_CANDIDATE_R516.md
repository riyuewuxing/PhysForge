# M10 binary-lagrange-roche static direct audit candidate (R516)

Status: **candidate harness only; NOT_RUN; no acceptance result**.

## Exact baseline and open scope

- Public repo: `riyuewuxing/PhysForge`
- Candidate branch: `cloud/v4-direct-dot-m10-binary-static-r516`
- Candidate base: canonical R516 `6d87808f01745bd931c906cb6ebe39badfb5df7a` (“Add physical spring stiffness affordance and verify safe M07 static friction”)
- Harness commit: `676cc5c87163cc3c58b4a2528d2437d144c31285`
- Harness path: `scripts/audit-dot-direct-m10-binary-static-r516.mjs`
- Current R516 model ledger blob: `6c0b4c1bc4422c031720ad85092217bf5fc39bb9`; M10 remains `astro-orbital-mechanics 4 2 2 0 OPEN`.
- Current R516 preset ledger blob: `3cb174d19e99dd2fa1de4b6317567ef7da342609`; `binary-lagrange-roche` remains Web `NOT_RUN`, file `NOT_RUN`. Existing Kepler and safe solar-escape paired runs are reused, not repeated.
- R516 source pins include the latest M06-related host changes: Stage `a4458f5507ebefcc59c9431e13f552b9f2972bbb`; SingleFile `a8d6c2cbb24f8426cd4c04c4c7a4058a746b5cd2`. The M10 model sources and other audit dependencies are pinned in the script.
- No product, shared UI, test workflow, official ledger, or Actions file was edited. No Actions/workflow was dispatched.

This is restricted to the authored abstract normalized binary stock, its actual object-local `q` and `r1Ratio` fields, and its static painted L1–L5 points/Roche-layer drawing at the authored (t=0). It does not start or advance time. It does not test Hohmann/GEO or any transfer, navigation, guidance, spacecraft, route, actual trajectory, S03, hardware, or whole-model acceptance.

## Candidate checks to be run by the parent on the public runner

The harness guards exact R516 source blobs, requires this preset to remain Web/file unpaired and the M10 model to remain OPEN, then:

1. Opens exactly `binary-lagrange-roche` on Web and builds/opens a true disconnected `file://` SingleFile export.
2. Checks the actual object-local numeric inputs (not an injected store): q has native min/max/step `0.01/0.4/0.01`; r1Ratio has `0.5/2/0.1`. Keeps the authored `solar-au` regime.
3. Observes real CanvasRenderingContext2D arcs/text on the two rendered canvases, extracting the five equal-radius L-marker centers and actual primary centers from the source draw order. It normalizes screen coordinates by the measured primary separation, so canvas auto-fit cannot masquerade as a physics change.
4. Compares observed points for stock (q=0.03) and native edit (q=0.12) to an independently coded point-mass force-balance oracle. L1–L3 use independent bisection of
   [
   f(x)=x-(1-q)\frac{x+q}{|x+q|^3}-q\frac{x-(1-q)}{|x-(1-q)|^3}=0,
   ]
   with normalized primary centers (-q) and (1-q); L4/L5 use exact ((0.5-q,\pm\sqrt3/2)). The selected collinear roots stay at least 0.02 normalized units from either primary, outside the model's 0.001 softened core.
5. Applies the real local r1Ratio value 1.2 and checks normalized L-point geometry remains invariant. On Web only, the actual rendered readback must independently satisfy `rSI/rNorm = r1Ratio × AU`; offline has no M10 rendered-state dataset, so the candidate makes no offline dimensional-output claim.
6. Records screenshots/hashes and page/console/network errors. It never clicks Play or Step; the preset's authored single L4-near point can remain visible at (t=0), but no trajectory is generated or advanced.

A stale source pin, changed ledger row, missing native control, or failed geometry must yield HOLD. This scope does not sign the complete four-preset M10 model.

## Preparation checks and actual execution

- Current canonical was re-read at R516 immediately before creating this version of the candidate; its exact model/preset rows were OPEN/NOT_RUN.
- The independent root formula was numerically evaluated at q=0.03 and q=0.12 to confirm brackets/signs only; this does not test the product or rendered output.
- A V8 syntax parse passed after removing ESM import declarations and substituting `import.meta.url`. This is not a Node build or `node --check`.
- **NOT_RUN:** Node project build/typecheck, exporter build, Web interaction, file-origin interaction, screenshot generation, canvas oracle execution, cloud runner, and any acceptance update. No browser artifacts or run IDs exist yet.

An earlier R512 candidate branch was superseded when canonical advanced and the two canvas hosts changed. **Run only the R516 branch** for this candidate. This note is not a PASS receipt; do not count it in formal/whole-M10 acceptance before actual public browser artifacts are verified.
