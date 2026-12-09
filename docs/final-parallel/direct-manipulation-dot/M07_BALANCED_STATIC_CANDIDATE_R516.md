# M07 turntable-balanced static-direct candidate (R516 baseline)

## Scope and status

- Model/preset: `mech-conical-turntable / turntable-balanced` only.
- Isolated candidate branch: `cloud/v4-direct-dot-m07-balanced-static`.
- Exact baseline: `cloud/v4-direct-manipulation-dot` at `6d87808f01745bd931c906cb6ebe39badfb5df7a` (R516).
- Latest audit-script commit: `a022175b45983b5658213db65dd3212626cd3650`; script blob `97a5d6ee389b7f4238124c868f7ea30591d27fb5`.
- Status: **candidate only; browser/build/file export NOT_RUN; no PASS claimed; no ledger promotion**.
- The exact base's `PRESET_DIRECT_PROGRESS.tsv` blob is `3cb174d19e99dd2fa1de4b6317567ef7da342609`: `turntable-balanced` is `NOT_RUN / NOT_RUN`. This row is unpaired.
- R516 work tests `turntable-friction-flip`, not this balanced preset. Existing `turntable-a-dominant`, `conical-pendulum-rest`, and `conical-pendulum-steady` proofs are distinct; no replay is requested.

## Smallest useful proof proposed

The candidate audit performs one authentic direct-object-local scalar edit, `omega: 4.0 → 4.2 rad/s`, in both the Web stage and disconnected standalone HTML. It verifies the live editor button is visible, its center hit-tests to that exact button inside the drawn canvas, the trusted numeric input/Enter event is recorded, the right-side parameter slider/readouts stay synchronized, and the state remains the exact initial snapshot (t=0). It does **not** run a timestep or enter breakout, release, free-flight, conical, or any other M07 preset.

The preset is the ordinary ideal balance with (m_A r_A=2.5(0.6)=1.5=m_B r_B). For each block (i), (Q_i=m_iomega^2r_i), and its inward static friction must satisfy (|f_i|le C_i=mu m_i g), with (f_i=Q_i-T). Thus a common rope tension exists only in
[
Tin[max(0,Q_A-C_A,Q_B-C_B), min(Q_A+C_A,Q_B+C_B)].
]
Using the pinned classroom (g=9.8) and (mu=0.3):

| State | (Q_A=Q_B) | (C_A) | (C_B) | Common (T) interval | Engine-selected (T) | Signed inward (f_A,f_B) |
|---|---:|---:|---:|---:|---:|---:|
| Authored (omega=4.0) | 24.00 N | 7.35 N | 2.94 N | [21.06, 26.94] N | 21.06 N | 2.94, 2.94 N |
| Edited (omega=4.2) | 26.46 N | 7.35 N | 2.94 N | [23.52, 29.40] N | 23.52 N | 2.94, 2.94 N |

At both states (T+f_i=Q_i), the interval is nonempty, and neither body is marked as slipping. Body B sits exactly at its static-friction cap; the audit uses floating-point tolerances rather than claiming extra margin. Since (D=m_Br_B-m_Ar_A=0), the engine's (omega_2) and (omega_3) remain absent and the UI should say `不存在`; this is not a claim of an infinite measured threshold.

## Exact source/readback pins

The script refuses to run if any relevant source differs from the R516 baseline:

- Engine `ad3ee9ea7f677aa238abfbea9b375034755ae83f`; plugin/scalar-group semantics `d7fcabfc4be4132660e06b0ee970d175da068ea2`; authored preset `b36fb867aca047ac2641040b9cf430d0a16a912d`.
- Classroom gravity `09ec52faa39161c005d74ece6d6f991b726c88fe`.
- Direct scalar control `ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8`; Web renderer dataset `a4458f5507ebefcc59c9431e13f552b9f2972bbb`; Web readouts `6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730`; standalone renderer `a8d6c2cbb24f8426cd4c04c4c7a4058a746b5cd2`; exact standalone exporter `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`; shared browser-audit helpers `d16be8bfe52288d66dd30804c570b8ebee7d2c45`.
- Mission `162f76ed669f730ba518f4a67b97b14fbf967c5a`, protocol `28e52c552fee4776e5c916e07c7d6000b98e40ea`, AGENTS `cfd2c004040b43912083fa8cba7821ec5b0942c4`, and the R514 M07 paired receipt `c0266ee0ae683f51b695e95cb7529798d12c852f` were read while scoping this candidate.

## Checks actually performed here

- Exact source file and current preset-progress row were read from the public branch.
- Candidate source was read back from its isolated branch; readback matched the authored 14,723-byte script, blob SHA above.
- `node --input-type=module --check` passed on both the candidate and GitHub readback.
- Independent numeric oracle calculation passed with floating-point tolerance.
- **Not run here:** Web build, standalone export, Playwright/browser interaction, screenshots, Actions/workflow, or full model acceptance. The script expects a reviewed public standard runner with the pinned Web distribution available and emits exact source SHA, export/screenshot hashes, Web/file oracle rows, and a hashed report. Do not count this candidate as paired/accepted until a real run returns those artifacts.
- No product, UI/shared host, workflow, or canonical ledger files were modified.
