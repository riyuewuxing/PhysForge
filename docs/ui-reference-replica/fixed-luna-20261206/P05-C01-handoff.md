# P05-C01 · fixed standalone rolling handoff

Status: **RUNNING**. Exact source base `453365a4279b215a0aac2802737f8b9ba1d49522`; task branch `assist/v4-fixed-20261206-p05-c01`. Owned: `simulations/comp-rigid-rolling-slip/geometry.ts`, `plugin.ts`, direct tests and unique P05 audit/workflow/state/handoff files only. Never open or exercise collision, weapons, mixed-scope or excluded routes/exports; no shared shell, engine, presets, merge, deploy, private build or user-local resource.

Run 47607253512 used exact source `d6ff84427aa2e1954609b50bde1f14f119a58435`. Targeted tests/typecheck/full Pages-base build/CJK-font verification/3 allowed exports passed; 3/3 direct-stock motion and analytic-oracle rows passed; 8/9 view rows passed. Artifact 15969213287, ZIP SHA256 `481093d403c2a70ac6c491fdcb34d35a1a1e1dc2ea63bbcfbd64b6ea436786e2`, retains screenshots, sampled motion, reports and offline exports. The previous phone race label overlaps (name↔c by .52px, s↔a by 1.35px, adjacent μ/a labels by 6.55px) were cleared by increasing vertical gaps and widening lane centers to ±1.38. The browser then measured two left-lane a/μ labels extending only 2.46 CSS px beyond the canvas. Next patch reduces centers slightly to ±1.35; geometric estimate gives >24 CSS px between paired a/μ readouts, retaining safety margin while pulling the labels inward. This is a display-only change; physics/state/presets and common body radius remain unchanged.

Separate HOLD: phone presentation title is still 335px vs 134px available on the phone sphere row, a shared-host Sol-owned issue. Don't change shared shell. No strict signature.

Prior evidence:
- Run 47606880951 on `c99ef871ce811958d199a68d623fe6863aff3826`: tests/typecheck/build/exports/motion passed; 8/9 views; phone race real text overlaps. Artifact 15969418703 SHA256 `fafdac3def87499be0e7eec57fd9b2d176e5506cc4feb53da60c1ae3f7550171`.
- Run 47606566704: direct motion passed and 8/9 views; phone explanatory note overflow; fixed note retaining the three teaching points. Artifact 15968897995 SHA256 `a2ea759bf20d599f7360aee8634bb901d680776627e4ca0c35370dde67c236fc`.
- Run 47606342805: tests, typecheck, build, font, exports passed; browser app-shell timeout due base-path mismatch (inference). Artifact 15969128034 SHA256 `ea5572863043d7bd6ea739011ef3dbef7c5cefc312a167fb456b824963e9a03f`.
- Run 47606251497: 25/26 due authored expectation typo (`c=0.400` vs formatter `c=0.4`), not a product failure. Artifact 15969302565 SHA256 `cdd29f01177d1d540209db1f50331dbc2b8ffd8b59857a32cb6e2d50f765517f`.
- Prior exact-product C01 evidence run 47552768463: motion 15946152233, views 15946607077, native 15945109669; baseline only, not changed-source proof.

Next: complete bounded exact-source browser and offline run after ±1.35 spacing; inspect real outputs for all three allowed stocks; preserve source/run/artifact/hash and transparent holds. Do not change the formal strict ledger or claim strict signoff.
