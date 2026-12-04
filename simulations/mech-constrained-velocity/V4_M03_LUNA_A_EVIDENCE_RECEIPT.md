# M03 Luna-A scoped evidence closure draft

**State: DRAFT / noncanonical / NOT STRICT-SIGNED.** This receipt is not the canonical qualification ledger and does not change the global accepted count. It is a model-scoped evidence map for root review.

## Scope and provenance

- Isolated branch: `cloud/v4-dot-luna-a`, created from `adb1ad57f5a423e85fc38feef480fe4bb23b4250`.
- At the exact Sol candidate `469fa4f582645681fb6b7d9efd1b95d36a3ba206` and at the assigned base, all five M03 model-local blobs are identical: PHYSICS_SPEC `e6e008f2`, engine `20e8eef8`, tests `f0435e56`, plugin `cf0e26ee`, presets `fbedec9f`. They are also unchanged from visual candidate `b1066fd47d52a9bbc2356aff076e863ccd801ee3`.
- No production code or canonical ledger changes have been made in this draft.
- Scope is four applicable M03 presets; model ID remains `mech-constrained-velocity`.

## A–G evidence map

| Gate | Existing evidence and exact scope | Draft state |
|---|---|---|
| A. Preset execution | Run [47327300470](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470), built from `b1066fd4`: four real browser preset jobs; M03 engine tests were discovered and passed (14 M03 assertions within the 31-test combined M03/M07 run); 324 model physics samples across the four presets. | EVIDENCED; reuse relies on unchanged M03 blobs. |
| B. Layout/viewports | The same run produced 16 mid-motion captures per preset: 1280×720, 1920×1080, 2560×1440, 3840×2160 × chalkboard/projector × workbench/fullscreen. Reported 64 total matrix cases with zero automated label, host-overlay, arrow, or structural-line collisions. | AUTOMATED MATRIX EVIDENCE; not a visual PASS. |
| C. Events/oracles | The M03 browser script independently checks each mode's analytic position/velocity, constraint projection, geometry residual, terminal boundary, and post-terminal lock. Engine tests additionally cover finite differences and analytic acceleration, asymmetric two-rope projections, and boundary bisection. | EVIDENCED; do not substitute engine checks for visual review. |
| D. Continuous motion | [Run 47329679183](https://github.com/riyuewuxing/PhysForge/actions/runs/47329679183) captured genuine fullscreen native frames and timestamp-derived WebM for all four M03 presets (part of a 16-preset M03/M06/M07 run). It is supplemental motion evidence, not a replacement for the event oracle or original frames. | EVIDENCED; native ZIPs listed below. |
| E. Human visual review | The visual run report explicitly ended `CAPTURED_PHYSICS_TRANSITION_MATRIX_READY_FOR_EYE_REVIEW`. Sol's prior handoff records review of only the four 1280×720 projector fullscreen finals, not all 64 original matrix PNGs. | **OPEN.** Root should inspect original-resolution 4K/fullscreen and representative 1280/workbench frames from each model ZIP. Do not sign strict before this. |
| F. Interaction | [Run 47334412219](https://github.com/riyuewuxing/PhysForge/actions/runs/47334412219): M03 controls artifact includes two actual 1/60-s steps with uPlot sample counts/time 2/3, measured 0.5×/1× playback-rate comparison, pause/reset, actual reference-frame badge, and compact DPR2 workbench/fullscreen. [Run 47335991742](https://github.com/riyuewuxing/PhysForge/actions/runs/47335991742): follow-entry camera continuity and tracked-point residual. [Run 47337797534](https://github.com/riyuewuxing/PhysForge/actions/runs/47337797534): paused step/chart-flush closure after the reported throttle defect. | TARGETED INTERACTIONS EVIDENCED. Generic ruler/protractor interaction and print/DiagramIR path are not in these M03 reports; remain OPEN until either tested or explicitly marked inapplicable. |
| G. Physics integrity | Model PHYSICS_SPEC requires analytic absolute-time kinematics, independent geometry and projection residuals <1e-10, boat acceleration error <1e-5, bisection event with legal-side terminal state, and no invented tension/net force. Current model-local source/tests are unchanged from the evidence commits. | EVIDENCED in code and candidate runs; no new engine modification proposed. |

### Exact artifact index

- Visual/layout run 47327300470:
  - Boat: [15837577268](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470/artifacts/15837577268)
  - Ladder: [15837876880](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470/artifacts/15837876880)
  - Wedge/rod: [15836889592](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470/artifacts/15836889592)
  - Dual rope: [15837832076](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470/artifacts/15837832076)
- Native motion run 47329679183: boat 15839800580; ladder 15839326828; wedge/rod 15838442161; dual rope 15838202525.
- User-controls run 47334412219 M03 artifact 15841166815.
- Follow-camera/tools-projection run 47335991742 M03 artifact 15841952134.
- Paused chart-flush run 47337797534 M03 artifact 15842089391.
- These are historical cloud artifacts (14-day retention from creation; still available at review time). Their source candidate predates the branch, but M03 local blobs are byte-identical. Later shared diffs through Sol 469fa add paths for other models and model-scoped Story/renderer handling; M03 remains in the same follow/projection/step-flush eligibility paths. No M03 production dependency difference was found.

## Applicability and explicit gaps

- **Authored stock Story:** N/A at model level. The M03 plugin and four-entry preset registry declare no `storyDecks`/Story content; there is no M03-specific Story camera/beat to accept. This is not a claim that the global presentation shell is hardware-qualified.
- **3D renderer/morph:** N/A to this 2D analytical plugin; it implements `renderCanvas`, not a model-specific 3D scene.
- **Screen/tool/render paths:** The plugin does implement `exportDiagramIR`; prior M03 browser reports do not render/inspect that export. The host also exposes the generic ruler and protractor tools, but the M03 interaction reports above do not drag/use them. These are concrete remaining model-specific F candidates, not silently skipped items.
- **Global hardware / native user iPad, projector, GPU, full L3:** NOT_RUN here; this receipt cannot sign those global gates.

## Per-preset image-review gates

Review original PNGs, not only montage pixels. For each preset, check all four matrix dimensions where a row is shown, and at minimum inspect 4K fullscreen and workbench in both themes plus one 1280×720 projector workbench/fullscreen pair. Confirm text is legible on the actual rendered Canvas, controls/host overlays do not cover physical content, geometry remains in bounds, arrows attach to the correct moving point, and equal/normal/tangential components remain semantically distinct. Record a visual finding per preset, not one aggregate “looks good.”

| Preset | Physics/terminal scene that the figure must communicate | Specific visual gate |
|---|---|---|
| `boat-dock-winch` | Fixed pulley, taut rope, boat on horizontal waterline; boat speed differs from constant rope speed and grows toward the 80° teaching boundary; finite pre-boundary speed/acceleration. | Distinguish fixed pulley (not a moving rope endpoint), boat vs rope speed, true rope direction, acceleration/readout and optional payload weight; no invented net force. Check initial angle handle only at t=0 and mass/weight controls remain conditional. |
| `ladder-sliding-wall` | One rigid, fixed-length rod; upper endpoint descends and lower endpoint moves horizontally; both endpoint velocity projections along the rod agree; stop at upper endpoint reaching floor. | Keep wall/floor/rod connected with no break; both endpoint arrows originate at the endpoints; do not show a rope or unsupported force labels. Inspect near-floor terminal geometry. |
| `wedge-vertical-rod` | Translating incline carries a vertical rod contact point; equality is in the incline-normal projection, not along the position connector; terminate at the left-edge contact boundary. | Keep ramp, contact point, vertical rod and `vₙ/vₜ` labels visually distinct; avoid implying the rod's velocity is along the normal or that the contact point is an additional moving body. |
| `dual-rope-asymmetric` | Two fixed pulleys and two taut ropes with different prescribed take-up speeds; solve two projections; terminate before collinearity with 0.02D margin. | Unambiguously associate each rope/arrow/projection with its pulley and (u_1,u_2); preserve the two group headings and separation from arrows/ropes; show object below pulley baseline; no inferred tension. |

## Next narrow step

1. Root visually inspects the four visual ZIPs above, prioritizing the boat preset first (richest labels: acceleration and optional gravity) and then the other three.
2. If any image defect appears, reproduce it and change only the owned M03 paths. If none appears, decide whether a model-local, exact-source mini-audit is warranted for actual ruler/protractor and `exportDiagramIR`; do not rerun the already-valid full terminal cycles or the already-fixed M03 pause/chart controls.
3. Only after E and applicable F gaps are resolved may this draft be promoted by the root into the canonical ledger; no promotion or strict-signoff is implied here.
