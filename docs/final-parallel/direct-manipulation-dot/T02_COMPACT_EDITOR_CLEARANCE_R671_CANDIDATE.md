# T02 compact local-editor clearance — isolated candidate

**Status: candidate only; browser/runtime NOT_RUN.** This is a model-local layout correction for the already-paired T02 compact Web stocks, not an acceptance promotion or a general layout change.

## Exact evidence and scope

- Public source base: R671 20cb2a706b9b109478f919613c16dca43159ea8f.
- Prior real Web observation: run 48218147768, artifact 16242909371, exact run source dac1e6f08cad0717afba965a3de9b918f1aa41ac, ZIP digest sha256:3daf34b5d0117f3a19029bb9cae411561afeba6381a80eed1665deb537afce97. The root's original review found that opening the actual native local editor obscured the MD particle-box drawing or the P–V chart axes even though the separate right inspector was not intercepting the owner. This candidate does not repeat R667 or claim that a proposed lane is empty without pixel evidence.
- R639 measured the stage/canvas origin at page CSS x=53,y=63; the compact 1024×768 browser capture reaches the page right/bottom edges, yielding the measured stage viewport near 971×705 CSS px. The code gates within ±1 CSS px of that geometry only. Every other viewport retains the pre-existing world-anchored control behavior.
- Safe classroom rows only: kinetic-md-300-maxwell, carnot-ideal-cycle, rect-pv-thermo-cycle. Invalid Carnot states keep the old placement. No answer/value entry, apply/submit, geometry drag, playback, stepping, or time advancement.

## Candidate geometry

Page-screen observations from R667 were converted to the stage-local coordinate system using the measured (53,63) origin:

- MD: blank lower-left candidate page rectangle x=75..255,y=521..610 → stage-local x=22..202,y=458..547. Owner anchor (22,505); editor width 168 CSS px.
- Valid-cycle modes: blank upper-left candidate page rectangle x=115..350,y=82..178 → stage-local x=62..297,y=19..115. Owner anchor (62,67); editor width 218 CSS px.
- These are candidate bounds from the original screenshots, not a PASS claim. The new runner requires the actual owner/editor to fit the lane and the raw rendered canvas under the expanded editor to contain zero meaningful model-ink pixels; any mismatch is HOLD.

The two fields in the MD editor and four fields in rectangular-PV remain reachable through the editor's native scrolling. The candidate changes only the local owner/editor placement metadata; authored model geometry, camera, physics, inspector, and global UI are unchanged.

## Candidate package and required runner

- Isolated branch: cloud/v4-direct-dot-t02-compact-clearance-r671.
- Base commit: 20cb2a706b9b109478f919613c16dca43159ea8f.
- Plugin-only source commit: dd750641906881b91039793684add083d76dbdc8; plugin blob 45b7e7f18fde4bdc03a0ad2ee06eaa6369791d4f.
- Focused witness: scripts/audit-dot-direct-t02-compact-editor-clearance-r671.mjs.
- Witness commit: efe64a8ed789e5378e71fce88a068c516d03d3ac.
- Candidate test syntax parse: PASS (JavaScript syntax only; imports removed for parser check).
- Public browser runner/build/artifact: NOT RUN. Root owns public runtime. No CI/Actions launched by this candidate.

The witness keeps the right inspector open, verifies the actual native owner center hit, measures the real editor rectangle relative to the canvas, checks every field and label by scrolling only the editor, samples the underlying real Web canvas pixels beneath the editor, records a screenshot, then closes via Escape and confirms the exact T02 rendered state is unchanged. It runs only the three rows above. Unknown backgrounds, changed canvas bounds, any under-editor model ink, hidden/unreadable fields, blocked hits, or state drift fail closed.
