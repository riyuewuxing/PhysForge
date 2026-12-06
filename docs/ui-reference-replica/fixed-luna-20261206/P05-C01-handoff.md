# P05-C01 · fixed standalone rolling handoff

Status: **RUNNING**. Exact base `453365a4279b215a0aac2802737f8b9ba1d49522`; branch `assist/v4-fixed-20261206-p05-c01`. Scope limited to the model-local C01 geometry/plugin/direct tests and unique P05 audit/workflow/state/handoff. Never open/test collision, weapons, mixed/excluded routes; no shared shell, engine, presets, merge/deploy, private/local resource.

Run 47608082556 at `3e13ef203a47e339f4188ce1c27cb8c22f3d62ba`: targeted tests, typecheck, Pages-base build, font verification and three C01 offline exports passed. Browser motion passed sphere/backspin but the race stopped at the P05 audit's old exact display-radius oracle. Artifact 15970500922, SHA256 `c32f062ef8dd6d30243b91fb3a315cf285c1193bd561a9ab5b602063cc1bda4d`. No phone visual pass obtained from this run. The old harness expected `Math.min(.22, Math.max(.14, R*1.18))`; after increasing all four equal diagram-only icons the product intentionally uses `Math.min(.30, Math.max(.25, R*1.67))`. I will update only that P05-owned exact-oracle expression, keeping the browser ≥8 CSS-px radius requirement unchanged.

Run 47607862756 at `b4bbf02f1bfff8d8c9c5ede46c163610efbe5a7c`: text inset in wrong function; targeted tests caught ReferenceError; artifact 15969634105 SHA256 `3364dcdecafd90456156129d967d04e51ef4ad8ee9ed3e0ef7c640ed3d13342c`.
Run 47607753307 at `04028f6e39249e18118d24a981db473147b3d7a7`: see corrected declaration.
Run 47607485391 at `30ba219ea60d68aca48c784b966a765da8b39ad8`: only two μ/a labels 1.21px outside; artifact 15969314910 SHA256 `b8588d74eda5edc2c3e83b69f877f2ffb1bbcf3bf63553b0bdf7288245c32541`.
Run 47607253512: two labels 2.46px outside; artifact 15969213287 SHA256 `481093d403c2a70ac6c491fdcb34d35a1a1e1dc2ea63bbcfbd64b6ea436786e2`.
Run 47606880951: phone race label collisions; artifact 15969418703 SHA256 `fafdac3def87499be0e7eec57fd9b2d176e5506cc4feb53da60c1ae3f7550171`. All prior attempt hashes/statuses are persisted in state file.

Separate shared-shell HOLD: phone sphere title 335px vs 134px available; Sol owns it. No shared change, no formal strict signature.

Next: sync only the owned independent radius oracle, rerun exact C01 motion and mobile view checks, require text inside canvas, no glyph overlap, icons ≥8px, true offline file:// proof. Preserve artifacts and failures; do not claim strict acceptance.
