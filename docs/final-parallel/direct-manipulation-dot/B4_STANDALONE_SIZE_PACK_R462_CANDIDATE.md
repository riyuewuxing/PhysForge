# B4 standalone size-pack candidate (R462)

## Scope and status

This is a B4-only standalone-export packaging candidate, based exactly on R462 `6d4a06374fb58c7b576d86a016db46cad5d665ac`, on branch `cloud/v4-direct-dot-b4-size-pack-r462`. It does **not** sign off B4 model or preset acceptance. At R462, `builder-mechanics-lab / incline-slide-impact` remains `NOT_RUN` on both Web and disconnected hosts.

The canonical direct-manipulation branch advanced to R463 while this isolated branch was prepared. Its R462→R463 diff contains workflow/docs/audit-only files; this candidate intentionally remains based on the requested R462 source.

## Reproduced failure diagnosis

Public run [48181949855](https://github.com/riyuewuxing/PhysForge/actions/runs/48181949855) successfully completed the scoped Web build and failed during B4 standalone export. Its log points to `apps/singlefile-exporter/b4-standalone-han.mjs:64` inside `embedB4StandaloneHan`, called from `export.mjs:186`. The assertion failed at the unchanged raw HTML limit; the run did not finish its offline browser test, and it reports no exact final byte count.

At R462 the B4 Han face is added **after** `finalizeB4Html` has already run its B4-only lossless WOFF2 packer. The 55,360-byte approved WOFF2 therefore enters HTML as 73,816 base64 characters and bypasses the existing radix85 packing step. Original asset metadata: WOFF2 SHA-256 `8a55c80eddf0e9e4aad7962ff843f7360afc531f`; OFL SHA-256 `6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2`.

## Candidate change

- The B4-only export path stages the same validated Han font before the existing B4 finalizer, then applies the identical strict `< 2,500,000` byte gate to the completed output.
- The existing WOFF2 packer now handles the one optional B4 standalone Han face alongside the expected 20 KaTeX faces. It retains and reconstructs the full CSS face descriptors and exact WOFF2 payload through the same inlined radix85 decoder; no second font decoder or external resource is added.
- The font, manifest, glyph coverage, copyright notice, OFL bytes, provenance hashes, and threshold are unchanged. No global runtime host, physics engine, model UI, workflow, or canonical ledger was changed. `export.mjs` changes only the B4-specific branch ordering and post-pack assertion.
- Added `apps/singlefile-exporter/scripts/test-b4-standalone-packaging.mjs`, a synthetic packaging regression that checks the exact packaged WOFF2 round trip, codec length, retained OFL/provenance and B4-only call order. It is deliberately not represented as a complete app build.

## Verification and remaining gate

- **PASS, source syntax:** `node --check --input-type=module -` on the exact GitHub-read-back `b4-compression.mjs`, `b4-standalone-han.mjs`, `export.mjs`, and synthetic regression source.
- **PASS, codec-only byte roundtrip:** executed the exact encoder and decoder function bodies from the candidate packer against the original GitHub-read-back WOFF2 payload (SHA above). The payload signature was `wOF2`; 55,360 input bytes recovered byte-for-byte; radix85 output was 69,200 characters versus 73,816 base64 characters, an exact 4,616-character payload reduction.
- The committed synthetic regression script itself, full standalone export/build, final whole-file size, actual Web/file browser tests, screenshots, artifact verification, and formal B4 qualification: **NOT_RUN** in this worker task. No Actions were dispatched.
- Do not mark the B4 preset or model passed based on this packaging candidate. Root should run the exact integrated exporter; if the result still reaches the unchanged size gate, retain the HOLD and investigate another lossless B4-only size reduction rather than weakening the limit.
