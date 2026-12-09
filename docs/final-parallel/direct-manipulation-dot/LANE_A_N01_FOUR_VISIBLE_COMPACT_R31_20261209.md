# Lane A N01 four visible presets: compact evidence matrix

Evidence snapshot: 2026-12-09 UTC. This is a scoped N01 product candidate receipt. It does not promote any formal model or ledger count.

## Result

All four already-approved visible-light classroom presets now have compact 390×640 evidence across Web and disconnected HTML. The same-frequency bright rows reuse the accepted R24 run; the other three were tested on the final model-local candidate in R31. No other N01 mode, hardware state, or physical control preset was exercised. The tested input values remained authored, and the browser audit required `outerTime === 0` before opening controls.

| Approved preset | Web 390×640 | Disconnected HTML 390×640 | Scope and evidence |
| --- | --- | --- | --- |
| `photoelectric-same-frequency-bright` | PASS, R24 reused | PASS, R24 reused | R24 checked 389×640, 390×640, 391×640, and 390×641 in both hosts; all eight exact/adjacent rows passed, with full N01 title and no bright or colored science pixels under owner controls/editors. |
| `photoelectric-sodium-violet` | PASS, R31 | PASS, R31 | Full title visible; source, cathode, and reference owner chips and native editors hit/label checks pass; zero bright and zero colored raw-canvas pixels under closed owner chips or open editors. |
| `photoelectric-red-below-cutoff` | PASS, R31 | PASS, R31 | Full title visible; source and cathode owner/editor hit and label checks pass; zero bright and zero colored raw-canvas pixels under closed owner chips or open editors. |
| `photoelectric-shutter-closed` | PASS, R31 | PASS, R31 | Full title visible; source, cathode, and reference owner chips and native editors hit/label checks pass; zero bright and zero colored raw-canvas pixels under closed owner chips or open editors. |

For R31, the observed Web canvas box was `{x:1,y:109,width:390,height:350}` and the disconnected-file box was `{x:11,y:236,width:370,height:395}`. All six rows had the exact title `光电效应与康普顿散射 (N01)` fully visible. Every checked native field center received the browser hit, and each field/label remained simultaneously visible. The final reference editor boxes were Web `{x:193,y:383,width:108,height:75}` and file `{x:28,y:536,width:108,height:95}`; both fit inside the 390×640 viewport. The raw-pixel gate counts bright pixels at channel maximum ≥70 and colored pixels at maximum ≥46 with channel spread ≥26; each final owner/editor box counted zero of both kinds.

R31 generated the three affected standalone exports and enforced the existing 2,500,000-byte ceiling on each. The exact two-output B4 gate was already green in R24 at 2,499,728 and 2,499,729 bytes. The exporter and its dependencies are unchanged by this model-local patch; this receipt does not claim a new B4 fixture run.

## Exact runner evidence

- R31 public run: [48320468424](https://github.com/riyuewuxing/PhysForge/actions/runs/48320468424), success. Test source commit: `b034162fd0da176f4f9056f1590306829b912915`.
- Product candidate commit: `fff4873f37665120faa50a2a025c2fc7b7db38aa`; exact N01 plugin blob: `23f99c443d3832838340a7b35ea38e2ccd8de566`.
- R31 artifact: ID `16294641537`, 37,298 bytes, SHA-256 `1726783eaf63cafb51629304dd131bbb40d3bce70a65e56efc21a64532e23071`.
- R31 passed its exact product-blob check, strict S03 sparse-exclusion check, frozen install, native `file://` preflight without policy changes, Web and SingleFile typechecks/build, six compact browser rows, raw-canvas checks, and popup-within-viewport assertion. The workflow retains the `/*` plus `!/simulations/stse-em-launch-regen-brake/` sparse pattern, non-cone checkout, and temporary registry/catalog removal.
- Reused R24 public run: [48304772710](https://github.com/riyuewuxing/PhysForge/actions/runs/48304772710), success; test source `731ff0a0841331536c21f021907d3084a1baecaf`, product commit `b2092ab3ffca7b121e717a61390cc1e642cb99fd`, plugin blob `d1a05278b26f4d1b16961db457568936e1659f2b`. Artifact ID `16285063447`, SHA-256 `c55e5f516752694cb178699a5f5020c1926568a3027824ad0d79f18a6d7f4582`.
- R24 also passed the four non-compact controls: 390×844 and 1440×900 on Web and file, with the 390×640 special placement absent. Its two-output B4 gate was under the hard ceiling at 2,499,728 and 2,499,729 bytes.

## Measured boundary and correction

The R25 baseline run `48312890656` was a real HOLD, not a pass: the three non-bright Web rows had zero raw science pixels but the cathode field was obscured in the browser; the file rows had science ink under controls and editors. For example, the file-host source owner/editor bright/colored counts were 2,022/1,238 and 6,501/2,972 for sodium violet; 779/830 and 6,943/4,478 for red below cutoff; and 1,708/882 and 6,560/3,006 for shutter closed. R25 artifact ID `16291247229`, SHA-256 `cae0de3a3df4300ca5b52bfda4f390f22bddb025b7a64d4716373b1185956edc`.

The final correction is limited to `simulations/modern-photoelectric-compton/plugin.ts`: for the other visible photoelectric states it uses the measured compact owner/editor lanes and reference-first ordering; the same-frequency-bright predicate and its accepted Web/file coordinates remain unchanged. The code does not alter physics, preset values, timing, shared stage/UI, registry, or exporter. Earlier R26–R30 candidates did not pass and are not represented as validated; R31 is the passing candidate.

## Direct-target readback; no adoption

At readback, `cloud/v4-direct-manipulation-dot` was `40d18b73004a9dbf4df0f4415bf51654ff9603bf` and still had N01 plugin blob `d1a05278b26f4d1b16961db457568936e1659f2b`. It had advanced disjointly since the earlier baseline. The N01 engine, Web owner controls/stage/spatial inputs, viewport code, app entrypoints, CSS, SingleFile host, exporter, visual-audit helper, and lockfile all retained the exact R31 dependency blobs. For example, engine `c2924d592167ef34a0301fdd9315ac32c9169b5f`, SingleFile host `3aad5d21327169aa22163fa3553b8f52c4a504d3`, exporter `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`, and lockfile `6dddf59a57557fb66e040ae4a11099a5794f7b9b` match.

No direct-target ref was written. The final product blob and R31 evidence remain on the isolated strict-closure branch for review. No formal counts were changed; all other modes remain NOT_RUN/HOLD.
