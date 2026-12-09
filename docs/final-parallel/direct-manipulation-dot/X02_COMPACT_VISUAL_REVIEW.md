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


## Independent original-image review: candidate 2 rejected, isolated geometry restored

**Do not adopt either candidate.** The second candidate was built from `1ddfe12d0b30dce7d912b0c03e25625104f76d54` (geometry blob `e4897e5d00683ccd0ef46b3568aff00171cb06b9`), [public run 48303998060](https://github.com/riyuewuxing/PhysForge/actions/runs/48303998060), [artifact 16283438947](https://github.com/riyuewuxing/PhysForge/actions/runs/48303998060/artifacts/16283438947). The four native-resolution PNGs were downloaded and viewed independently; zooms were used to identify touching pixels, not as evidence that tiny labels are readable at actual size. ZIP size 1,810,190 bytes; SHA-256 `c92cc31c3450500e894d9439084faca01a21f1f2496acad38641c9d9d7dfaa7e` matches GitHub; all ZIP member CRCs passed. The report checksum file and all four recorded image sizes and SHA-256s match. The standalone HTML independently hashes to `9efa8ece19e380c0849b059ccc3808ae2084b5069d750159806408c0f666f486` (2,189,902 bytes); report `c55e8ba8432b38e0a059a267c20ef9e59e0c82e7ba4821c45eb9550f310ef207`. Chromium 158.0.8127.88, DPR 1, one initial stock only, disconnected browser enforced for file.

| Host, viewport | Original PNG SHA-256 | What the original shows |
|---|---|---|
| Web 390×640 | `c356afcfece454c46f8fb8ee545a9523e2b55eb63dd45d930ee662d293bcc19e` | Axis endpoints, U/V and I/A have separate lanes; three symbol/legend entries and all five MNA dots visible. This is the collapsed graph, not an editor-open test. |
| File 390×640 | `f46e4c508691ac6738fc625cf5c65e945251f77023af9edfed6ee46a932e7f5f` | **FAIL**: legend entries are now distinct but horizontal-axis endpoint “1” still touches its own tick/arrowhead. In the unscaled original near x=248 the neutral ink runs continuously through y=425–429, from pointer into digit (axis line at y=423). The digit has no blank pixel row to separate it. Axis units and three legend entries remain present. |
| Web 1280×720 | `102cd434e7f81f284fb09153db149f20105a39b0fbe896087b70876233524b43` | Ordinary control: full scale, five points, units, reference/fit legends and numerical readback visible. No compact-label change applies. |
| File 1280×720 | `6da1815a64313b6560c46048f90dcadfec69bcf30df74f7cba6aef9ddcb87f78` | **Independent pre-existing ordinary-layout HOLD**: white U/V and the yellow true/fitted summary occupy the same vertical band around x=313–338, y=285–287. The original noncompact tick values 0, 0.2, …, 1 and reference/fit/marker legends are present; the ordinary code path for these placements was unchanged, so this is not evidence the compact change caused the overlap. |

The runner's 4/4 numerical **SCOPED_PASS** was genuine, not a visual pass: all four rows had t=0, E=3 V, r=1.5 Ω, R_A=0.4 Ω and R_V=150 Ω. For the voltmeter-across-source wiring, E_fit=ER_V/(R_V+r)=2.9702970297029703 V and r_fit=rR_V/(R_V+r)=1.4851485148514851 Ω. Independent check of every row: absolute fit residuals 8.89×10⁻¹⁶ V and 2.89×10⁻¹⁵ Ω or less; all five MNA pairs lie on the expected line within 1.78×10⁻¹⁵ V. The ideal reference and the Fitted line are physically almost coincident at these parameters. Their colours/dashed reference and separate legend cannot justify claiming one can resolve two distinct traces at each compact x-coordinate. No point, unit, axis endpoint or fit was hidden to manufacture a visual pass.

The isolated product hunk was reverted at `5c1f60b44edcb32f61f94098136dcf14f2d9a5f5`. Geometry is again `f844bf0c11916996b4105e76f0686f22046e2568`, byte-identical to target `c0114fb4bf07b06d05a5c2ea554562c2d7d53ddf` and the common base. The failed source, genuine measurements and originals remain addressable. No target/main changes, counts, other models, release or deployment. Open-popup occlusion is a separate shared-host concern as recorded above; these four initial views did not test it, all other X02 stocks, gestures, or real devices.
