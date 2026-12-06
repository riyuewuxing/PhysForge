# P05-C01 · fixed standalone rolling handoff

Status: **RUNNING**. Exact base `453365a4279b215a0aac2802737f8b9ba1d49522`, branch `assist/v4-fixed-20261206-p05-c01`. Owns C01 `geometry.ts`, `plugin.ts`, direct tests, unique P05 audit/workflow/state/handoff only. No opening/testing collision, weapons, mixed/excluded routes; no shared shell, engine, presets, private/local builds, merge/deploy.

Run 47607862756 against `b4bbf02f1bfff8d8c9c5ede46c163610efbe5a7c`: targeted tests, typecheck, Pages-base build, CJK asset verification, three allowed exports passed; 3/3 direct motion/oracle rows passed; 8/9 view rows passed. Artifact 15970196286 SHA256 `eb9fb6df0f27fe48bf6eec93dc19489d8b3b12490dfc41f65f2ea31d8ae1949f`. The phone race text inset is successful: no label collision or off-canvas text. The four body circles are still only 5.8849 CSS px, failing the fixed >=8px icon-visibility threshold. Do not loosen the threshold. Next patch increases one common display-only schematic radius for all four competitors (current default radius scale 0.177; required at current phone view scale ≈0.241 world units, choose 0.25 for small margin). Physics state is unchanged and C01 note already identifies the icons as schematic.

Run 47607753307 at `04028f6e39249e18118d24a981db473147b3d7a7`: author bug, labelX declared in `rollingScene` rather than `rollingItems`; targeted Vitest caught ReferenceError before build/browser. Artifact 15969634105 SHA256 `3364dcdecafd90456156129d967d04e51ef4ad8ee9ed3e0ef7c640ed3d13342c`. Corrected in b4bbf.
Run 47607485391 at `30ba219ea60d68aca48c784b966a765da8b39ad8`: all code tests/build/motion pass; two a/μ glyphs 1.21px outside phone canvas. Artifact 15969314910 SHA256 `b8588d74eda5edc2c3e83b69f877f2ffb1bbcf3bf63553b0bdf7288245c32541`.
Run 47607253512 at `d6ff84427aa2e1954609b50bde1f14f119a58435`: texts cleared, 2.46px overflow. Artifact 15969213287 SHA256 `481093d403c2a70ac6c491fdcb34d35a1a1e1dc2ea63bbcfbd64b6ea436786e2`.
Run 47606880951 at `c99ef871ce811958d199a68d623fe6863aff3826`: real phone race glyph overlaps. Artifact 15969418703 SHA256 `fafdac3def87499be0e7eec57fd9b2d176e5506cc4feb53da60c1ae3f7550171`.
Full earlier attempt history with exact hashes is recorded in `P05-C01-state.json`.

Shared-host HOLD remains: phone title 335px vs 134px available on phone sphere; Sol-owned. No shared host patch, no strict signature.

Next: keep the existing >=8px gate, increase shared icon radius to >=.25 world units for the small default radius, and verify visually at phone plus 1280/UHD all three allowed stocks. Inspect artifact before final STOPPED, preserve any remaining issues accurately.
