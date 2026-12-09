# M10 R704 compact disconnected-file trusted-touch disclosure candidate

## Scope and reason
- Exact primary/base: R704 57776bca8b9c4ad67afdec5eadf03ecc53f98106.
- Isolated candidate branch: cloud/v4-direct-dot-m10-file-native-touch-r704.
- Exactly one already-approved normalized, passive classroom stock: astro-orbital-mechanics / binary-lagrange-roche, mode binary-lagrange, at 390×844, true file:// origin.
- No numeric values are changed, no Apply/submit, no layer changes, playback, stepping, physical motion, trajectory, transfer/routing, hardware, other preset/mode, or S03. No product, engine, shared UI, workflow, ledger or formal acceptance changes.
- Existing evidence is reused: R677 actual run 48219161737/artifact 16245031558 verified the revised compact offline owner/editor, native controls, and keyboard Escape/cancel. It did not expose hasTouch, record trusted pointerType=touch, or prove a real touchscreen tap. M10 scripts at R704 (audit-dot-direct-m10-file-popup-r662.mjs and audit-dot-direct-m10-static-compact-r8.mjs) use click/mouse paths. The recent Actions inventory through R706 showed trusted-touch runs for C03/N01/T02 but no M10 touch-disclosure run. Therefore this is a separate input-modality gate, not repetition of R677.
- Current R704 source pins: M10 plugin 1a43a1385627f0cd04f4bfee53057b0c50c16501, engine 1f97772b7ec172775f8606f0318a27069abfd284, presets ce0270ea03c9c58549261fdb96695ab4a23cb7d5, SingleFileApp/owner adapter 74c22781c93337dca066b22ae2c88192dfdc5e59, exporter 0e8099e5bec793ccf75c72a2d57f983a6eec17bc.

## Candidate
- Script: scripts/audit-dot-direct-m10-file-native-touch-r704.mjs.
- Installs trusted-event instrumentation, creates a Playwright context with hasTouch=true, navigator.maxTouchPoints>0, offline=true, and a 390×844 viewport.
- Checks the measured center hit of the existing closed owner, performs only touchscreen.tap() there, requires trusted pointerType=touch at the exact owner and measured coordinates, and verifies one trusted owner click.
- Requires the actual native local editor to open and exposes the actual first native field observed from live editor DOM order, without a schema-order assumption fully on-screen and center-hit reachable. It only focuses the field and sends Escape; it never opens the select menu or changes a value. It requires the popup to close, owner focus to return, value to remain identical, no input/change/submit events, and sample time / available renderer time-state to remain unchanged.
- Captures hashes for the exact exported one-model HTML and closed/open/restored viewport screenshots. No canvas raw-pixel or no-ink analysis is repeated.

## Validation / status
- Candidate source/base: R704 only; the public branch is intentionally isolated.
- Node ESM syntax: checked locally before commit.
- Browser/export execution, trusted touch, screenshots, and artifact/ZIP verification: NOT_RUN by author. This note and script are a candidate for the authorized public runner, not a pass receipt or whole-M10/formal V4 signoff.
