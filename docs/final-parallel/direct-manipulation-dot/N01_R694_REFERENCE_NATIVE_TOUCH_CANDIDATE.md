# N01 R694 one-stock native-touch disclosure candidate — NOT RUN

## Evidence gap / non-duplication

The exact approved scope is the already paired visible-light stock `photoelectric-same-frequency-bright`, owner `n01-photo-reference`, on Web and the disconnected `file://` fixture at 390×844.

- R693's successful compact residual-native audit used Playwright locator `.click()` for the owner; it did not configure `hasTouch` or call `page.touchscreen.tap()`.
- The later R695 viewport-boundary artifact is run 48222424651, artifact 16245872236; the actual backend reports conclusion `failure`. Its exact audit source has no `hasTouch`, trusted-touch check, or touchscreen tap either. It is a viewport-boundary result, not native-touch proof.
- R694 reuses the already established no-ink/open-editor clearance and physics evidence. This candidate adds only the missing trusted touch disclosure/cancel row and does not remeasure pixels or physics.

## Candidate

`scripts/audit-dot-direct-n01-reference-native-touch-r694.mjs` is pinned to R694's N01 plugin blob `961db3ec740f3281c4437c517de9df30f77b13ee`, SingleFileApp `74c22781c93337dca066b22ae2c88192dfdc5e59`, exporter `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`, Web Stage `93f8643189ac67289b023a465b6768d25eb6dd9b`, DirectScalarControls `d945bda06657007561fe8df7c890d5403dbf86a3`, and audit helper `d16be8bfe52288d66dd30804c570b8ebee7d2c45`.

The harness creates exactly one offline HTML export for the named visible-light stock, then opens the same one stock in Web and file contexts, both at 390×844 / DPR 2 with Playwright `hasTouch:true`. It requires:
- owner center's actual hit-test target to be the exact local owner;
- a browser-trusted `pointerdown` with `pointerType === 'touch'` and center coordinates on that owner;
- a real opened native disclosure and visible first field;
- Escape from the focused field to close the disclosure;
- zero post-setup input/change/submit events.

It captures closed, opened and restored screenshot originals with SHA-256. It never changes field values, applies a form, advances time, opens another preset, or tests another mode.

## Status

Candidate only. No export, browser, runner, workflow, build, or Actions were executed by this worker. Syntax check passed with `node --check --input-type=module`. Runtime evidence remains NOT_RUN; this is not an acceptance claim.

Branch: `cloud/v4-direct-dot-n01-native-touch-r694`, based exactly on R694 `4e354540187e5e69615a0b80e5d5c52a488aef55`. Root owns any public runner.
