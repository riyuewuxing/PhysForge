# C02 Coriolis preset direct-input audit candidate (R449)

Audit-only handoff; no product change, no acceptance or full-model signoff.

- Repository: `riyuewuxing/PhysForge`
- Isolated candidate branch: `cloud/v4-direct-dot-c02-coriolis-r449`
- Exact source parent: `113b38d248ee3b2078019c63999a0d70ae008c7b` (R449)
- Scope: one previously unpaired authored classroom preset, `coriolis-rotating-disk`, and its existing `coriolis-inputs` model-local scalar group.
- New harness: `scripts/audit-dot-direct-c02-coriolis.mjs`
- Product code, shared UI, formal ledger, workflow/Actions, and other C02 preset evidence are untouched.

## Evidence reconciliation

At R449, `MODEL_DIRECT_PROGRESS.tsv` records C02 as 3 expected preset rows, 2 Web-scoped and 2 file-scoped, overall OPEN. Its preset matrix shows:

- `chaos-double-pendulum`: both hosts now paired by Web run 48174276759 and file run 48179313082; the exact R449 note `R449_C02_FILE_CHASE_MOTION_T02_WEB_SCOPED.md` independently verified the file artifact. Do not replay.
- `coupled-normal-modes-beat`: already paired in run 48017138270; the R17 receipt supports the actual spring-coupling/frequency edit and independent eigenfrequency check. Do not replay.
- `coriolis-rotating-disk`: Web and file remain NOT_RUN, with no run IDs. This is the one chosen, non-duplicative missing authored preset scope.

The authored Coriolis stock uses `mode=coriolis-disk`, `Ω=1.2 rad/s`, and `v₀=0.9 m/s`. The plugin declares the object-local `coriolis-inputs` group for exactly `diskOmegaRadps,puckSpeedMps`, anchored in the inertial-frame launch area and requiring the visible main layer. In this candidate, the native `puckSpeedMps` input is changed from 0.9 to 1.3 m/s on its documented 0.1 m/s grid. The invalid 2.1 m/s attempt must leave the authored value unchanged. No product behavior is substituted or patched.

## Independent classroom oracle

For inertial free motion at speed \(v_0\) and angular rate \(\Omega\), the independent coordinate transform is

\[
x_r=v_0t\cos(\Omega t),\qquad y_r=-v_0t\sin(\Omega t),
\]

\[
v_{xr}=v_0\cos(\Omega t)-\Omega v_0t\sin(\Omega t),\qquad
v_{yr}=-v_0\sin(\Omega t)-\Omega v_0t\cos(\Omega t).
\]

Thus both frame radii are \\(v_0t\\); the Coriolis-acceleration magnitude is \\(2|\\Omega|\\sqrt{v_{xr}^2+v_{yr}^2}\\); and the centrifugal-acceleration magnitude is \\(\\Omega^2v_0t\\). The harness reads actual native app telemetry after a true play interval and compares the displayed radii, acceleration magnitudes, and position/velocity errors against the independent expressions. The current UI telemetry does not expose signed \\(x_r,y_r,v_{xr},v_{yr}\\) components, so this scoped candidate does not directly verify signed curve/force-vector direction; that remains a separate gate. It does not import the simulator engine or claim an unmeasured device gesture.

## Runtime and limits

- Harness separates Web and disconnected `file://` execution via `web` (default) and `--offline`.
- It validates the authored preset selector, visible local control, mode-local parameter availability, native range/step/required fields, invalid edit rejection, unchanged Ω, initial t=0 readouts, actual simulation advancement, two-frame radii, Coriolis/centrifugal magnitude, file SHA-256 (offline), screenshot hashes, page errors, and unexpected off-origin requests.
- Product source pins are tied to R449 so runs against a different product/UI tree stop rather than silently reuse a stale oracle.
- The candidate was authored from R449 source only. No Web/file browser, build, test suite, screenshot, artifact, or Actions run was performed during authorship. Runtime is therefore **NOT_RUN** until the root-owned public fixture runner executes and checks the actual artifacts.
- Even if this narrow row passes both hosts, whole C02 remains OPEN. Upper/lower rod drag and painted rod-scale confirmation, camera/layer/POE/interaction boundaries, compact/large display, and any missing cross-mode coverage remain separate. No formal ledger count is altered by this candidate.


R455 integration: exact Stage `85fca6cd720456d81b0843ab5e309355ffc588d7` and standalone `536c6dc6b6d5f002b091a6dfcaade71b1dea29ef` reflect only differently scoped chase, ideal classroom rotating disk and RC fixes, with C02 plugin/engine/preset/UI panels unchanged. Current safe puck run compares exposed radii and magnitudes only; no signed direction or hardware claim. Two prior distinct C02 presets not replayed.
