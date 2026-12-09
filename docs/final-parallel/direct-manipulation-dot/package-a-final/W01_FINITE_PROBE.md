# W01 — reject malformed 2-D direct input atomically

The former callback could partially commit a finite coordinate of an invalid point, emit NaN, or turn infinity into a plausible end stop. A malformed point is now a no-op on every W01 observation, crest, trough and source handle (five handle IDs over four classroom modes). The physical solver, bounded quantization for ordinary points, owner placement and shared host are unchanged.

- Red source `4e0d8c7d6b338b12874ba872101babc40e9e322b`, [48307523889](https://github.com/riyuewuxing/PhysForge/actions/runs/48307523889): a transverse probe with invalid y committed `{probeX:0.7}`; the new rejection assertion really failed. NaN/∞ are a model-boundary test, **not** synthetic browser evidence.
- Fixed source `039e8d6240bbcbe19bb9f62f9cf5c1929b9509a3`, [48307559750](https://github.com/riyuewuxing/PhysForge/actions/runs/48307559750), 28/28 tests (3 files) plus native Web and disconnected file. Unit negatives include either coordinate as NaN, +∞ or −∞, all applicable IDs in transverse, standing, interference and Doppler; finite existing model handles remain usable. No numerical engine or other physics module changed.
- Real two-source interference observation probe: existing `interference-in-phase`, 1440×900 CSS, dual true native pointer captures (out and back) on both hosts. Paused detector (0,1.4)→(0.4,1.1)→(0,1.4) m; signed r₂−r₁ changed 0→−0.6792253937732833→0 m, envelope 1→0.20592766510050908→1 m, actual instantaneous vertical displacement 0.5862980587971742→−0.20479256436826862→0.5862980587971742 m. Separate detector height and wave displacement. Independent analytic sums used r₁,r₂, A=.5 m, λ=1.2 m, f=1.5 Hz; unchanged sources and time. No actual device, keyboard test or broad visual approval implied by this run.
- [Artifact 16286741345](https://github.com/riyuewuxing/PhysForge/actions/runs/48307559750/artifacts/16286741345), verified ZIP `246baeda7b3cee80bd66317574bd3d2cf82b8d70c94db2c2282c58243007d61b`; report `e09c55a245580139b64fc2f1dafbe50b5fc7734903dd61bf831f77d522a38779`; standalone `f1e387482a767670698d220778393e8676aae0e2fabf20da6c98bd611aa4f065` (2202919 bytes). Independently extracted and matched every report-declared PNG, CRC clean. Inspected all six: detector is on the vertical symmetry line in the initial/restored views, displaced right/down in the offset views, without moving the two sources; paired diagnostic text separately reports the signed path difference. These pictures do not test the opened scalar popup.
- file-initial.png: `fb9f55f4eef0c54a83c49b1fa9f962c018df2d1a5b790fb8db25865640111e45`
- file-offset.png: `8adb5529287258bd55771286ee02a846791e618b44c782ca9f9463961eda73a6`
- file-restored.png: `fb9f55f4eef0c54a83c49b1fa9f962c018df2d1a5b790fb8db25865640111e45`
- web-initial.png: `eded1869dd906f141b2d6c6453d8c356fc24e47b05860fdd7443fe3f362f1415`
- web-offset.png: `4daf338a36ae4796ff124b345422a3073efeea558dc46441c665264bfd3de9a4`
- web-restored.png: `57fd721eaa0220ecc7b19e96d6a6cbe0b91534d5a84c4d8f2a3fd8670c1760ca`

This is new measured geometry/support for an already paired stock, not another keyboard-phase replay, new preset, whole-model promotion or release.
