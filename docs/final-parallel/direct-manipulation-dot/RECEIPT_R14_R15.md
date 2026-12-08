# R14/R15 direct-manipulation scoped browser receipts

No formal or full-per-model signoff. Approved public isolated Chromium fixtures only; other presets, viewport matrix, physical devices/GPU and comprehensive visual acceptance remain open.

| Source | Evidence | Verified scope |
|---|---|---|
| `090c7373fcdeabb434e8aafbf04a98f9bf0c74dc` | [Run 48016223612](https://github.com/riyuewuxing/PhysForge/actions/runs/48016223612), [web ZIP 16147917510](https://github.com/riyuewuxing/PhysForge/actions/runs/48016223612/artifacts/16147917510), [file ZIP 16147073297](https://github.com/riyuewuxing/PhysForge/actions/runs/48016223612/artifacts/16147073297) | Both jobs succeeded; 16 scoped assertions (five explicit direct-test files, Vitest suite grouping separate). B4 Atwood actual local hanger input 2.5 kg, measured 14.000000000000002 N against 2 m₁m₂g/(m₁+m₂) = 14 N with m₁=1 kg and g=9.8 m/s²; at the initial epoch in both web and file browser. Offline HTML 2,491,676 bytes. |
| `b604cbd97a760af07d9b64363978e34fd5b22197` | [Run 48016325837](https://github.com/riyuewuxing/PhysForge/actions/runs/48016325837), [web ZIP 16146708818](https://github.com/riyuewuxing/PhysForge/actions/runs/48016325837/artifacts/16146708818) | 27 scoped assertions. E10 browser touch actually ray-picked the visible particle sphere, then applied v⊥=1.8 m/s locally. Independent hypot(1.8, 1)=2.0591260281974004 m/s matched rendered-state sample. Selector absent both running and paused beyond t=.05. No physical device or offline 3D claim; other 3D targets and modes open. |

All three archive digests and CRC verified, browser reports parsed with no errors, four PNG hashes matched the report; manually viewed the exact B4 web and E10 post-application originals.

- B4 web ZIP SHA-256 `c1f7ecb1c2784fd687dfcfc7f1a0b78e3b13c4d2bcd59c2c57dda56c09b93950`
- B4 file ZIP SHA-256 `8f7e0e4ebf50b7778cf8a1d67b20d1e8a4b20daa41022325fe5df7832b7ef77c`
- E10 web ZIP SHA-256 `ee43e69d80940a1404f3d43feac8a97f850a899ca4e8afefbeb39415cf37c872`

Cumulative representative browser coverage at these pins: B3, W01, B2, E09, B1, M02, M03, M05, E02, W02, O01, B4 and E10 = 13/42. Strict full-per-model direct acceptance remains 0/42.
