# C3/L6 integration and real-provider evidence boundary

2026-11-30. Cloud candidate only; not release admission.

## Immutable input

- L3: original 36 cases, 21 simulate / 6 clarify / 9 refuse, SHA-256 902fc6f177b97391c0752032b22e2b619189c3c5d6afab613cf25303861b212c.
- L6 core 14 and extension 5 copied byte-for-byte from Luna freeze 193f9ddd7ff4d36e9c6cbfeb455b97823f533b72. SHA-256 8c70c16bd531cd64ff8b4d787723f7bd6ee3b8f0d303ca25f3fc370d8b11ae31 and d45e40ca3e672749a74313615d0af9c8021a70b4fcd6d82f38cc4278cd715ede. Run both through the actual frozen application CLI, not only independent recalculation. Core inventory 50 plus 5 compatibility cases; don't miscount as 55 core.
- L3 scripted physics and boundary tests exercise explicit structured conditions / synthetic untrusted responses. They are NOT actual natural-language extraction evidence.

## Discovered test-discovery regression

Root vitest.config.ts previously excluded scripts/**/*.test.ts, although the AI CI command named the scripts paths. The 2f08698 and fbad4e7 CI green runs did not execute those scripts. The prior L3 21/21 claim lacked direct run evidence. On 7c1165b, the corrected include was verified in job 141770341066: script suites 10 + 17 + 16 + 1 = 44 tests; overall 33 files / 270 tests. L3 21 simulation physics cases and 15 deterministic boundary cases now have direct execution evidence. L6 14/14 + 5/5 actual CLI evidence already passed on fbad4e7 and 7c1165b. Keep the explicit discovery assertion; never certify merely by path in a command or a green aggregate.

## Local, explicitly authorized live-provider capture

The fixed fixture diagnostic in the browser is only a one-request connectivity/extraction diagnostic. For L3 prompt-only capture, the local operator may use:

```
node scripts/capture-l3-provider.mjs
node scripts/capture-l3-provider.mjs --execute batch-001 PF-L3-001 PF-L3-004 PF-L3-031
```

First command is dry-run with no API request. For the second, explicitly inject PHYSFORGE_BYOK_BASE_URL, PHYSFORGE_BYOK_MODEL and PHYSFORGE_BYOK_KEY into the local process environment using a trusted local secret-entry mechanism. Do not paste keys into command arguments, shell history, chat, files or Git. No automatic browser-storage, .env or credential discovery is needed or authorized. Never run live requests in public Actions. Node transport is distinct from actual browser CORS, which still needs local browser verification. Only the 1–6 selected public original prompts are sent; no oracle answer or extra parameters are attached. One request per case, sequential, no retry, stop on first failed request, Ctrl+C aborts. The production adapter's request timeout applies; max 6 requests per batch, check progress after each completion (25 s ordinary / 60 s DeepSeek deadline). Record actual elapsed time separately. Local JSONL is under ignored artifacts/local-delivery/provider-l3, created without overwrite and flushed after each case. The report captures parsed, redacted proposals and local review, not raw HTTP bytes or authenticated provider identity. No credential, endpoint, model name, raw error body or automatic upload; still review before sharing. A cancelled/failed capture is not a pass.

## Semantic review and scope

Do not silently turn the oracle into the provider input. Several original prompts lack conditions used by the frozen numerical reference: PF-L3-002 omits g; 031 omits a numeric initial angle; 013/032 use an implicit film-index assumption; 021/025 omit g; 016 uses fixed model spacing; 023 uses the six-interval sampling convention. Some are fixed model settings or derivable quantities, others need clarification or a visibly accepted assumption. Preserve the original 36 bytes and report the mismatch separately. A truthful clarification must not be "fixed" by injecting the expected number or penalized without reviewing applicability. A separate explicitly context-augmented run is not prompt-only accuracy. For the wrong-model requests 031/032, canonical routing correction must be visible and confirmed. For 019, no guaranteed analytic far-field screen peak.

After capture, a human reviewer compares each original prompt, candidate, required conditions, action, canonical model and normalized values with the immutable oracle. Simulate only after explicitly accepted conditions; evaluate actual engine observations using frozen tolerances. Clarify/refuse may not yield a certified runnable scene. Unsupported reason/ambiguity meaning requires semantic review, not merely checking a status string. Report exact counts, failures, assumption gaps and missing cases. No automatic formal admission, no fabricated user confirmation, no hidden prompt augmentation. Provider/BYOK live results, iPad/real GPU, final release gates remain NOT_RUN until independently demonstrated.
