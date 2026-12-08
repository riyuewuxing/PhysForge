# M04 classroom direct-manipulation package receipt

Branch: `cloud/v4-direct-dot-m04`
Observed merge base from current shared branch: `b604cbd97a760af07d9b64363978e34fd5b22197`.
Package code candidate: `65d3df137f9fca2e7ade97c19ce52058b5d7f30f`.
Scoped commits: plugin `4c1167da695d98c3c6fb2e259a6a3b0bdf533f49`, tests `982629336e32dd8527d8786eacaaa7cb2fc643ac`, physics-scope note `65d3df137f9fca2e7ade97c19ce52058b5d7f30f`.

## Safety and scope

Read `AGENTS.md`, direct-manipulation `MISSION.md`/handoff, shared protocol and model PHYSICS_SPEC before editing. Source inventory has four presets. Direct work is limited to classroom-horizontal cases:
- `flat-throw-onto-37deg` / `mode='incline-flat'`
- `semicircle-trough-hit` / `mode='semicircle-trough'` with `launchAngleDeg===0`

`oblique-safety-envelope` and `oblique-escape-rim` were not executed or changed; they are explicitly HOLD for direct-interaction qualification. No targeting, attack, weapons or operational launch content is included. No engine equations, event handling, shared host, UI tokens, CI/workflows, model registry, or exclusion scope were changed.

## Implemented candidate

- Constrained the initial-velocity vector handle to horizontal direction: it edits only `v0` on the existing 0.5 m/s lattice; vertical pointer displacement cannot create an angle. It is tied to the drawn `construction` layer and only exposed at finite (t=0).
- In incline mode, the handle hit-tests the actual rendered surface segment; the inverse maps its slope to `inclineDeg` on the 15–60°/1° schema lattice.
- In the horizontal trough case, the radius handle is at the actual right rim and measures distance from the actual trough center, clamped/snapped to the 1–5 m / 0.5 m lattice.
- Initial-local scalar group(s) expose the independent mass and, for incline mode, drag coefficient at the initial particle anchor. They use the existing parameter fields/ranges and require the visible `surface` layer. The trough radius and incline angle remain geometric handles rather than duplicate scalar groups.
- Initial-condition handles return no targets once time advances or state terminates. Non-finite pointer inputs return the current valid value. The oblique safety-envelope and non-horizontal trough configurations return no candidate controls.
- Read-back confirmed the three changed product/test/spec files on GitHub exactly match the submitted source strings.

## Verification status

Added tests in `simulations/mech-projectile-coupling/engine.test.ts` for safe-row gating, layer ownership, direct-scalar field coverage, initial-state lock, exact arrow-to-speed mapping, slope-segment inverse and angle bounds, trough-center-to-rim radius inverse, and NaN guards.

**Not run in this worker:** Vitest, typecheck, browser, screenshots/video, offline `file://` interaction, or strict A–G gates. Suggested scoped command: `pnpm exec vitest run simulations/mech-projectile-coupling/engine.test.ts`. No evidence artifact or acceptance signature exists yet. Root integration/browser acceptance remains required; HOLD rows remain HOLD.
