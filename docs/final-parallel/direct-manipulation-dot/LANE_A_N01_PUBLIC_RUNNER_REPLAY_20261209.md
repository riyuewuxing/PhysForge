# Lane A — N01 public runner replay receipt (2026-12-09)

## Exact source and execution

- Isolated branch: `cloud/v4-direct-codex-strict-closure`.
- Exact tested product commit: `1661574cf0236d6d955e243ebcbedb060e22b218`.
- Exact N01 plugin blob: `89cd4c9f366f62f2377a0630dbef9ed6699ef929`.
- Test harness commit on the public branch: `bd5633a7f2abac972fe560dd6559eeaec13abde8`.
- Public GitHub Actions run: [48291030555](https://github.com/riyuewuxing/PhysForge/actions/runs/48291030555), artifact [16276673028](https://github.com/riyuewuxing/PhysForge/actions/runs/48291030555/artifacts/16276673028).
- GitHub artifact ZIP: 2,780,455 bytes, SHA-256 `ae495e2d113087e40ed8c7c7a7d465b8273a080389a03dee275f7c35b54927bb`; report SHA-256 `fd29731a3c6a0037b5893811ff56c48af92a0a48b97a81e8297c77042a986e8c`.
- Runner was GitHub-hosted `ubuntu-26.04`, Node 22.23.5, pnpm 10.34.9, Chromium 158.0.8127.88. Web typecheck, singlefile-exporter typecheck and Vite Web build passed.

The runner verified the existing non-cone sparse patterns `/*` and `!/simulations/stse-em-launch-regen-brake/`, verified the excluded directory was absent, and applied only the established temporary S03 registry/catalog removals before build. No product/plugin, shared UI, physics, or dependency source changed in this replay.

## N01 405 nm, 390×640

The exact approved `photoelectric-same-frequency-bright` preset was asserted at 405 nm, DPR 2, CSS viewport 390×640, and t=0. The Web row passed all three real owner center-hit/open/read/Escape-close checks without applying values or advancing time. The Web canvas measured x=1, y=109, 390×350.

- Source chip: value 3; button box x=101, y=114, 64.0×30; editor x=101, y=384, 92×68. Its full native value and “相对光强 P” label were visible by scrolling. Closed/open editor rectangles each had 0 bright and 0 colored canvas pixels underneath.
- Cathode chip: value Na; button box x=18, y=114, 64.0×30; editor x=18, y=384, 92×66. “阴极金属材料” and its field were visible. Closed/open overlap counts were 0/0.
- Reference chip: value 1; button box x=18, y=404, 76.0×30; editor x=18, y=384, 108×75. The checkbox, wavelength and intensity fields/labels were reachable through native scrolling. Closed/open overlap counts were 0/0.
- Escape and presentation exit preserved the preset parameters and t=0.

Web original PNG hashes (artifact contents):

| Image | SHA-256 |
|---|---|
| `photoelectric-same-frequency-bright-web-n01-photo-source-opened.png` | `90d8f6a9e7cefdec8f6e0a2442f0535ca9ca2e8df9b619eb2668deece76a048e` |
| `photoelectric-same-frequency-bright-web-n01-photo-cathode-opened.png` | `4a52f43e08fe9ffa0c145aeb4719a292dc004bd529b4b85d2850884e468d6c3b` |
| `photoelectric-same-frequency-bright-web-n01-photo-reference-opened.png` | `b43dedb7110ac29478b931b374f3753d3974549308476f01e0e681f1288d5846` |
| `photoelectric-same-frequency-bright-web-stage-owner.png` | `647a2a1bbd26d6b0c3560d72f02359da6ac2a581d683e553f237d5800e52f8a1` |

## Disconnected export boundary

The same runner’s default Chromium first loaded an offline local `file://` marker with no launch flags or browser-policy changes (`NATIVE_FILE_URL_ALLOWED`). The exact export then loaded the baked 405 nm preset and N01 canvas in an offline browser context, with canvas box x=11, y=236, 370×395. The model-local source owner was mounted, so the test did not stop for a missing runtime control. It did stop at the existing overlap guard: that closed owner rectangle contained **2,022 bright and 1,238 colored canvas pixels** (backing-pixel bounds left=123, top=424, right=250, bottom=483). No file editor/open-close acceptance is claimed. Aggregate status remains **HOLD_FILE_RUNTIME**.

Export: 2,186,336 bytes (below the unchanged 2,500,000-byte cap), SHA-256 `bf2b64d2c4fe59a0d92af6eac15e6e3154fd23ed83871996e188a0bfd8b8eef9`. The runner artifact contains `photoelectric-same-frequency-bright-file-HOLD.png` (151,081 bytes, SHA-256 `d5b5cddaad8ad3e9af1cc9f754e2db8b47f2e03ebd7636e6a9f8a5c20ddd4024`).

The GitHub artifact connector returned a reusable ZIP reference, but the Cloud environment’s outbound tunnel to that artifact file host returned HTTP 403. Therefore the original PNG file itself was not opened here; the observations above are the actual browser DOM geometry and raw canvas-pixel measurements emitted by the public-runner report. The E03 artifact fallback was attempted through the same authorized GitHub artifact connector (artifact 16268653395) and hit the same 403 before any E03 image could be inspected.

## Scope

The result is one scoped Web PASS and a retained disconnected-host HOLD. The 31/42 whole-model and 225/256 paired baselines are unchanged; no formal ledger promotion, Lane B/M10 work, shared UI change, main merge, deployment, or release occurred. N02/S02 short-screen holds and E03 visual-fit uncertainty remain as previously recorded.
