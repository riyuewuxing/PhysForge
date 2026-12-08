# E05 off-grid square-loop induction — isolated R491 candidate

## Status and ownership

This is an **audit candidate only**, not a product fix or acceptance result. It adds one E05-only browser script and this note. It does not change simulator code, shared UI, test automation, official progress ledgers, Actions, or physical model behavior.

- Repository: public `riyuewuxing/PhysForge`
- Exact canonical base inspected: `cloud/v4-direct-manipulation-dot`, R491 `82b44b3f92484de2a68c4dfb41447af12ebb3dc3`
- Candidate branch: `cloud/v4-direct-dot-e05-offgrid-square-r491`
- Script-pinned source files include the unchanged E05 plugin `0b133ef0c2bb1df8d352757fbb8baaa8de605481`, engine `8a25417bbd57efabf1ca42831a8bef71b46bab6a`, presets `d1474c626afb971d2b800ecaab698aae1f0be2e9`, and `PHYSICS_SPEC.md` `64a66d64e42a588b5788e4f6aa598493b12a7f5d`. The R491 standalone `SingleFileApp.tsx` is pinned to `b31d22fb0f9de92ac57fdda73d00aaced7432cbc`; relevant Web host blobs are also exact-pinned in the script.
- The candidate remains separate; no merge, formal ledger edit, hardware claim, or public sign-off is made.

## Current E05 ledger and non-duplication

At R491, `em-wireframe-rotation` has eight authored stocks and two paired Web/file rows; whole-model status is still `OPEN`. The exact ledger blobs read were `PRESET_DIRECT_PROGRESS.tsv` `6d406e372dfa2495e1108d44f3e0f06e2fcdb92c` and `MODEL_DIRECT_PROGRESS.tsv` `88bc658b1acc0f528d22781d2050411c57c09ae2`.

- `rotating-rod-cutting` remains paired at run `48019482433`.
- `faraday-copper-disk` remains paired at runs `48180920492, 48181599625`; its authentic radius-input/camera evidence is reused and not repeated.
- This candidate selects only `wireframe-offgrid-flux`, a square closed classroom loop entering one uniform field. Its direct Web/file rows remain `NOT_RUN`.
- Other unpaired E05 cases are untouched. There is no change to their status.

The selected stock is a non-device analytic classroom model: `B=2 T, L=1 m, H=2 m, m=1 kg, R=2 Ω, v₀=1 m/s, gravity disabled`. It is not the Faraday disk, rotating-rod case, grid/electrical infrastructure, real apparatus, or any coil-gun/targeting work.

## New scoped witness

`scripts/audit-dot-direct-e05-offgrid-square.mjs` is prepared to run independently on the served Web build and the exact disconnected `file://` SingleFile fixture. It requires the authentic `wireframe-offgrid-flux` preset on each host, inspects its actual controls, and uses the real conductor-local `falling-loop-inputs` group (required layer `conductor`) to edit only total resistance `R: 2.0 → 2.4 Ω` at `t=0`.

The script requires native numeric input schema `min=0.2, max=5, step=0.2`, an in-range value passing browser `checkValidity()`, trusted keyboard/input/form events, ordinary parameter-panel readback, unchanged B/L/H/m/v₀ and the same initial center/velocity/flux after the reset. It then runs at ordinary `1×`, pauses inside a measured non-boundary partial-overlap interval, and checks this independent law:

- For square width `L`, uniform `B) in `−H≤y≤0`, center `y_cin[0.20,0.30]` and loop lower edge still above `−H`: `Φ=BL(L/2−y_c)`, `G=dΦ/dy_c=−BL`.
- `ℰ=−Gv`, `I=ℰ/R`, `F_y=GI`; the force must oppose downward motion and `F_yv=−I²R).
- With gravity disabled, measured `K(t)+Q(t)` must remain equal to initial kinetic energy within the engine's stated energy tolerance.

The sample window avoids both field boundaries and the loop's second edge, so the oracle does not mix discontinuity-side conventions or dual/gradient field models. Each host records its own measured timestamp; no synchronized dynamics claim is made. Screenshots and the exact offline fixture are fingerprinted when the parent executes the runner.

## Validation and remaining gate

- Node ESM syntax-only check of this exact script: **PASS**.
- Web/file browser run, screenshots, readbacks, archive/artifact hashes, and public runner: **NOT_RUN by this worker**. They remain pending the parent’s actual public execution and artifact review.
- No Actions workflow was launched. The script is audit-only and does not build or dispatch workflows; the runner needs an already-built public Web distribution and the actual disconnected E05 fixture.
- E05 remains `OPEN`. Even a later successful run would be scoped evidence for this one preset/input only, not whole-model acceptance or hardware validation.

## Reproduction

From the exact candidate checkout with the public Web build and offline fixture available:

```sh
node --check scripts/audit-dot-direct-e05-offgrid-square.mjs
node scripts/audit-dot-direct-e05-offgrid-square.mjs both
```

The command must produce distinct Web and offline reports before the summary can say `PASS_SCOPED`. The official progress ledger must remain unchanged by this candidate.
