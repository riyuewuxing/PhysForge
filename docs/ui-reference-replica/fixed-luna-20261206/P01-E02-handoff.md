# P01-E02 — Capacitor compact crop and phone plate polarity

**Status:** `STOPPED` · `all_assigned_tasks_done: true` · `PASS_SCOPED`  
**Strict project acceptance:** not signed; this fixed local task is not a whole-app or 258-preset strict signoff.

- Repository: [riyuewuxing/PhysForge](https://github.com/riyuewuxing/PhysForge)
- Branch: [assist/v4-fixed-20261206-p01-e02](https://github.com/riyuewuxing/PhysForge/tree/assist/v4-fixed-20261206-p01-e02)
- Product base: `453365a4279b215a0aac2802737f8b9ba1d49522`
- Product patch: `4b132b7675913ac6bfb3e74bf3aaaea149bd0127`
- Exact tested source/audit: `219d0c9f3148e56ae2e2dfd29dcfe5e0c090f359`
- Task brief: `DOT_FIXED_LUNA_BATCH_01_20261206.md` at `f12bec3e3d9c2e734b5aa605e33096075c3e74f3`

## Delivered correction

Only the assigned model files changed: `simulations/em-capacitor-millikan/layout.ts`, `plugin.ts`, and `closed-voltage-presentation.test.ts`.

The compact landscape layout now reflows the two top annotations on short canvas heights (≤760×260 CSS px), retaining the normal font sizes and original physics values, units, plate spacing and readings. The portrait-only renderer changes the sign glyph offset relative to each actual plate. It does not swap charge polarity or change the field.

## Verified on public standard runner

[Final GitHub Actions run 47608702603](https://github.com/riyuewuxing/PhysForge/actions/runs/47608702603) completed successfully on public `ubuntu-latest`, using Chromium `158.0.8127.88`. The run checked out the exact tested SHA with checkout credentials disabled.

- Owned-model TypeScript check: PASS.
- Four direct capacitor test files: **19/19 tests passed**.
- `pnpm --filter @physforge/web build`: PASS.
- Browser/offline suite: `PASS_SCOPED`.

### Actual compact offline export

The generated `capacitor-reference-double-gap.html` was opened via `file://` at 1024×571 with the actual canvas 684×220 CSS/backing pixels. `navigator.onLine` was false and the browser recorded zero external HTTP requests.

The actual painted ink box for `正对 400 cm² · εr=1` is **x=231.44–344.28, y=61.58–74.58 CSS px**, inside the 684×220 canvas. All 14 layout boxes (plates, text, probe, meter and ground) fit the safe rectangle x=26–658, y=28–192. The old reported ink box was y=−13.9825…0.0175.

A real single-step reached t=1/60 s; reset exactly restored the initial state. Plate and electrometer layers each hid and restored their expected content without changing time or electrical state. The 1024×571 and 1280×720 projector screens and a 15-primitive SVG export were also captured and checked.

### Actual portrait polarity and adjacent branches

At 390×844 DPR2 projector, `closed-switch-const-u` rendered six plus signs above six minus signs: max plus y=324.0352, min minus y=431.9648 CSS px. The real step/reset preserved U₀=200 V, U=200 V, Eᵧ=−12,500 V/m, and exact initial state.

Two neighboring phone branches also passed:
- `millikan-oil-drop-balance`: six + and six − glyphs in the correct screen order; one step kept the educational equilibrium drop at 10 mm and 0 mm/s; reset was exact.
- `top-plate-grounded-potential`: the oil-drop-disabled static branch retained the correct field/sign order and exact reset.

## Evidence and checksums

- [Final public Actions artifact ZIP](https://github.com/riyuewuxing/PhysForge/actions/runs/47608702603/artifacts/15970925066), artifact **15970925066**, 3,508,180 bytes, SHA-256: `c8d92de45fe4a678f60d78ddeb5ca3f591d71f9ff7dbd664566dd0bca54993f2` (available through 2026-12-20 04:33:52 UTC).
- Machine status, exact physical measurements, browser/viewport results, superseded audit attempts, all raw evidence paths and per-member hashes: [P01-E02-state.json](P01-E02-state.json).
- The ZIP contains the raw offline start/step/reset/layer screenshots, 390×844 phone screenshots, 1024×571 and 1280×720 desktop screenshots, standalone HTML, SVG, `report.json`, and `SHA256SUMS`. No bulk images were added to GitHub source.

## Boundaries and handoff

The current result is scoped to this educational simulation and the tests above. It is **not** independent scientific review, a global strict signoff, or whole-app acceptance. The 65 generated-Story shared camera/formula-card holds remain Sol's responsibility and were not touched. No shared Stage/App code, engines, presets, other models, private resources, user devices, merge, deployment or publication were used.

This fixed package is complete and **STOPPED**; wait for the parent/user’s next assignment.
