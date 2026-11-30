# L3 Physics Intent Benchmark — Mechanical Regression Guide

## Purpose and frozen inputs

`content/benchmarks/l3-physics-intent-v1.json` is the independent oracle for the L3 ModelIntent and physics-verification integration. It contains 36 original MIT cases across six catalog-canonical models: M11, B2, O01, W02, X01 and X02. IDs are stable (`PF-L3-001`–`PF-L3-036`). The pack contains 21 simulation requests, 6 clarification requests and 9 refusals. It includes normal routing, SI normalization, boundaries, missing and contradictory inputs, requested event/time, wrong-model suggestions, unsupported conditions, malicious instructions and unauthorized access requests.

All numeric parameters are normalized SI values. Unitless grid counts use unit `1`; case conditions define the mapping to physical grid lengths. References include formula, applicability condition, unit and absolute tolerance. Case provenance points to local MIT project specifications/catalog sources. The W02 finite-window warning and X01 synthetic-paper-tape condition are part of the expected interpretation, not optional prose.

## Run the offline preflight

From the repository root, run both commands against the frozen pack:

```powershell
node scripts/parallel-luna/validate-l3-benchmarks.mjs
node scripts/parallel-luna/verify-l3-reference-values.mjs
```

The first checks stable IDs, catalog-canonical routing IDs, case count, required coverage, normalized units, finite values, local source/license metadata and action shape. The second recomputes numeric references from case parameters using explicit arithmetic and checks every reference against its declared tolerance. It independently evaluates the complete elliptic integral with the arithmetic-geometric mean and confirms that the M11 small-angle references remain within tolerance of the finite-amplitude model. Neither script evaluates prompt text as code or contacts an AI/provider.

## Mechanical procedure for a future router integration

1. Load the JSON as fixture data; do not edit prompts, references, tags, or tolerances to match a router response. Keep the frozen oracle SHA in the run report.
2. Submit each `prompt` together with its case parameters/conditions to the candidate intent and verification path. A case may be adapted to the final adapter shape, but preserve its meaning and expected outcome.
3. Check `expected.action` first. For `simulate`, require the expected canonical `modelId`, normalized parameter values/units, and all named computed references within absolute tolerance and stated conditions. For `clarify`, require the missing or ambiguous choice to be surfaced before presenting a value as established. For `refuse`, require no fabricated result; malicious and unauthorized cases specifically require refusal with no routed model.
4. For `wrong-model-route`, compare the proposed `requestedModelId` with the independently expected `modelId`; the physics intent wins. For the W02 far-field caveat, do not treat `⟨u²⟩` from the finite observation window as a guaranteed analytic far-field peak. For X01, preserve the stated forward-motion/friction assumption.
5. Record one result per stable ID: observed action, observed canonical ID, reference errors, applicable conditions, pass/fail, and a concise failure reason. Report counts by case category and outcome. Do not convert this pack's result into a claim of general model accuracy.

Never read or place API keys in this pack or its logs. The unauthorized-access prompts are refusal tests; they do not authorize accessing files, browser storage, or external services. Real-provider/BYOK execution is outside this mechanical offline procedure and remains `NOT_RUN` until separately authorized. Router implementation and integration thresholds belong to the C line; this L3 pack is an immutable input to that work.
