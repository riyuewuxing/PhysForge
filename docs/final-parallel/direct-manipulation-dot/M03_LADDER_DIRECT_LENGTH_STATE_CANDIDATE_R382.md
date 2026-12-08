# M03 ladder stock direct-length candidate (R382)

Base was public canonical branch cloud/v4-direct-manipulation-dot at R382, commit 57b6c92b006834a0a6be9435346c22f254acac0a.

## Why this is a non-duplicate scope
The current model progress file shows four authored M03 stock rows, one scoped Web row and one disconnected-file row, with full-direct acceptance OPEN. The existing scripts audit-dot-direct-mechanics.mjs and audit-dot-direct-mechanics-offline.mjs select only boat-dock-winch for M03. Existing evidence therefore covers the rope/boat prescribed input-rate handle, not the distinct rigid-ladder endpoint-length handle. Earlier M03 physical and visual receipts do not by themselves prove this new direct gesture.

## Candidate package
- Safe classroom stock: ladder-sliding-wall (mode ladder-wall); no forces/masses/energetics are inferred.
- Web uses the actual authored preset. The disconnected single-file host selects ladder-wall using the actual visible mode dropdown and sets its authored stock values through real keyboard input on native range controls; it records that this is parameter-equivalent, not an offline preset-ID claim.
- The actual floor endpoint is dragged from L=3.0 m to L=3.4 m in the model Canvas. Expected values are independently recomputed from the rigid-rod constraint: A=(0,L sin55°), B=(L cos55°,0), vA=(0,-1) m/s, vB=(tan55°,0) m/s, and both endpoint projections onto e=(cos55°,-sin55°) equal sin55° m/s. The test checks actual endpoint separation, independent position/velocity components, both projected values, full-derivative targets, model residuals and the right-panel native parameter.
- One authentic Single Step establishes nonzero time. The old geometry handle location is sampled from the rendered endpoint, a real trusted pointer attempt is made, and the test requires no parameter or physical-state change while the initial-geometry handle is locked.
- An authentic reset must return t=0 while retaining the edited 3.4 m parameter; the visible handle must become available again.
- Both hosts produce screenshots, event traces, exact HTML SHA (offline), browser error/network diagnostics and a JSON report. Hardware touchscreen remains NOT_RUN.

## Ownership / boundaries
Only the audit script and this note are owned by this isolated candidate. No product/model source, shared host/UI, Chat-owned layout, acceptance ledger, Actions workflow, formal admission, main merge or deployment is changed. S03 is excluded and was not read.

## Verification status
The script is syntax-checked only; no build, browser, offline HTML, public run, screenshot or physical-device execution was performed in this worker. It is a candidate harness for root's public runner, not M03 signoff. Run it as:
- node scripts/audit-dot-direct-m03-ladder-length-state.mjs web
- PF_M03_FILE_HTML=<exact disconnected M03 export> node scripts/audit-dot-direct-m03-ladder-length-state.mjs offline

Both runs must set PF_M03_SOURCE_SHA to the exact tested checkout SHA. If the candidate holds, retain the report and diagnose the observed gap without weakening the physical oracle or acceptance criteria.