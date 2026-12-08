# M01 both-braking-lock direct-gap candidate (R388)

## Scope and baseline
This is an isolated audit-only candidate, not a product patch or whole-model signoff. It is based on canonical direct-manipulation branch R388 `526f86af08bb49b999d17f61ee0660dfddcddffa` (parent: assigned R387 `6e4100b1caced13fa33b1d15fc4db54e699b2f62`). No M05 conveyor scope, shared UI, root ledger, Actions, or product source is modified.

At R388, M01 `mech-kinematics-chase` has 3 authored stocks and one Web + one disconnected-file representative pair for `catchup-acceleration` (runs `48018838265,48019482518,48020091359`). The distinct `both-braking-lock` row has no representative direct edit on either host. The R366 receipt at `RECEIPT_R367_O01_M01_N02_SCOPED.md` already proves the `brake-safe-margin` initial-only group disappears after a real pause near t=0.05s and ignores stale input; this candidate does not repeat that guard.

## Proposed exact test
Run separately against the real Web and disconnected HTML host:
- `node scripts/audit-dot-direct-m01-both-braking-xb0.mjs web`
- `node scripts/audit-dot-direct-m01-both-braking-xb0.mjs offline`

Disconnected mode requires `artifacts/direct-offline-html/mech-kinematics-chase.html` (or `PF_M01_FILE_HTML`), hashes the exact HTML, blocks networking, and accepts only the exact authored preset or its exact numeric parameter-equivalent initial stock; it does not inject state. Each run requires an exact `GITHUB_SHA`, `GITHUB_COMMIT`, or `PF_SOURCE_SHA`.

At t=0 the test checks all six relevant authored parameters (vA0=24 m/s, aA=−6 m/s², reaction=0.5 s, xB0=35 m, vB0=14 m/s, aB=−4 m/s²). It locates the painted object-local xB0 handle, verifies its projected position and canvas hit, then sends trusted browser mouse events to drag the B initial position 35→38 m. It checks actual parameter/readback, A unchanged, B's rendered x=38 m, and t remains zero. After actual play past both stop events, it independently checks:
- A stop: t=4.5s, x=24×0.5 + 24²/(2×6)=60m.
- B stop: t=3.5s, x=38 + 14²/(2×4)=62.5m.
- Both one-way zero-speed locks active; final and minimum separation=2.5m; no meet event.

Outputs are JSON and SHA-indexed before/edit/post-stop screenshots in `artifacts/dot-direct-m01-both-braking-{web|offline}/`. Pointer evidence is real browser mouse, not physical device touch.

## Validation truth
- M01 preset, plugin, engine and prior evidence: reviewed.
- Independent equations: checked.
- Candidate script syntax: PASS (V8 async-function parse with ES import declarations removed).
- Browser Web: NOT_RUN by candidate author.
- Disconnected file: NOT_RUN by candidate author.
- Public cloud artifact/run: NOT_RUN by candidate author.
- Whole-model direct acceptance remains OPEN. Even later paired scoped passes would cover one distinct authored stock and not close all M01 parameters/modes or formal gates.
