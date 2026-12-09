# E04 single-rod capacitor draft cancellation on Web and file

Baseline `7c15d83a0d898798d590fa0aa914c2d84d22672d`; isolated branch `cloud/v4-direct-dot-internal-e04-next`; tested checkout `5208dffbfe8934a4d65aad3b6e8ccd0cf2b61cb6`. No product or formal ledger change.

Prior [R476](https://github.com/riyuewuxing/PhysForge/actions/runs/48186026573), artifact 16228753230, checked opening then escaping the unmodified capacitor field as part of dual-host presentation coverage; it did not type an altered draft. Earlier magnetic-field adjustment and the six stock rows are not replayed or recounted.

This exact test covers only `single-rod-capacitor`: keyboard draft C=0.30 F is escaped, inspector and reopened field remain 0.25 F, and finite t, x1, v1, current, rail width remain at their initial values. A subsequent intentional keyboard Enter is the positive control: 0.30 F does reach the inspector, while the same initial kinematic readouts remain unchanged. Browser trusted input/Escape/Enter events are required, not physical keyboard hardware. No time evolution, full energy conservation, other modes or device conclusions are claimed.

[Public run 48296157454](https://github.com/riyuewuxing/PhysForge/actions/runs/48296157454), job 148275985110, passed separate Web and disconnected-file scripts. [Artifact 16278919688](https://github.com/riyuewuxing/PhysForge/actions/runs/48296157454/artifacts/16278919688) contains reports, before/draft/cancelled/committed originals and standalone HTML. GitHub reports 3,793,714 bytes, ZIP SHA-256 `25ec4b1907ee2cce55aaadc5251fe0cad0f102dddc1060318d820501692f718d`. Author did not independently download the ZIP, confirm individual hashes, or visually inspect screenshots. Preserve those review gates; green CI alone is not visual acceptance.

No counts promoted. Runner used public sparse excluded-module checkout and temporary registry/catalog fixture removal; no shared UI/SDK change, main merge, release or user-device testing.
