# P05-C01 · fixed standalone rolling handoff

Status: **RUNNING**. Exact task base `453365a4279b215a0aac2802737f8b9ba1d49522`; branch `assist/v4-fixed-20261206-p05-c01`. Owns only C01 `geometry.ts`, `plugin.ts`, direct tests and unique P05 audit/workflow/state/handoff files. Do not open/test collision, weapons, mixed/excluded scopes. No shared shell, engine, presets, private/local resources, merge/deploy.

Current `04028f6e39249e18118d24a981db473147b3d7a7` attempted to shift four text rows inward by 0.04 world units to clear the last 1.21 CSS px phone overflow seen in run 47607485391 (artifact 15969314910, SHA256 `b8588d74eda5edc2c3e83b69f877f2ffb1bbcf3bf63553b0bdf7288245c32541`). Run 47607753307 stopped at targeted Vitest due my declaration-placement bug: `labelX` was placed in `rollingScene`, but used from `rollingItems`; 3 tests failed with ReferenceError, no typecheck/build/browser ran. Artifact 15969634105, SHA256 `3364dcdecafd90456156129d967d04e51ef4ad8ee9ed3e0ef7c640ed3d13342c`. I corrected the variable into the local `rollingItems` race loop in the next source update.

Prior run 47607485391 at `30ba219ea60d68aca48c784b966a765da8b39ad8`: targeted tests/typecheck/build/font/exports and all 3 motion/oracle rows pass; 8/9 views, only two left a/μ labels were 1.21 CSS px outside phone canvas. Its preceding spacing run 47607253512 at `d6ff84427aa2e1954609b50bde1f14f119a58435` had those labels 2.46px outside but prior overlap set cleared; artifact 15969213287, SHA256 `481093d403c2a70ac6c491fdcb34d35a1a1e1dc2ea63bbcfbd64b6ea436786e2`.

Earlier exact C01 evidence and full run histories/hashes are in `P05-C01-state.json`. The phone presentation title 335px vs 134px on phone sphere remains separate Sol-owned shared host HOLD. No strict signature.

Next: validate the corrected code by public exact-source targeted tests, typecheck, build, only the three C01 routes/exports, and inspect the retained outputs. Require all model text inside canvas, no glyph overlap, motion/oracle/pass and offline evidence; preserve failures; no change to formal strict ledger.
