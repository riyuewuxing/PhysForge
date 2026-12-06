# Chat02 回归记录（Turn 1）
固定产品 1c5cc8c1af52b80a4991894d48f4083a08fdcf32；已验证产品 fb89abb64a7439a6df610865c0efc0e46de30ce2。详见 t01-receipt.json。

| 问题 | 实修及边界 | 防回归及实际证据 |
|---|---|---|
| S01 全局样式压缩示波器，原真实采样高度门禁失败 | 878dfd4014c2f6b54ecbef2ccbf204dcc6574338，index.css 仅 S01 model-id 且宽屏横向 min-height:152px，不放宽门禁 | 47665032332 红保留；47665912422 真实运行/原图成功，已复看修后 S01 trapped workbench |
| S01 不相关控制项混杂 | 2d10f1ccdbe9e1c1d4d6ffed68e5cf233da6c825，仅模型 getParamFields | 新增模式字段、独立磁喉首次穿越及五秒环形束缚测试；874b39b43ae924648891cf36dd343f0605e609e7 |
| N01 光电状态与电极、参考图例与网格重叠 | 6c33e3b2251b8583d38e3900a9e30c81fb48ca08 / 2e77cc72a6e951137b8334aaf4ead3a9c82a5081，仅图示锚点/边界，物理坐标不变 | 603a4df04115bd582a26371fe50b492c00fd9fca，实际字形相对电极/电源及网格的净空探针，手机/UHD 72图，原图复看 |
| N01 独立HTML光束出画 | 990354cbaea200ff774b8131d42b0d9eabb816fa / 346c5215c803486047b6836981345667138d7892 / 91a390bf7587666fea30732c90ffc80c3f8525b0；模型专属相机，宿主仅既有 quantumSlice 守卫 | 真实 file:// 47665924287，无HTTP/页错，桌面钠光电原图修复；完整手机F/G仍需补 |
| N02 玻尔群体说明压跃迁箭头 | 5fef45b5a2f52d11838d7d4ddb9909337e270478，仅文字锚点 | 3991e507a59a94879cbad598fd9a8f17bb5ed62e；真实桌面离线ensemble原图复看修复 |

原始红证据保留。通过功能门禁不等于B/E视觉签收；N01/02 原生教学SVG可读性、各风险视口/Stock Story、实际适用图层及人工相机、手机file://仍待闭合。S01其余视口、完整动态交互/导出/离线亦待补。不降低任何历史验收门槛。

## Turn 2
| 问题 | 修复与防回归 | 验证状态 |
|---|---|---|
| N01 手机短画布生成分镜裁切；N02 直讲与分镜遮挡、冲量参数滑轨字形相交 | 459443592b7360252ecece5fd384fb9e7eff0a65 / 444791cccc0780ed9246dbcb8932d6397fc1e610；生成分镜精确身份守卫、实测遮挡区，保留自定义相机；双主题六尺寸实际字形检查 | 原始红 47667748658；修后 47669175497 N01/N02 84/84 局部通过，代表实图复核 |
| 原生 SVG 字号、图例、状态账本不足 | 三模型局部印刷版；保留物理坐标与曲线，新增原生真实下载检查 | N01/N02 12/12；S01 导出尚未取得有效采证，不签收 |
| S01 新增印刷读数类型不匹配 | a68074f138efe3d5a84866f5dcf7bfa784c27b3f / b20616a0eb3dcf378ff8d21caad41f47e340890f 修复 SVG 属性及确定存在的观测量类型；先跑 typecheck 再构建和视觉矩阵 | 红 47669012589、47669109815 保留；47669175497 全仓 typecheck、111/111、Web build 通过 |
| S01 在线切换采证误读不存在的二维完整状态 | 87938f67ed4ae374fb093877f529fc89a288b4d2，改用真实二维时间戳并等待渲染器替换；不放宽遮挡门禁 | 47670052195 14/18，手机二维 HUD 遮挡及 UHD 托卡马克标题交叠仍 HOLD；原生导出采证超时仍 HOLD |
| S01 离线图层控制缺失 | 72919be2798391b659c2904feedb651a9c84d966，既有 mirrorScope 守卫下新增图层及同帧观测量 | 47669542635 真实 file:// 桌面/手机三预设事件、图层保持、复位通过；零外部请求 |

严格验收不升格；人工实图审查仅代表性抽查，后续依照原 A–G 逐项闭合。用户要求本轮收尾，停止新增施工。

## Turn 3（施工中）
- S01 旧手机 HUD 与 UHD 标题遮挡实修，47671406666 8/8/114 tests，6尺寸18/18和原生初/晚态6/6。原图二次审查发现手机公式遮挡和主体偏小，不能直接签；5404fff0 实施手机独立公式区、全宽场区及手柄标注槽，47672481802 3/3/36张原图哈希。
- N01 实际采样手柄遮刻度，N02 手机散射读数散乱。1d542cfe 第一次实际矩阵47674037351 手机绿、compact/HD红：真实圆笔触与-7字形6处相交，保留原证据216 PNG；按实际笔触净空调整文字行而非更改坐标/命中半径。N02 手机有序账本原图复看确认。7c646de5 后续默认相机适配独立HTML，需实际离线复验。
- S01 真实事件Story 47674182228 2 job红（手机loss-cone卡/FBD字形越界/退回示波器遮挡；HD退出scope），物理事件断言通过。仅原厂三镜头对象身份允许安全取景，保留自定义镜头及手动所有权；真实测量状态卡/示波器净空和FBD label plate；198b8a0e run47675185083 6/6、117/117，3尺寸N01/N02 42/42及S01 4记录12动态镜+4退出复位通过，232图SHA。旧红不得删除。
- 其余模型47675338593 3/7成功，C02/R02/S03实际物理局部通过，C01真实示波器低于140px，R01/R03真实公式裁切，S02 terminal watchdog（末截图829 gap wall，未执行完整终态数值断言）。C01仅专属CSS最小图表高度；R01/R03改等价分行LaTeX，不缩字号不改物理；S02旧20s等待扩到60s并捕获真实终态，原829次/能量断言不变。候选待复验，禁止把截图状态冒充完整S02门禁。详细源、artifact、SHA在t03-receipt.json。

- T03 closure b747ca03: 251/251 tests, 9/10 jobs; R03 twin proper time equation width 260>218. Equivalent two-line differential/integral at b8f3b4a3 passed actual F12 full legacy audit run47677015183. No font reduction or relaxed gate.
- T03 rest evidence 47677015183/47677189831: six sizes dual-theme stock capture 156 rows/624 PNG, native initial 26, 52 actual file desktop/phone rows. 25 visual rows flagged (C01 all five, C02 harmonic phone, R02 chaos phone, R03 Minkowski phone). Every native diagram contains small print labels (12–14 px), E remains HOLD; do not mistake capture success for print approval. 853 member digests checked.
- B1 real phone screenshot confirms bottom legends masked by scope/controls; large viewports tool dock masks. Fix 572f4942 moves HUD and event exclusion lane together using measured existing chrome rects, omits only partial decorative E marks (no physical field restriction). Targeted exact source run 47677895313 pending; preserve old red evidence.

- T03 continuation: B1 HUD run47677895313 7/7 jobs,30/30 tests,30/30 size rows,120 PNG SHA, crossed E/B phone original reviewed. All observed glyph/mask flags cleared; not full visual signoff.
- Phone C02 initial point handle label choose inboard side, R02 double-pendulum portrait docked formula/title, R03 Minkowski actual stage-tool-dock measured lane. Native typography increased at same output size in six model groups. First run47678703145 133/134; q04-final-visual axis primitive test failed due mathLabel converted to text. Restored exact mathLabel with existing fontSize:16 (no test weakening). Retry47678962773 134/134 11/11,193 member SHA, all 10 phone rows flags clear; 26 initial+25 actual late SVG, 10 rows no glyph/size flags, remaining 16 attached labels including C01 two late collision. Source guard e5e35723.
- New optional svgLabelFontSize only arrow/block, renderer default remains 13/12, explicit geometry regression. resolvePluginDiagramIR opts in four scoped model groups and only civilian regen-brake mode, no change to mixed model source. C01 footer separate and S02 history caption. Exact candidate56037d63/run47679693241 pending. No relaxation of old print gate.

- 47679693241 完成：6/6 jobs、135/135 tests、114/114 产物成员 SHA；19 个受影响预设均初态及晚态原生下载成功，issues 全空。保留 47678703145 原始失败，未削弱字号/碰撞门禁。共享导出字段默认值不变，已实际运行默认/显式字号几何回归。

## Session02 actual Turn 1 — N01 zero-recoil audit degeneracy
- Red: run47682157823, artifact16000873854. Six rows pass; three HOLD only when theta=0. Generic >5 line-stroke count incorrectly assumes nonzero recoil vector/angle construction. No product bug established. Preserve red artifact/report and six successful row proofs.
- Fix: script commit151060e468657b7b735b3bbe9d2f5b251ec00c7e, retry workflow9dbb59a8055fef2c1b334021b350ea02d2f17ffb. At theta=0 require p_e=0, recoil angle undefined and both actual incident/outgoing endpoints; retain nondegenerate stroke gate and independent energy/momentum/DOM/restore checks. Rerun only three affected rows, not all nine.
- Green: run47682479567, artifact16002110558, CRC+SHA and all12 capture hashes verified, 3/3; exact unchanged public dist56037d63. Prevent recurrence by defining geometry gates using physical state and degeneracy (not arbitrary counts) while requiring actual rendered primitive anchors. N01 strict receipt session02-turn01-n01-closure.json and ledger5cc5e76.

## Session02 actual Turn 1 — S01 actual status occlusion and C02 range-grid mismatch
- S01 tail red 47684292935 / 16002710187: generated literal backslash-n was swallowed in a line comment, so actual 2D switch was not executed. Fix ee45a507: real statement + active canvas assertion. Green 47685330355 / 16002552247: 15 hashes, all actual drags/steps/pause/reset/event pins. Retain earlier 3D interaction evidence 47684007027 rather than rerun it.
- S01 source-impact check: 38/108 old camera risk frames affected by measured safe lane changes, targeted 47685714315 all captured; original phone inspection exposed status-card/scope overlap despite empty primary bbox flags. Red phone artifact16002842845 preserved. Product fix b53738d7 + 86b3a7d5: only S01 portrait workbench status top lane; real measured safe-top constraint; no physical/print/offline change. Green 47686285505 / 16003301595: 27/27 hashed original frames, 17/17 tests, actual DOM status/scope/primary separation, collapse/reexpand and late physical state preserved; three projector late originals inspected. Prevent by checking panel-panel and panel-primary intersection, not just primary bounds. Signed 3 rows via session02-turn01-s01-closure.json and ledger909eed71.
- P03 47685959267: R01 artifact16002773441 (38 verified PNG) all 3 controls/physics + 2 stock Story viewport records passed; C02 artifact16001849875 (48 verified PNG) 3/4 controls and 2 Story records passed. Duffing mismatch DOM damping .10 vs actual .12, driveOmega 2.9 vs actual 2.8, due to native range rounding; independent RK4 mismatch observed. Fix 166cc07c grid .01/.1 and test dd10bb10 for all preset/default representability. 47686471236 green 19/19 tests, artifact16002952259 14 verified PNG, actual all four parameter grids, Duffing real independent oracle at .9291667/2.2791667s, drag/layers/camera/clock/reset; zero errors/external. Offline same input implementation requires actual desktop/phone verification; pending.
- R01 original phone direct-classroom review artifact15999496199: flat speed/handle captions and race labels crowded in side-formula-restricted stage; physical checks and native unaffected. Fix c78a2341 portrait formula/title/controls dock, c7d8057e remove duplicate idle captions only in narrow main-layer stage (retain real handles/hover); targeted visual pair/bounds and Story gate session02-r01-phone.mjs. Exact public workflow candidate5b26af37; do not promote before actual result/originals. No changes to R01 engine or native geometry.

- P03 green: public 47687175110 all 3 jobs, 46/46 tests; R01 18 actual phone workbench/direct/story images, zero clip/pair/mask flags; three representative original phone and all three late native originals inspected. C02 actual file:// 8 rows, 25 files hashed, 2,161,258 bytes, exact .12/2.8 Duffing grid, zero network/errors. C02 original harmonic phone formula right clipped; bf6f1ac extends portrait dock to C02 only. Green 47687329878 19/19 tests, 24 actual phone images, zero glyph or formula flags, four repaired and four late-native originals inspected. Ledger 22/41, receipts session02-turn01-r01-closure.json and session02-turn01-c02-closure.json. No changes to physical engines/native geometry; scrollable vertical formula dock retains content, not reduced font.

## Session02 Turn 1 — P04 actual grid and portrait findings
- Red public run 47688153818, exact product 7e3d88cf; artifacts 16003373047 / 16004445060, 30+29 PNG SHA verified, ZIP CRC OK. Four HOLD_GRID rows: mass 1→1.1 kg, k_c 10→11 N/m, V0 2.45→2.5, sigma 3.2→3.3. Coriolis and Minkowski + both Story records scoped pass, not strict. No page errors/external.
- Original phone classroom review of 16000311548 and 16000530520: normal mode and TDSE label crowding with side formula. Scoped fixes d74e575b,3038a6f2,ede28c1e (grid steps, all R02/R03 portrait dock). No physics equations altered. New tests bind exact build; actual online and offline retest pending.
- CI first trigger 5cda2d23/run47688468624 used stale script path in visual node --check. Corrected 8852a3bf, run47688482781 in_progress at last observation. Do not use superseded run as final qualification. No cancellation tool observed.
