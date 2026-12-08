# N03/S01 direct-manipulation package handoff

Branch: `cloud/v4-direct-dot-n03-s01`  
Base observed at branch creation: `1a5a10fab78f99e2d9136b88022af913ed0f2e8c`  
Scope: N03 cloud-chamber recoil and half-life educational modes; S01 classroom magnetic-mirror and tokamak single-particle visualization. No shared host, SDK, renderer, workflow, or excluded-mode files were changed.

## N03 model-local scalar groups

These are explicit parameter editors anchored to visible model geometry. The host contract gates scalar groups to the initial state; values are parameter values, never inferred from geometry.

| Mode | Group / keys | World anchor | Required visible layer | Edit policy |
| --- | --- | --- | --- | --- |
| Cloud-chamber recoil | `n03-decay-initial-condition`: `decayKind`, `parentZ`, `parentMassU`, `massDefectU` | Exact decay vertex `(0, 0)`, where the exported model has its visible origin circle | `main` | Initial-condition edit only at t=0; no automatic reset of a running state |
| Half-life Monte Carlo | `n03-half-life-initial-sample`: `nucleiCountN0` | Exact t=0 graph endpoint `(0.15, 0.9)`, translated by `halfLifeGraphOffset(viewport)` in portrait mode | `main` | Initial-condition edit only at t=0; no automatic reset of a running sample |

The existing magnetic-field and half-life rail handles remain unchanged. The random seed is not exposed as a physical direct group; it remains a reproducibility input.

## S01 exact 3D target oracle and host limitation

Added `fusionInitialParticleTarget(params)`, which returns the model's actual t=0 particle `{x,y,z}` from `createInitialState` without synthesizing an XY drag displacement:
- Magnetic mirror: `(0.04, 0, 0) m`.
- Tokamak: `(majorRadiusM + 0.28, 0, 0) m`.

The current shared direct-scalar group position contract is 2D `{x,y}`, while S01 declares `renderMode: 'three3d'`. This package deliberately does **not** misrepresent a 2D point as a true 3D particle pick, nor add a misleading speed/shape drag. A shared host needs a camera-aware 3D ray picker/anchor API before S01 can expose a direct 3D particle target. Existing model-local coil-half-span and major-radius geometry handles are preserved; no shared code was modified.

Added physical checks assert that the initial speed equals `speed0` and the velocity's angle to the local **total** magnetic field equals `pitchAngleDeg` in the mirror and tokamak modes. The target oracle remains at the physical particle position when speed or pitch changes; those parameters are not encoded as fictitious position offsets.

## Commits

- `f697d1fe0c2834f347ab6b4873e3dd81640017da` — N03 safe-mode scalar groups.
- `895d796e62570c5fa1a93c4263b7b2c25803f000` — N03 visible-anchor and group-scope tests.
- `8510cce2556967ca57dbf346830d38f6c3a039c4` — N03 portrait graph-offset anchor correction.
- `d2702cbfaf6255eb027b188c0cf83d58ce8e2d4b` — N03 portrait projection test.
- `44e3d4dae8fdccb7b8dfea7d9a955fa435429d61` — narrow Viewport test fixture typing.
- `821b6e2bcbf8672e2abb32269a1a920a1466d978` — S01 exact initial 3D target oracle.
- `bee4f546e0f226034c4e796c6668a317e0aee2f0` — S01 target and t=0 speed/pitch tests.

## Verification status

Tests were authored, not executed by this worker (GitHub connector has no local test runner). No browser or 3D ray-picking verification was run. These are candidates pending the root's targeted public test run. Do not mark direct UI interaction or S01 3D picking as verified; the latter remains blocked on the shared host API.
