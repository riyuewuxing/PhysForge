# C02 Coriolis signed-vector paint witness (R471 base)

## Scope and state

- Repository: `riyuewuxing/PhysForge`.
- Canonical construction branch observed before this candidate: `cloud/v4-direct-manipulation-dot` at `246096deb5e1aaec71b9d4f9364ed4fcc54d33ad` (R471).
- Isolated audit branch: `cloud/v4-direct-dot-c02-signed-vectors-r471`.
- New audit: `scripts/audit-dot-direct-c02-signed-vectors.mjs`.
- Scope: one browser-rendered signed-vector witness for the benign ideal classroom `coriolis-rotating-disk` stock. No product/plugin/shared UI, physics engine, preset, workflow, canonical ledger, or Actions changes.
- Status at authorship: source/contract review and Node syntax check PASS; browser/build/Actions/artifact execution NOT_RUN. This receipt does not claim the gate passed.

## Why this is the smallest non-duplicative gap

R455 public run `48181042267` already pairs the authored rotating-disk stock on Web and disconnected file hosts for native puck-speed change, invalid edit rejection, radii, and acceleration magnitudes. The earlier R449 receipt explicitly says the telemetry contains only Coriolis and centrifugal magnitudes; signed direction is separate and unverified. This candidate does not repeat those parameter/radius/magnitude assertions or alter either parameter.

The exact pinned C02 plugin already supplies a real `getForceVectors` path for this preset: `coriolis-specific` uses `(q.axC,q.ayC)` and `centrifugal-specific` uses `(q.axF,q.ayF)`, each rooted at the current rotating-frame puck location. Their units are `N/kg` (equivalently `m/s²`), not N. The real Web `btn-auto-fbd` toggles `renderAutoFbdToCanvas`, which paints each vector shaft and filled arrowhead to `simulation-canvas`; screen coordinates use `dx = a_x × 78/max|a|` and `dy = -a_y × 78/max|a|`. This is the genuine visible signed-direction witness.

On the authored stock at t=0, the centrifugal vector is zero, so the audit advances only the unchanged authored simulation to a short paused t window where all four signed components are safely nonzero. It does not read or compare R455 radii/magnitude telemetry.

## Audit method

The script launches only the public local Web build, selects the existing authored preset if needed, confirms exact stock parameters Ω=1.2 rad/s and v₀=0.9 m/s, turns on the actual visible Auto-FBD control, and pauses after t≥0.35 s. It observes the existing Canvas 2D API calls without replacing draw output, matching the two real painted colored arrow shafts to their filled arrowhead triangles and the C02 dataset written for the same rendered frame. It then samples actual canvas pixels at each arrowhead and compares the painted displacement with an independently recomputed classroom equation using the rendered state components:

- `a_Cx = 2 Ω v_y`, `a_Cy = -2 Ω v_x`.
- `a_Fx = Ω² x`, `a_Fy = Ω² y`.
- Canvas displacement expected: `(a_x, -a_y) × 78/max(|a_C|, |a_F|)`.

The script also pins the exact C02 plugin/engine/preset, Web control, Web Stage, Auto-FBD renderer, state store, and audit helper sources at the R471 product base. Any drift stops the audit instead of silently inheriting a changed source contract.

## Host boundary

This is intentionally a Web-only visible-arrow gate. At the pinned R471 product, `apps/singlefile-exporter/src/SingleFileApp.tsx` contains no `getForceVectors`, `AutoFbd`, or `autoFbdEnabled` path. Thus the standalone/file host does not expose this painted Auto-FBD witness; the existing R455 file pairing remains valid only for its own scoped speed/radius/magnitude evidence. Do not infer offline signed-arrow proof or whole-C02 closure from this candidate.

## Exact product source pins

- `simulations/comp-chaos-normal-coriolis/plugin.ts`: `8dd206548708dfb9e88248bdc3396e4d8d97a3ff`.
- `simulations/comp-chaos-normal-coriolis/engine.ts`: `38ad992b73c310b19296a37abc0a0967a520d9ee`.
- `simulations/comp-chaos-normal-coriolis/presets.ts`: `092f44226fcf3f196a58602066b95b352492a174`.
- `apps/web/src/App.tsx`: `474fb402dd40d8d87cb23c1f59dbfb0173e62480`.
- `apps/web/src/components/SimulationStage.tsx`: `0cfa832339b32077386b0557726d98ce0d031bff`.
- `apps/web/src/stage/AutoFbdOverlay.tsx`: `d72dfac5ef65a5fadad4fe27cb378e039beaadea`.
- `apps/web/src/store/useClassroomStore.ts`: `4fd6cc3af64a23ca680c89a3ae60fd7134877d4b`.
- `scripts/visual-audit.mjs`: `d16be8bfe52288d66dd30804c570b8ebee7d2c45`.
- File-host omission check: `apps/singlefile-exporter/src/SingleFileApp.tsx` `2469c2b1247224906b1b499d477a8b72b74f94ea`.

## Verification and next gate

- Node ESM syntax check of the exact GitHub-read-back audit source: PASS (`node --input-type=module --check`, exit 0).
- Full Web build, real browser execution, signed component assertions, painted pixel samples, screenshots, artifact ZIP/hash verification, Actions, offline sign evidence, and C02 strict acceptance: NOT_RUN.
- Root may integrate/run this audit in an approved public runner. Retain HOLD until the actual report and screenshots verify both painted arrows against the same paused rendered state. A Web-only pass must not be promoted as offline proof or full model acceptance.