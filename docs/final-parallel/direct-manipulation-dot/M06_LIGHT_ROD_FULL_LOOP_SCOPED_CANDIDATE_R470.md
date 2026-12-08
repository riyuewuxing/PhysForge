# M06 — light-rod full-loop signed-contact audit candidate (R470)

**Status: candidate harness only; NOT_RUN.** This note does not sign the M06 model or alter a progress ledger.

## Exact base and gap

- Repository: `riyuewuxing/PhysForge`.
- Isolated candidate branch: `cloud/v4-direct-dot-m06-light-rod-contact-audit-r470`.
- Exact base: R470 `50aadf4805543cfa36e87633c26cbf3360feca10`.
- At that commit, `PRESET_DIRECT_PROGRESS.tsv` blob `6502eef6e4e052ff77e8801387bb7530e2f2c8cb` recorded `light-rod-full-loop` as Web `NOT_RUN`, file `NOT_RUN`, no run IDs. The M06 row in `MODEL_DIRECT_PROGRESS.tsv` blob `ba976424774d734ae2c0e2631a8c657fcaaefd24` was 6 stocks, 2 paired scoped stocks, overall `OPEN`.
- Reused rather than repeated: R404’s actual paired `outer-launch-release` run 48169898206 / artifact 16222211665, and earlier `smooth-dome-derail` run 48018541624. This package does not exercise either dome case.

## Narrow classroom scope

The script loads only the authored ideal `light-rod-full-loop` stock (m=1 kg, R=1.4 m, v₀=7.6 m/s, θ₀=0°). It drags the real visible track-layer radius handle from 1.4 m to the native valid value 1.2 m, preserving the authored mass and speed. It records trusted browser pointer events and the actual parameter/readback.

The edited stock stays in the ordinary rigid-light-rod classroom mode. Its speed-squared condition at the top is

`v_top² = v₀² − 4gR = 57.76 − 47.04 = 10.72 m²/s² > 0`.

The expected inward signed rod force is `Fᵣ = m(v²/R − g cos θ)`. At the bottom it is `+57.933333 N`; at the top it is `−0.866667 N`. The negative value is the predicted outward compression that distinguishes a bilateral rod from a one-sided track/string. The harness will take only real native single-step clicks until an actual rendered sample is in the upper arc, then compare the live signed force and mechanical energy to independent energy and radial-force equations. It requires the light-rod constraint to remain intact; it does not invoke release, free flight, collision, a physical apparatus, or any trajectory optimization.

The separate Web and disconnected file runs record the selected stock, actual host, direct pointer trace, each sampled rendered state, upper-arc force/energy, reset, preset restoration, page errors, external requests, screenshot hashes and exact source/product provenance.

## Source pins

All pins are checked against both the exact R470 commit and the built/tested checkout:

- plugin `942b97bf27a4b5640210c0b446fc88b91b8a37bf`
- engine `7867cd943d918e2ac73e66d44a8ab4ebdda74446`
- diagram `cf5bbc79350a216ca35e1958f6d9158137efafdc`
- presets `cdf318b92fea51a01bf1d5ff166b14f9c1fe1399`
- classroom units `09ec52faa39161c005d74ece6d6f991b726c88fe`
- Web store `4fd6cc3af64a23ca680c89a3ae60fd7134877d4b`
- Web control panel `6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730`
- Web stage `0cfa832339b32077386b0557726d98ce0d031bff`
- standalone app `2469c2b1247224906b1b499d477a8b72b74f94ea`
- standalone exporter `95ebdc93b3b0e132f4d81fb29feed30c2842331a`
- visual audit helper `d16be8bfe52288d66dd30804c570b8ebee7d2c45`

## Runner and validation

After root integrates the candidate on the exact intended checkout and builds the public Web bundle plus its matching standalone file, run independently:

- Web: `node scripts/audit-dot-direct-m06-light-rod-contact.mjs web`
- Disconnected file: `PF_M06_FILE_HTML=/absolute/path/to/mech-vertical-circular.html node scripts/audit-dot-direct-m06-light-rod-contact.mjs offline`

The offline fixture path must be the exact exported M06 file for the tested checkout. Public Web build and standalone export are prerequisites. The script writes a host-specific JSON report and PNGs below `artifacts/dot-direct-m06-light-rod-contact/{web,offline}/`; root owns public runner dispatch and evidence verification.

## Honest validation

- Node ESM syntax check through the attached cloud execution environment: **PASS** (Node 24.22.3; syntax-only input).
- GitHub runtime/browser, Web build, standalone export, screenshots, and CI/Actions: **NOT_RUN by this worker**.
- Physical touchscreen hardware: **NOT_RUN**.
- The remaining M06 authored stocks `inner-loop-subcritical`, `inner-loop-critical`, and `inner-loop-side-turn`, other mode/parameter gates, and formal whole-model acceptance remain **OPEN / NOT_RUN**.
- This candidate adds only an M06-scoped audit script and this receipt note. It changes no product, shared UI, ledger, workflow, or formal acceptance status.
