# M06 radius: declared endpoint now exists on the real control, not just the drawn handle

Product patch `bbc0c8d606a218ce134f2de31c6a97daf712945c`, parent/red harness `996f80206e9eadc8823862165c974a4ee86ad153`. Neither host, the engine, nor any preset changed. The former 0.8–2.5 m input had a 0.2 m step, so its maximum was outside the native browser lattice. Both public fixtures were built from their own exact commit and ran on standard ubuntu-latest after sparse exclusion and temporary registry/catalog-only removal. Physical device not used.

| | Before | After |
|---|---|---|
| Run | [48306118097](https://github.com/riyuewuxing/PhysForge/actions/runs/48306118097), expected red on both hosts | [48306401471](https://github.com/riyuewuxing/PhysForge/actions/runs/48306401471), 20 tests / 2 files plus both real browsers pass |
| Artifact | [16286665448](https://github.com/riyuewuxing/PhysForge/actions/runs/48306118097/artifacts/16286665448) | [16285937544](https://github.com/riyuewuxing/PhysForge/actions/runs/48306401471/artifacts/16285937544) |
| ZIP SHA-256 | `ac4eeff9d08867f550630a3094c23530e201b6593ffb7bd6bc5ce4769376511f` | `949f75da2a2b6524cf5dc2c7ad82a4931892076766166626ee5a88dee6e2a1d4` |
| report.json SHA-256 | `2b1ba330706c9d28cf9a5a55378f59a4f7bd2a962c9288c5790b04512764c977` | `cb61e6e499cf3bffa20edb8836d0353fa46688830d5ed06b6004df53f0ad6822` |
| Native keyboard End on actual Web / disconnected file | 2.4 / 2.4 m; renderer also stopped at 2.4 | 2.5 / 2.5 m; renderer agreed |
| Standalone SHA-256 | `15f4435fe43d891c366c38110dfe0d68bbdb1bf3f3cb9428b6e7410631138e2d` | `3761e9bdb8d0fda7d431cdd72e1ac22efd1374132be52e5932fd7ea7a1fdc068` (2191098 bytes) |

**Intervention:** one shared model-local min=0.8, max=2.5, step=0.1 feeds both the native parameter specification and inverse. Previous .2-grid positions still work and no preset was rounded. The three model track types have unit coverage at every one of 18 grid positions for the direct inverse, matching geometry and range representability, plus established model dynamics tests. This is not three complete new browser matrices.

**Actual native proof:** existing light-rod classroom only at t=0, m=1 kg, v=7.6 m/s; no playback or release. Both hosts independently traversed 1.4→2.5→2.4→0.8→0.9 m on the real range/keyboard, captured the drawn radius endpoint and dragged it to 1.5 m, then restored to 1.4 m by keyboard. Each state checked actual panel, painted-geometry telemetry and independent initial N=m(g+v²/R), E=mv²/2−mgR. At R=2.5: N=32.904 N and E=4.380 J; at 1.5: N=48.3067 N and E=14.180 J. No real hardware, short-screen, every mode, or formal acceptance claim.

**Originals:** both archives independently downloaded; ZIP CRC clean; all four red and six green named image digests matched the actual report-bound uncompressed bytes. Inspected all six green screenshots: radius marker remains on the circle, the bottom classroom bob and velocity arrow remain visible; online and disconnected panel showed the corresponding endpoints/traces. These pictures cover this workspace state/resolution only and are not blanket UI approval.

| Post-fix original | SHA-256 |
|---|---|
| file-direct.png | `b5639d6f9f5809f68ddca94940a0b9ab92e6ca38ac84a8f6f15645a90f653450` |
| file-end.png | `bf4e1f3c8bbcd23e565f09a1df67c54739614a1b72711bca4421f21c4a868a9a` |
| file-restored.png | `c4b45eea2a49d50ed6fb25aa69c1332d1658ab09730d0f81e6100b3a44876132` |
| web-direct.png | `d8861462ac2aa931b983ab7311978b7b381eaeb2b632126a35c6430879712eb8` |
| web-end.png | `d5fb560f6d5d6850fc28ed2cd290cdb9580adf565d0f853ce979140f2b95c479` |
| web-restored.png | `0586038df83c265cf6ab5c20bd508042b4193b12dc5eec1b9ccdb98ca88edf54` |

A previously paired row gets a repaired endpoint; **new pairs +0, new whole models +0**. This receipt is not a change to the active target or main.
