# E09 stock overdamped decay: isolated classroom proof

**SAVE + STOPPED**, model `em-lc-rlc-oscillation`, stock `rlc-overdamped-decay`.
Independent base canonical `3a72ca9d30abd5b5217adadd75d19cfb1ed92c78`.
Model-local candidate `ba1617596321a79d3fc38378534700795fbcb0e7` (new presentation helper, exact
named Canvas/formula hooks and dedicated tests); metadata-only SVG
`<title>` follow-on `b9fc2c334e5b096b089695584a19f61e30ac7fd5`. No other preset, Stage, SDK,
ledger, engine, actual hardware, publication or main touched.
Hunks checked against the already integrated underdamped package at
`9a9ca4ea168411b51c366ca1c49c40ee70361691`; same-file base line
ranges are disjoint. No compiled combined-root result claimed here.

## A–C: exact specimen, two *rates* and thermal ledger, not a period

- Real preset resolves L=.25 H, C=.25 F, R=3 Ω, q₀=.5 C, i₀=0.
  A hidden parameter slot contains 10 V, but this is the
  **free** RLC mode: actual source voltage, power and work are zero.
  The presentation guard tests physical source inactivity and the actual
  finite positive discriminant; it intentionally does not test this
  irrelevant stored control value. At t0 it requires actual i₀=0;
  altered initial energy/charge, critical, underdamped, ideal LC and
  driven channels do not acquire the new rows/title/typography.
- `λ±=−R/(2L)±√[(R/(2L))²−1/(LC)]` are genuine negative real
  roots −1.527864 and −10.472136 s⁻¹. Their distinct exponential
  time constants .654508 and .095492 s are not periods.
  For this passive initial condition the independent closed-form
  q(t)=.5[-λ₋exp(λ₊t)+λ₊exp(λ₋t)]/(λ₊−λ₋) remains positive,
  and i=dq/dt goes negative for t>0. It is q and **total** stored
  energy that decay monotonically; |i| first grows from zero.
- [Prior actual 47109686651](https://github.com/riyuewuxing/PhysForge/actions/runs/47109686651),
  artifact 15721521100, old ZIP cc06fa1f6c50085bedd1568b37849d2f456256af6e62295657ed3b8ddced3cb4
  CRC 27/27. Independent readback of 151 actual progressing samples,
  through t=2.545833 s, confirmed no crossing/period, falling positive
  q and stored energy, nondecreasing independent heat, source zero.
  Max joint q/i/EC/EL/Qheat mismatch ≤1.31e−10 in own units; last stored
  .000328516 J/heat .499671484 J. R=2 Ω critical comparator, with
  repeated root −4 s⁻¹ and no period, is not this stock. Exact old
  engine, preset, and RK4 integrator blobs all match. [Old raw readback](v4-luna-b-e09-overdamped-47109686651-old-readback.json).
  The old original actually encouraged waiting for two upward
  crossings despite overdamping; its three unchanged original images
  are retained. It was a real teaching display defect, not a solver one.

## B/D/E: actual original image, finite native motion, and worksheet

- [R1 run 47459560201](https://github.com/riyuewuxing/PhysForge/actions/runs/47459560201),
  native Web artifact 15905348468, 11,882,093B ZIP
  42717653e58eae5919d3a9900b72b4527e0709101779360aeb1cc805f6f0369f (CRC 21/21),
  pinned sealed dist 15905792555 SHA cf30e42db805acce08a8598967d6d64028c49caa1a4bf690fe5f68d91fdf790e all 646 output files
  + provenance independently matched. Full simulations/Web/single-file
  types and scoped positive and negative tests passed; file/browser
  probe outcomes distinguished below.
- Actual 1024 and 3840 workbench + direct captures: 3 physical energy
  columns, shared scale, and an 81-point coil. Compact main font 11 CSS
  px (q ink 10) and UHD 20 CSS px (q ink 18); equal circuit/energy group
  widths ≈192/237 px compact and 1122/1267 px UHD. None of the tested
  groups or actual label ink touches a host on these ordinary/direct
  originals. Both roots and physically nonoscillatory caption visually
  read back with no promised crossing or substitute numerical period.
  Rest state q=.5 C/energy .5 J; all three slots use the real same
  J scale, including at end. It is a 2D native classroom scene, not
  evidence of physical instruments or 3D hardware.
- Real Playwright VP9 original `actual-rlc-overdamped-native.webm`:
  3,988,978B, SHA 4887f03516ad156d633f473ff9ee9142ebd3158c41ee884f14bc92e86cc70e36.
  Independently decoded 793 frames, 1280×720, container 31.72s, PTS
  0..31.68 with .040s max step. It includes the hold, ~25s probe
  timeouts, real control and UI work. Only 1.311 wall seconds were
  genuine uninterrupted 1× play; 69 observed advancing states at
  physical .016667→1.279167s, max physical interval .0333333s.
  The original film was personally decoded/reviewed: stable pink
  positive top and blue negative bottom, a rightward current arrow in
  the negative-current discharge, increasing thermal bar and fading
  stored field energy. At t=.216667, i=−.549857 A, q=.411596 C and
  heat .123385 J; at t=1.279167 still i<0/q>0, stored .0157591 J,
  heat .484241 J, source0. Independent old-formula error on this
  actual clip ≤1.19e−11 C /1.25e−10 A; energy ledger ≤1.01e−10 J.
  No implied acceleration of real time or infinite-duration test.
- Actual held browser worksheet 960×530, 7,762B SVG
  SHA 69e62a61051668dcf70f3b0f224ac5bd1816ec36a1b4461be1c4cc835ab116a7. Original real preview reviewed:
  vector gaps/three scales/right current arrow/units/nonoscillating
  caption are genuine. Its XML `<title>` was wrongly generic.
  [Title-only run 47460247465](https://github.com/riyuewuxing/PhysForge/actions/runs/47460247465),
  art 15906704326 SHA e04a5de67b9f40a8784d0a6b1ae7de03460985342cee07f327be3c69cb927e19 CRC 3/3, ran the actual
  renderer on that same original native held state. Restored old title
  regenerated the very same browser SVG byte-for-byte. New 7,774B
  SHA 2a36986fd16642c9b2d86e6214d5475f64749113ad303ec47aad8ac53c6bda5d; line 2 only,
  `RLC 过阻尼：非振荡衰减与能量`. Replacing just that line recovers
  the original. No new browser print matrix; no topology, geometry,
  label measure, energy, vector or waveform change. Four non-target
  preset titles are untouched.

## F/G: actual controls, pending/held clocks, and true offline

- After the verified live route, R1 entered held synchronization but
  incorrectly required a nonexistent damped-period locator, timing out
  in three spots (held, axes, offline). Raw reds kept, no semantics or
  clock gates weakened. The original release segment, two actual
  layers both restored exact direct Canvas PNG hash
  `3354d8ddac7746ab27f70678b94568cd00fa20722a7e4557def4f448039540ba`, appropriate right-arrow vector SVG,
  actual native resistance ArrowRight 3.0→3.2 Ω, Step 1/60, precise
  Reset, and four direct/ordinary originals plus the observed generated-Story red remain independent actual
  evidence. The parameter edit starts a new reset lesson, not
  switching R partway in a real circuit.
- [R2 exact held/file run 47459962989](https://github.com/riyuewuxing/PhysForge/actions/runs/47459962989)
  reused, not rebuilt, the sealed 646-file Web dist and identical file
  HTML. Native appropriate undefined-state checks verified no period
  value: theoretical damped-period DOM absent, measured row sole
  `—`, both missing from actual physical data. Held art
  15906529800 ZIP 70feb8dab72eaa72aa40207856676801f0a7fa7a84e94e220f0b05d9950a0123 CRC5/5; 66 trusted separate Steps reached
  t=1.1000 with exact equal Canvas/readout/uPlot held clocks. J/J axes
  use one left scale 0/.5; C/A left .25/.5 and right −.5/0; each draws 67
  real points per series with matching stored histories. No second movie
  or view matrix. No errors, native hold or network request in this run.
- Real R1 HTML art 15905208698 SHA a57be4e22e06b640afd32b206fd12471b7d834ccd31738bfd148569e3e794cb8, CRC7/7.
  Exact stand-alone HTML 2,156,996B,
  SHA e2d96d3f6a54713afa6c1f64f57906471c85d7f3af54830cae339b81e9215273. Reopened disconnected `file:` in R2
  without running exporter again, art 15906273455 ZIP 528c7abc40c84f6092fac10006f9028c6d5aad8f33c2a983ae12e1fbccd98d04 CRC4/4.
  Six actual steps t=.1000, all three held clocks agree:
  q=.472494 C, i=−.453831 A, stored=.472246 J, heat=.027754 J, Ws=0;
  actual new roots and absence scheme, real Reset exact, no HTTP/errors.
  Executable original remains in the Actions artifact; native PNG/JSON/logs
  and content hashes retained.
- **Shared active clock and Story holds**, not local signoff:
  During the original advancing 69 Canvas callbacks the real last
  observable DOM timestamps were behind Canvas .01250–.116667s
  (0 exact) and chart 0–.066667s (19 exact). These are native observations
  at the mutation instant, not a blanket final-frame or product latency
  assertion; held three-clock proof cannot replace them. On this
  isolated shipped original 1024 generated beat 5/9 (no authored camera)
  the white title and right formula do cover genuine ink/energy.
  Raw path `1024-actual-generated-overdamped-fifth.png`; scope-specific
  camera/clock handoff made to root. Do not promote a canonical strict
  row or assume external iPad/projector/GPU acceptance from this packet.

[Exact worker readback/each raw hash](v4-luna-b-e09-overdamped-native-index.json).
