# X02 compact U–I visual review (scoped, not acceptance)

Baseline image source: public run [48296964580](https://github.com/riyuewuxing/PhysForge/actions/runs/48296964580), artifact 16280278282; exact checkout 705dcd2c4ed9af8a79aa634e1cb367d80a2c7253. ZIP SHA-256 `03fa1ddc4775b8166871bdf70bf6b9c1f32caa23909c78855db8a4afc474ac38`; CRC test passed. Browser 158.0.8127.88, 390×640 DPR1; single stock `emf-voltmeter-across-source` at t=0, not all X02 modes or sizes. Six originals under `x02-narrow-next/`:

| Original | SHA-256 |
|---|---|
| web-initial.png | 691932bf6eaead8f63d19760c93e8a90771a3060407e804fd1f31aebb04e18ff |
| web-draft.png | a773de8cb91ce1c7d6d8243752ffa1cef604a3809e81e74678c6e2fc97caa4c4 |
| web-reopened.png | b1edffb7fedfc799fdb7b17117f940804e0466e959b6dd79eb52db2a27c73296 |
| file-initial.png | 6f7bc685e17a1bf298fe88a2d8985db890161c3e0c779af1d3b1c9ab14881197 |
| file-draft.png | 750e2c8928c872b765b7a7edbdc67451bdc1b08dfba92be9c45427a6276c4de5 |
| file-reopened.png | f81d416a15c06de702d73ae88aba3194b0dcebd66f772427ccb0db80e31d5723 |

Manual original-image review: file initial U–I plot is approximately 149×53 CSS px; x tick digits, I/A and the three-entry legend crowd each other. The file plot is smaller than Web. Initial yellow readback is visible: true E=3 V, r=1.5 Ω; fitted E=2.9703 V, r=1.4851 Ω. Circuit owner chips overlap parts of the diagram. Both hosts' *complete* source editor overlays the fit text and upper-left plot when open, including reopened. Its E(V) and r(Ω) fields remain readable. This shared-popup HOLD is separate; no claim that cancellation PASS proves visual acceptance.

Candidate only: compact emf axis unit and legend separated vertically, intermediate numeric labels reduced, original ticks/endpoints, both axis units, reference/fitted line and every MNA point retained. Desktop and other modes must remain unchanged. Candidate needs actual dual-host images and ordinary-size controls before any validity claim. The existing cancellation report is not a chart pass and no counts were promoted.

## Checkpoint: candidate still unreviewed

First candidate source 70724f193266a7f5d8798a35c672a1857ab0a19f, run 48303574304, artifact 16284703728 (ZIP SHA-256 1d48ac5f4689ccba6f8dfcc7d6691f9409f2ff6e58034baf4b10555001ed6355): first compact file original manually inspected, FAIL: x-axis end digit intersects arrow and reference legend touches fitted-line sample. Do not adopt it.

Second candidate source 1ddfe12d0b30dce7d912b0c03e25625104f76d54, run 48303998060 completed success, artifact 16283438947 (ZIP SHA-256 c92cc31c3450500e894d9439084faca01a21f1f2496acad38641c9d9d7dfaa7e). Runner green is not visual acceptance. The second candidate's four originals have NOT been downloaded or examined. Next owner should verify ZIP CRC and image hashes, inspect both 390×640 and 1280×720 Web/file originals, real axes/units/legend/points and analytical report, and revert geometry if unsatisfactory. Product candidate remains on isolated branch only. Full-popup overlap remains separate HOLD; no official count changed.
