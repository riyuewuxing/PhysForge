# L4 Delivery Index — Luna Batch 1

Date: 2026-11-30

Luna branch: `local/luna-v4-parallel-20261130`

L1–L3 remote branch head verified: `22bc9b3b309afabc130d33e4a0fc809370502d53`
Latest cloud branch observed: `origin/cloud/v4-development@e0039fcfb9fa536f29848751713afa2257284106`

## Frozen package commits

| Package | Tested/frozen code SHA | Handoff/document SHA | Main result |
|---|---|---|---|
| L1 | `60c2980db2a98119cb060679e01f605cdb7f604b` | `24601daa2b951eb172e0ef2787f5f8674be9f667` | Six-model targeted verification and 43×8 evidence. Targeted tests pass; full online audit retains the C-line C01/F10 formula-width failure. |
| L2 | `568004a4a8681fe24ec290b82800d2cc13d8833c` | `3b54b48e32d610ea9d524031210107fdffe21b08` | 18 test files / 152 tests and simulation TypeScript check pass. |
| L3 | `65adf4118b77c714be26b9fc7bd541db05236426` | `22bc9b3b309afabc130d33e4a0fc809370502d53` | 36-case independent benchmark; structural checks and 35 numerical references pass. |

## Source, tests and handoffs

- L1 implementation and visual notes: `simulations/em-capacitor-millikan/plugin.ts`, `simulations/em-capacitor-millikan/parallel-luna-formulas.test.ts`, `scripts/parallel-luna/`, [L1 handoff](L1-HANDOFF.md), [L1 visual review](L1-visual-review.md).
- L2 independent model tests: the six `simulations/<model>/parallel-luna-reference.test.ts` files; CSV fixtures are under `tests/parallel-luna/fixtures/`. Full command and outcomes are in [L2 handoff](L2-HANDOFF.md).
- L3 benchmark: `content/benchmarks/l3-physics-intent-v1.json`; validators are `scripts/parallel-luna/validate-l3-benchmarks.mjs` and `scripts/parallel-luna/verify-l3-reference-values.mjs`; procedure is in [L3 regression guide](L3-REGRESSION-GUIDE.md) and [L3 handoff](L3-HANDOFF.md).

## Local raw evidence map

The following evidence remains in the shared local workspace under ignored `artifacts/`; it is not copied into Git because the raw screenshot/log bundles are large. The local MCP can read these paths directly. Each package handoff contains the exact commands and artifact filenames.

| Package | Artifact directory | Indexed items | Screenshot status | Evidence-index SHA256 |
|---|---|---:|---|---|
| L1 | `artifacts/local-delivery/L1/60c2980/` | 756 files | 666 PNGs in `screenshots/` | `8648958d73cb3b0b395f927fee014551e5d5600cc43a7ecb604c33d913f41562` |
| L2 | `artifacts/local-delivery/L2/568004a/` | 17 files | `NOT_APPLICABLE` | `d4e40c0fc3fe7351ef03c836c78f2a9d36ef9e26b99fdbbb7678964a3a641f71` |
| L3 | `artifacts/local-delivery/L3/65adf41/` | 12 files | `NOT_APPLICABLE` | `04dab91adc47c1c11498aeaf14d27b2373a84474b4659e5a2281958eebc2b57c` |

All 785 indexed files were rechecked against their recorded byte sizes and SHA256 values: 0 missing and 0 mismatches. The three evidence-index files also match their recorded SHA256. L1 is the only package with screenshots; L2/L3 changed no rendering/UI. L1 handoff documents the known C-owned online audit failure and `NOT_RUN` hardware items.

## Public-transfer and safety check

- `origin` is the public `riyuewuxing/PhysForge` repository. The remote Luna branch did not exist before transfer; a normal non-force push created it, and remote `ls-remote` confirmed the exact head above. No PR was created.
- The pushed range contains 25 tracked files: source, independent tests/fixtures, validators, benchmark and handoffs. The two pre-existing untracked taskbooks (`docs/DUAL_TRACK_V4_DELIVERY_20261130.md`, `docs/LOCAL_LUNA_V4_DELIVERY_PLAN_20261129.md`) were excluded and preserved.
- A content scan of the pushed range found no token/secret patterns, private-key blocks, email addresses or machine user-directory paths. The L3 request text mentions secret access only as a refusal test and contains no credential value.
- Raw screenshots and execution logs remain in ignored local artifacts; only their relative paths, counts and hashes are published here. No merge, deployment, release or tag update was performed.

## Cloud scope observed

`cloud/v4-development` advanced from the L1–L3 base `744254990001d7e1e0236e1e316d20ad1c72e5ff` to `e0039fcfb9fa536f29848751713afa2257284106` (19 commits). Its changed paths are AI, experiment/Vault, analysis, shared UI/workers, and the C3 benchmark adapter. No `simulations/**` paths changed in that range. The adapter document explicitly distinguishes its synthetic smoke fixture from Luna's frozen oracle. Keep those cloud-owned paths untouched; L5/L6 work should remain in Luna-owned model/evidence directories and use the C adapter as read-only context.

### Follow-up check during L5, 2026-11-30 16:56 +08:00

- Latest fetched Cloud head: `f53d902644bc443bbfeeb2143b8873a85c20a693`. Its first parent `9104226` is a Cloud-authored integration commit whose second parent is the pushed Luna head `b2ac1efb3f2cc17085e6fdf96e424a5ea24e3856`; Git ancestry confirms the L1–L4 branch is contained in Cloud. Luna did not perform that merge.
- The subsequent Cloud-only `f53d902` change is limited to `simulations/comp-rigid-rolling-slip/plugin.ts` and `scripts/visual-audit.mjs`; it reformats the C01/F10 rolling-energy relation and records a focused check while preserving the Luna oracle. Luna leaves this C-owned file untouched and does not repeat its six-model suite.
- L5 later found one matrix metadata issue not detected by the evidence-index file audit: the frozen E02 `pluginInventory` row retains a pre-fix source hash. The index and frozen matrix hashes remain valid; the precise stale/current file hashes and candidate-manifest cross-check are recorded in `L5-MODEL-GAP-REVIEW.md`. This is a provenance discrepancy, not an evidence-index file mismatch.

## Time record

The initial L4 inspection and push completed before a dedicated wall-clock T0/T1 record was captured. Those timestamps are marked missing rather than inferred. The first explicit post-push evidence-index review timestamp was `2026-11-30T16:46:15.1148650+08:00`; final L4 evidence-map commit time is available from Git metadata. L5 and L6 will record T0 before their first edits and T1/T2 at freeze and handoff.
