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
| `mech-kinematics-chase` (M01) | 3 | Strict visual and interaction acceptance passed on the evidence below | Complete |
| `mech-spring-separation` (M08) | 6 | Correction committed; scoped CI passes; manual visual review pending artifact retrieval | Resume visual review |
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

## M01 delivered

### Source and changes

- Final candidate SHA: `57494ed9e946abcc0aecdda68ca9b6ea542d8103`
- `simulations/mech-kinematics-chase/plugin.ts` now frames the same ten-second teaching horizon with a 1.04 extent multiplier and tighter decorative margins. The cars remain centered on their true metre coordinates; their schematic body/cabin/wheel glyphs scale within 24–44 px, and the position/velocity captions use readable monospace labels.
- Added an H14 regression for the ten-second extent and world/screen metre round-trip. Existing exact event and mechanics proofs were reused because `engine.ts` and `presets.ts` are unchanged.
- M01 has isolated checks in `.github/workflows/v4-chat-luna-m01-tests.yml` and `.github/workflows/v4-chat-luna-m01-visual.yml`, with its own browser capture script. No shared renderer, physics engine, or qualification ledger changed.

### Build and run evidence

- GitHub Actions run: [`47326129575`](https://github.com/riyuewuxing/PhysForge/actions/runs/47326129575) — **PASS**
- Artifact ID: `15836198579` (`v4-chat-luna-m01-qualification`)
- Artifact ZIP SHA-256: `4b8710c57831f1fad57b4c363bd1f43f0640b7d6673b0c574770f256961ffcfc`
- Exact source SHA and build provenance: `57494ed9e946abcc0aecdda68ca9b6ea542d8103`
- Built `index.html` SHA-256: `f8a92b3ea8f64c5b73bd155fe8bd859a4514edf13a5d9f7cff47433fc73deb98`
- Production `dist` SHA-256: `aad36fb3ed6a4992884a2325a5c2fe8de8ced55bd15530aa7506f5de3d84cb5a`
- Main entry gzip size: `343376` bytes.
- Affected simulation package typecheck, the focused H14 camera/coordinate suite, and one production web build passed.

### Visual and interaction evidence

- All 3 presets were captured at 1280×720, 1920×1080, 2560×1440, and 3840×2160, in chalkboard and projector themes, in workbench and presentation modes: 24 size/theme/preset combinations and 48 matrix screenshots.
- The exact rendered fullscreen title, formula card, and controls stayed within the viewport without overlap. This model has no separate fullscreen-readouts box; its readouts are inside the formula card.
- Each preset exercised its initial-gap slider and numeric formula update, zoom, pan, reset, and car-layer toggle. A separate dual-braking check toggled Auto-FBD at (t\ge1\,\mathrm{s}), when both net forces are nonzero; the canvas changed to show leftward force arrows while simulation state remained identical.
- The browser captured before/after frames bracketing all 9 analytic events: reaction, equal-speed, stop, and crossing events. Every measured pair straddled its target event time. Captured actual playback for all 3 presets; video SHA-256 `b34ecd08702a13c81d9e8e064237d5577d765e888423389c6fc406e9ae9096a3`, 18.88 seconds.
- Final report has 24 matrix rows, 68 screenshot hashes (48 matrix, 18 event, 2 force-overlay), 4 interaction records, 9 event brackets, zero page/console errors, and zero external requests.
- I inspected all three 16-state matrix contact sheets, all three event contact sheets, full-resolution 4K presentation captures, the force-overlay on/off captures, and sampled actual video frames. Car positions match the displayed coordinates; the arrow direction follows signed braking acceleration, and the force captions do not collide with the position/velocity captions.
- The first visual attempt stopped because its generic assertion expected a separate fullscreen-readouts element that M01 does not render. The assertion was narrowed to M01’s actual title/formula/controls boxes, then the complete candidate run passed.

### Reused evidence and limits

- No mechanics or event code changed. Prior event-bracket and physical checks remain applicable by exact engine/preset source identity. The H14 view regression was added and passed on the candidate.
- Chromium CSS viewport emulation was used. Physical displays and GPU measurements: **NOT_RUN**.
- This closes M01 visual qualification only, not shared V4 acceptance.

## M08 correction candidate — manual review pending

- Candidate source SHA: `15629b0d4e648c4e97298ba8f353b25844b4b496`.
- Scoped GitHub Actions run [47357439762](https://github.com/riyuewuxing/PhysForge/actions/runs/47357439762) passed affected simulation, sim-sdk, and web typechecks; the new force-origin/label-anchor regression; one production build with provenance/gzip guard; and six-preset browser matrix, interaction checks, event captures, and actual playback recording.
- The pre-fix full-resolution captures exposed force labels overlaid on the blocks. The correction gives gravity, support, spring, and mutual-contact arrows their physical application points and relocates only labels outside the block silhouettes. Force magnitudes and engine/preset/physics sources are unchanged. Existing H27 analytic event and conservation evidence is reused.
- Corrected artifact: `15852603385` (`v4-chat-luna-m08-qualification`, SHA-256 `b956bb27d8a1c6635805875fe9176660c852ba26a073af83efb8b17c68562006`). The GitHub artifact transfer endpoint returned a gateway/transport error during manual retrieval, so corrected screenshots and video have **NOT_RUN** manual visual review. M08 is not strictly accepted until these files are inspected.
- Physical display/GPU checks remain **NOT_RUN**.

## Next work: M04 evidence staging

Prepare the four `mech-projectile-coupling` presets on this isolated Luna branch while M08 corrected artifact retrieval is retried later. Reuse exact H21 physical evidence because engine, presets, plugin, and tests remain unchanged. Capture the four-size × two-theme × two-display matrix, real motion and event brackets, parameter/formula synchronization, camera and layer controls, and Auto-FBD. M04 remains pending until its own manual visual review and evidence record are complete.
