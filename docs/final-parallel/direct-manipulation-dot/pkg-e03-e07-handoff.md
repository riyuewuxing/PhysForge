# E03 / E07 work-package handoff

- Branch: cloud/v4-direct-dot-ac.
- Base: 2091e8d88c8a68c76d9ba878f5fbbcf5955690ba from public cloud/v4-direct-manipulation-dot.
- Owned model paths: E03 and E07 only. No UI/shared-host, CSS/token, engine, official ledger, unrelated model, or excluded S03 changes.
- Product changes are limited to:
  - E03 plugin.ts: initial-only real bob/rod inverse mapping, guarded qE/m vector control, main-stage layer gates.
  - E07 plugin.ts: real-generator-only coil scalar group, guarded/layered initial duty-rail handle, one shared visibility predicate for graph rail.
- New focused test files:
  - simulations/em-ac-field-oscilloscope/direct-manipulation.test.ts
  - simulations/em-ac-generator-rms/direct-manipulation.test.ts
- Detailed per-mode classifications, ranges, and constraints are in pkg-e03-e07-ledger.md.
- Regression rationale is in pkg-e03-e07-regressions.md.
- Verification status: tests added; no local execution or browser/offline artifact was available in this agent. Root should run the two focused Vitest paths and affected package/web typecheck. Actual gestures/screenshots and standalone file gestures remain NOT_RUN until tested.
- This is not full E03/E07 model acceptance or formal qualification; no ledger count or admission state was changed.
