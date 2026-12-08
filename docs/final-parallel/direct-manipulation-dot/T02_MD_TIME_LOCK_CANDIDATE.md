# T02 MD post-step direct-control lock candidate

Status: **candidate audit only — runtime NOT_RUN; no pass or full-model signoff claimed.**

## Scope
One benign authored stock, `md-400-pollen`, on a 1440×900 DPR1 Chromium Web host and a true disconnected `file://` export. This isolates the missing post-initial-state interaction check. It does not close T02, does not update progress ledgers, and does not rerun the already-evidenced Carnot, camera, scalar/speed edit, or offline view work.

## Why this is a non-duplicate gap
- R111 / run `48042204011`, artifact `16158233170`, at `b7b3f2e3fc18fbe0a38f4b7bacc414204656b9b1` records the three MD stocks' native object-local edits, initial speed rail and actual preset reset, plus initial MD physics. Its scoped report does not record advancing time and checking that initial-only controls become unavailable.
- Current model source `simulations/thermo-cycles-kinetic-md/plugin.ts` returns no MD speed handle when `s.t > 0`.
- Current Web and standalone hosts gate the object-local surface on `frame.t === 0`, not playing, no scrub, and no POE mask. The browser check is therefore a useful missing runtime interaction proof, not a source-fix claim.
- R148 (compact/large file views), R360 (camera), and R384 (Carnot native/physics) are explicitly reused, not replayed.

## Intended actual checks
The script uses the authored preset selector and accessible controls. It does not mutate React state, preset data, or parameters via evaluate.
1. On each host, select `md-400-pollen`; check its true stock readback, visible `md-speed-scale` target, and visible object-local editor values.
2. Click the actual one-step control. Wait for both model state time and direct-target time to advance while paused. Check `md-speed-scale` is absent, main layer still present, object-local group hidden, and no editable numeric field remains exposed.
3. Click the previously painted handle location using an actual browser mouse event. Require exact equality of time, MD inputs, and readouts before/after; the model-owned MD state must be unchanged.
4. Click actual reset. Require t=0, stock inputs, deterministic initial particle sample, speed handle and scalar group restored.
5. Independently check gas/tracer counts, `K = 1/2 Σv²`, energy conservation within the declared tolerance, nonpenetration/wall bounds, and the accumulated wall-pressure/impulse identity.

## Exact source pins
Base: R437 `4ce172cfb16bc8069defee55ed8a013000e31955`.
Relevant files are pinned by their Git blob IDs in `scripts/audit-dot-direct-t02-md-time-lock.mjs`: T02 plugin, engine/presets, Web transport + Stage + scalar controls, and standalone host. The candidate runner also checks that its source checkout descends from R437 and that the pins are unchanged.

## Run and evidence
From the public repository checkout with the approved public Web build, matching standalone export, Playwright and installed Chromium/Chrome/Edge:
```sh
node scripts/audit-dot-direct-t02-md-time-lock.mjs \
  --offline-html=/absolute/path/to/thermo-cycles-kinetic-md.html \
  --web-origin=http://127.0.0.1:4173 \
  --out=artifacts/direct-t02-md-time-lock
```
If the Web build's exact source is supplied, set `PHYSFORGE_BUILD_SHA` to the runner checkout HEAD; the audit rejects a mismatch. The script writes one JSON report and four hash-indexed screenshots per host, intercepts external network requests, and distinguishes Web from true disconnected file origin. It starts no build and dispatches no Actions.

Runtime, screenshots, artifact ZIP, exact build-to-source identity, and any failure diagnosis are **NOT_RUN / pending parent execution**. Full T02 acceptance remains **OPEN (7/7 scoped rows are not equivalent to full model signoff)**.