# V4.0 Luna Turn 02 — work and timing record

Date: 2026-11-30
Turn scope: second V4.0 Luna work request (L4–L7), following the L1–L3 batch. The historical V3.1 writer log's `Turn 08` belongs to an earlier version/session; this record uses a V4.0-local sequence and does not rewrite that shared log.
Turn T0: `NOT_CAPTURED` when this work request began; no start time is reconstructed. L4's package record independently marks its original T0/T1 missing.

## Package checkpoints

| Work package | Actual T0 | Actual T1 | Actual T2 / state | Frozen SHA / evidence |
|---|---|---|---|---|
| L4 | Not captured | Not captured | Remote delivery completed; exact time not captured | L4 index commit `b2ac1efb3f2cc17085e6fdf96e424a5ea24e3856`; follow-up review is in `L4-DELIVERY-INDEX.md` |
| L5 | `2026-11-30T16:48:25.0253079+08:00` | `2026-11-30T17:08:16.4628295+08:00` | `2026-11-30T17:10:19.7044739+08:00`; remote verified | Substantive freeze `502ea58e87e9bca863eb4db84382c42a04a2cff5`; terminal handoff commit `8e0c397214ee053123af3b4915ecaf694f9f9bbb` |
| L6 | `2026-11-30T17:11:23.4211234+08:00` | `2026-11-30T17:31:27.9760297+08:00` | `2026-11-30T17:33:12.2103172+08:00`; remote verified | Substantive freeze `193f9ddd7ff4d36e9c6cbfeb455b97823f533b72`; terminal handoff commit `61ab921e3fec46cabd9aa750a051c740f5aaf929` |
| L7 | — | — | `DEPENDENCY_BLOCKED`: Cloud has not issued a final integration candidate SHA | Latest observed development head `975aa675d40536fb46586e0a9be1b9f345a53864` is not identified as the L7 candidate |

L5 and L6 package times are wall-clock readings, not estimates. Overall Turn T0 was missed; this record preserves that gap instead of assigning a reconstructed time.

## Watchdog and task status

- No background test, build, browser, export, or integration process was launched. All commands were run synchronously; the targeted reference verifier completed in under one second when invoked alone. Direct `git ls-remote` failed because the local Windows DNS query was refused (`Resolve-DnsName github.com -DnsOnly`: access denied); the GitHub connector independently verified the branch ref, and no session or orphan process remained.
- L5 reused already-frozen screenshots and did not rerun the six-model test suite. L6 ran only `node scripts/parallel-luna/verify-l6-references.mjs` and `git diff --check`; no global suite was run.
- L7 did not start or wait-loop because no explicit candidate SHA was supplied. Real iPad, provider/BYOK, and final browser acceptance remain `NOT_RUN`.

## Final branch and worktree

- Luna branch: `local/luna-v4-parallel-20261130`.
- Final remote head verified after L6 handoff: `61ab921e3fec46cabd9aa750a051c740f5aaf929`.
- The two pre-existing untracked taskbooks remain untouched: `docs/DUAL_TRACK_V4_DELIVERY_20261130.md` and `docs/LOCAL_LUNA_V4_DELIVERY_PLAN_20261129.md`.
- Luna did not merge to `main`, `local/v4-delivery`, or `cloud/v4-development`, and did not deploy. Cloud independently integrated the earlier L1–L4 parent; the L5/L6 updates remain on the Luna branch pending Cloud's next integration action.

## Turn T1/T2

Turn-level T0 is missing as stated above. Package T1/T2 values are recorded in their handoffs. Turn T1 is the completion of L6 review at `2026-11-30T17:31:27.9760297+08:00`; Turn T2 is `2026-11-30T17:40:54+08:00`, immediately after the GitHub connector confirmed the pre-terminal remote Luna head `61ab921e3fec46cabd9aa750a051c740f5aaf929`. Following the L5/L6 convention, this T2 precedes the terminal metadata-only delivery commit.

