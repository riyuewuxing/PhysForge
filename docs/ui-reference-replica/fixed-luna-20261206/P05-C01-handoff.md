# P05-C01 · fixed standalone rolling handoff

Status: **STOPPED — assigned P05-C01 scope complete**. This is not a strict-signoff claim. Exact immutable base: `453365a4279b215a0aac2802737f8b9ba1d49522`; final product/source: `d01fb4af1ddba054514182ca4aed9febb6f11694`; working branch: `assist/v4-fixed-20261206-p05-c01`. Final receipt is recorded in adjacent `P05-C01-state.json`.

Final exact-source public run [47608304604](https://github.com/riyuewuxing/PhysForge/actions/runs/47608304604) passed:
- targeted direct tests: 2 files, **27/27 tests**;
- web typecheck and full build with `VITE_BASE_PATH=/PhysForge/`;
- 3/3 allowed stock motion and analytic-oracle rows (52/102/142 sampled frames);
- 9 viewport rows, zero failed, all model glyphs in-bounds/nonoverlapping; all four race icons passed the existing ≥8 CSS-px threshold;
- 6/6 SVG and actual offline `file://` rows (each of the three allowed stocks).
Artifact **15970067584**, ZIP SHA256 `5be91552ac89d64eb20a6f2c96edc675fc1675ff0bfe3958615c7600af505d72`, contains source-bound reports/manifests, screenshots, motion traces, SVGs and offline HTML files. Motion report SHA256 `4baa5b714cced4019180b977f4847ed17bb83fd4a135341a207b5a54dc99a430`; views report `f0c20ddbfd3c59e5399c52b773a5a45cdce53063ca20c230cf1fab1133734f8d`; SVG/offline report `35ee881f179e08fd5cfe04671f1f986c83b5d55d838cfcd73bc3e0d3e57a2389`.

The remaining visible diagnostic is not owned here: the shared phone presentation title is 335px versus 134px available on the sphere and race views. It remains **Sol-owned shared-host HOLD**; this branch does not alter shared presentation code. No strict ledger or overall V4 acceptance was changed.

Product work stayed within the C01 geometry/plugin/direct-test ownership and unique P05 harness paths. The four race competitors keep equal schematic icon radius, symmetric track centers, equal slopes/lengths, and unchanged physical equations/state. Phone race labels were spaced/inset to remove measured overlap/out-of-canvas text; icon radius was increased only as a common diagram scale, clearly identified as schematic. Engine, presets, shared rendering and physical behavior were not changed.

Failed attempts were preserved, not hidden:
- 47608082556: old P05 audit exact-radius formula rejected new product icon size; artifact 15970500922 SHA256 `c32f062ef8dd6d30243b91fb3a315cf285c1193bd561a9ab5b602063cc1bda4d`. The final audit oracle was aligned to the new intended product formula; the ≥8px visual gate stayed unchanged.
- 47607753307: label inset declaration was in the wrong function; Vitest caught the implementation error; artifact 15969634105, SHA256 `3364dcdecafd90456156129d967d04e51ef4ad8ee9ed3e0ef7c640ed3d13342c`.
- 47607862756: browser correctly rejected the too-small phone icon (5.88px); artifact 15970196286, SHA256 `eb9fb6df0f27fe48bf6eec93dc19489d8b3b12490dfc41f65f2ea31d8ae1949f`.
- 47607485391: two phone μ/a glyphs extended 1.21px outside; artifact 15969314910 SHA256 `b8588d74eda5edc2c3e83b69f877f2ffb1bbcf3bf63553b0bdf7288245c32541`.
- 47607253512: phone text overlap fix left two glyphs 2.46px outside; artifact 15969213287 SHA256 `481093d403c2a70ac6c491fdcb34d35a1a1e1dc2ea63bbcfbd64b6ea436786e2`.
- 47606880951: glyph collisions detected; artifact 15969418703 SHA256 `fafdac3def87499be0e7eec57fd9b2d176e5506cc4feb53da60c1ae3f7550171`.
Earlier base-path and test expectation attempts, plus the reused baseline-only prior evidence, are indexed in the state JSON.

No remaining work is authorized or assigned within P05-C01. Stop this package here; Sol may separately resolve the shared title HOLD.