# R684 residual T02 compact clearance audit candidate

**Status: isolated audit candidate; NOT RUN.** This follow-up covers only the four prior paired rows not present in R681. It does not reopen the three R681 rows already verified.

## Baseline and reused work

- Exact public base: R684 commit b32da55dd3aacc3e2dd36660a75db8f6ec1dd8ce.
- Integrated popup evidence: docs/final-parallel/direct-manipulation-dot/R684_T02_COMPACT_POPUP_VISUAL_CLEARANCE.md.
- R681 verified build source 8e2b90acfc5efd451791791c940f65b0d2c76647; run 48220186948, artifact 16245745013, ZIP digest sha256:0cef1d2c9cd2b779ebf47cc116352db9fb516cf0bd995235045320600ebc2d82, report sha256:0ae182a928cc90289ec5380d074e458769d70acdd853df764403758c4b706ff9.
- Reused R681 rows, deliberately excluded from this audit: kinetic-md-300-maxwell, carnot-ideal-cycle, rect-pv-thermo-cycle.
- R684 contains the same tested T02 plugin blob 45b7e7f18fde4bdc03a0ad2ee06eaa6369791d4f and proof of one representative per MD/valid Carnot/rectangular-PV family. No formal or whole-model promotion is implied.

## Exact residual scope

Web only, 1024×768 CSS/DPR2, inspector open, t=0, unchanged real stock state:

1. md-400-pollen — open actual native owner/editor; test native field and label hit/readability, internal scroll, local lane bounds, zero meaningful raw-canvas ink underneath, Escape and exact state invariance.
2. md-fast-sample — same bounded editor-only checks for its actual authored parameters and view.
3. rect-pv-wide — same bounded editor-only checks for the wide authored rectangular-cycle stock and its four native fields.
4. carnot-crossed-reservoirs — do **not** open its owner. Verify it remains closed and actually hit-tested, the visible right-panel status says “无有效热机循环 · 保留输入”, no efficiency readout is visible, initial params/time stay exact, and retain a screenshot of the closed owner plus invalid headline/status.

No values are entered, no Apply/submit is used, and there is no drag, playback, step, dynamics replay, physics mutation, time advancement, or mode forcing. The invalid Carnot row specifically confirms the existing conditional fallback instead of forcing a valid-cycle owner lane onto invalid geometry.

The valid rows use the already-tested stage-local lanes from R684: MD x=22..202,y=458..547; valid cycles x=62..297,y=19..115. Their target is only the remaining paired rows in these same validated families. The witness fails closed on unexpected viewport/canvas bounds, any raw plotted pixels under the open editor, unreachable labels/inputs, state changes, or invalid-state misrepresentation. Screenshot review remains necessary; the script does not claim visual signoff solely from pixel counts.

## Candidate package

- Isolated branch: cloud/v4-direct-dot-t02-residual-clearance-r684.
- Base R684: b32da55dd3aacc3e2dd36660a75db8f6ec1dd8ce.
- New script: scripts/audit-dot-direct-t02-residual-compact-clearance-r684.mjs
- Script commit: ad903fb5ca82da1fc56fa28ded9358e21dcbc019.
- Witness implementation is based on corrected R681 script blob 2f320ab000c108374297db7c3244a5c8563674ce, retaining its labelTextCentersTopmost alias fix, actual first native DOM-field focus, and per-field active editor scroll checks.
- Browser/build/artifact: NOT RUN. No workflow or Actions dispatch. No product, shared UI, engine, ledger, or primary branch changes.
