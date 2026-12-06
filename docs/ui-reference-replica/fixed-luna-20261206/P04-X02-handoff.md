# P04-X02 handoff · RUNNING / first browser gate red

Task: PF-V4-LUNA-P04-X02  
Branch: `assist/v4-fixed-20261206-p04-x02`  
Initial product SHA: `f574529fea40412e6db38011fe3e34f4b87fe600`  
Last observed: 2026-12-06T04:07:27Z UTC.

## Scope and baseline
Only `simulations/exp-electrical-error-lab/{geometry.ts,plugin.ts,direct tests}` plus unique P04-X02 workflow/audit/state/report paths. No shared SDK/host, engine, preset, other-model code, main, merge, release, deployment, private runner, user device or local MCP work.

The actual red item is mobile caliper/micrometer instrument and scale readability. Baseline run 47540958581/artifact 15940664440 proves both pointer drags and distinct restore semantics only for the old product SHA; it is not evidence for this fix.

## Exact-source public validation
Run 47606396255 used standard public `ubuntu-latest` on source f574529:
- per-file test discovery passed: engine.test.ts 19; parallel-luna-reference.test.ts 2; P04 direct presentation test 4; 25 assertions total.
- `@physforge/web` typecheck, exact web build, and fresh X02 standalone build passed.
- Real Chromium gate captured the 390×844/DPR2 canvas but detected an actual text-box overlap. Preserve this red result; no phone visual acceptance is claimed yet.
- Uploaded failure artifact 15969775383 (outer GitHub digest `sha256:769037c5c0a590fa93aadfe224051f7973f6d82d78fd291ee62a9a4714747335`, nonexpired at check).

## Remaining
Move the mobile local-magnification text farther apart without shrinking or hiding it, rerun the same exact public workflow, inspect emitted pairwise box diagnostics/screenshots, then complete pointer drag/calibration-vs-stock restore, four stock presets and readout/wiring oracles, layer/camera, SVG/PDF, and actual file:// offline checks. Do not sign strict or close the package until all applicable items have evidence.
