# PhysForge V4 · Dot 连续施工台账

独立草稿 PR [#237](https://github.com/riyuewuxing/PhysForge/pull/237)。接手基线
`f9b9721d9c9ef48802b7e81384d2b838941a5acd` 相对 T02 交接仅新增总任务书。继续在原 Dot 分支，保留 T01/T02 原证据；未合并、未发布、未改标签。

| 工作包 | 当前状态 | 下一步 |
|---|---|---|
| T02-R | 自检通过：GitHub 8/8，待 Sol 独立签字 | 保留证据；E04 大屏轴短时间重复刻度在 T03 子包补修 |
| T03 | S04 原图、四旗舰和共享布局通过云端定向回归 | Sol 独立目视签字待办 |
| T04–T07 | 258/259 原机浏览器采证，1 项不验；多批事件专项 | 完成其余适用物理事件及画面签字 |
| T08 | `dcd04be` 基础门禁、43×8布局和42项独立离线通过 | 结合逐事件、严格图像与暂不可用设备检查，未发布 |

## T02-R 恢复点

- UHD 必须是大 CSS 视口，而不是高 DPR 的小屏；保留 1280×720 和旧金图基准。3840×2160 的参数栏约 640 CSS px、顶栏约 115 CSS px。
- uPlot 同页跨密度断点时按实际字体调整排版；仅几何改变继续使用原实例。重新绑定图表时从同一物理采样缓冲恢复，未重置模拟时间、预设、频道或暂停状态。
- Dot 云电脑：项目锁文件安装、Web TypeScript、子路径构建、Chromium 158 定向浏览器检查已通过。DPR 1/2 各六次视口变换，暂停样本/频道保留，全屏往返；E04 单杆磁场 1.5→1.6 T 时显示读数、KaTeX 和画布安培力一致（解析值 4.80 N）。GitHub Actions 同 SHA 归档已核实；云电脑检查不等于真实 iPad、投影或 GPU。
- 复验命令：`VITE_BASE_PATH=/PhysForge/ pnpm --filter @physforge/web build` 后 `node scripts/requalification-resize.mjs`。配套工作流 `.github/workflows/v4-visual-requalification-t02.yml`，一次构建共享给六个布局分片及 resize。
- CJK：沿用 runner Noto CJK；产品仍使用合规的系统字体回退，没有新增运行时外链。无系统中文字体的产品环境尚未独立验证。
- 没有创建 Work、Codex 或其他施工会话；使用 Dot 云电脑和公开 GitHub，底层计费 UNKNOWN。

### T02-R 同 SHA 证据

- 源 `6bef7d12b5f19f9fb407f82c68463d5ddb3e02f9`，[Actions 46928473292](https://github.com/riyuewuxing/PhysForge/actions/runs/46928473292) 8/8；[热缩放原图和报告 15633151181](https://github.com/riyuewuxing/PhysForge/actions/runs/46928473292/artifacts/15633151181) 已下载验哈希和目视。dist SHA-256 `04df168371ed9365d6483697a0b243fc8fd1543432ea4b5906364c95852fa0df`。
- 实测 1280/1920/2560/3840 参数栏为 272/336/448/640.125 CSS px；显示字体在退出密度断点后复原。E04 全屏初始可见关键数值。轨迹和局部 Canvas 字体不视为在本工作包普遍达标。

### T03-S04 子包

- 原轨迹最后 241 个外层步长，在 240 Hz 时约一约化时间，确会丢掉早先接近/最近点。改成实测轨迹间隔约 0.04、容量 420，画到真实当前端点；没有改积分器或物理方程。用真实 Canvas 区域与标题/公式 DOM 计算安全区，镜头包含速度箭头但不接管用户手动视图。
- 真实浏览器覆盖后侧加速、前侧减速、圆轨切向加速相位比较，及 UHD 行星参考系。前三者完成初始、接近、适用的最近点邻域和离开、后期、全屏的不同帧（最近点帧是浏览器探测到回升后的邻域，不冒称精确最小事件）。动作和能量/相位的独立门禁见 S04 单测。
- 当前只对 S04 及共有读数安全区做定向改进；全部共同镜头、四旗舰严格视觉、T04–T07 的全预设仍未验收。混合用途模块只验民用再生制动，不改动或测试武器相关场景。

### T03 证据与四旗舰子包

- S04 首个云端候选 `2539b1da23b061f1fe024266c958a5d56309767d`：[Actions 46929339903](https://github.com/riyuewuxing/PhysForge/actions/runs/46929339903)。S04 和 1024×576 真实预设金图任务通过；S04 的 [22 张原图及连续状态 15634405448](https://github.com/riyuewuxing/PhysForge/actions/runs/46929339903/artifacts/15634405448) 已下载验哈希，目视确认 UHD 行星系能辨认接近、转向、离开轨迹。全部布局未通过：两个分片在 CJK 系统包安装阶段超时，不等于已跑并通过布局。下一候选改为在构建任务一次准备带许可和哈希的 runner 字体，再分发给分片，不把字体混进产品或 dist。
- 四旗舰 1024×576 用真正对应场景（E04 单杆、B3 临界角预设、B2 分压小灯泡及 E10 有限螺线管），原图已并排看。参考图不是数值/方向的独立物理 oracle；保留真实电路和首选场景，不照搬不同参数和示意曲线。E10 4K 检查发现图例侵入增大后的标题区，已增加实际区域回归断言并调整图例。
- 共享课堂标记大小仅在大 CSS 视口上按上限增加，E04、B3、B2 先行接入；未假定全部 43 模型都已接入。实际四旗舰浏览器完成 1280/1920/2560/3840 的 16 组、32 张图；相关同 SHA Actions 待核实，定量自动通过不是严格目视金图签字。
- T04 后续：`scripts/requalification-mechanics.mjs` 已准备对 58 个 UI 预设执行浏览器证据扫查，先验证台账和读取真实 Canvas 状态，再验证各模式物理事件。首次试跑遇到另一构建覆盖本地 dist 的 Lazy chunk 竞态，不能算产品缺陷或有效验收；以后使用固定同 SHA dist，不边重建边采图。
- [259 预设覆盖台账](v4-visual-qualification-ledger.tsv) 逐项预建，明确区分采证、真正物理事件证据与目视核对。无证据保留 NOT_RUN。T04–T08 尚未完成。

### T04 · 实际采证启动（尚未验收完成）

- 产品候选：`e01c4f0ac045b1271dd9f03732647743e2cc57f5`，构建及四旗舰复验 [Actions 46930358860](https://github.com/riyuewuxing/PhysForge/actions/runs/46930358860)。
- Dot 云电脑固定 dist 的六分片全部结束：11 模型、58 个真实 UI 预设均完成初始/中间/运行状态/全屏，总计 232 张 PNG、58 条连续状态窗口、零采证失败。现有独立引擎和几何测试实际发现 15 文件、186 项，全通过。已有接触/共速与分离标志作定向断言，未把通用 0.7/2.8 秒采样写成全物理事件认证。
- 增加 `.github/workflows/v4-visual-requalification-t04.yml`，直接复用 `e01c4f0` 的共享 dist 和有许可的 runner CJK 归档，不重新构建。待云端证据回收、58 个预设事件和语义可读性专项审核。

### T03 新候选与 T04 正式采证

- 同一生产候选 `e01c4f0` 的 [共享布局/缩放/S04/金图/四旗舰 46930358860](https://github.com/riyuewuxing/PhysForge/actions/runs/46930358860) **11/11** 通过。CJK 改为一次准备、逐分片验哈希后使用，解决此前两个字体安装超时。四旗舰 16 组有效采证、真实对应 1024 金图留档；严格审美、未接入模型的共享标记和每个物理事件仍不冒称通过。
- [T04 46930691732](https://github.com/riyuewuxing/PhysForge/actions/runs/46930691732) **6/6** 通过，六个归档全部下载并对 58 行、232 张 PNG 验哈希。对等价 Dot 构建逐行打开六组联系表做视觉筛查。弹簧后期跨距大、竖直圆周自由段压缩和摆模型符号偏小仍需针对性复审，不等于整组严格目视通过。
- 现有 186 项独立引擎/几何 oracle 通过。新增 `node scripts/requalification-mechanics-events.mjs <六分片目录>` 对真实浏览器序列核查 191 项实际观测断言，零失败。逐行还有哪些事件未覆盖见 `docs/v4-t04-observed-invariants.json`。主要缺口是追及长期相遇/共速、霍曼第二次变轨、摆完整周期、个别极限边界的事件相邻帧。
- 当前在同产品 dist 用 `T04_MODE=extended` 跑 12 个长窗代表。没有因为时窗长而跳过未见事件，也没启动发布或开新施工会话。

- T04 长窗 12 项采证已完成：霍曼两次变轨和圆化实测、追及两组相遇/共速及安全制动无相遇、两个竖直圆周不脱离场景、大小摆幅/受迫代表的测得周期。小摆幅和解析周期一并核对；帧 SHA 见 `docs/v4-t04-extended-observations.json`。独立审核及逐事件相邻帧仍待。
- T05/T06 已接入同一逐预设采证脚本（92 个电磁/电路预设与 51 个波光热预设），共用 T03 冻结的同一真实 dist；新 workflow 在较晚测试 harness SHA 上验证生产依赖未变、全 dist 哈希不变后才运行。不会将采证自动冒充事件/画面终审。

### T05–T07 同产品采证与边界

- [GitHub 46931703389](https://github.com/riyuewuxing/PhysForge/actions/runs/46931703389)：T04 长窗 3/3，T05 六分片全部通过（92 预设；Dot 的同产品跑采集 361 张图），T06 证据只缺 1 例。T05 23 个现有测试文件实际发现 222 项，T06 13 文件 135 项，全部通过；不把引擎用例替代全部浏览器事件。
- T06 的失败是采证脚本要求特意无效的重叠双缝自行推进。定向复现：单步请求后 geometryValid=0、时刻仍为 0、接收屏采样仍为 0；修正脚本以验证真实拒绝，不降低物理阈值。GitHub 只补这一个场景，不重跑已出的 50 行。
- T07 Dot 样本：57 个范围内预设，初跑 56 项有证据；最后一个 Atwood 的物理终点是首次接触滑轮，原通用脚本错等更大的固定时刻。改成明确识别 atwoodAtLimit=1 并确认未切到刚体内核，定向复跑通过；GitHub T07 六分片重取同产品可审计证据。混合用途模块仅核验民用制动。
- 无中文系统字体属于确定的产品依赖风险：以仅提供 DejaVu 的 Fontconfig 在 Dot Chromium打开生产候选，工作台标题、控件及 Canvas 中文均实见方块。截图 SHA-256 `34d4917519b1d9347cffd4e5f45cc2f7823225f47e16af4ffe48c95dd13833c1`。未混淆为 CI 字体故障。后续可量化最小许可证合规静态字集及 Canvas 接入；任意用户输入仍需系统完整字体，还要复验大小、PWA 及独立离线切片。

### T05 quantitative playback and T08 scoped first preflight

- T05: actual Dot Chromium 92 scenes, 209 captured-trace assertions pass, see [per-preset observed results](v4-t05-observed-invariants.json). These are limited evidence (some rows only verify playback/UI; e.g. topology and detailed ray events are not implied). Reproduce with `node scripts/requalification-em-observed.mjs <report root>`.
- [T06 targeted retry and T07 GitHub sweep 46932343808](https://github.com/riyuewuxing/PhysForge/actions/runs/46932343808) 7/7 jobs passed; invalid-geometry refusal is explicitly accepted instead of fabricated motion. Physical-event and visual review remain separate.
- T08 scoped preflight on production `e01c4f0`: Cloud typecheck, 131 Vitest files and 1,272 passed tests (two mixed-scope files excluded), packs/scenes/vault checks passed. This is not an unrestricted L3 pass; hardware, real BYOK, the cross-viewport model matrix, individual visual and event signoffs have not been certified. GitHub root/Pages offline and real exports are being rerun on this candidate.

### T05–T08 cloud verification checkpoint

- Extracted all authorized T05–T07 archives. Matched 200 unique preset records (92 + 51 + 57) to the manifest and verified the same production build hash and all 756 indexed PNG hashes. With T04 this yields 258 captured presets and at least 988 verified indexed images; the single out-of-scope preset remains explicit in the 259-row ledger.
- Looked at all 18 T05–T07 contact sheets (initial and fullscreen views). These are a first read, not full-resolution label or continuous-animation signoff. Follow-up: E06 deliberately stops drawing the distant source past 4R, which needs classroom context review; B4 Newton cradle late frame shows the last ball well below the other balls and needs end-to-end constraints/camera diagnosis; wave FDTD screen averaging did not begin in several short captures; at T04 M11 small-angle projection leaves lower half mostly unused.
- Added same-artifact [T06](v4-t06-observed-invariants.json) and [T07](v4-t07-observed-invariants.json) numerical checks: 56 + 23 assertions passed. Includes B3 actual critical-angle crossing, T06 caloric and gas closure, real FDTD step/refusal, and measured Compton shift from independent angle formula. Other per-preset physical event checks remain flagged in the ledger.
- [T08 root and Pages 46932757972](https://github.com/riyuewuxing/PhysForge/actions/runs/46932757972) 2/2 pass. On exact candidate `e01c4f0` strict root and Pages builds each verified manifest/SW scope and a real offline reload of M05 without browser/network errors; Pages also produced genuine PNG/WebM and verified page lifecycle; one independent B1 slice built (2109.3 KB). The full offline suite and real hardware still are not implied.
- [T08 43 × 4 × 2 browser matrix 46932816740](https://github.com/riyuewuxing/PhysForge/actions/runs/46932816740) 12/12 jobs succeeded, default or civilian preset across four CSS sizes, workbench plus fullscreen. Collecting artifact-level counts and original-render exceptions separately. No change to production code since the pinned candidate; additional tests and documentation do not qualify later product changes.

### T08 matrix archive checks and M11 follow-up

- Downloaded all 12 viewport matrix archives; verified full build SHA, exact roster, 172 unique model/view combinations, both modes and all 344 image hashes, zero recorded layout violations. This is strong automated geometry evidence for `e01c4f0`, which is now the comparison baseline rather than a grand final sign-off.
- M11 full-screen comparison baseline showed most of the lower stage unused. New model-only fit uses measured title, formula and controls and static bounds enclosing the physical rod and the separately normalized teaching card. The fit never owns the teacher's manual, story, non-ground or scrub camera. Optical and other simulations are not changed by this guard. No changes to M11 integration, numerical parameters or forces.
- Dot build, Web typecheck and 13 targeted engine/geometry unit tests passed. Real Chromium validated 16 actual Canvas cases (four presets covering all three modes × four viewport sizes), measured main rod plus label away from DOM overlays, and exact telemetry continuity across paused fullscreen entry. 1080p small-angle rod now measured 400 CSS px; 4K rod 833 px and its Canvas caption 20.28 CSS px. Exact-commit GitHub rechecks are triggered with the patch.
- B4 late ball was not a fabricated pendulum: the registered scenario is explicitly a finite horizontal rail prototype with no suspension and a 5 m half-length. The last ball can roll/drift off the actual rail after collision, causing the observed late fall. Keep this separate from the pre-edge elastic conservation/last-ball transfer event; the current UI should explain the boundary better and it still needs event-local frame proof.

### Updated candidate dcd04be

- [M11 exact-commit GitHub 46933699078](https://github.com/riyuewuxing/PhysForge/actions/runs/46933699078) passed; [shared UI/flagship regression 46933699060](https://github.com/riyuewuxing/PhysForge/actions/runs/46933699060) also scheduled against the updated production source.
- Retargeted the 43 × 4 × 2 matrix and scoped release-path build/offline/export to `dcd04be82a2567d53cbf9dc66efe8fd833021b2f`. Preflight gains directly archived scoped typecheck/test/Vault/pack/scene results.
- T06 FDTD follow-up: the first sweep did not reach the estimator's physical start. The pilot initially overshot a before-event stop through end-to-end click latency; the probe now pauses within the same browser turn as the observed Canvas field-time threshold. The 6-preset continuation captures before/after the estimator starts for five valid geometries, plus the real refusal on invalid overlap. This is an estimator-onset test, not strict diffraction-angle or steady-state verification.

### Focus tests and separate offline inventory

- Same production candidate `dcd04be`: shared layout/flagship 11/11, four size matrix 12/12, route/PWA+exports 2/2. Exact matrix archives downloaded, 43 entries at each size, 172 unique routes and all 344 image hashes checked. Scoped engineering shows 132 test files and all 1274 assertions passing.
- FDTD all 6 with cloud [3/3](https://github.com/riyuewuxing/PhysForge/actions/runs/46933851530), 33 archived frames checked. Actual five valid before/after windows and invalid-refusal row now point at focused artifacts.
- B4 measured pre/post chain impact with analytic equal masses: initial $p_x=3$ kg·m/s and kinetic energy 4.5 J, continued after transfer with the last ball at 3 m/s; finite rail exit kept separate. [Definitive focused run](https://github.com/riyuewuxing/PhysForge/actions/runs/46934092359).
- Start separate build/open of 42 individual singlefiles with network truly disabled. Test output archives original screen, file and gzip sizes and hashes, not public deployment binaries.

### Offline 42/42 and contact closure

- [独立离线 46934189128](https://github.com/riyuewuxing/PhysForge/actions/runs/46934189128) 6/6 分片成功，实际 network-off 的 file://：42 模型打开、参数面板往返，38 项可播放预设实跑/暂停，4 项当前预设不提供播放，仅复验其参数面板。全 42 PNG 哈希核对，零外部请求和浏览器错误。文件跨度 2,140,261–2,485,590 bytes，最大 B4，未触碰 2.5 MB 已有旗舰约束；检查未产出面向用户的部署包。混合用途整文件不导出。
- T04 更细验预计：四个 M05 切换、四个弹簧分离、两个竖直弧面脱离，Dot 10/10 实际拍摄事件前后，读数核对共速或摩擦反号、分离后压力零、守恒及脱离；CI 汇总在跑。原有严格 M05 定向 oracle 已在 Dot 实际跑通，包括解析有限边缘、图表/读数/Canvas 同时刻与单步不推进终止态；同候选 GitHub 将分开重跑 M05/M06/M08。

- Expanded exact-candidate checks using existing independent model-specific browser oracles in separately bounded jobs, so one timing failure cannot hide which model ran. Each result still needs its actual checks and visual file tuple read before updating a preset status.

- [T04 contact 46934365469](https://github.com/riyuewuxing/PhysForge/actions/runs/46934365469) **6/6** exact candidate (including independent M05/M06/M08 and three contact brackets). Listed 10 affected rows now point to event-neighbor artifact links with 60 image hashes verified. M05 independent oracle includes an actually shortened rail, finite edge at its analytical time, synchronized rendered readouts and chart, and frozen single-step after termination. The automated checks do not substitute for eye review of spring/vertical late-stage camera composition.

### Exact-candidate targeted oracle completion

- [25 individually scoped browser oracles 46934422919](https://github.com/riyuewuxing/PhysForge/actions/runs/46934422919) and [11 modern/thermal oracles 46934527529](https://github.com/riyuewuxing/PhysForge/actions/runs/46934527529) all passed. Along with M05/M06/M08 separately archived, there are 39 distinct named model-specific browser oracle jobs, at the same production candidate (test/docs-only branch steps checked). Each covers the behavior actually present in its script, not every earlier event TODO or strict PNG signoff. Mixed-use browser oracle invoked only the two approved civilian preset IDs; standalone mixed-use artifact remains unexported.
- Reopened full-resolution spring/vertical images: M08 two masses and guide remain visible at a measured 7.256 m separation but the blocks occupy a short vertical band, inherent to the one-axis view; inspect wide late scenes before calling readability satisfactory. M06 longer free segment visibly shrinks the release arc in workbench even though it remains a coherent full trajectory. Consider a separately scaled release-detail inset rather than cropping or physically clamping the trajectory. No additional runtime edits or release until affected gates can be rerun.

- Next unfinished verification is under construction, not handed off as complete: E04, B2 and B3 true-preset focused checks ran in the Dot cloud (6, 9 and 6 rows), with 24 mode-aware law assertions and no browser errors. Added S02 device geometry/channel oracle in the same bounded CI follow-up. Prior exact-candidate Handoff remains an evidence checkpoint only. Do not issue a user-facing acceptance handoff until the full Sol work plan is finished.

- [Follow-up 46937887459](https://github.com/riyuewuxing/PhysForge/actions/runs/46937887459) 4/4 exact production runtime. This supplies independent model-specific checks for the remaining four model families (B2/B3/E04/S02); model-level runner count now 43, but per-preset timelines and visual sign-off are deliberately not inferred. Further E04 same-runtime browser changes check all six real presets against independent analytic time laws and paused state identity. B3 explicitly captures the critical-angle transition; local deep rerun passed and cloud archive will follow. Full contract must be completed before reporting readiness for Sol.

### E04 and B3 cloud artifact readback

- [Actions 46939619081](https://github.com/riyuewuxing/PhysForge/actions/runs/46939619081) passed on test harness source `670274d`; both downloaded oracles agree on unchanged production dist `dcd04be`. E04's six run-and-pause cases have analytic evolution checks. B3 records actual passage from a 35° subcritical state to 47.83° and zero transmission, against a 41.81° critical angle. This is a bracket, not an exact threshold-adjacent time measurement or full B3 event sign-off.
- [Archive digest, all 20 PNG hashes and original measured oracle JSON](v4-e04-b3-deep-evidence.json) verified and indexed; each of the seven relevant ledger rows keeps its original wide-sweep evidence. Full preset timelines, other B3 detail, and strict visual review remain open. No new product binary was built or released in this checkpoint.

### M06 separately scaled release detail (focused candidate)

- When the free flight makes the actual circular track too small for teaching, a workbench inset shows the local arc, the stored physical detachment point and (when construction is enabled) its recorded velocity direction. The panel explicitly uses a separate scale; it does not shift the main camera, constrain the trajectory or alter the numerical engine. Optional placement respects measured scene strokes/labels and avoids reserved screen edges.
- Dot cloud: 21 scoped unit cases, Web typecheck and /PhysForge/ production build passed. Two original workbench renders at 1440×900 and 1920×1080 were inspected with the scope and inspector visible; the card does not cover the actual trajectory. The retained browser state showed release at 0 s, free flight at 2.1625 s and zero normal force. Independent Chromium oracle also passed immediate release, single-step, ballistic follow, both non-immediate contacts, limiting paths, signed rod and manual camera checks, no errors/external requests.
- The dedicated workflow builds its exact commit and reruns both browser oracles with full build provenance and first-screen budget. Artifact readback and updated candidate aggregate gates are pending; no release or visual timeline sign-off is claimed.

- [M06 fixed-source CI artifact](https://github.com/riyuewuxing/PhysForge/actions/runs/47030775960/artifacts/15683832610) on `195e164`: required job passed and all ten PNGs were validated. [Indexed build and PNG hashes](v4-m06-inset-evidence.json) agree with both browser reports. Engineering rerun for all release paths and the shared build is queued on the same runtime; final event and visual coverage remain open.

### Latest runtime release gates and M01 event capture

- Shared build and UI [47031163874](https://github.com/riyuewuxing/PhysForge/actions/runs/47031163874) succeeded at test/docs-only revision `30e208c` over M06 runtime `195e164`. Exact production path/offline/export [47031163780](https://github.com/riyuewuxing/PhysForge/actions/runs/47031163780) and independent offline inventory [47031163835](https://github.com/riyuewuxing/PhysForge/actions/runs/47031163835) also report success; artifact-level readback is tracked separately. Retargeted the four-size all-model matrix to the new immutable shared build.
- The M01 pursuit checks now bracket nine actual UI events across all three presets, with 18 distinct PNGs in the Dot run. Independent position/velocity equations and sampled state verify reaction delay, unchanged safe minimum gap, equality of speeds, positional crossing and the two no-reverse stop locks. Both-braking crosses after B stops, at `(27−√6)/6 s`, not the out-of-phase quadratic root. Dedicated cloud run required before promoting the ledger entries; image sign-off still separate.

### M01 and latest T08 artifacts verified

- [M01 event run 47032112476](https://github.com/riyuewuxing/PhysForge/actions/runs/47032112476) passed; verified report, all 18 PNG hashes and all 9 event brackets against the independent analytic times. Three preset ledger rows now point to this exact same-runtime evidence. The captures do not certify the complete animation or unobstructed labels at every frame.
- [T08 layout 47032112350](https://github.com/riyuewuxing/PhysForge/actions/runs/47032112350) 12/12 on derived same-runtime shared dist `30e208c`: all 172 model/size entries, two views, 344 PNG hashes and no automated issues. [Offline inventory 47031163835](https://github.com/riyuewuxing/PhysForge/actions/runs/47031163835) 6/6 on `195e164`: 42 unique standalone entries, 42 PNG hashes, 2,140,261–2,485,590 bytes, no external requests or browser errors.
- [T08 route tier 47031163780](https://github.com/riyuewuxing/PhysForge/actions/runs/47031163780) 2/2 on `195e164`: root and Pages network-off reload, scoped 1,276 assertions, genuine PNG/WebM and annotation exports. [Verified 21-archive index](v4-m01-t08-latest-archive-index.json) keeps exact source/build IDs and hashes. Physical/visual preset matrix and external hardware remain distinct gates; no release.

### M10 targeted orbital timelines

- Dot browser used exact shared dist `30e208c` with whole-directory digest preserved. Independently verified the real Hohmann second transition in a pair straddling the apogee timestamp, before/after phase, both impulses, and sustained circular radius/energy; first impulse is available only as the preset's actual post-impulse (t=0) view, not a fabricated earlier parking-orbit frame.
- The remaining three true presets were exercised: Kepler equal-time areas at two distinct history windows, escape threshold and actual UI samples on both sides of zero energy, and rotating binary Jacobi invariance validated independently in two later states. Eleven 1440×900 PNGs captured, no external requests/browser exceptions. Representative before/after, escape and binary compositions examined; fullscreen, exact anchor readability in all views and full animation review are not implied.
- Focused GitHub run will archive the original screenshots and report. The per-preset ledger retains prior evidence until its new exact-source archive is fetched.

- [M10 cloud proof](https://github.com/riyuewuxing/PhysForge/actions/runs/47036606662/artifacts/15686425287) passed on exact harness `ea97e13` and shared dist `30e208c`; all 11 original PNG digests and the report were read back. [Durable evidence index](v4-m10-orbit-event-evidence.json) and four preset rows now point to that archive. Fullscreen/full-animation visual sign-off is still separate; the first transfer event has no UI pre-impulse frame.

### B3 direct spectrum and optical control transitions

- On exact shared dist `30e208c`, sampled the actual Canvas stroke directions for all six directly transmitted prism bands. Separate scalar two-interface Snell calculations agree with all angles, and normal dispersion increases from 38.852° (red, 650 nm) to 41.546° (violet, 420 nm). A high-apex test via actual controls shows a reflected path without a fake direct yellow deviation reading. Same runtime; no optical source changes.
- Actual UI also samples the fiber's accepted and leaking launch, the lens real/parallel-at-focus/virtual states, and the double-slit response to longer wavelength and larger separation from independent formulas. Eight 1440×900 frames, four compositions inspected; exact-cloud archive and full visual sign-off pending. No duplication of the earlier interface critical-angle bracket.

- [B3 cloud artifact](https://github.com/riyuewuxing/PhysForge/actions/runs/47038670243/artifacts/15686689116) passed with exact harness `32f9ddd` and unchanged dist `30e208c`. [Indexed original report and all eight PNG hashes](v4-b3-optical-transition-evidence.json) were read back. Four optical rows updated; prior TIR evidence and slab narrow scope remain separate.

### W02 late received fields and an open single-slit finding

- Exercised all five valid real wave presets on exact shared dist `30e208c` in 20 frames, followed by four extra single-slit frames up to 35.96 s field time. At each paused checkpoint verified the internal clock, expected integer samples since the estimator gate, actual averaging duration, finite nonnegative profile, and CFL guard. Reconstructed three **nonoverlapping** interval means from the measured cumulative arrays and sample counts; not merely a comparison of two smoothed cumulative values.
- For the last measured 4-period comparison, central-window profile relative L2 changes were about 7.8% (double slit), 7.1% (fast double slit), 3.4% (obstacle) and 0.28% (refraction); fast vs normal double-slit last profiles differed about 1.2% at comparable dimensionless ages. This does not assert a steady-state diffraction or refraction angle. Refraction verifies the reported wavelength/speed ratios, not a fitted wavefront angle.
- **Single slit unresolved:** disjoint late windows still differ about 44% through 19.15 s. Extending to 35.96 s shows the last three disjoint central-bin means near 0.02784, 0.00423 and 0.02700 (mean square displacement, not energy flux); latest profile L2 change about 80%. Keep this out of steady-state acceptance. Examine source turn-on and cavity/reflection versus boundary absorption with targeted independent checks before changing the numerical solver or display. The earlier actual invalid-overlap refusal remains valid and was not repeated.
- Eight-or-more-period observations do not waive frame/layout review. Dedicated cloud job archives both late-window sweeps; previous ledger rows remain until readback.

- [W02 archived CI run 47041312760](https://github.com/riyuewuxing/PhysForge/actions/runs/47041312760) succeeded for both sweeps. All 24 original PNGs, both archives and both reports were fetched and verified against shared dist `30e208c`. The [indexed late-window evidence](v4-w02-late-screen-evidence.json) retains the single-slit finding as open; successful CI signifies reproducible acquisition, not physical steady state.

### W02 single-slit investigation and narrowly scoped candidate

- [Reproducible NumPy grid experiment](../scripts/requalification-single-slit-source-study.py) independently reproduces the browser center-window sequence and about 80% late drift. Ramping the prescribed source or strengthening/widening just the exterior sponge did not solve it. A damping-only diagnostic between source and wall suppressed the drift but also attenuated the signal. An additive driven sheet with the same outer sponge instead kept a strong receiver profile: center about 0.03495, relative drift below 0.08% at the same late windows. [Measured comparison](v4-w02-single-slit-source-study.json). This supports a hard-source return-wave mechanism; it does not identify every cavity eigenmode.
- Production candidate changes only W02 single-slit prescribed displacement to an additive sheet calibrated against the homogeneous discrete plane-wave relation. Other presets, time integration, wave grid, outer absorbing layer, mask and screen algorithm unchanged. Numerical regression requires finite-state checks, three disjoint late profiles within 3%, and a genuine received center signal. Dot Web typecheck, the 14 existing W02 tests and the new production-engine regression passed. Exact-source browser and updated aggregate gates are required before any pass promotion. Old run remains a pre-change failure record.

- [Exact W02 CI 47044327988](https://github.com/riyuewuxing/PhysForge/actions/runs/47044327988/artifacts/15689869466) passed on production `60a74d5`. [24 verified PNG digests and both report digests](v4-w02-soft-source-exact-evidence.json) bind to the fresh dist. The single slit’s last two disjoint profile changes were **0.152% and 0.221%**, versus the previous final change near 80%; center mean square displacement remained **0.03483–0.03492**. This closes the measured late screen-drift criterion only, not all geometries, refraction angle/visual signoff or unavailable hardware. The older failure and invalid-overlap refusal remain in the record.

### B1 remaining bounded-field presets

- Same exact shared dist `74bdf79` hashes identically to the focused W02 fix build `60a74d5`. Four-size full matrix rebound to the shared artifact from [47047044985](https://github.com/riyuewuxing/PhysForge/actions/runs/47047044985), with latest root/Pages and offline jobs re-running on the fixed runtime.
- Dot real software-WebGL rendered the three bounded-field presets not covered by the old two-case browser oracle. An independent line-boundary chord gives all five rotating exits; intersecting two circles gives all five scaling exits; ray/arc geometry gives the rectangular particle’s actual bottom exit. All three were captured outside-before-entry, inside, at the registered exit stage, at later field-free motion and after paused flat round-trip. Pure magnetic kinetic energy and exact later linear motion were checked without changing the model. The initial local browser lacked working WebGL and supplied no test result; the subsequent software-WebGL run provided 15 PNGs, zero browser exceptions or external requests.
- Representative 3D/2D compositions were screened. Half-space and scaling event labels are crowded around the boundary in flat view, and the orthographic 3D stage foreshortens the orbit; inspect originals and compare projector/other sizes before strict visual sign-off. Cloud evidence and per-row promotion still pending.

- 2026-12-03，W02 改动后的 T08 归档回读：根路径与 Pages [2/2](https://github.com/riyuewuxing/PhysForge/actions/runs/47047044948)，同控制器断网重载、真实 PNG/WebM 和批注导出；1,277 项范围内测试通过。[布局 12/12](https://github.com/riyuewuxing/PhysForge/actions/runs/47047355247) 的 172 项四档组合、344 张工作台/全屏原图和 1 张额外 CJK 探针图均已比对；[独立页 6/6](https://github.com/riyuewuxing/PhysForge/actions/runs/47047045013) 共 42 项（38 启停、4 参数交互）。共享跑批 11/11。详见 `v4-t08-post-w02-archive-index.json`，保留精确源、报告与 ZIP 哈希。这些门禁未代替真机、投影、无系统 CJK 及逐预设签字。
- 同一共享构建的 [B1](https://github.com/riyuewuxing/PhysForge/actions/runs/47047470139/artifacts/15691471107) 已回读校验：三个遗漏预设取得 15 张原始照片及 5／5／1 出界点；出界后速度方向和动能保持，与独立解析几何比较。只提升对应三行的物理断言状态，不予目视签字：半平面/圆形的 2D 标签密集，3D 默认取景投影可能压扁轨迹，需另核。

- E06 增量（待 Actions 原图回读）：之前 H35 已覆盖预设读数、无感生场回旋、零阻尼、阻尼能量闭合及零变化率中性粒子出界，本批不重复。用真实滑块把中性粒子变化率升为 1 T/s，在柱界两侧各暂停拍图，并在另一个带电粒子预设实测柱外两个不同半径。Dot Chromium 预检通过：中性粒子约 1.73205 s 穿界，柱外 B=0 而 E 非零，内外按不同公式趋向同一边界值；带电柱外两时点满足 r|E|=0.64 和功—能闭合。等待同构建 GitHub Actions 摘要与 4 张原图，不先提升台账。

- E06 [增量云端复验](https://github.com/riyuewuxing/PhysForge/actions/runs/47050986787/artifacts/15692592048)通过。4 张 1440×900 原图均按报告校验 SHA-256，ZIP/报告/两段实测状态详见 `v4-e06-boundary-exact-evidence.json`。中性预设用真实滑块改为 β=1 T/s，未冒充默认 β=0；出界约 1.73205 s，前后 B 分别非零与零，E 在两侧按柱内／柱外公式连续衔接。默认带电柱外两时点满足 r|E|=0.64 及感生功—动能闭合。两行仅标定向物理通过，不予逐帧目视签字。

- E05 增量（待 Actions 回读）：复用 H34 已有匀速转杆、圆盘、反向驱动和代表性线框初期观测；补齐双区域方框和梯度圆框实际进入、全入、中间分界／离开及无场尾段。新增独立方框有向交叠几何和圆框角变量积分＋差分验算，逐相位比对磁通、电动势/电流符号、磁阻力、功率和总能量闭合；Dot Chromium 的 7+5 阶段、共 12 张全屏预检通过。以云端原图、报告和同构建核验后再更新台账。

- E05 [云端真实浏览器门禁](https://github.com/riyuewuxing/PhysForge/actions/runs/47054226381/artifacts/15694173710)通过（Linux Chromium，不是实体教学设备）。7+5 相位的 12 张 1440×900 原图、独立磁通／差分电动势与实际结果、完整来源已回读并记录于 `v4-e05-flux-exact-evidence.json`。双区方框的电动势依次为零、负、零、正、零、负、零；梯度圆框依次为零、负、负、正、零。各相位读数符合磁阻功转化为热；不据此认定连续时序、所有峰值或目视通过。
- B1 复看原尺寸区域：圆形放缩出界文字横跨多条彩色轨迹；半平面旋转的入界文字压住入射／弧线接续点；镜头缩略图并非这项确认的证据。矩形代表图更清楚。保留 B1 视觉未签，不把可读文字与教学线条互相遮挡的问题当作物理错误。

- B1 二维事件标签施工：精确求解点与彩色粒子出入界圈不动，文字改用小引线与有边框的短标注，先选择不压轨迹、钉点和宿主面板的位置；紧凑处仍优先避开宿主控件，离屏不伪造钉点。Dot 浏览器确实运行了 3 预设 × 3 视口 × 2 调色板，18 张全屏照片、36 个标注框无轨迹或浮层交叠；1440 原尺寸截块核对了先前半平面与圆形遮挡处。B1 30 项单测及 Web typecheck 通过。GitHub exact-source 构建和原图回读待核；仅二维屏幕标签，不能代替 B1 三维取景、实机或完整严格目视。

- B1 二维标签 [同一生产 SHA 的云端回归](https://github.com/riyuewuxing/PhysForge/actions/runs/47057569600/artifacts/15694189901)通过。18 PNG 原图 SHA 和 36 标注盒逐一回读；原尺寸两调色板重看，半平面接续点、圆形出界的轨迹不再被文字压住。共同构建源 `e9fdce5`，首页 JavaScript 332,103 gzip 字节；未改变三维、引擎和物理钉点。三行仅提升为定向二维标注合格，保留完整视觉待签。
- T08 新候选：[双路径导出/断网 2/2](https://github.com/riyuewuxing/PhysForge/actions/runs/47057641465) 含 1,280 项范围内全过；[独立页 6/6](https://github.com/riyuewuxing/PhysForge/actions/runs/47057641383) 42 页（38 动态、4 参数交互）。8 份归档与 46 张原图摘要已回读，保留在线/断网作用域、导出报告和 HTML 摘要，见 `v4-t08-post-b1-path-offline-evidence.json`。四档矩阵已改绑同一共享构建，未先签字。

- T04 M03 增量（待精确 Actions 原图回读）：不重跑旧 H18/H19 早期关联速度、拉船自定义 75° 和拖拽取景。新增四项默认预设从临界前到终点的连续操作；解析给出船 80° 极限、梯上端及地、斜面端点、双绳最小安全余量 0.06 m，不把有限安全边界当成奇异点。在实际全屏核对临界时间、几何约束与来向速度；退出再点两次单步，状态读数精确保持，不据此声称骤停冲量。Dot Chromium 预检 12 张，GitHub 归档未回读。

- T08 在 `e9fdce5` 重新构建后的 [四档矩阵 12/12](https://github.com/riyuewuxing/PhysForge/actions/runs/47060108941)已完成回读，43 模型 × 四档的 172 个组合、工作台/全屏 344 张原图和 1 张额外中文探针图；逐图匹配报告摘要与实际尺寸，布局脚本未报碰撞。版本化索引 `v4-t08-post-b1-layout-evidence.json` 绑定共享构建和所有 ZIP；与上一候选证据分开，不代替逐预设目视/无中文字体/真实教学设备。
- M03 [四默认预设终点回归](https://github.com/riyuewuxing/PhysForge/actions/runs/47060327943/artifacts/15695918161)在同生产构建成功，12 张原图已读回。拉船 1.62092997 s、靠墙杆 2.45745613 s、斜面竖杆 0.75 s、双绳 0.49276695 s，均与独立课堂几何吻合；入端速度保留，两次试探单步状态精确不变。未用安全终点假装奇异时刻或冲量；四行物理仅定向相位通过。索引 `v4-m03-terminal-exact-evidence.json`。

- T04 M02 增量（待 GitHub 精确原图回读）：六种静力预设真实滑块采样，不把准静态构型当惯性动画。分别补死结可行／奇异／不可行临界、轻滑轮张力、变质量斜面法向、悬绳几何极限、二力杆零轴力与不可达角、固支反力与力矩换号。全屏切换不改读数，不能显示的力不填假值。Dot Chromium 预检 22 张，云端签核前不先提升台账。

- M02 [22 构型云端原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47064386987/artifacts/15699516118)已对档，同一真实生产构建，6 预设全部通过独立方程，4 无有限解状态确实未产出力值。先过全 22 张联系表，另按 1440 原尺寸核对四张疑点：近奇异力三角形趋于共线，半球法向箭头在长标题下余量小，两者不冒充最终目视通过。数据与摘要见 `v4-m02-branch-exact-evidence.json`。
- M07 增量（待精确 Actions 原图回读）：圆锥摆定态实际浏览器连续超过一周期，比对屏幕正投影、张力、竖直分力、相位、周期和动能；分段另保留相位关键帧。用实际滑块 2.5／2.6 rad/s 跨过理论临界，低速竖直分支不显示虚构周期。Dot Chromium 已预检通过，7 张照片；不重跑已有 H26 滑移和盘边测试。

- M07 [云端同构建回归](https://github.com/riyuewuxing/PhysForge/actions/runs/47064782572/artifacts/15698687168) 已回读 7 张原图及完整时间采样报告；圆锥摆代表期 1.745329 s，2.5 rad/s 保持竖直、2.6 rad/s 才有非零圆锥支。证据只提升两个圆锥摆预设的定向物理结论，不替代完整目视或圆盘滑移复核。
- T02-R CJK 风险再现（当前 `e9fdce5`）：浏览器仅安装 DejaVu 时 DOM 和 Canvas 同时出方框；在同一页面断网后只给测试探针注入字体字节，两行文字恢复。两张原图、字体来源及摘要见 [CJK 探针](v4-cjk-probe/study.json)。按可公开、非测试源文件估计：UI 934 字符的简中 Regular WOFF 332,868 字节；加模拟 1,202 字符 424,220 字节，均为静态上界而非完整运行时语言清单。未把字库加入产品、未改包体；使用该 OFL 字源再分发前须保留相应许可、核对改名字体限制，再验 CSS/Canvas、PWA 和独立页体积、断网首开。探针成功不算产品修复。

- E07 增量（待云端原图回读）：不重做 H36 两时点抽检，改为测六预设同一实际播放超过两个周期；逐浏览器物理帧核对有向电压、磁通/相位、RMS、累计热和解析功率。方波的四个升降边沿、锯齿的两次周期跳变分别两侧夹验，累计热不跳降。每个模式留工作台与全屏定格，读取真实数值／图表时间；两跳变保留额外两侧照片。Dot 浏览器预检 16 张且断言全过，后续按 GitHub 归档更新物理台账，不把合成教学波形当发电机线圈输出。

- E07 [同版六预设云端完整波形](https://github.com/riyuewuxing/PhysForge/actions/runs/47067855050/artifacts/15700760540)已核验 16 张原图。实际 Canvas 每个预设连续覆盖两周期以上，合计 388 个不同时间样本，最大间隔 0.05 物理秒；观测四个方波边沿与两个锯齿跳变，电压与独立闭式解、RMS、参考磁通、累计焦耳热和停帧示波器/读数一致。独立教学波形不冒充线圈输出。未以数值时序替代严格逐帧目视、尺寸组合或真机，见 `v4-e07-cycle-exact-evidence.json`。

- M09 球体碰撞增量（待云端原图回读）：只针对课堂球体，一维大碰小实际滑块 e=1／0.5／0 和二维弹性斜碰、擦边、未碰。按实际初始间距与独立接触几何预报碰撞／最近点，两侧和后期各留实际全屏原图；比对冲量、恢复系数、动量、机械能及热增量；擦边不制造冲量，e=0 共速仅限此课堂模型。Dot 浏览器 6 工况 18 张预检通过，不提升台账到最终视觉签字。

- M09 [四课堂球体预设六工况](https://github.com/riyuewuxing/PhysForge/actions/runs/47068210502/artifacts/15701235248)精确构建云端通过，18 张原图回读。三个一维恢复系数工况捕获同一接触时刻及相应热损失；二维斜碰在 0.53 s 有真实冲量，擦边/未碰只报最近时刻、不制造冲量或热量。四条物理定向记录入档，不把该门禁推广到其余模式或完整目视。

- T07 F10 增量（待云端原图回读）：不重做 H60 早期、拖拽或导出，补默认三预设关键时段。实心球滑滚锁定的前后及持续滚动，倒旋球先反向、再纯滚、再越过起点，每处按独立摩擦/运动解析两侧夹验；四刚体默认 25° 后期取景增长、接触点几何与竞速排序保持。Dot 浏览器 11 张全屏预检通过，尚不可当作各视口完整签字。

- F10 [三默认预设云端同构建](https://github.com/riyuewuxing/PhysForge/actions/runs/47070928967/artifacts/15700309601)通过，11 张原图逐一回读。实心球约 0.81633 s 锁定为纯滚；倒旋球约 1.36054 s 反向、1.78814 s 锁定、3.73885 s 返回越过起点，保留各两侧画面；竞速在 2.1/3.6 s 附近保持四者排序和轨面接触几何。联系表已经看过，但后期运动主体较小及运动方向的课堂辨识仍需严审，不能抬成全视觉通过。索引 `v4-f10-rolling-exact-evidence.json`。

- F11 增量（待 GitHub 原图回读）：不重复 H62 短样本；默认高能双摆用真实浏览器跑到 30 物理秒，分别按两球速度与势能独立计算主轨／影子轨守恒，以真实截面过点校验，避免声称长时轨迹逐点可预测。默认耦合振子比对一个完整拍频包络的模态不变量，科里奥利分别测到一整转的惯性系和转动系坐标、速度及惯性力方向。9 张浏览器全屏预检通过，严格视觉仍分列。

- F11 [三默认长时云端同构建](https://github.com/riyuewuxing/PhysForge/actions/runs/47075610061/artifacts/15704227645)通过，9 张原图回读。双摆超过 30 物理秒，通过主轨与近轨各自的独立能量守恒及截面条件；简正模覆盖一个拍频包络，两个模态能保持；科里奥利覆盖一整转，真实读数与两系解析变换一致。只提升三行定向物理完成度，仍未签全部连续目视。见 `v4-f11-long-exact-evidence.json`。

- F12 增量（待云端原图回读）：实际单势垒和双势垒默认波包扩至后期，并用实际滑块另跑双势垒 k₀=2.6。独立以离散高斯及差分能量二次型重算初值，再逐采样核概率归一、能量漂移、势区几何和盒边占据；保留相互作用与分离原图。静态时空图再验 ±0.95 及过去光锥事件，正反变换、间隔与双生子固有时相符。Dot 浏览器 9 张预检通过；占据概率不记为渐近透射，也不声称 k₀=2.6 是共振峰。

- F12 [同构建云端回归](https://github.com/riyuewuxing/PhysForge/actions/runs/47076053013/artifacts/15702699332)通过并回读 9 张原图。三组有限盒波包均比对独立离散初始能量、全过程概率与能量、边缘占据低于门限；三组静态时空间隔均完成正反变换和固有时对照。未将有限时域占据称为渐近透射系数，未宣告共振或严格目视通过。详见 `v4-f12-packet-exact-evidence.json`。

- F08/F09 批量增量（待云端原图回读）：F08 四个实验预设用真实控件更换噪声种子，重算纸带差分和完整 OLS，证明重放可重复而噪声不改理论加速度、截距符号和重钩码曲率。F09 四个预设补有限电表负载下两接法的相反系统误差、半偏法闭合后的分流与趋近、同滑片两接法的独立 KCL/KVL、卡尺和测微器进位点两侧。Dot Chromium 12 张全屏原图预检通过；待精确候选的 GitHub 归档，不先升级八行。

- F08/F09 [八实验预设同构建云端验收](https://github.com/riyuewuxing/PhysForge/actions/runs/47079997898/artifacts/15706476857)通过，12 张原图逐张核验并看联系表。纸带采样、种子复现和独立最小二乘，非理想电表两接法、半偏法、灯泡工作点，以及卡尺 13.00 mm／测微器 6.00 mm 进位两侧均符合定向测试；不把这 12 张当逐尺寸目视终验。索引 `v4-f08-f09-lab-controls-exact-evidence.json`。

- F03 增量（待云端原图回读）：旧 H46 已覆盖九个默认代表，不凭重复截图提状态。用实际滑块补 Na/Zn 光频阈值两边、关光恢复、同频强度倍增、强紫外遏止点两边、四个散射预设的角邻域与 0/180°，用物理常数重算能量、二维动量、质壳及无反冲角定义。五个光电和四个散射共 18 张全屏预检，切换不引入假动画或新读数。经验 I–U 只检查阈值、上界和同频比例，不称材料实测。

- F03 [九个预设同构建光电/散射边界](https://github.com/riyuewuxing/PhysForge/actions/runs/47080500511/artifacts/15705647290)通过，已回读 18 张全屏原图。钠/锌跨截止、关光与恢复、高能遏止和光强倍增均符合各自物理定义；散射角控件及 0/180°边界符合能量、二维动量和电子质壳，正向不造反冲角。九行只提升定向证据，不宣告目视完成。索引 `v4-f03-optical-threshold-exact-evidence.json`。

- O01 增量（待 GitHub 原图回读）：11 个默认预设采样实际送入可见 Canvas 的光学位图，不重复旧读数对公式。空气劈尖的平直周期和微凹/微凸横向畸变，零角均匀暗，牛顿环中心亮暗、密外圈像素滤波，单缝极小、两种缺级与重叠无图均已通过 Dot Chromium。诊断以每帧背景重绘清除旧位图；无效几何不能继承前一预设的图。11 张全屏原图预检无误，严格目视尚分列。

- O01 [11 预设同版云端光学位图](https://github.com/riyuewuxing/PhysForge/actions/runs/47084119564/artifacts/15705854936)通过，11 原图回读。平直劈尖远近扫描一致；有微形变时中心/远区呈实际亮度差；零夹角均匀暗。标准牛顿环中心暗、对照中心亮，密环显示外区滤掉混叠条纹；整数/有理数缺级、单缝极小及无效几何不绘位图，同时保留真实读数。这里只验证送入 Canvas 的一档实际位图和截图，不替代严审所有视口与主题。索引 `v4-o01-raster-exact-evidence.json`。

- W01 增量（待 GitHub 原图回读）：13 预设实际浏览器开播覆盖到达后代表周期，不重复 H40 的启动和预选终点照片。逐采样跟踪左右行波斜率、驻波波节、干涉相位/两次起振，检验移动波源有因果根、超声速两分支、声速无单一前频；用实际波源速度算反时关系而非显示虚构信号。13 张全屏浏览器预检已过，连续状态与严格视觉分别记账。

- W01 [13 预设同构建声波、驻波、干涉与多普勒轨迹](https://github.com/riyuewuxing/PhysForge/actions/runs/47084489600/artifacts/15707998390)通过，云端归档 ZIP、13 张 1440×900 原图及逐图 SHA-256 已回读。实跑记录 1374 帧；干涉前沿按 0→1→2 到达，超声速多普勒出现双反时分支；声速情形未指定单一前向频率。原始帧、参数代表时段与模式已索引于 `docs/v4-w01-trace-exact-evidence.json`，仅记定向验收，非完整互动/视觉签核。定向覆盖 117/258（45.3%）。

- F01 八个热学预设补验（待云端原图回读）：不重做 H44 基线。两种活塞过程在独立算得的临界时间两侧取样（升温脱离约 0.514645 s、降温触及约 2.152022 s），分别追查压力、容积、反力、功、单次事件与 P–V 拐角。三套水银柱预设实际跨越临界倾角，用闭式根独立核对溢后区域及封闭气体物质的量，并明确返回水平是参数重算。三套泵预设补零、首冲程、十次上限及逐次物质转移。Dot Chromium 预检通过，已生成 22 张全屏原图；未核验云端归档前不计入定向百分比。W01 13 张全屏抽样联系表已浏览，主体与分支可见，细标签投影可读性仍未签。

- F01 [八预设同候选云端运行](https://github.com/riyuewuxing/PhysForge/actions/runs/47087940972/artifacts/15709537420)通过，回读 ZIP 与 22 张原图，逐图 SHA-256 和 1440×900 尺寸核验。独立算式的活塞临界事件被实际浏览器两侧样本夹住；两套倾角阈值分别由 −55°/−60°、−15°/−20° 真实滑块夹住，扫回水平守恒的对象是封闭气体，并非已溢出的水银；抽气／打气逐冲程守恒，零次回到初态。索引 `docs/v4-f01-thermal-boundary-exact-evidence.json`。定向覆盖 125/258（48.4%），不计严格完整视觉签核。

- F02 七个热学预设补验（待云端回读）：在三种真实 MD 粒子数/初始速率配置继续运行至 4 物理秒，记录 0–1、约 1–2.5、约 2.5–4 秒不重叠的壁冲量压强、粒子边界、碰撞、总动能及速率分位；这些区间均值不是热浴平衡或真实三维气体压强。四个循环用实际滑块检查压强/体积上下段、卡诺等温和绝热线的逐点几何不变量、曲线数值积分与独立解析功、循环熵差闭合、等温热源等温度这一非法边界及恢复。Dot Chromium 通过 7 预设和 21 张原图；F01 原图联系表已检查，投影下的坐标文字可读性仍不是此轮签核。

- F02 [七个热学预设同候选云端运行](https://github.com/riyuewuxing/PhysForge/actions/runs/47091081071/artifacts/15710798604)通过，21 张 1440×900 原图、逐张 SHA-256 与 ZIP 回读。三种 MD 均分段统计而非累计平均，4 物理秒内总动能与粒子边界满足容差；四个循环补了实控件端点及曲线积分，卡诺 450 K 等温源正确拒绝，500/450 K 恢复 10% 理想效率。索引 `docs/v4-f02-cycle-md-exact-evidence.json`。目前定向覆盖 132/258（51.2%）；完整严格动态与视觉未签。

- B2 九个电路预设补验（待云端回读）：两种 RC 用实际 R₁=14 Ω 改变时间常数，在半倍、一倍、三倍时间常数附近检查端电压、电荷、带符号电流、储能、热量及暂停时示波器对齐。分压灯泡查 KVL/KCL 和四项功率平衡；对照最大输出功率两侧、电桥负／零／正极性、两种非线性负载不同电源、并联旁路与均分、理想短路→有效负载→正确拒绝。此批补足参数/时间窗口，未重复 H8 名义起点，未改产品或宣称完整动画目视通过。

- B2 [九个预设同候选云端验收](https://github.com/riyuewuxing/PhysForge/actions/runs/47093753388/artifacts/15712427291)通过，24 张工作台原图及 ZIP 哈希回读。RC 两路在调整电阻后保留对应的三组时标/示波器样本与能量平衡；分压灯泡验 KVL、KCL 和功率；电桥负→零→正、理想短路拒绝→带载→拒绝保留实际状态，勿把无有限解的读数算作零。索引 `docs/v4-b2-circuit-load-exact-evidence.json`，定向 141/258（54.7%），完整视觉未签。

- F01 严格视觉增量（云端待回读）：同一物理状态成对保存 35 组 1920×1080 工作台／全屏原图，覆盖两条活塞全过程的六状态及其余六预设实际滑块；真实单步、重置、全屏切换保持一致。联系表与 1:1 裁切中能辨识主体与 P–V 关系，但关键阶段名和坐标字偏小，教室投影读距、连续动画及其他交互未签。详见 `docs/v4-f01-classroom-review.md`；不提高严格或定向覆盖率。

- F01 [课堂状态配对云端归档](https://github.com/riyuewuxing/PhysForge/actions/runs/47097331802/artifacts/15714130869)已回读并核验 70 张 1920×1080 原图、精确构建及 35 对状态。不把配对暂停画面当连续视频，不提高严格覆盖。

- F01 可读性修正（新候选本地构建已过，GitHub 待回读）：确认原阶段和轴标题固定 12 CSS px；只改 F01 Canvas 字体层级，真实 1024／1080p／2160p 工作台与全屏样本为 14／18–19／34 px，三种装置共 18 个画面未测得关键标签出界或与其他绘字重叠。热学单测 17/17；两条正反活塞过程录得原生 WebM，并对视频帧和物理时序做对照。未改求解器、不签实际投影；只用同 SHA 新构建走后续云端和离线门禁。

- F01 [字号修正云端证据](https://github.com/riyuewuxing/PhysForge/actions/runs/47100761554/artifacts/15715723273)已回读；18 原图、实际字号、逐图哈希和完整 dist 均核验。T02 同运行 13/13。云端 WebM 虽可解码，但仅保留 43/18 帧，降温实录缺临界之后，不能拿 145 个状态采样当成实录帧；需独立补足实录。T08 三道门禁指向新候选复验。定向 141/258（54.7%），严格未签。

- F01 连续起播原画序列补验（待云端归档）：为避免 WebM 编码器截尾，两种活塞分别在工作台和全屏实际不间断运行，按真实物理时间约 0.1 s 从已经绘制的 Canvas 直接编码 JPEG，在相变发生时另采一帧。每序列实际夹住临界，校验目标温度，保留墙钟/物理时间、阶段、压力、体积与逐图 SHA-256。该证据是有时间轴的现场采样，不宣称 30 fps 连续录像，也不替代投影读距或滚动、缩放等未签路径。

- F01 [四组真实播放帧](https://github.com/riyuewuxing/PhysForge/actions/runs/47103772352/artifacts/15717645358)完成：回读 117 张实际 Canvas 原图，升/降温两方向与工作台/全屏四组都连续取样、夹住卡口分段临界并到目标温度；检查联系表见降温活塞触限后的等容段。这填补云端 WebM 截尾证据缺口，但并非新增 30 fps 连续视频或严格签核。
- T08 同新候选 `d3573e91`：[/ 与 /PhysForge/ 双路径](https://github.com/riyuewuxing/PhysForge/actions/runs/47103565544) 2/2、断网重载、1280 作用域内测试和浏览器 PNG/WebM/批注验证；[单 HTML 离线](https://github.com/riyuewuxing/PhysForge/actions/runs/47103565602) 6/6 共 42 页；[四档 × 两种模式](https://github.com/riyuewuxing/PhysForge/actions/runs/47103565549) 12/12，43 模型、172 对视口组合与 344 张 PNG，另 1 张 CJK 探针。20 个门禁 ZIP 均读回、来源锁定，保留逐档/逐页边界；iPad、真实投影和无中文系统字体的产品覆盖仍未签。定向 141/258（54.7%），严格 0/258。

- E09 [九种 LC/RLC 真实浏览器时域证据](https://github.com/riyuewuxing/PhysForge/actions/runs/47109686651/artifacts/15721521100)通过：当前同一运行构建、1926 个已绘制状态样本、26 张 1440×900 原图，ZIP 和逐图哈希均回读。四个 LC 电荷零点落入浏览器相邻帧括区；欠阻尼有效过零，临界与过阻尼实测区间均单调不换符号；受阻谐振和失谐到后期后验证电流峰值，无损精确谐振保留增长项、无损失谐保留齐次响应、零初态零驱动严格为零。独立闭式轨迹和功热积分核对实际画布状态。详见 `docs/v4-e09-rlc-timed-exact-evidence.json`。T05 定向 37/92（40.2%），总体定向 150/258（58.1%），严格签核 0/258。

- E01 [静电场九个预设的定向复验](https://github.com/riyuewuxing/PhysForge/actions/runs/47110087901/artifacts/15719404652)通过：回读 ZIP、413 个已绘制状态及 27 张 1440×900 原图；实际轨迹点的电势与场分量对照规约化软化库仑式，三点换序后独立重算等势线和运动，全等势不造线。两种异号粒子都在相邻浏览器帧夹住入板、出板，位移符号相反；触板约 0.453553391 s 后时间锁定，不伪造出射；零荷质比保持静止。见 `docs/v4-e01-field-event-exact-evidence.json`；这里不签跨设备、全交互或严格动画。T05 定向 46/92（50.0%），总体定向 159/258（61.6%），严格 0/258。

- E03 [九个预设的完整课堂物理周期](https://github.com/riyuewuxing/PhysForge/actions/runs/47111153206/artifacts/15722331192)通过，1560 个已绘制状态及 27 张原图已逐一回读。方波与正弦四入场时序连续采样，方波四次换向各有相邻帧边界；示波屏偏转覆盖完整扫掠周期，极板预设只有三类触板且全程断光，漏屏预设两次丢光和恢复，接回时实际 Canvas 重新起笔（3 次起笔、304 条线段）；零加速未画光点或余辉。刚性杆摆用独立速度 Verlet 检查位置、转速、反力和能量，零合场、受压分支分别核对。索引 `docs/v4-e03-ac-cycle-exact-evidence.json`。T05 定向 55/92（59.8%），总体定向 168/258（65.1%）；严格 0/258。

- E02 [八个预设、电容参数与油滴首触](https://github.com/riyuewuxing/PhysForge/actions/runs/47111637501/artifacts/15722795746)通过，83 个油滴真实画布状态、12 对物理状态完全相同的工作台/全屏画面（24 张 1920×1080 PNG）已回读。实际扫板距、介质、面积、正负电压并更换电势零点；接地基准改变不改储能和电场。油滴 200 V 静悬，180/220 V 在 β=6 s⁻¹ 分别首触下/上板；另一对上/下触板复核 β=0 与 β=7 s⁻¹，独立解得到约 0.045175 和 0.047687 s，保留碰撞前速度并验证单步不推进。索引 `docs/v4-e02-capacitor-exact-evidence.json`。T05 定向 63/92（68.5%），总体定向 176/258（68.2%），严格 0/258。

- E08 [七预设稳态与无源受端边界](https://github.com/riyuewuxing/PhysForge/actions/runs/47113283565/artifacts/15724101012)通过：39 个真实控件状态和 38 张原图已验。含开路有压无流、并入支路、零线路电阻、并联负载与原边压降；500 V/50 Ω 的临界功率为 5 kW，10 kW 正确拒绝；改为 1000 V 后在 20 kW 再达边界、25 kW 正确拒绝、15 kW 恢复。两临界均不伪造 220 V 母线。四档实际绘字证实同一标题 13 CSS px、受端电压 12 CSS px，从 720p 到 4K 不变；4K 等比例原图中主体放大而文字过小，E08 严格目视暂未签。索引 `docs/v4-e08-grid-branch-exact-evidence.json`。T05 定向 70/92（76.1%），总体定向 183/258（70.9%），严格 0/258。

- E08 大屏补修（云端待回读）：只调整 Transformer Canvas 的 CSS 像素字号与线宽，不动稳态模型、世界几何或导出语义。紧凑保持标题/正文 13/12 px；本轮云电脑实际绘字 1080p 为 17/13、1440p 为 23/17、4K 为 33/23；31 张真实工作台／全屏与投影主题原图的关键字形未重叠或进入宿主遮挡区。类型检查、构建及 E08 单文件 15 测本轮通过；这是预检，不提前签署严格视觉。新产品变更后，T08 需重新与 GitHub 固定生产 SHA 对齐。

- E08 [字号修复精确云端证据](https://github.com/riyuewuxing/PhysForge/actions/runs/47113889436/artifacts/15724620134)已回读：31 张原图和 15 项实际发现的 E08 单测；同源构建确认全屏 13/17/23/33 px 标题与 12/13/17/23 px 典型读数，较矮工作台标题按可用画布为 16 或 22 px。样本未见关键绘字溢出、相互遮挡或撞到公式、标题、控制条；不等同全操作和实际投影。候选生产 SHA `77286f1`，[构建 47113889436](https://github.com/riyuewuxing/PhysForge/actions/runs/47113889436)；E08 和 build 任务已过，其他包按实际结果计。T08 精确锁定的新 [双路径 47114130523](https://github.com/riyuewuxing/PhysForge/actions/runs/47114130523)、[独立页 47114130562](https://github.com/riyuewuxing/PhysForge/actions/runs/47114130562) 与 [四档矩阵 47114130541](https://github.com/riyuewuxing/PhysForge/actions/runs/47114130541) 已启动，待回读。

- E05 六个剩余预设（GitHub 待回读）：三角线框四个面积/切割边界，矩形无重力仅跨入上边界并渐近停下；另四个转动预设扫完整周，区分真实磁通与扫掠量，校验正反向力矩和驱动功/热。Dot Chromium 对本次固定构建已通过，待原图回读后计数。

- E05 [剩余六个预设真实时间轴](https://github.com/riyuewuxing/PhysForge/actions/runs/47114666674/artifacts/15724178005)已归档：897 个画布状态、26 张 PNG 全验。三角线框穿越四个磁场边界、出界磁通归零；矩形无重力只发生首次入界，之后速度指数衰减，未误报二次穿越；四种旋转完整扫一周以上，正反转的电流/力矩与功热闭合。T05 定向 76/92（82.6%），总体 189/258（73.3%）；严格签核尚无。

- T08 新 E08 候选 `77286f1`：双路径重载和实际导出 2/2（1,280 项作用域内 Vitest）；独立 HTML 6/6，共 42 页；四档矩阵 12/12，43 模型、172 组合、344 张原图另附 1 张中文探针。全部 20 个 ZIP 回读，验证源、逐图哈希与实际像素尺寸。详见 `docs/v4-t08-post-e08-exact-evidence.json`；不替代严格目视、真机或完整 L3。

- E10 九预设软件 WebGL 定向复验（GitHub 待回读）：从真实画布状态核对三种线圈及有限直线的独立中点积分；检查匀强磁场完整旋转、荷质比与磁场符号、零磁场/轴向入射和实际全屏状态。连续解析角与 Boris 离散 Cayley 角的差采用配置上限推导，不用速度容差掩盖错误；无磁功与轴向速度单验。未计入百分比。

- E10 [九预设 WebGL 同源证据](https://github.com/riyuewuxing/PhysForge/actions/runs/47117238924/artifacts/15726087703)已归档：276 个真实状态和 36 张 PNG 全验。亥姆霍兹、单环、有限长螺线管和反向直导线与独立数值积分吻合；匀强磁场完整回旋、两种反号等旋向、零磁场直线、平行零受力均在实跑检查，速度模及磁力不做功分别验；同状态进入全屏。软件渲染参数已指定、未存驱动字符串，不算真机 GPU。T05 定向 85/92（92.4%），总体 198/258（76.7%），严格 0/258。

- E06 [五个感生电场／阻尼预设](https://github.com/riyuewuxing/PhysForge/actions/runs/47117824707/artifacts/15724818478)已回读：933 个真实状态及 20 张 PNG。正负荷质比的瞬时感生场与独立采样功积分一致；零斜率实际转完一周且动能不变；双摆用独立中点积分核对角度、角速、阻尼重叠与热量，零阻尼两摆重合。此批未发生柱面穿越；不重复计此前的柱外及中性出界。T05 定向 90/92（97.8%），总体 203/258（78.7%），严格 0/258。

- B1 [磁聚焦与摆线](https://github.com/riyuewuxing/PhysForge/actions/runs/47118757634/artifacts/15727695496)已归档：117 个实际 WebGL 渲染状态、15 张 PNG。五束实际出界计数依次变化，五个到达时刻都夹住独立解析值 0.555071、0.684215、0.805398、0.926581、1.055726 s，落于同一点；另一组实际浏览器越过 π s 摆线尖点，核对位移、速度、势差功与动能，并验证暂停的手动转镜、2D 往返和复位。T05 定向 92/92（100%），总体 205/258（79.5%），严格 0/258。

- T04 M11 六预设与 T06 玻璃砖剩余一项已完成 Dot 浏览器预检，不提前计数：M11 非线性整周期独立用椭圆积分比对，阻尼/驱动用独立细步中点法比对功热；玻璃砖用七个真实滑块组合比对双面直透 Fresnel 功率、主射线实际 Canvas 连续性与侧移。待 GitHub 原图回读。

- B3 [平行玻璃砖七组滑块状态](https://github.com/riyuewuxing/PhysForge/actions/runs/47119412797/artifacts/15729415264)及 10 张原图回读：实测入射和出射平行、两界面相连及有向角，板厚变化所致侧移，用逐画布线段复算；正入射无侧移、折射率匹配无侧移且无主透射损失，斜入射两面直透 Fresnel 功率逐组闭合。T06 定向 51/51（100%），未签全部视觉。
- M11 [六个单摆预设](https://github.com/riyuewuxing/PhysForge/actions/runs/47119412706/artifacts/15727461890)回读 1645 个实际画布状态和 29 张原图；独立椭圆积分周期 2.007243/2.359559 s 均落在观测上行穿零间隔，阻尼耗散/受迫正负功独立核对，并保持零初角平衡与无阻尼线性共振奇点的语义；停态与全屏一致。T04 定向 39/58（67.2%）。
- 此刻定向 212/258（82.2%），严格 0/258；M07 四预设实际浏览器补验已启动云端，未计数。

- M07 [四个平面圆盘预设](https://github.com/riyuewuxing/PhysForge/actions/runs/47119802391/artifacts/15726144445)回读：13 个静态滑块状态、114 个动态状态、9 张 PNG。两种质量半径乘积的主导方向都测到反号、另一侧出现失稳，平衡分支不填造有限极限。真实滑移时两个相对速度相同、绳长始终为 2.1 m；两摩擦档首触盘边后停住，零摩擦解析首次边界 0.845639756 s。定向 T04 43/58（74.1%），总体 216/258（83.7%），严格 0/258。

- T04 下一批云端待回读：M08 的零反力转折不分离、起始不可行即时分离；M09 的人船反冲全过程与零驱动静止；M06 的轻杆完整转动与反力符号、内轨两个切触模式及外凸即时脱离。Dot Chromium 预检通过，未计数。M09 三个以打靶为情境的预设不在本次实际复验内，未运行、未改动也未计过；保留既有 258 分母以便比较进度，不将历史浏览器初筛当成新增验证。

- T04 [M08/M09 弹簧与人船](https://github.com/riyuewuxing/PhysForge/actions/runs/47122589559/artifacts/15731227126)及[M06 竖直分支](https://github.com/riyuewuxing/PhysForge/actions/runs/47122588036/artifacts/15731352196)的八预设、40 张原图已回读。零力转折不误分离，初始不可行则无假吸引力；人船 2.7 s 平滑停止且质心不动，零驱动无伪造周期；轻杆完整转动且可拉可压、内轨临界完整转动和侧点折返均不误脱轨，外凸起始无支持则立即自由飞行。T04 定向 51/58（87.9%），总体 224/258（86.8%）。

- 用户 2026-12-03 调整优先级：主要施工转向实际视觉与完整逐模型验收，定向剩项并行高效收尾；既有有效物理证据复用。F01 新实测八预设均用真实画布拖动、双图层、缩放、平移及复位，1280×720 全屏与 1920×1080 投影主题比对；本轮 32 张预检原图不是严格签核，尤其全屏主体和关键操控点大小仍需改进。图示保持科学比例、不夸大体积，真投影硬件未运行。

- F01 按新优先级开始逐模型收口。旧版 32 张 GitHub 原图及拖动、两图层、缩放/平移等证据已回读。对照确定的是显示密度缺口，不重算任何热学。候选仅将演说标题留在舞台外、相机按等比例填满可用区域，并增大实际拖动控件的可见把手；本轮 41 张云电脑预检（含五组受力图），1080p 实物宽约增 13%，紧凑/投影主题/4K 均有缩放原图与关键字形检查。这不是正式签核：新 SHA GitHub 原图、连续帧和必要的同候选门禁仍待回读。

- F01 第一套模型在云端完成逐预设视觉闭环：同源 https://github.com/riyuewuxing/PhysForge/actions/runs/47124379759/artifacts/15729064820 的 41 张 PNG、https://github.com/riyuewuxing/PhysForge/actions/runs/47124379759/artifacts/15729444554 的 117 帧实播均验哈希和尺寸，人工复看八预设图、4K 原字及四种运动序列。1080p 装置横向跨度实测约增 12.9%；实际拖柄、平移缩放、两图层、适用受力、复位和全屏已对账。旧物理证据复用，按适用条件云端严格签核 8/258（3.1%），定向仍 224/258（86.8%）。真机投影、iPad、GPU 与发布仍未签；实播的时间轴样本不冒称连续 30 fps 视频。

- T08 随 F01 最新产品 `55d9620` 复核：20 ZIP、两条路径、42 独立页、1,280 作用域内测试、43 模型 172 个显示组合及 344 张 PNG＋中文探针均云端回读。索引 `docs/v4-t08-post-f01-visual-exact-evidence.json`。E08 接着补齐其真实画布交互，复用已有稳态物理证据。

- E08 理想变压器与高压输电的七个预设完成逐模型云端闭环：复用已验的有效值、功率分支和四档字体，最新构建的 [28 张 GitHub 原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47125694225/artifacts/15732840342) 回读逐图哈希、图像尺寸、七次真实调参、两图层、教师缩放/平移/复位、紧凑全屏与投影主题。人工复看七种全屏图和原分辨率文字。有效值模型是离散稳态更新，不假造连续动画；不签真实投影/iPad。定向 224/258（86.8%），云端逐模型严格 15/258（5.8%，F01 和 E08），索引 `docs/v4-e08-visual-closure-exact-evidence.json`。
- E03 九预设课堂视觉与真实暂停／恢复已完成 Dot 云电脑预检；177 张连续时间样本/操作截图未回读 GitHub 正式产物，不计严格验收。定向物理仍复用。

- E03 在视觉联系表中发现 1080p 演说的公式旁画布文字一直只有 13–14 CSS px、4K 也不放大，且刻度与余辉在投影主题较细。候选使字体、读数点及线宽按舞台 CSS 尺寸分级，标题与舞台分开，不改摆长比例、粒子坐标、屏幕半径、触板与余辉断点；这一批只提交候选，需回读新构建，不把此前旧画布 CI 算作新视觉通过。

- E03 最新 [174 张原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47127439655/artifacts/15732349832) 回读逐图校验，其中 147 张真实播放帧。九预设暂停后状态不漂移，退出全屏状态不跳，恢复再真实前进。1080p 标注与线条已改善；人工复看发现紧凑全屏的受压刚杆文本仍靠近摆球及低点区，**暂不签**，再做小范围文字定位修正。旧版证据保留作改前对照，不重复原物理验证。
- B2 旗舰开始全九预设实际调参、图层、教师相机、全屏与两个 RC 的连续运动；Dot 云电脑预检 78 张原图，旗舰分压及多拓扑的标注细小待继续回查。并行的 M04 四个课堂小球／斜面／半圆槽案例均在真实画布夹住各自终止，预检 12 张原图；云端 GitHub 正式产物未对账，不计完成。
- 逐模型候选继续修正两处经确认的显示问题：E03 将刚杆状态移出正下方的摆球/高低点通道，文字碰撞按实际放大字高和摆球圆形占位处理；B2 将放映标题留到舞台外，扩大复杂电路读数与分压旗舰 I–U 小图的标注，并增加主电路标签对比。两者均不改物理、路径和真实读数；项目保持严格 15/258，等新构建原图而不是沿用改前视觉。
- M04 四个课堂运动预设 [正式云端原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47128190386/artifacts/15734570461)：12 张原图、206 个实际绘制状态、四个最后正常帧到第一终止帧均定位并读回。落斜面、下半圆槽首次接触、有阻力回地、从右槽口上方越界分别核对；不把越界算成撞击，终态不会继续推进。定向 T04 55/58（94.8%），全局 228/258（88.4%），30 项总余数中 27 项可继续。严格仍 15/258，未签 M04 全交互/全部视觉。
- B2 [旧构建的九预设互动对照](https://github.com/riyuewuxing/PhysForge/actions/runs/47128190386/artifacts/15733987153) 78 张真实证据已回读，其中充/放电连续画布时间样本 40 张；只作为改前对照。后续只重验改动后的渲染与交互，旧物理证据复用。

- B2 全九预设完成逐模型严格云端闭环：[81 张最新原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47129078751/artifacts/15733318076) 与精确构建均已回读。人工检查九套工作台/紧凑全屏、投影主题和旗舰 4K 原分辨率；实际在画布将滑片从 10 Ω 拖至 6 Ω；两种 RC 真实播放 40 帧复看片段；七种稳态以实际参数转变验证。零阻无有限解的警告真实出现。物理证据复用。全局严格 24/258（9.3%，F01、E08、B2），定向 228/258（88.4%）。
- E03 最新 [178 张原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47129077977/artifacts/15735011730) 已逐图核验；正常紧凑模式的摆球与杆状态已避让，九个预设暂停及真实恢复都验证。但真实打开紧凑受力叠层后，受压情形的高点标注仍碰纵向力箭头，斜置情形重力标记距控条过近。保留缺口，未把绿 CI 写为严格通过。
- T08 同候选 `7339382`：[双路径](https://github.com/riyuewuxing/PhysForge/actions/runs/47128888010) 2/2（1,280 作用域测试）、[离线单页](https://github.com/riyuewuxing/PhysForge/actions/runs/47128887963) 6/6（42 页）、[四尺寸／双模式](https://github.com/riyuewuxing/PhysForge/actions/runs/47128887998) 12/12（43 模型、172 档位对、344 原图＋中文字体探针）。20 ZIP 回读原件；真实投影/iPad/GPU、BYOK 仍未签，不等于正式发布。

- E03 九预设正式完成各自云端视觉闭环。新构建 `b3ce8b45` 仅改变等效重力场的近竖直地标注及紧凑受力安全区，真实物理与细节不变。最新 [178 张原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47132809853/artifacts/15739240624)（148 实播样本、三张紧凑受力原图）及整个构建回读。复看 9 个紧凑/投影实测场景、9 条时间带和 3 处原分辨率叠层：杆状态、高低点及受力箭头具有各自标注位置，重力标签留在控条之上。保留零场/受压代表静态动态语义，实际暂停/恢复。总计严格 33/258（12.8%，4 模型），定向 228/258（88.4%）。云端 CSS 投影主题不是实际硬件；CJK 全环境、实机、BYOK、最终发布未签。
- B3 旗舰全六预设启动下一套实际云端审核。预检已覆盖光路图层、工作台缩放/平移/复位、紧凑与投影主题、全反射完整 9.7 s 实播、旗舰 4K、薄透镜在原画布实拖及实/虚切换。手动改入射角会按真实产品关闭扫描，实验重新勾选扫描后才播放，不把静态变化冒充动画。需回读 GitHub 原图，暂不计严格。
- B3 [83 张最新构建原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47134317336/artifacts/15738941589) 全部逐哈希回读，实际50帧见两次穿越临界、薄透镜真实把手1.5→1.1m及实/虚路径均有记录。人工与像素复看发现棱镜主体在紧凑全屏只有160×139 px，在1080p也仅298×257 px，紧凑关键字9–12px；仅有 TIR 的4K原图，不能以其冒充棱镜。未签严格。候选保留实际折射坐标和色散角，紧缩棱镜舞台留白与标签位置、增大可读字级；下一步同构建实测棱镜4K和极端参数边缘，不重复已有物理推导。严格仍33/258，定向228/258。
- B3 六预设完成各自云端视觉闭环：最新 [86 原图](https://github.com/riyuewuxing/PhysForge/actions/runs/47140649702/artifacts/15745541103) 回读、核对六场景、双模式与教师相机；复盘 9.7 s 实际全反射扫描（非伪造视频），薄透镜把手真实拖动1.5→1.1 m，实/虚确实变更。棱镜主体由紧凑160、1080p 298 px增至实测 199、369 CSS px，4K 实测约866×750，两组极端参数和所有原关键字复看。没有更改物理坐标角度。严格逐模型39/258（15.1%，五模型），定向228/258；真实硬件/全主题与最终发布未签。

- B5 四个定向预设 [18 张原图、929 个真实渲染采样](https://github.com/riyuewuxing/PhysForge/actions/runs/47144603602/artifacts/15746121863)：简谐四次过零、开普勒内外拱点，Duffing 与受迫摆通过独立参考积分和功-能校核。两类非法实值域正确止步，运行中越界保留最后有效状态；四预设全屏返回保持原状态。原图、报告及源构建哈希已回读。T07 定向 34/57；全局 232/258（89.9%），严格仍 39/258（15.1%）：单一分辨率只完成抽查，尚未签 B5 严格。

- B4 阿特伍德机和理想弹簧的定向解析动力学通过 [云端真实实测](https://github.com/riyuewuxing/PhysForge/actions/runs/47154587351/artifacts/15750708570)：42 个画布采样、12 张原图全部哈希读回；绳长约束、张力、位移和速度，以及简谐解析解与能量均验证。定向 234/258（90.7%，T07 36/57），严格仍 39/258。E04 初步有127帧和两张1024原图，全屏没有工作台预设菜单，回修脚本而不是改产品；不计完整 E04 视觉通过。

- E04 单杆电容 [四分辨率、两主题、两模式](https://github.com/riyuewuxing/PhysForge/actions/runs/47160108983/artifacts/15753665906)：16 原图与 125 个画布帧已回读，主体/暂停/全屏不互相破坏。实际投影模式杆体约148→691 CSS px，但 B/电容标签始终只有14/13 px，在 4K 过小。已提交只改题签字号及相机估算的候选，等新构建重验，未签 6 个 E04 严格。定向 234/258，严格 39/258 不变。

- E04 新构建 [六预设云端矩阵](https://github.com/riyuewuxing/PhysForge/actions/runs/47169056196) 已逐哈希回读 96 张四分辨率双主题原图、670 个连续播放采样；4K 投影中磁场/电容标签从 14/13 提升到实测 22/20 CSS 像素。次要但必要的双杆速度/受力与不等轨距说明仍小到 13 像素，外力说明 11–13，未签严格，不提升项目分子。定向 234/258，严格 39/258。

- 定向新增 B4 等质量弹性碰撞（61 真帧、6 原图）与半衰期计数（理论期望与固定种子各自核对，481步进/31连续/121重放、4原图）。定向 **236/258（91.5%）**，T07 38/57，严格仍 **39/258**。B4 同次后段在继承的4K分辨率下取样不足，重试两剩余预设时逐案归位，不重复弹性项。
- E04 次要字号第二次 [六预设矩阵](https://github.com/riyuewuxing/PhysForge/actions/runs/47178107220) 已回读96原图、733帧；杆2速度、杆2力、不等轨距说明及外力箭头标签在4K达22px，外力数字附签仍11px；未签严格。

- B4 剩余两预设 [新压力复验](https://github.com/riyuewuxing/PhysForge/actions/runs/47182145661/artifacts/15763237182) 通过定向：非弹性碰撞 64 真实采样，斜面滑动/撞击 105 真实采样，12 原图哈希已回读。逐案从1280分辨率开始消除前案高分辨率继承；非弹性通过瞬时共速和能量变化，未声称永久黏合；斜面只在有效平面接触窗比较转移动量，未把数值边缘当作精确点质点碰撞。定向 238/258（92.2%，T07 40/57），严格仍39/258。


## 2026-12-04 · 05:28 UTC+8 恢复点

- 以台账为准：基础浏览器覆盖 **258/258**，定向验证 **241/258（93.4%）**，严格云端验收 **39/258（15.1%）**；T07 定向 **43/57**。不要把某项物理短时证据、顺利 Actions 或截图齐全当作严格验收。真实 iPad/GPU/投影硬件和系统无 CJK 环境仍未完成；#237 继续保持草稿。
- [E04 数值及场标记复验](v4-e04-field-separation-browser-evidence.json) 确认旧 4K 遮挡闭环：24 组实际交互、两套真实拖动与 21 个场图元测距，最小原图间距 3.3 CSS px。E04 严格项未改。
- [B4 六预设进度](v4-t07-cradle-and-classroom-label-closure-evidence.json)：三种碰撞/斜面标签不再互盖（另有 29 原图、3 WebM），阿特伍德 4K 字号/真实质量拖动已验证，弹簧 84 实际绘制状态中整周期取景不漂、4K 字号 22/20。极端压缩时的构图与阿特伍德紧凑画面仍需实测判断；不能为凑比例逐帧缩放。四球模型沿有限轨道，追加可辨认离轨和离轨后 g≈−9.8000 m/s²，不声称内部冲量顺序或脱离精确时刻。
- [霍尔/电磁流量计](v4-hall-flowmeter-directed-evidence.json) 两项进定向分子，霍尔厚度后续 0.50→0.60→0.50 mm 改字不改 SI，符号仍正确；流量计只测了 1→0.2→1 T，没把 0 T 编造为实测。
- 下批：保持未合并、未发布，先收窄 B4 主体比例和课堂可读性；其余可独立的适用预设继续定向，保留 Archival 数据与实机未知。最新产品 `654f896c5a1fe67cb209222b582a87d549ca19fa`，证据基准分支 `1fc15a19305fe5946504b4cb123fe475544cdebf`。

## 2026-12-04 · 60° 大幅单摆单预设严格闭环

- [M11 大幅非等时预设](v4-m11-large-angle-strict-cloud-closure.json) 完成单预设 A–G 云端验收。完整真实随动周期、紧凑画面、返回 Ground、单步与参考圆开关都有原件。单步只推进 1/60 s，画布、读数与示波器同步且仅追加一个点；关闭只移除参考圆卡片，恢复时画布逐字节一致。真实 CI 失败的原因及其原证据保留，未重写结论。
- 严格 **41/258（15.9%）**，只增加该预设；定向 **243/258（94.2%）**、含限定证据 **248/258（96.1%）**、基础 **258/258** 均不变。其余 M11、O01 紧凑标题、真机、完整发布门禁仍未接受，#237 保持草稿。

## 2026-12-04 UTC · Dot 恢复统一接管（最新入口）
用户明确恢复 Dot，并将所有剩余工程交由 Dot；此前分线排除条款解除。权威任务书 [V4_DOT_UNIFIED_RESUME_MISSION.md](V4_DOT_UNIFIED_RESUME_MISSION.md)。由 Sol 后继基线469fa4f5快进，55/258 strict，203待签；保留原41项历史及有效证据。Luna最新73e20db6、Hydrogen98877a1e，见统一任务书，候选不得重复计数。无main合并、部署、发布。后续以最新统一任务书及实际台账为准。

## 统一接手后 · M10 首批集成检查点

- 以 `adb1ad57` 为施工基线，实核严格 55/258（21.3%），203 待签，九套模型恢复原范围。不重复已签项。M10 只将两份局部代码精确移入隔离候选 `68ee9ac6`，不覆盖共享宿主；本批未把候选写进主施工产品。
- Hydrogen 原 8 个 ZIP、89 组验收图哈希和四段 VP9 回读；四段分别实解码 518、922、398、254 帧，重看四组联系表。新候选七测试文件 142 项和两项类型检查实际通过，新构建入口 gzip 347,772 B。Dot 云机没有可启动的浏览器，本地入口未进入页面；候选 [GitHub 复绑验证](https://github.com/riyuewuxing/PhysForge/actions/runs/47375224853) 已启动、不是新通过。
- 回读抓到旧验收中一项实际漏洞：二体绕转的共线点预期用反号，L2/L3 老区间没有变号，宽像素容差未揭出。生产求解未改，独立正确解、真实圆点测量和受影响视图已纳入新候选 [证据](v4-m10-dot-resumed-integration-checkpoint.json)。不重复正确的连续轨道证据、不把旧错误断言计入签收。

### M10 核验结果及更正（同队列下一步）

- [实测回执与勘误](v4-m10-dot-47375224853-integration-result.json)：GitHub 候选 Kepler 与太阳逃逸的定向浏览器见证通过；霍曼转移在实际进入竖屏、图层保持时，外层公式框比容器多 7 CSS 像素，仍不签。双星已经拍到物理圆点，随后新脚本断言中止。
- 更正上段：旧 Hydrogen 判准的位移向量取“天体位置减检验点”，正号正是吸引方向；我在新脚本只改符号又没反转位移，才产生了错误。独立验算三个共线根：两种正确写法一致。旧物理证据不因这次脚本失误失效。只修携重复核脚本并补霍曼竖屏问题，不重复前两项。

## M10 四预设严格闭环（云端）

[原分支验收索引](v4-m10-strict-cloud-closure.json)将 Kepler、霍曼转移、太阳逃逸、双星四个预设签收，严格累计 **59/258（22.9%）**，剩余 **199**。实际霍曼竖屏公式从 scroll 325 / client 318 修到 309 / 309，公式字号不变；双星 5 个原生绘制中心与正确的独立解析根相符。复用未变的完整连续运动、实际工具交互、3D/Story 证据。新构建 142 测试、七文件，单页隔离导出 2,170,195 B。精确三文件入原施工分支，验证工作流留在隔离分支；不卸下其余门禁，不把云端投影主题写成真实投影设备。#237 不发布、不合主分支。

## M07 大屏直操手柄候选（未签）

实际候选 `5bb7d15c` 只调整 M07 大视口手柄的画法、命中窗和字签避障，不改物理。21 项定向单测、web 和模型类型检查通过。[两项真实原图验证](https://github.com/riyuewuxing/PhysForge/actions/runs/47379327787) 已启动，等 4K 的偏心 20 CSS px 真命中、拖动和连续状态证据，未计通过。已将 M10 四项入账；M03 和 E04 并行，不重复已验证周期。

## M07 六个预设大屏手柄已验收，未计 A–G 严格

[定向证据](v4-m07-dot-uhd-handle-native-readback.json)：同一真实构建，最初两项和其余四项通过。六次从原锚外 20 CSS px 实际拖动，参数与几何 1.5→1.7 m，4K 实际悬浮字为 24px；紧凑命中范围不放大，状态与参数在全屏切换不丢。30 张原图逐哈希，六张原图局部目视。仅 M07 非紧凑布局共享影响，独立代码已入施工分支；仍欠严格的事件连续与 Story 等，59/258 不变。

## 原始连续证据、交互整改与范围

- [M07 历史原片复核](v4-m07-dot-six-compact-video-readback.json)：6 个原始 1280×720 动画，838 个解码视频帧，198 张原图哈希，最大帧间隔 40ms。折返、平衡、外滑和圆锥摆等覆盖按原真实证据记录；切换摩擦方向是独立的真实参数扫掠，不冒充录制的播放过程。未把大屏样式变化当成旧证据全部通过。
- [M03 船模型证据](v4-m03-dot-boat-story-follow-native-readback.json)：生成分镜 1/4，暂停真实 Step 和 uPlot 1→2→3 样点同步，随动锚点不漂移，退出恢复相机。未签其余分镜或工具动作。
- [S04 连续原片](v4-s04-dot-trailing-native-47381995284-readback.json)与[暂停、图层及首个分镜](v4-s04-dot-paused-47384100952-readback.json)独立复核。随后[两个滑块实际修复](v4-s04-dot-range-coherence-47384622571.json)：两个掠飞预设均从与物理状态一致的 b=0.38 和 μp=0.16 起，键盘一格后为 0.39 和 0.17，选择预设准确恢复；默认值与模型不动。
- 严格验收仍 **59/258（22.9%）**，剩余 199。云端证据不冒充物理设备或 BYOK 实测；未合 main，未部署或发布。

## M07 分镜遮挡及 ω 控制真实修复

旧版的六套生成分镜均可实际导航并暂停，但原始 4K 图证明公式卡遮住双体轮扫图右侧终点，另有 A 主导预设实际 1.72 却显示为 1.7。新构建在宽横屏、分镜、M07 双体且显示扫图时把公式单独停靠；四条实际图形右边缘到公式留出约 467 CSS px，两个圆锥摆及紧凑六预设保持原状态，退出分镜恢复普通演说。角速度范围改为 0.02 可精确落位；实际键盘 1.72→1.74→复位 1.72，真实物理速度同步。两套类型检查、22 项针对性实测及 5 张新的原图通过。详见 [收据](v4-m07-dot-story-dock-47386679849-readback.json)。未计 A–G 全验收，严格仍 59/258。

## M03 船预设严格云端验收（单项）

[固定证据](v4-m03-dot-boat-strict-cloud-closure.json)：推进 `boat-dock-winch` 一项，严格累计 **60/258（23.3%）**、剩余 198。复用无相关变化的 `b1066fd4` 原始 16 格与 21 图并逐哈希目视，以更新同依赖的跟随/图表、两层、分镜、原实际测量导出及单文件离线输入作为补证。历史连续原件 98 张＋97 真状态，停止时刻独立误差 1.43e−10 秒。标准 CJK 云端环境下同一个离线 HTML 已展示正常中文；不含 CJK 的环境实测方框字仍是共享风险，不予签通过。M03 其余三预设、真机、BYOK 和整体 L3 不增加签收。

## M03 梯杆预设严格云端验收（单项）

[精确夹具与验收](v4-m03-dot-ladder-strict-cloud-closure.json)：旧分镜第 2 镜实际截掉速度空间标题，修复只影响 M03 原生无镜头梯杆分镜且处于 Ground 的自动演示路径。1280/4K 原图中同帧比例标题完整，1↔2 返回相机正确，用户滚轮的视角随后保持。真实 3.000m/55° 与导出、层、参数、离线输入已核；完整运动 149 样张、148 实际状态，几何和终点复算一致。严格 **61/258（23.6%）**，剩余 197；楔面和双绳未签，外部硬件与全局 CJK 仍未合规格阵列。

## S04 后侧掠飞预设严格云端验收（单项）

[核验报告](v4-s04-dot-trailing-strict-cloud-closure.json)：原生接近／最近点／离开／晚期，真实2倍速、参考系、图层、缩放平移复位、图表单步和分镜，恰当的归一化 LU，三大尺寸保持及4K轨迹标签修整；原生下载 SVG 1,555 B 并核真离线 HTML 的 1/60 次单步。仅新增 `slingshot-trailing-speedup` 一项，严格 **62/258（24.0%）**，剩余 196。前侧和交会对照只保留定向证明，不增加严格签收。

## M03 标准斜劈严格云端验收（单项）

[验收记录](v4-m03-dot-wedge-strict-cloud-closure.json)完整覆盖标准 37° 预设：46 真状态复算、48 张原生动态帧、0.75 秒真实终点、4K 分镜修复、交互和实际 SVG 印刷。严格 **63/258（24.4%）**，剩余 **195**。自定义 15° 的独立标签拥挤仍单列，目前同一机械线在隔离验证。

- [M07 两圈原片](v4-m07-dot-cone-two-period-native.json)：原 75 状态门禁保留，本次 76 真状态、297 解码帧，含两完整转动周期。两项真实暂停、示波器与跟随返回通过。圆盘黑白导出分两次按真实图修复碰撞；见[导出验收](v4-m07-dot-print-lanes-native-review.json)，不计严格 A–G。圆锥摆独立离线路径正在复查。
- [E04 R3 证据回读](v4-e04-dot-capacitor-r3-raster-readback.json)：两通道、WebGL、状态和相机恢复已实测；原 14px 检测失败保留，原图导体中心实为 524.5px 不变，进入只针对真实导体连续跟随的复验。没有扩大签收。

共同边界：没有合并主分支、部署或发布。没有真实 iPad、GPU、投影仪、BYOK 或全局 L3 验收；无系统 CJK 字体仍是独立风险。

### M03 自定义 15° 印刷已定向修复

[实测记录](../simulations/mech-constrained-velocity/V4_M03_WEDGE_CUSTOM15_PRINT_RECEIPT.md)：真实导出下方 v/vₙ 从重叠 2.19 SVG px 改为余量 8.30；20 个向量/几何节点、其余14处文字与视图尺度不变。37° 真实预览与下载逐字节相同；75° 输出对照未改变。仅此边界，不增严验项或宣称全角度通过。

### E04 单杆电容严格云端验收（单项）

[验收记录](v4-e04-dot-capacitor-strict-cloud-closure.json)：实际跟随中杆在地面位移 1.013 米，17 次连续真实采样的屏幕中心都为 524.5px；对照切换时差 76px。补齐真实 WebGL、示波器与返回，复用 20 原图及 97 帧原片。严格 **64/258（24.8%）**、剩余 194，只签单杆电容；单杆电池仍为独立在做，不签真机或 L3。

### M07 定态圆锥摆严格云端验收（单项）

[原生验收](v4-m07-dot-steady-cone-strict-cloud-closure.json)：16 布局原图与既有交互、两完整周期实际原片、真实 SVG 和离线 1/60 同步，标题分母加明确括号；大屏原始暗底导引文字对比约 3.78→12.15。严格 **65/258（25.2%）**，剩余 **193**。不扩大到另五个 M07 预设、硬件或者全量 L3。

### M03 双绳与 O01 零接触新增定向整改

- M03 双绳的 [Story4](v4-m03-dot-dual-rope-story-native-layout.json)、[显式尺恢复](v4-m03-dot-dual-rope-ruler-native.json) 及[黑白原始导出](../simulations/mech-constrained-velocity/V4_M03_DUAL_LUNA_A_RECEIPT.md) 均有真实前后证据。默认图表、跟随、参数、终点、离线均保留原件；等待只补独立非默认通道，未加严格项。
- O01 零角平行接触 [紧凑标题与五个刻度](v4-o01-zero-contact-title-native-47400993214-readback.json)：旧实图存在标题碰撞，原 16.32 CSS px 重叠复验为 4 px 净距；五刻度对齐、图场和物理轮廓维持。14/14 单测、真实 2048×1152 原图；非全模型验收。
- E04 单杆电池 [未编辑的原始动画](v4-e04-dot-battery-native-video-47398841064-readback.json) 已读，493 真视频帧。另实查出紧凑标注和印刷正负极边界，专项线单独修复；本轮不计严格。

### M03 双绳与 M07 静止圆锥摆分别严格签收

[M03 标准双绳](v4-m03-dot-dual-rope-strict-cloud-closure.json)：真实终点、前后原件、4K 分镜/尺恢复/印刷、非默认 A/B 通道均闭环。显示模型在明确 0.06 m 安全裕量处停，没把它写成绳长刚好相接或推断张力。
[M07 竖直静止](v4-m07-dot-rest-cone-strict-cloud-closure.json)：真实进时但零半径、T=mg 且无周期/假轨道，原生 SVG 与离线图表证实。严格累计 **67/258（26.0%）**，剩 191 项，只签两行。未作全局硬件/CJK/BYOK/L3 正式签收。

### E04 单杆电池预设严格云端签收

[逐项 A–G 证据](v4-e04-dot-battery-strict-cloud-closure.json)：修正印刷电池极性、紧凑磁场标记遮挡和通用受力说明覆盖速度的问题。已复看真实连续原片、工作台／全屏视觉、两类相机、示波器／3D 返回和实际离线单步复位。严格累计 **68/258（26.4%）**，剩 **190**，只签单杆电池。真机、BYOK 和最终 L3 仍未签。

### E04 零阻单杆接电容器、恒力驱动预设严格云端签收

[逐项 A–G](v4-e04-dot-ideal-cap-strict-cloud-closure.json)：修复紧凑安培力字签、通用受力叠层和原生 4K 速度字签三处实测遮挡。4K 矢量控制虚线与字形净距 11.73 px；复用实播、公式与运动、示波器、3D、印刷及真实离线单步证据。严格累计 **69/258（26.7%）**，剩 **189**；不扩大到 E04 其他预设或全局 L3。

### M07 摩擦反向圆盘预设严格云端签收

[逐项 A–G](v4-m07-dot-friction-strict-cloud-closure.json)：补齐真实单文件和 T/K 双轴重合线的可辨性，验证物理量未改；复用原全周期实播及真实 4K 分镜、交互和印刷。严格累计 **70/258（27.1%）**，仅签本预设，剩 188；不推及其他圆盘、真机及全局 L3。

### M07 圆盘突破预设严格云端签收

[逐项 A–G](v4-m07-dot-breakout-strict-cloud-closure.json)：实际离线从首次失去静摩擦可行性到 A 侧到边并停止，补证动态 T/K 双轴实际可辨和印刷字形净空。严格累计 **71/258（27.5%）**，剩 187；仅签此 stock 预设，真机与全局 L3 仍未签。

### M07 圆盘平衡预设严格云端签收

[逐项 A–G](v4-m07-dot-balanced-strict-cloud-closure.json)：真实共同转动，A/B 均为 2.940 N 向内；不存在有限反向或失稳门槛。补齐实测单文件双轴和印刷重字，复用完整实播。严格累计 **72/258（27.9%）**，剩 186，只签当前 stock，不签真机或全局 L3。

### M07 A 主导预设严格云端签收

[逐项 A–G](v4-m07-dot-a-dominant-strict-cloud-closure.json)：弱摩擦方向按真实符号显示，不夸大箭头；核验越过方向切换时绳长及无滑移条件，补齐真实双轴与原生印刷。严格累计 **73/258（28.3%）**，剩 185；未签真机与整体 L3。

### B4 两个原厂碰撞预设严格云端签收

[等质量弹性](v4-b4-dot-elastic-strict-cloud-closure.json) 与 [完全非弹性](v4-b4-dot-inelastic-strict-cloud-closure.json)：实测中档尺寸挡板停止遮挡质量提示，保留真实往返弹跳或右壁近停，补齐真实质量拖拽、质心、直尺 2.400 m 与离线控件。严格累计 **75/258（29.1%）**，剩 183；其他 B4、硬件、BYOK 与全局 L3 未签。

### O01 光栅三阶缺级原厂预设严格云端签收

[逐项 A–G](v4-o01-dot-grating-stock-strict-cloud-closure.json)：紧凑分镜与 1920/2560/4K 原生画面通过本预设检查；独立支持 d/a=3 的所有六个可见缺级。真实改波长重绘，光栅本身为静态，未把静态分镜当作实播。真实单文件、恢复与印刷已检查，最终导出修正不改变 stock 像素。严格累计 **76/258（29.5%）**，剩 182；其他 O01、真机、BYOK、全局 L3 不计入。

### M11 零初角单文件参考卡修复已集成，暂未签收整行

[原始交接及证据](../simulations/mech-shm-resonance/V4_M11_ZERO_LUNA_A_RECEIPT.md)。Dot 实际验 ZIP、回读两张同源 PNG 及可运行 HTML。原生零角只画一个静止点，真实 1° 出现圆；13/12px 标签、与杆标题 12 CSS px 间隙，卡片矩形外零像素变化；复用实际静止时钟与 2° 全 Canvas 阴性对照。只合入模型、再现脚本和原图来源记录，专用旧分支 workflow 不激活。网端分镜、相机及适用操作待核定，严格仍 **76/258**。

### B4 理想弹簧振子：当前原图及真实刚度控制补验

[真实四档原图与操作回读](v4-b4-dot-spring-47414704936-native-readback.json)：4K 速度/模型状态实画 22/20px。真实指针 k=20→40 N/m，ω 显示 6.325 rad/s，暂停单步的位移和速度符合解析关系；连续一周期沿用原件。分镜、离线和其余适用操作未闭环，严格计数仍 **76/258**。

### O01 零夹角：正式候选已修分镜与真正适用的公式

[云端原件与回读](v4-o01-zero-contact-47415737501-story-formula-readback.json)：原分镜轴字压过轨道 8.07 px，现到轨道中线 17.89 CSS px、到五刻度 11.89 CSS px。数值和公式同时显示 h≡0、相移 π/0 与强度 0.00/1.00；真实拖正角跨零会切换，牛顿与光栅仍原样。补验当前生成单文件前不签，仍 **76/258**。

### O01 零夹角原厂预设严格云端签收

[逐项 A–G](v4-o01-dot-zero-angle-strict-cloud-closure.json)：真实文件离线检测明暗各自相移、统一公式及零时钟；结合分镜、物理场、真实波长拖动、可见图层、相机及 SVG 的既有完整证据。只签零角一行，严格累计 **77/258（29.8%）**，剩 **181**。真机、BYOK、最终 L3 未签。

### W01 行波首镜已去公式遮挡并保留真实预设身份

[云端 1280/4K 原图与验收回读](v4-w01-stock-story-47416855504-dock-readback.json)：4K 左端由画布外转为画面内 x=219.25 px，实测两端青色波形均可见；1280 保留完整 ±4 m。真正分镜切入和退出后保留原厂预设名，物理状态完全相同。尚待原生印刷与 file-only 字形的中心轴最终修复，严格仍 **77/258**。

### B4 弹簧振子：分镜、两图层、双通道及实际离线补验

[原件及回读](v4-b4-spring-47417157961-story-file-readback.json)：第 6 镜真实选中，两个图层在相同物理态精确恢复；真图表换 A 不改 B。实际生成离线文件八单步符合解析运动与能量守恒，复位与重载准确。仍保留印刷和适用相机/直尺证据缺口，严格 **77/258**。

### W01 横波首课例的原生印刷和离线标字已集成

[原件与范围](v4-w01-dot-final-print-file-readback.json)：SVG 与单文件中 0 与竖轴的净空分别 8.56 SVG px、6.5 CSS px，原 0.60 与 −2 字符已离开真实波形。保持曲线、刻度线、参数和其他预设，原始截图及远端归档已回读。继续核实整周期画面与同步证据，严格仍 **77/258**。

### B4 理想气垫弹簧、W01 横波坡度法分别严格云端签收

[B4 逐项 A–G](v4-b4-dot-spring-strict-cloud-closure.json)：实测直尺 2.265 m、相机复位和实际印刷，复用真实周期、分镜、参数和离线。 [W01 逐项 A–G](v4-w01-dot-slope-strict-cloud-closure.json)：完整真实录像已解 183 帧并目视，补看当前 2560 两张原件并复核画布端点；此 2560 工作流因旧自动逻辑断言互相冲突而保留红档，未把整任务冒称通过。严格累计 **79/258（30.6%）**，剩 **179**；不升格其他预设、真机、BYOK 或最终 L3。

### E04 原厂双杆安培力字签净空补修

[原件与回读](v4-e04-double-stock-47418877540-force-clearance-readback.json)：1280 实测工作台和两幕真实定格的力字均避开 21 个磁场叉号。普通工作台返回确实保留原厂预设名。电流层像素精确还原和当前双杆单文件仍单独待验，严格 **79/258**。

### E04 电流层真实恢复与边栏合成差异已分开

[双路径原件与读回](v4-e04-double-stock-47419241925-current-layer-readback.json)：冷截图中场景完全复原，变化仅来自面板滚动；独立新场景的整个原始 Canvas 经可信开关逐像素同一。旧原始 RGB 不一致仍保留，不猜原因。严格仍 **79/258**。

### M11 零角真正印刷与工作台单步原件已整合

[原件与回读](v4-m11-zero-47419395656-print-step-web-readback.json)。实际打印两个标签可读，除真正零长度空弧外不丢几何；真实单步读数 9.800 N，原生双轴两点为零，摆杆、摆球、参考点未动，不推断周期。共享分镜及尺寸余项仍待，严格 **79/258**。

### E04 无外力双杆当前文件离线原件补验

[单文件实际回读](v4-e04-stock-double-47419525624-native-file-readback.json)：真实 1/60 秒电流从 3.6 到 3.51990445 A；真实图表改变电流通道后另一速度通道和物理态不变，真正离线、复位和重载通过。双杆较大画面、真实手动 3D 支持在继续核对，严格 **79/258**。

### M11 零角第 5 镜紧凑与 4K 真画面修复

[原件和审阅](v4-m11-zero-stock-47420043602-story-readback.json)：1024/1280 真杆长约 179.77/252.71 px，参考卡标题变为 10.31/14.49 px；4K 真实零角图放大至约 832.54 px 杆长，完好避开面板、题头与控件。进入实际 2° 后再到零角，不冒称选择器保持原厂名。保留已验印刷和真实单步，不扩大到其他镜。严格仍 **79/258**。

### E04 光滑双等距导轨无外力原厂预设严格云端签收

[逐项 A–G](v4-e04-dot-double-momentum-strict-cloud-closure.json)：复用 512 帧原生连续播、三镜真 3D/热量/共速近似事件及真实 SVG；另闭合 UHD 双力字、真实手动轨道、两图层和离线。4K 最紧力字离实际磁场笔画 6.77 px，只签该原厂预设，严格累计 **80/258（31.0%）**，剩 **178**；真机/BYOK/全局 L3 未签。
