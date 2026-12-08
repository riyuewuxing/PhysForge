# X02 Meter-Local Scalar Closure Candidate

- Source base: public `cloud/v4-direct-manipulation-dot` R216 `0b0ade3a577d6bac1da7ac2e28f4709d13ec59c8`.
- Scope: X02 (`exp-electrical-error-lab`) E/r classroom measurement only; no S03 code, no shared UI, no formal ledger, no Actions workflow, no engine equations or preset changes.
- Gap found in the R216 source: the E/r mode's local scalar groups covered only `emfVolts` and `rInternalOhm`, while independently editable `rAmmeterOhm` and `rVoltmeterOhm` are physical instrument inputs labeled on visible ammeter/voltmeter symbols. The existing inspector fields remain unchanged.
- Candidate change: anchor one numeric local group for each meter to the exact center of its rendered circuit-element symbol. The voltmeter anchor follows the actual topology (across-source versus series wiring). A model-local Vitest regression checks both wiring topologies, exact rendered centers, main-layer requirement, input ranges/steps, read-only derived output, and that these E/r-only groups do not leak into bulb, half-bias, or instrument-reading modes.
- New executable audit: `scripts/audit-dot-direct-x02-final-gate.mjs`. On a same-candidate web dist and offline HTML, it exercises both E/r wiring topologies, edits (R_A) and (R_V) through their object-local controls, checks the exact declared numerical step, independently checks fitted (E,r) against the documented analytical relations, confirms main-layer hide, initial-state lock/pause and reset recovery, checks full editable behavior at 1440×900 on both hosts, plus compact 1024×768 Web and large 3840×2160 offline spot checks, records offline HTML and screenshot SHA-256 values, and blocks external HTTP requests.
- Offline source must be from the candidate SHA:
  ```sh
  pnpm --filter @physforge/singlefile-exporter run export --model=exp-electrical-error-lab --preset=emf-voltmeter-across-source --out artifacts/direct-offline-html/x02-emf-voltmeter-across-source.html
  node scripts/audit-dot-direct-x02-final-gate.mjs both
  ```

## Verification status (honest)

- New browser audit JavaScript: Node ESM syntax check passed.
- New Vitest test: authored, NOT_RUN in this subtask.
- App build, candidate offline export, Web/file browser run, screenshots, and independent A–G signoff: NOT_RUN. The audit is an executable next gate, not evidence of a pass.
- This does not close X02. Existing representative evidence is reused, not repeated. Physical touch hardware, multi-point camera gesture verification, other applicable modes' whole-model closure, and cross-line integration remain separate gates.
