# R698 T02 compact owner touch-disclosure candidate

Status: candidate only; browser/build/Actions NOT RUN by this worker.

## Why this is a distinct gap
- R690 public run 48221437130 is documented in `R692_T02_RESIDUAL_COMPACT_STOCK_PROOF.md` (build `f8722b10a5570b99c7b17ddbc0adf214d159e751`; artifact 16245761354; report SHA-256 `54ba59e1632af12598b8012357550d83a814723bcc3c44de98eb5bb5108b997f`). It establishes the compact static layout, native fields, Escape and state/graphic evidence.
- The exact R690 script at that build is blob `d810348e4718fd61e558f6f8025e735fdd39b9cd`; it opened the owner using `owner.click()` and did not use `hasTouch`, `Input.dispatchTouchEvent`, or touch pointer assertions. Thus it does not establish a touch-triggered disclosure.
- Existing `scripts/audit-dot-direct-t02-native-camera.mjs` (R698 blob `0ff2cee9451f7eb7fb7479de8a81a007210171fd`) uses trusted touch for a safe camera gesture on the actual canvas, not on the local owner with the right inspector open. That is not equivalent evidence.

## Narrow follow-up
One Web-only, already-paired static row: `thermo-cycles-kinetic-md / md-400-pollen`, 1024×768 CSS, DPR2. It checks the open right inspector's actual bounds, exact native local owner hit, trusted touch pointerdown/up/click at that measured center, disclosure of the native editor, visibility/topmost hit of only the first native field, and a safe Escape close. The first pre-run selector step can only load this exact authored row; there is no field edit, Apply, drag, play/step, time advancement, camera gesture, pixel readback, or physics oracle. The canvas thermal/direct-target payloads are treated as opaque strings and compared only for no-change across open/close. One screenshot records the open popup; no screenshot-pixel analysis is performed.

This is browser touch emulation only, not a physical iPad/device claim. R681/R690 raw canvas, full field and physical evidence is reused, not repeated. The script is deliberately Web-only and single-row.

## Exact base, source and files
- Base: primary R698 `e21c275cb25ecd826623ee29061ef1609def37aa`.
- Isolated branch: `cloud/v4-direct-dot-t02-touch-disclosure-r698`.
- Current candidate tip: `61efa6c7eecb2a9ab244e6f08a18228961859a73`.
- Script: `scripts/audit-dot-direct-t02-touch-disclosure-r698.mjs`, current blob `a6d6672c44aed59f0322841b31f1c54e876e4d77`.
- Script source pins to R698: T02 plugin `45b7e7f18fde4bdc03a0ad2ee06eaa6369791d4f`; T02 presets `26f5992a91e2abe583b332399dad478ff8905d57`; Web Stage `93f8643189ac67289b023a465b6768d25eb6dd9b`; shared DirectScalarControls `d945bda06657007561fe8df7c890d5403dbf86a3`.
- No workflow, product, shared host/UI, engine, ledger, primary branch, or Actions edits. Root owns the public runner and review.
- Static V8 syntax parse passed after import/shebang normalization. Runtime remains NOT RUN.
