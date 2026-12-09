# N01 visible-light and N03 synthetic half-life evidence index — R638

**Review source:** R638 `bd260d9cbb1fa5d2bdc80965bc604a063bba95dd`.  
**Scope:** only the four already-approved visible-light N01 classroom stocks and one safe synthetic N03 stock `half-life-mc-ensemble`. This is a read-only evidence reconciliation. No browser, build, workflow, product, UI, ledger, main-ref, or local-user-device work was performed.

This index separates presentation, physical correctness, native interaction and readouts; it is not a substitute for the project’s G/S/D/O input classifications.

## N01 — four visible classroom stocks

Exact allowed stock set, from `N01_COMPACT_OWNER_AUDIT_R601.md`:
`photoelectric-sodium-violet`, `photoelectric-red-below-cutoff`, `photoelectric-shutter-closed`, `photoelectric-same-frequency-bright`.

| Stock | Presentation / native interaction / readouts | Physical evidence and limits |
|---|---|---|
| `photoelectric-sodium-violet` | Included in R558's four-stock 32-case Stage/Web + disconnected-file presentation matrix and R609's four-stock 390×844 Web/File owner/editor matrix. | R542/R545 summarize two 405 nm visible-light comparison rows, but their summaries do not identify each physical row by this stock ID. No unique numerical claim is attributed to this stock here. |
| `photoelectric-red-below-cutoff` | Same shared R558/R609 presentation and owner evidence for this stock. | R542 cites the specific 650 nm red row: independent photon energy is 1.907449 eV versus the 4.31 eV zinc teaching work function; intensity 2→2.5 leaves current at zero and does not invent a stopping value. Important: R538's overall workflow conclusion is **failure**; only the specific red-row result later recorded in R542 is reused, not an overall run PASS. |
| `photoelectric-shutter-closed` | Same shared R558/R609 presentation and owner evidence. | R545 reports an open-shutter 405 nm result, but its summary does not name the associated preset ID. Kept as aggregate 405 nm evidence below rather than uniquely assigned to this stock. |
| `photoelectric-same-frequency-bright` | Same shared R558/R609 presentation and owner evidence. | R545 reports a same-frequency 405 nm intensity result, but its summary does not name the associated preset ID. Kept as aggregate 405 nm evidence below rather than uniquely assigned to this stock. |

**Shared N01 presentation/direct evidence:** R558 is eight model/host combinations at four widths (32 display cases), with 48 original images and four exact disconnected HTML exports; native source/cathode readback was unchanged on entry/back. R609 separately covers all four stocks on both Web and disconnected File at 390×844: eight originals, four disconnected exports, native owner/editor hit, no-change and Escape. These prove only their stated visible-light classroom scope.

**Aggregate N01 science evidence:** R542/R545 together report two corrected visible 405 nm classroom rows: an open-shutter current change 0→2.220072 mA, and a same-frequency intensity change 3→2.5 with current 6.660216→5.550180 mA and unchanged stopping magnitude 0.701338 V. The receipt summaries do not map those two readouts to exact stock IDs, so they are not used here as per-stock proof. R563 explicitly leaves whole N01 **OPEN**; no count or formal acceptance is changed here.

## N03 — one synthetic half-life classroom stock

Only `modern-nuclear-recoil-decay / half-life-mc-ensemble` is indexed.

| Gate | Reconciled evidence |
|---|---|
| Presentation | R603: six read-only Web/File views at 1280×720, 1920×1080 and 3840×2160, real owner and unchanged initial/time state. R618: compact 390×844 Web/File actual rendered count and theory legend from Canvas, with two matched originals. |
| Physical correctness | Earlier R51 timing/readout-lock proof is explicitly reused by R590/R607 and was not replayed. This index records it as prior synthetic classroom timing evidence only. |
| Native interaction | R603 records the actual native owner across its six viewports; R618/R621 records compact native owner reachability. No direct edit, reset, step, or playback occurred in the static R603/R618 view runs. |
| Readouts | R603 records the t=0 rendered sample and theoretical mean; R618 verifies compact Canvas count/legend against the same unchanged initial frame. R51 supplies the separate prior timing/readout lock evidence. |

R590 identifies the prior timing run as R51 run 48025399524, source `8b8c0de591c125a1ecf774c03970617ffea5213d`, artifact 16150894153. R603/R607's static view run is not a replacement for that timing proof. R607 says the whole N03 model remains **OPEN**; this index does not promote it. No other N03 mode was opened or tested.

## Exact run and artifact provenance

All artifact listing checks below were made against the public GitHub Actions run-artifact endpoint on 2026-12-09. `listed / not expired` means the artifact metadata was still returned with `expired=false`; it does not mean the ZIP was freshly downloaded or its images re-reviewed in this task.

| Scoped evidence | Run result | Build/source SHA | Artifact ID; listed status; archive SHA-256 | Scoped report / additional hash |
|---|---|---|---|---|
| N01 red-row support (R538, specific row later cited by R542) | Overall workflow **failure** | `176256d9c37ca55132f2c36b2824074876bb9d95` | 16232963643; listed, not expired; `ac3e7bc4f219c84de063c3b833d0c7693cfebb0b76c17ed12246cb2e55546a57` | R542 cites report `fc708b7b424fdd29627ea0e6b793c5761f8c3d73255c67bef242d57a29d24ae1`; do not treat the failed run as an overall pass. |
| N01 visible 405 nm retry (R542) | **success** | `4e72db33ee4d7bf486f7c26d1e69e48a2a72e94a` | 16235040818; listed, not expired; `68836c112b37a9ce00919c0cc9dec8db80859a7a45eca195d7eb3e80f537a848` | Report `e801da632a164d4d81998eaadf87734340d8850243f2fd23029a9f4fc56fee8d`; R545 says eight original PNGs and two exports verified. |
| N01 four-stock wide presentation (R558) | **success** | `19a7a99637f3a1ce75edf9b2b23c2924ebae710b` | 16236311842; listed, not expired; `defa8635164158ae691c0e550a5967e3aa34b2f57d2695a805bbc33ca6aca619` | Report `0dcf7b3f27e91f566f990dd644044de0a52643ba65d0219a68e67bfb296a1fde`; 48 originals, four disconnected HTMLs. |
| N01 four-stock compact owner/editor (R609) | **success** | `281f2b58100d3449af73decc73f20f55cd5c5046` | 16238348267; listed, not expired; `001d2ee1c7fc890e40cd8a4d8a36d092fba8ba684ee6ceea5a69e35d4278caa0` | Report `84e196fdf6a3db0e750d896f4bdcc4eb3966854d6365fc8f6bca1d1ddf710f94`; eight originals, four disconnected HTMLs. |
| N03 prior timing/readout lock (R51) | **success** | `8b8c0de591c125a1ecf774c03970617ffea5213d` | 16150894153; listed, not expired; `67ded1332ab6f52220f82eeadd584cea0ee8296106a88b8eeaf39935e7b270cb` | The cited scoped notes do not state a separate report SHA. |
| N03 static presentation matrix (R603) | **success** | `a198cae9c4f19ea860b9f9f9b9d91d232e7ec602` | 16239409232; listed, not expired; `2dd36fd968e715aa69fe7d5c81dd9eac3d7aa964db847ed259f285e9a29f25e6` | Report `117399f6d5b13f471065616307d952a61f6c4630ad12811509980d8762d7e09c`; six PNG hashes recorded/verified; disconnected HTML SHA-256 `c373470a11ead7c1f328eb938215dbd694117d1592a356a31c010e861cef8be7` (2,185,488 bytes). |
| N03 compact actual Canvas readout/owner (R618) | **success** | `a142ff7d0d1b6e7d21fa2f451ddad11065bd2566` | 16241360047; listed, not expired; `24a9fc2a14f921c8746e5100ad38df370979a15c59ce1b5fa0890c7a11c80b3c` | Report `23f9e57c4adbea447c1f90dd323faf85830390e4e9b05f37988e7ed39b9ac72f`; two matched originals. |

## Current-source comparison and one remaining evidence gap

Read-only commit comparisons from the R558/R609 N01 runs and R603/R618 N03 runs to R638 show no N01 or N03 plugin/preset/engine path among the changed source files. The shared `apps/web/src/components/DirectScalarControls.tsx` did change after those captured runs (and R558's comparison also includes shared `SimulationStage.tsx` and `SingleFileApp.tsx`). Consequently there is one narrow **source-freshness** gap: native owner geometry/top-hit evidence has not been re-run against the exact R638 shared direct-control source. This is not evidence of a defect and does not justify replaying physics. No browser/runner was launched under this assignment.

All scopes outside the four visible N01 stocks and the one synthetic N03 half-life stock are explicitly **untouched/not verified**. R538 overall failure, N01/N03 whole-model OPEN status, and hardware/formal acceptance limitations remain visible; this index does not change a ledger or promote a gate.

Subsequent symbol-level review, [R659](./R659_N01_N03_EXACT_SOURCE_REUSE.md), resolved the owner-path uncertainty: the changed options do not activate for these approved groups. No runtime has been repeated.
