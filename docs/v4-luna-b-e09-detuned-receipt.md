# E09 driven detuning classroom: exact A–G evidence handoff

Scope `em-lc-rlc-oscillation/rlc-detuned-driven` only. Canonical
preimage `8db53ff40ffd87d1fe312c8cb7d8cf50276f0836`;
model candidate `9d5fa110b6b860181af468667b5c5464bf1bc1af`; final formula-only correction
`5c02de95171ff212da0a180e27182c21ace0d3b9` (helper blob `ea72c08d4cc9475f50bf50dd9632fc6fe3cbb600`).
No local ownership change to shared Stage/uPlot, engine, presets, export
host, ledger, main or publication. No real hardware claim.

## A/C/D: physical events and the independent steady reference

Stock R=.80 Ω, L=.25 H, C=.10 F, Uₘ=10 V and ω=4 rad/s give
X_L=1.000 Ω and X_C=2.500 Ω, signed ΔX=−1.500 Ω, |Z|=1.700 Ω
and φ=−1.080839 rad (impedance convention). Iₘ=5.882353 A
sets the steady-state reference, not the actual current. Actual q=i=0
initially, but analytical iₛₛ(0)=2.768166 A. An independently derived
decaying homogeneous component exp(−1.6t) times sine/cosine at √37.44
was superposed on the forced particular solution. Actual E_C+E_L+Qheat
was independently checked against integrated signed source work.

- [Prior true directional run 47109686651](https://github.com/riyuewuxing/PhysForge/actions/runs/47109686651),
  artifact 15721521100, CRC27/27, SHA `cc06fa1f6c50085bedd1568b37849d2f456256af6e62295657ed3b8ddced3cb4`.
  Actual built product `d3573e91b523fcac879ba897853921c83ea6e1bc`;
  engine/presets/RK4 exact bytes unchanged. Actual 391 rendered states
  0…6.495833s, three original photos, zero old movies. Independent q/i/ledger
  residual ≤1.44e−10 C/8.32e−10 A/3.34e−9 J. Last 95 samples peak |i|=5.881747 A,
  free component ≤.003612 A; actual later charge period 1.570783s approaches
  driving 2π/4, not the undamped natural .993459s.
  [Prior dependency/physics index](evidence/v4-e09-detuned/prior-physics-index.json).
- [R3 47469114447](https://github.com/riyuewuxing/PhysForge/actions/runs/47469114447),
  root camera fixture `a8616ec11668f7e79dbece83b242918169eaf474`.
  Exact Web artifact 15910468824 CRC18/18 ZIP
  `34a640eed53d288d715e12e19be8acf67b86fa6e3372d853240c5bf88ca935cc`;
  Web dist index `5dc4aa664c5d9c123449101b46db9eab437e51346bc886d79e552a8fb3ae2611`.
  [Actual original film](evidence/v4-e09-detuned/r3-web/detuned-real-native-start-and-reversal.webm)
  is 1280×720 VP9, 151 decoded frames, 6.04s including held/controls, max PTS gap
  .040s. Trusted Play/Pause wall interval .9753s. There are 54 distinct actual
  RAF states including t=0 (53 advancements through t=.879167s), with true held
  t=.945833s. Current reversal [.362500,.379167]s from +.227692 to −.330216 A,
  then source zero [.379167,.395833]s. Original frames show the native arrows
  reversing, the ledger and traces truly moving. New q/i/ledger residual
  ≤1.08e−10 C/7.85e−10 A/1.64e−9 J. No full older cycle was replayed.

## B/E/F/G: exact displays, native controls and disconnected file

- Actual 1024 ordinary/direct graph-caption net clearance **6.014/28.418 px**,
  actual ω₀ ink centered to its analytic peak ray while the real selected point
  stays at ω=4, actual UHD q glyph font **20 px** in both, compact 11.
  Circuit/source/vector geometry and all physics values are unchanged.
  Actual generated sixth beat at 1024 with root Stage, automatic scale
  .6625909131 and no visible title/formula obstruction; same state on exit.
  [Original sixth beat](evidence/v4-e09-detuned/r3-web/1024-detuned-actual-generated-beat-six.png).
- Real pointer frequency drag from 4→8 rad/s moves the selected point and
  changes signed reference to +.750Ω/+0.753rad. New epoch actual i=0; actual Step
  1/60s, exact Reset and preset restoration to ω=4. Two real held layers separately
  off/on restore identical direct canvas SHA `7b08b039b627643dac1d294acd1a36688b9ff16331f0784f6546a861893b6bf7`.
  Actual worksheet [original SVG](evidence/v4-e09-detuned/r3-web/detuned-actual-held-worksheet.svg)
  13031B SHA `fc057a128feb3b37dcd87ed0606f9dc8559d051ca772f13bba55c9f5fe24ad77`; [native preview](evidence/v4-e09-detuned/r3-web/04-detuned-true-worksheet.png)
  visually inspected. No native 3D control for this circuit.
- Original **R3 shared red remains intact**: 58 held points and three clocks
  all .945833s, but active readout equality only 10/54 and chart 1/54 (max
  .083333/.062500s); actual held separate A/V rails then show only 0. Root
  witnessed the shared correction independently in [47469390812](https://github.com/riyuewuxing/PhysForge/actions/runs/47469390812),
  fixture `d517926bb278114170809f0f9e85ba781c89b53a`; not counted as my tests
  or replayed in the formula-only R4.
- R3 true standalone artifact 15911280113 CRC7/7 ZIP
  `ba9f23d2485803b26ab9b6c3ceb83d5cf0ddecb2139b9e4b08ea8a75ed35aba8`.
  Actual disconnected file 2,160,299B SHA `9a12ac5f5eed18c55ada3eb57debc39753640c92aaba512e05804295b4c904bc`;
  six native Steps to .100s with exact held Canvas/readout/plot clocks,
  q=.172010C, actual i=3.103877A versus simultaneous iₛₛ=.528447A,
  no network/errors and exact Reset. Browser/types plus all six real
  E09 test files, **61/61 unit tests**. The formula-only change does not
  replay these temporal or control checks.

## R4 independent narrow formula closeout

The root’s [actual ordinary 1280 preimage](evidence/v4-e09-detuned/r4-before/04-actual-separate-scales.png)
from artifact 15910942009 SHA `1cf22b892ccdc0ae9e689cd221e885d86d012efa1e58d6918a1470d3519c963d`
showed the final d of rad clipped at the right. Real reference and actual
instantaneous values stay separate. The final helper puts ΔX and φ on
two individual rows and |Z| plus Iₘ on the third. No signed sibling,
physical state, Canvas, worksheet or shared clock/axis change.

- [R4 actual 47469758559](https://github.com/riyuewuxing/PhysForge/actions/runs/47469758559)
  overlays only two final model-local paths onto the exact root d517 fixture.
  Web artifact 15910952546 CRC5/5 SHA `de85107edd5bfec56899fdde1002494951f73879c4ac41c141c58e795f5a4b90`.
  Actual 1024×576 and 1280×720 panels are 272px wide outside and 216px at
  the definite formula boundary, client=scroll=216. All real glyph boxes
  inside, rad right gap **63.203px** with 71 native ink points in each original.
  [Web originals and raw index](evidence/v4-e09-detuned/r4-web/artifact-index.json).
- Actual disconnected R4 artifact 15911083830 CRC5/5 SHA
  `8e0cc3f8579b0404bf95ed8f94ea086b74b72a5a67dbf79502eb3e4cf48a9736`.
  Actual new HTML 2,160,299B SHA `a477e030dc7a80bf34f8871375bd381cb6d0c0633313dbc5e3fe7a5c1d70a44f`.
  At 1280×760 all actual values and rad fully visible with right gap **129.203px**,
  true 0A at startup, zero HTTP/errors and client=scroll=273.
  Original workflow remains **RED** solely because its .25px inset assertion
  treats the logical first |Z| bar beginning at the exact left boundary x984
  as red. Actual unaltered PNG shows the complete 15-pixel stem entirely
  inside at x985/y422–436, and no logical box extends outside. Independent
  [original raster/DOM readback](../scripts/readback-e09-detuned-formula-proof.py)
  and [retained file verdict](evidence/v4-e09-detuned/r4-file/artifact-index.json)
  do not relabel original CI. No new video, old full cycle, or clock run.

Historical R1 probes failed before useful interaction on the hidden free-mode
initialChargeC=.5; driven actual q=i=E₀=0 is what matters. R2 true file Steps,
old local/host layout holds and Web startup-only video (never played) remain
separately indexed. Only R3 is genuine sustained short-motion evidence.
This lane makes no canonical strict addition, no publication and no real-device claim.

## Terminal checkpoint

**SAVE + STOPPED.** All final native proof PNGs, exact reports and the
independent original-raster/DOM replay script are stored on the isolated
GitHub branch. Independently ran that script against the original two artifact
ZIPs; exit 0 for actual formula containment in both real ordinary scene sizes
and the actual disconnected file. Original Web PASS and original file
conservative-gauge RED remain their raw statuses. The executable standalone
HTML stays in its exact Actions artifact; no deployment or separate work.
