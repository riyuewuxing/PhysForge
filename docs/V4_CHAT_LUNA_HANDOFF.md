# V4 Chat Luna Handoff

## Lane and baseline

- Repository: `riyuewuxing/PhysForge`
- Branch: `cloud/v4-chat-luna`
- Pinned product baseline: `feda85a67e6a2f5f5c92211faed57b9be4e23cee`
- Scope order: M02 dynamic equilibrium (6), M01 kinematics chase (3), M08 spring separation (6), M04 projectile coupling (4).
- This is a per-lane checkpoint. It does not close the shared nine-model V4 qualification.

## Batch status

| Model | Presets | Status | Next |
|---|---:|---|---|
| `mech-dynamic-equilibrium` (M02) | 6 | Strict visual and interaction acceptance passed on the evidence below | Complete |
| `mech-kinematics-chase` (M01) | 3 | Pending | Begin next |
| `mech-spring-separation` (M08) | 6 | Pending | After M01 |
| `mech-projectile-coupling` (M04) | 4 | Pending | After M08 |

## M02 delivered

### Source and commits

- Final candidate SHA: `649d4023b799986070d50428429a3bcde35766f4`
- Rendering changes are limited to `simulations/mech-dynamic-equilibrium/plugin.ts`: a larger uniform default framing scale retains the true force-vector ratios; radius and rod labels were moved clear of their construction lines and nearby force labels.
- The batch uses its own visual script and workflow: `scripts/requalification-chat-luna-m02-visual.mjs`, `.github/workflows/v4-chat-luna-m02.yml`.
- No shared renderer, physics engine, workflow, or qualification ledger was changed.

### Build and run evidence

- GitHub Actions run: `47320961177` — **PASS**
- Artifact: `15832553266` (`v4-chat-luna-m02-qualification`)
- Artifact SHA-256: `b404ccd4d306e6d1b59ace04af1068b700ceb224d6fee6d801cd0a8d5a992735`
- Exact build source: `649d4023b799986070d50428429a3bcde35766f4`
- Built `index.html` SHA-256: `aa4803a00f56211dd954ffca04c9cfdd9de528ba9a55d077d36fb48dc9d0ad28`
- Production `dist` SHA-256: `4d61aec4f791ef541e564e195a50361ec9f4e04464c70caa23cab3307f075342`
- Main entry gzip size: `343385` bytes.
- Affected package typecheck and one production web build passed.
- The scoped M02 browser branch check passed 22 static scenarios. Existing engine, event, and conservation evidence was retained where its source files were unchanged.

### Visual and interaction evidence

- All 6 presets were captured at 1280×720, 1920×1080, 2560×1440, and 3840×2160 CSS viewports, in chalkboard and projector themes, in workbench and presentation modes: 48 matrix rows.
- Fullscreen title, formula, readout, and controls boxes were within the viewport and did not overlap.
- All six parameter interactions updated the rendered model and numeric formula values. Zoom, pan, reset, and triangle-layer toggling were exercised for every preset; toggling did not mutate simulation state.
- Actual playback was captured for all 6 presets with 3 timed state/formula checkpoints per preset (18 checkpoints). The video starts at the measured first-presentation playback boundary to exclude the app's remembered startup screen. Final video SHA-256: `de225b5d642f74dbfb0b37521ab01f802c507397657586586681b629adaac934`, 11 seconds.
- Final report contains 48 matrix rows, 114 screenshot hashes, 6 interaction records, 18 motion samples, no page errors, and no external requests.
- I manually inspected the exact run's six 1280×720 workbench originals, six 3840×2160 projector presentation originals, all six per-preset matrix contact sheets, and sampled actual video frames. The radius annotation is separated from the dashed radius construction; rod length annotations clear the rods and compression/tension text. No clipping or label collisions were visible in the reviewed presets and modes.

### Reused physics proof and limits

- The candidate did not modify M02 engine, tests, or presets. Prior conservation and analytic evidence remains applicable by exact source-file identity; the scoped browser branch check was also run on the candidate.
- Viewports are Chromium CSS emulation. Physical display and GPU measurements: **NOT_RUN**.
- The work closes M02 visual qualification only, not shared V4 acceptance.

## Next batch: M01

Start `mech-kinematics-chase` from this branch tip. Reuse its exact event-bracket and physical proofs while checking the original and current rendered frames. Focus on the brake-safe-margin, catch-up/equal-speed, and two-car braking/lock presets; improve vehicle markers and excess framing whitespace without changing real metre coordinates. Run the full 4-size × 2-theme × 2-mode visual matrix, real playback/event intervals, parameter/formula sync, layers, and camera interactions. Update this file immediately after M01 acceptance, then proceed to M08.
