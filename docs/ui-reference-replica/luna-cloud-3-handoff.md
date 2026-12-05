# PhysForge V4 Cloud Luna 3 — mechanics handoff

**Status:** STOPPED — M02, M03 and M07 accepted.  
**Construction branch:** `assist/v4-cloud-luna-3-mechanics`  
**Branch head:** `1ddc616a215f3b5f314ef287dcfd47fc51049946` (the final commit after this handoff updates state and docs).  
**Validated source commit:** `1ddc616a215f3b5f314ef287dcfd47fc51049946`  
**Shared baseline:** `e293743fb2869f61a14ada5e40f74e7d6767a572`  
**Public runner:** [workflow run 47545152757](https://github.com/riyuewuxing/PhysForge/actions/runs/47545152757)

## Scope and lineage

This isolated line inherited the M02 and M07 owned changes from `assist/v4-reference-batch3-luna-c` at `b8f32333c002dad85f1138575b146d6319141db6` (product SHA `dee1a0cab220f786abf4c81dba12774c330458d5`). A three-way source diff was applied against the requested baseline. M03 was then inspected independently using its actual presets and screenshots.

Only M02/M03/M07 model directories and this line's own workflow, matrix audit, run state and handoff changed. The shared host, global CSS, other construction lines, main branch and deployments were left untouched.

## Model acceptance

| Model | Final model source SHA | Regression | Real dynamic presets | Core matrix screenshots |
| --- | --- | --- | ---: | ---: |
| M02 — `mech-dynamic-equilibrium` | `22c9aee5bc8d23e47f852c74ac250d22b79378e5` | 7 files / 37 assertions | 6 | 90 |
| M03 — `mech-constrained-velocity` | `42ed20fb63b5e45cb4bbb102bb1292aaabd2e826` | 3 files / 26 assertions | 4 | 60 |
| M07 — `mech-conical-turntable` | `652432b3139a970193f36aef26a26a08c59f692d` | 2 files / 27 assertions | 6 | 90 |

All 12 model test files and 90 assertions passed on the final validated branch head. Type checking and the exact `/PhysForge/` build passed. The built entry bundle is 332,002 gzip bytes (under the 358,400-byte budget); dist SHA-256 is `04a40ae23321cfb19eec590eb2b13715cfb00e076917a248471ff8902ec44a75`.

The 11 dedicated dynamic jobs passed. M02 exercised all six real presets with live playback and controls. M03 and M07 exercised all ten presets with physical oracles, actual motion, constraints, force ownership and terminal-state checks. Formula scrolling and zoom, pan and reset checks preserved the physical state and parameter inputs.

M07's final formula screenshot review covered the phone, 1024×571 chalkboard, 1920×1080 projector and 3840×2160 views. The definitions of signed imbalance (D=m_Br_B-m_Ar_A), equivalent radius (r_D=|D|/(m_A+m_B)), and threshold (omega_3=\sqrt{\mu g/r_D}) now occupy separate readable rows. The balanced preset still displays no finite instability threshold. No M07 engine physics or initial condition was changed. M03 phone captures confirm the shortened title and projection labels remain clear; M02's fixed-support moment and formula tail were reviewed in its accepted visual run.

## Exact screenshot and interaction evidence

The public-runner matrix used these five viewports: 1024×571 chalkboard, 1920×1080 chalkboard, 3840×2160 chalkboard, 390×844 at DPR 2, and 1920×1080 projector. It captured 80 cases per mode (workbench, direct speech, Story), 240 core images plus 13 formula-tail images, for 253 images total. It passed 52 real formula-wheel interactions (10 workbench, 21 direct speech, 21 Story), 16 camera-invariance checks, zero external requests and zero browser errors.

The exact-viewport artifact includes `report.json`, the screenshot matrix and failure evidence. The four M07 Story screenshots manually inspected above are also represented in the matrix artifact. The six M07 and four M03 dynamic artifacts plus M02's dynamic artifact preserve the live-motion recordings and audit reports.

## Reproducible artifacts

All artifacts below belong to [workflow run 47545152757](https://github.com/riyuewuxing/PhysForge/actions/runs/47545152757) and are retained through 2026-12-19 UTC.

| Evidence | Artifact ID | ZIP SHA-256 |
| --- | ---: | --- |
| Build and test report | 15943675170 | `2541caf67ec777d97c833cf355579a8dbcb1d9d4df8a72e9c029901b69537c40` |
| `/PhysForge/` distribution | 15943356440 | `ad8e441c93e3c85dd56c031b7dbc412cbf114d53662b3eeaec0e7085fe7be95b` |
| Exact viewport matrix | 15943163618 | `404a4b3945d6bc6dc6a23e40b74df1e7c8f82a8ef0d6eafb697e612e1601b6c3` |
| M02 live dynamics | 15942254798 | `ae34cf25a67a5f880845d5bb1ae6f476b09485cb37af0b31211ab9d319d7dc8f` |
| M03 boat / dock winch | 15942479206 | `2e57ae3e9c8db2ba341f5a9f34ece107dc41553af9df2df883f9c800300e8f35` |
| M03 ladder / sliding wall | 15943257918 | `a0c339f5d8f888416c7f2d0e7ec3db14fc4c0c0685c6a23e7935a583889271b0` |
| M03 wedge / vertical rod | 15943262768 | `1a5c4db84de326ca27c3f2fb305d830bad218b510413ed57faba875c7170fe8c` |
| M03 asymmetric dual rope | 15943541951 | `653f6b0f0bf9b089e6cbd541b851ff4f0e421995c5780d10da938990ca6a0706` |
| M07 friction flip | 15943301596 | `61738935e9dce9042a5cb5c73bf94e444f50a761f16be8e39b87c74260a1b475` |
| M07 breakout | 15943187848 | `1a0456bfa62b02d818f6b31ee54038edb1de9db5cdf5441d61c81cfcdd17508c` |
| M07 steady conical pendulum | 15943067891 | `3046ac1e45f82c60b5f942947efc30c36081ad24e01ecc53747a9a82da8b9a24` |
| M07 A-dominant | 15942863137 | `c767dc9e58f0f95476e77e6e82140f0c4d1037c8e4d5671a0b051595bd562565` |
| M07 balanced | 15943337610 | `66b5afc1009da581b9a9d396537a53c1a8369bb81293609695f929b50211328a` |
| M07 resting conical pendulum | 15943585838 | `7555679f1a13d0ddd74ec5fd6fd1d156e30ba3e330b4d35f65ebb3dbeec3870f` |

## Stop state

There are no remaining assigned tasks. All three models are ACCEPTED. This line is STOPPED at the independent branch; no merge to main and no deployment were performed.
