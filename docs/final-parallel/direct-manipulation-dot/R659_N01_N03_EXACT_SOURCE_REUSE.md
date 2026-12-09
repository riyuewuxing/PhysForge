# R659 — N01/N03 direct-scalar source-freshness impact

**Result: no newly affected owner/readout path found.** Existing R609/R618 two-host compact evidence remains functionally applicable to the one shared-component change through exact R643. No browser/build/physics replay was launched; no new acceptance claim is made.

## Scope kept narrow

- N01: only the four already-approved visible-light classroom photoelectric stocks in R609: `photoelectric-sodium-violet`, `photoelectric-red-below-cutoff`, `photoelectric-shutter-closed`, `photoelectric-same-frequency-bright`.
- N03: only the synthetic `half-life-mc-ensemble` initial static sample in R618. No edit, time advance, play, or other mode.
- This pass did not inspect or exercise any unrelated/excluded simulation.

## Exact source delta

The baseline is R643 `954c3468e8085d85de1e621ac8cc70979388dff9`. Comparing it with N01's actual R609 evidence source `281f2b58100d3449af73decc73f20f55cd5c5046` shows only one relevant source file changed:

- `apps/web/src/components/DirectScalarControls.tsx`
- Old blob `b40263d01934b2bb817f322bb8284c83c569ff0f`; R643 blob `5096e3086fedef91c110a9499805f7a58e0fc63c`.
- The only behavioral delta is support for optional `ownerLane.editorWidth`; absent that option, width remains `Math.min(218, right - 10)`. Owner discovery, button position, candidate placement, layer gate, and editor visibility logic are unchanged.
- `SimulationStage.tsx`, `SingleFileApp.tsx`, the N01/N03 plugins, and their scoped audit sources are unchanged between R609/R618 and R643. Both hosts import/use the same scalar component.
- The three allowed N01 photo groups and the sole N03 synthetic half-life group do not set `ownerLane`. Therefore the new optional width input is not reached for either approved scope. No Web-only or disconnected-host hit/visibility result should differ.

The R618 N03 harness still pins the former component blob. This is a source-hash mismatch, but not evidence of a changed N03 path: its exact group lacks `ownerLane`, and the old default remains unchanged. Do not count this source comparison as a fresh browser test.

## Existing verified evidence reused

- **N01 compact Web + disconnected file:** R609 source/run `281f2b58100d3449af73decc73f20f55cd5c5046`, [public Actions run 48208554506](https://github.com/riyuewuxing/PhysForge/actions/runs/48208554506), job 147978592538 succeeded. The run's four-stock owner-placement step succeeded. Artifact 16238348267, `dot-direct-n01-compact-owner`, digest `sha256:001d2ee1c7fc890e40cd8a4d8a36d092fba8ba684ee6ceea5a69e35d4278caa0`.
- **N03 compact Web + disconnected file:** R618 source/run `a142ff7d0d1b6e7d21fa2f451ddad11065bd2566`, [public Actions run 48210617440](https://github.com/riyuewuxing/PhysForge/actions/runs/48210617440), job 147985580329 succeeded. The run's actual compact canvas text/readout step succeeded without physics replay. Artifact 16241360047, `dot-direct-safe-atomic-compact-r618`, digest `sha256:24a9fc2a14f921c8746e5100ad38df370979a15c59ce1b5fa0890c7a11c80b3c`; only its N03 scope is referenced here.

Artifact payloads/screenshots were not downloaded or independently re-inspected during this source-only pass; provenance above comes from the workflow artifact/job metadata and the existing scoped receipts/scripts.

## Reproducible source-only candidate

- `scripts/audit-dot-direct-n01-n03-scalar-freshness-r643.mjs` statically compares exact R609/R618/R643 source, fails if the shared diff broadens, checks the approved groups do not gain `ownerLane`, freezes the four N01 fixture names, and verifies host/plugin/audit source is unchanged.
- Candidate commit (script): `160af8a77c53ae2c50bf3baa72ac0e1768dffe90`; isolated branch `cloud/v4-direct-dot-n01-n03-freshness-r643`, based on R643.
- The candidate is **NOT RUN** (including syntax); no runner, browser, build, or workflow was launched.

## Decision

No fresh browser hit/readout audit is warranted for N01/N03 under this exact diff. Re-open a targeted Web plus disconnected audit only if an approved N01 photo group or the approved N03 half-life group starts supplying `ownerLane.editorWidth`, or if either host's adapter/component behavior changes. Otherwise reuse R609/R618 compact evidence without replaying physics or submitting values.

## Current owner context (R653 and later)

One subsequent optional context now passes through the generic editor without changing its default position, event handling or dimensions. Both actual dispatch sites require an atomic Bohr plugin, that exact Bohr mode and actual `file:` origin; these N01 visible-light and N03 synthetic half-life groups receive no new option. Compared exact changed symbols from R643 to R653, verified B3/W01 legacy default browser gates in R651 and C03 legacy context in R654; these other-model runs are compatibility checks, not new N01/N03 runtime evidence. Approved scopes remain unchanged. The isolated report's source-only script was not run; this reviewed source proof does not claim a fresh browser check.
