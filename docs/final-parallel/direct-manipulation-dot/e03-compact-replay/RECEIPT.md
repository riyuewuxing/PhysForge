# E03 · 390×844 classroom initial-display and camera receipt

**Scoped PASS: 6/6 browser rows.** Three existing classroom presets × served Web and genuinely disconnected `file://`, Chromium 158.0.8127.88, viewport 390×844, DPR 1. First-hand inspection confirms the circular screen, axes and scale ticks, title and case-specific status all clear in 12/12 original initial and reset PNGs.

- Public source `b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6`, parent `7c15d83a0d898798d590fa0aa914c2d84d22672d`. The source comparison shows exactly two added paths (the E03 probe and runner), no product code change. E03 model plugin blob `9ff419a6669e19f75ec71fcb6eb5e47d49fd5a93`; Stage and standalone adapter had their existing exact pins. No B4 export re-run or new dependency claim.
- [Public run 48294402692](https://github.com/riyuewuxing/PhysForge/actions/runs/48294402692) on `ubuntu-latest`. Browser job `148269891086` succeeded at isolation, both package typechecks, Web build, three standalone builds, Node syntax check and real browser assertions. No broad unit-test, new model or physical-device claim.
- [Artifact 16277154338](https://github.com/riyuewuxing/PhysForge/actions/runs/48294402692/artifacts/16277154338), 5,982,054 ZIP bytes, GitHub-reported sha256:c967eeb3ff07393c31a57abf3a02de7592754d542542bbbd2cd692b326918688; 24 originals (initial, pan, zoom and reset), 3 exact file fixtures and fingerprints. This receipt independently checks the 12 selected PNG bytes in GitHub, not the ZIP CRC.
- [Original machine report](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/report.json) SHA-256 `4ae764da99abf6519a6f3e2a1458594dc427119d20546c7420fa0b9e0b377060`. CI evidence-only job `148270731072` created the exact selected originals/report Git commit `e0e93706d7c7e7e34c8f9bef9f2309b5a4f999f8` but its built-in token was denied updating the branch (403). This receipt and the exact evidence were retained via the existing authorized repository connector on the isolated E03 branch; no CI permission was changed. The workflow headline is therefore not green; the browser job is green.
- Previous compact run `48275899622` was one preset on two hosts, not three presets, as the source assertion and definitions show. This matrix expands the compact witness to all three approved fixed snapshots.

## Original render checks

| Host and fixed preset | Initial | Reset | Original SHA-256 (same bytes after reset) |
|---|---|---|---|
| web / `crt-plate-contact` | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/web-crt-plate-contact-initial.png) | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/web-crt-plate-contact-reset.png) | `ff93366b67e9d5769a9b5bc2f068d860030c247186a68b075e938fbb342e96dd` |
| web / `crt-screen-miss` | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/web-crt-screen-miss-initial.png) | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/web-crt-screen-miss-reset.png) | `e0f5b46db95802667eb5d70f7fe9ff368f64dd97764c288b19ea0bfc185a36d3` |
| web / `crt-no-acceleration` | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/web-crt-no-acceleration-initial.png) | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/web-crt-no-acceleration-reset.png) | `7ac9b2d6308e9933377b0c48c6e726dbb8a78ae3f1d9d18945b5bc94a1fc67a4` |
| file / `crt-plate-contact` | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/file-crt-plate-contact-initial.png) | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/file-crt-plate-contact-reset.png) | `546c2e0d6bd0e2380978670cd75ac793b26520a79153a53269baf11e0eaddfab` |
| file / `crt-screen-miss` | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/file-crt-screen-miss-initial.png) | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/file-crt-screen-miss-reset.png) | `06212d145e56ceebe293c497588f1e1c53b7547515f4ed1e78e279eb35e81a6b` |
| file / `crt-no-acceleration` | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/file-crt-no-acceleration-initial.png) | [PNG](./b158d1f51de49b41ac1b8f7ce1c73ec17611e1e6/file-crt-no-acceleration-reset.png) | `b7f5f1e44bf3beea65d64abe2ee946800cadddc07e8f736a947cbab725a5eb02` |

The Web app toolbar model title and chart chips are ellipsized by the existing shared shell; the scientific canvas labels themselves are not cut or overlaid. File title is visible. Actual center gold ink at t=0 is Web/file 67/64 qualifying pixels for `crt-screen-miss` and zero for contact and no acceleration. The on-screen statuses are respectively `真实命中`, `Y 板触板 · 断光`, and `未加速 · 无电子束`, consistent with the fixed snapshot. `crt-screen-miss` is the authored preset identity, **not** a claim that its t=0 screen is dark.

All six rows: trusted native drag `(58,34)` moved the view, wheel increased scale (Web +0.093405, file +0.120012), double click restored camera with zero measured delta. Restored PNG and initial PNG are byte-identical per row. Real DOM readback and rendered state were unchanged after each act, all at t=0; no external Web or offline HTTP requests, nor page errors.

Independent disconnection fixtures (bytes and SHA-256):
- `crt-plate-contact`: 2,188,604 bytes, `d50ac2cd529bfff83e3216d5be287d5832d8e9a532e28233d8fe3a7313444751`.
- `crt-screen-miss`: 2,188,602 bytes, `43ef6175af572b0d62ec076131e437abf72ee7f4fde28072f0dce042816830ad`.
- `crt-no-acceleration`: 2,188,606 bytes, `e4217238ce11a11554ae607b3a932a94777e86c7f2ab4b91199ff3b02cee0d34`.

No time advance, control value changes, T/4, other CRT dynamics, other modes, other viewport, combined UI, full E03, formal V4, ledger promotion or release. No product repair required. The excluded module was absent from checkout; only temporary registry/catalog exclusion edits were made in the public runner. This evidence does not alter the direct-specialty totals.
