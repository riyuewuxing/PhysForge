# PhysForge · 夜间 Luna 总控交接（2026-12-05）
观察：2026-12-05 15:52 UTC（北京时间23:52）。这是夜班初始恢复点，不是最终验收。授权范围见 [夜间队列](./DOT_OVERNIGHT_LUNA_QUEUE_20261205.md)。用户澄清当前继续；仅未来实际额度/平台阻塞时停止并保存。额度恢复不能单独作为恢复授权。

## 固定源与边界
- 调度入口 `d7a31672cf275be81e3bcaa4b8e917daf24c25c2`（public `riyuewuxing/PhysForge`）。正式台账读取 259 行、1历史排除、258适用、155严格历史签收，103余项；夜间原任务及扩展93项均不是新签收，Sol 保留全部最终签字。已验证 Sol 产品 `ffe5306a81e191f675165b313a7c6b5c41eb90fd` 与待核的 11 文件集成候选 `453365a4279b215a0aac2802737f8b9ba1d49522` 不混用。
- N03、S02、复杂科学、引擎、公共宿主/架构/渲染、跨分支集成、最终严格台账和 L3 全留 Sol。只公共仓标准 runner；不私库构建、不本机/MCP/授权操作、不合 main/发布/部署。力学扩展只做安全课堂通用碰撞/滚动；涉及弹丸两项不派工、不复验。O01等既签只按依赖影响使用旧证据。
- 本文仅 L0 文档，独立 docs 分支，无代码、工作流或制品改动。未触发、未重跑原三线任何CI。

## 六条观察及接续
| 线 | 实际记录（截至上述检查点） | 后续 |
| --- | --- | --- |
| 1 | 原 `assist/v4-cloud-luna-1-nuclear-optics` `a5f9b211f42a3aea17f0ad629d0dd1290865f037` 14:58:54 UTC 自报STOPPED，产品 `ddb6bc17dfe5f9f0c108180e6cdfe53d8f39c12b`；旧130图未有可获取公开原档。接续 PF-V4-CL1-EVIDENCE-02 新支 `assist/v4-cloud-luna-1-integrated-evidence`，停止误解检查点 `64b448947155e80433843a949e44a22b2237a344` 已被明确恢复、最新回复RUNNING状态提交 `6c6c417cafa75c6c4650fd512a5fee39f1901e06`。 | 先唯一公共封存同源dist、再 N01/N02/O01影响域/S01真实证据，完转X02与T02。尚无已确认封存产物。 |
| 2 | 外部 `assist/v4-cloud-luna-2-wave-em` `4731ac6d74de74842c323db9ddcb2e972b0e9765`，PF-V4-CL2-WAVE-EM-20261205 最后自报15:43:11 UTC RUNNING；实际执行器未直连。W01更正 [47537776997](https://github.com/riyuewuxing/PhysForge/actions/runs/47537776997) 真失败；不可推断会话停止。 | 不重派W01/W02/E07/E08；等待真 STOPPED，届时先清点产物与余项，再接导体转动/涡流。 |
| 3 | 外部 `assist/v4-cloud-luna-3-mechanics` `42ed20fb63b5e45cb4bbb102bb1292aaabd2e826`，PF-V4-LUNA-CLOUD-3-MECHANICS-01 最后自报15:30:23 UTC RUNNING；[47538116413](https://github.com/riyuewuxing/PhysForge/actions/runs/47538116413) 上次观察在跑，仅为CI。 | 不重复分派M02/M03/M07；待真停止再领通用碰撞与滚动安全子集。 |
| 4 | PF-V4-NIGHT-CL4-20261205，`assist/v4-dot-overnight-cl4-electrostatic` 从精确453365a新建，同一内部分支恢复，未有功能交付。 | E01 静电场→E02 电容油滴，先旧证盘点、等共享同源dist。 |
| 5 | PF-V4-NIGHT-CL5-20261205，`assist/v4-dot-overnight-cl5-geometry` 从精确453365a新建，同一内部分支恢复，RUNNING 状态 `43ff8d9357970b4e459b7472bfe3c75f933f3027`。 | E10 磁场与复合场，教学几何和操作证据。 |
| 6 | PF-V4-NIGHT-CL6-20261205，`assist/v4-dot-overnight-cl6-teaching` 从精确453365a新建，同一内部线恢复，未有功能交付。 | 自由 ODE→混沌/正常模/科里奥利→相对论与量子教学→民用再生制动。 |

外部会话控制在已有连接器不可见；持续读其公开状态文件、实际分支与工件，不用CI代替会话终态。四内部均同一 Luna Max 标准速，无重复新派。各模型收到真实提交后按预设标注 A–G 缺项、原图/原始run、artifact ID、源SHA/哈希、改动路径、失败与剩余，供 Sol 直接接手。当前无新增签收、无新验收结论。

## 15:53 UTC · 同源封存已交三条独立线
- 公共标准 runner [47538721018](https://github.com/riyuewuxing/PhysForge/actions/runs/47538721018) 的构建封存 [15940551496](https://github.com/riyuewuxing/PhysForge/actions/runs/47538721018/artifacts/15940551496) 已见并未过期。产品 `453365a4279b215a0aac2802737f8b9ba1d49522`，tree `c2bab72df4534813d8b895f149c7de039f3c5151`，外ZIP SHA256 `75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24`，651文件manifest `d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee`，入口 `ba7e63025936c24260b669d82b0cc0bf9bb6dba7e367523c123bf0f1ad59d2a9`。已将此真实同源工件给4/5/6线；不以封存成功当科学/视觉签收。
- 旧CL2仓库证据：[W01 真红截图档 15940251762](https://github.com/riyuewuxing/PhysForge/actions/runs/47537776997/artifacts/15940251762)，ZIP SHA256 `5659afc669000d16202d244c52d6d3ae51700f3dc1b9ad6bf19475de51c70ac8`。测试和构建通过后才在浏览器发现真实公式横溢（1024工作台多行，示例实际173/154和185/154 CSS px）；保留红，不模糊为CI偶发/已过。旧CL2未STOPPED，绝不接管其文件。旧CL3同理。
- 当前只观察的远端检查点（外部自报不等执行器直接验证）：
- `assist/v4-cloud-luna-2-wave-em`: `4731ac6d74de74842c323db9ddcb2e972b0e9765` · RUNNING · 2026-12-05T15:43:11Z
- `assist/v4-cloud-luna-3-mechanics`: `42ed20fb63b5e45cb4bbb102bb1292aaabd2e826` · RUNNING · 2026-12-05 15:30:23
- `assist/v4-cloud-luna-1-integrated-evidence`: `cf172f3299dfed188c4ce087ab5a2c8f38f69fed` · RUNNING · 2026-12-05T15:51:31Z
- `assist/v4-dot-overnight-cl4-electrostatic`: `453365a4279b215a0aac2802737f8b9ba1d49522` · REMOTE STATUS NOT YET WRITTEN
- `assist/v4-dot-overnight-cl5-geometry`: `43ff8d9357970b4e459b7472bfe3c75f933f3027` · RUNNING · 2026-12-05T15:51:59.499Z
- `assist/v4-dot-overnight-cl6-teaching`: `20bf3d00bfb9be9c975156412988b51fc8471c7a` · RUNNING · 2026-12-05T15:52:09.830Z
- 夜班继续授权仅及此次调度：实际短窗口耗尽后先保存并等待自然恢复，恢复时核实仍有周容量、任务尚未完成并无新停止指令；周用尽、本轮任务池结束或 Sol 接手时留档停止。与其他项目无关，不把账号状态写进公开仓。

## 16:05 UTC · 原始工件索引与待验
- `assist/v4-cloud-luna-2-wave-em` `5b39e1d14b0969607a9cafadd94239d736dad984` · RUNNING（自报：2026-12-05T15:43:11Z）
- `assist/v4-cloud-luna-3-mechanics` `a4f6969ec9faf6578afa1df77e27a2952791f003` · RUNNING（自报：2026-12-05 16:02:46）
- `assist/v4-cloud-luna-1-integrated-evidence` `0201ec2dcb4984bc7cae56528fa86759f6f51022` · RUNNING（自报：2026-12-05T15:55:39Z）
- `assist/v4-dot-overnight-cl4-electrostatic` `81d3b09a893db823872d305483cfc4d2bbf1a72e` · RUNNING（自报：2026-12-05T16:04:54.359Z）
- `assist/v4-dot-overnight-cl5-geometry` `e9ba85766dfdca133b2d78ce34a35e72edeaa7c5` · RUNNING（自报：2026-12-05T16:02:12.034Z）
- `assist/v4-dot-overnight-cl6-teaching` `17b05f2b1cf41b0e8c2095211c0cddf67943402b` · RUNNING（自报：2026-12-05T16:04:39.076Z）

- CL1：四模型真实离线 run47539715404 已完成为绿；N01/N02/O01在线工件已有，真实原图仍待独立复核。图层/重绘探针红保留，不据此称产品红或绿。产物属于共同候选，不替代Sol严格签收。
- CL4：E01场与运动两件均保留；运动分片48/56本轮通过，8个移动端探针因已经处于滚动尾而仍要求移动，待核。报告的192 PNG、3WebM、4实际SVG和4个 file:// 原始文件可提取；待对照场分片再定。
- CL5：首次只在存档来源字段校验停，未进浏览器；修正仅审计器并保留红，当前五份实际矩阵工件可获取，结论待抽查，无重复构建。
- CL6：原包全保留，12任务交互和12实际SVG已见分线回执；首轮仅部分证据可复用，缺工具/帧探针红保留，后继 run47539878192 只补几何和公式。民用两预设外混合Story与离线为范围排除。
- CL2/CL3无可靠STOPPED；当前公开CI失败/重跑不等价会话终止，不重复派发。

工件存在、未过期及 ZIP digest 已由 GitHub API对照，非逐文件独立目视：
- [run 47539599572](https://github.com/riyuewuxing/PhysForge/actions/runs/47539599572): [cl1-integrated-N02 15941325744](https://github.com/riyuewuxing/PhysForge/actions/runs/47539599572/artifacts/15941325744) `sha256:c0fcb85f58e7707e87a9af27cd5df232a054b5dc8fa2135c1f6db8c296e6273d`; [cl1-integrated-N01-compton 15941251152](https://github.com/riyuewuxing/PhysForge/actions/runs/47539599572/artifacts/15941251152) `sha256:ef595dddf026a674b803893488147fc2a9ae70fb734c5a4456d158b5d4a3280b`; [cl1-integrated-N01-photo 15940284432](https://github.com/riyuewuxing/PhysForge/actions/runs/47539599572/artifacts/15940284432) `sha256:71dc2909f101bacb3e9a4b67bd9ebbf4ea8825b874fe2bca2847a7769ff084ad`; [cl1-integrated-O01-axis 15940244633](https://github.com/riyuewuxing/PhysForge/actions/runs/47539599572/artifacts/15940244633) `sha256:2bda46d7b23f3e80cf8232c483474f10ee9e91b124a3ee78d2edeede88aae0d7`
- [run 47539715404](https://github.com/riyuewuxing/PhysForge/actions/runs/47539715404): [cl1-integrated-offline-N01 15941291065](https://github.com/riyuewuxing/PhysForge/actions/runs/47539715404/artifacts/15941291065) `sha256:cf91de02dfbee4411384619a6dfec919750bbf2b5fdd91bdbe933c1354a101b8`; [cl1-integrated-offline-O01 15941226507](https://github.com/riyuewuxing/PhysForge/actions/runs/47539715404/artifacts/15941226507) `sha256:b9598ab059e6266357fa94384a15e8f1ba6ee1da28089a4715654f49b9c23787`; [cl1-integrated-offline-S01 15941221490](https://github.com/riyuewuxing/PhysForge/actions/runs/47539715404/artifacts/15941221490) `sha256:3f4547b38314556a133afbcde672f4a78a4dabbbd51d395ad27c0f5be9516ead`; [cl1-integrated-offline-N02 15940483790](https://github.com/riyuewuxing/PhysForge/actions/runs/47539715404/artifacts/15940483790) `sha256:b63995ce4ce386ecd7a6ec118af872a3f67f48fd51d12d238216d99f86472fab`
- [run 47539484521](https://github.com/riyuewuxing/PhysForge/actions/runs/47539484521): [cl4-em-electrostatic-field-field-8890c4c331759db4ced06dcf3b0ed55416f5efc8 15941241505](https://github.com/riyuewuxing/PhysForge/actions/runs/47539484521/artifacts/15941241505) `sha256:4795147395b11f9dcc2644bb65786fdcf06b78d30e5194801eaad5ad11623c29`; [cl4-em-electrostatic-field-motion-8890c4c331759db4ced06dcf3b0ed55416f5efc8 15940199342](https://github.com/riyuewuxing/PhysForge/actions/runs/47539484521/artifacts/15940199342) `sha256:ec8c99de79c7fd186e5766c9db3cf20382f97082664ee2669c9a4e6d954f8a09`
- [run 47539473835](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835): [v4-night-cl6-C03 15941101589](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835/artifacts/15941101589) `sha256:b6239dcaf33e60c8b3a2a67628dd30e18595a18e87ef1487796aa75438b8a9b3`; [v4-night-cl6-C02 15940827863](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835/artifacts/15940827863) `sha256:0259436ce7b409eda0339e9eaaafc684e817de6fe5126c3303207cf324baad0c`; [v4-night-cl6-B5 15940827818](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835/artifacts/15940827818) `sha256:4683dc05d226483dee82fc27ad1f9885b4e5cd9c6fa96cbc497b8248c362f1f1`; [v4-night-cl6-CIV 15940388200](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835/artifacts/15940388200) `sha256:67264a72a079b3a4d78026c885e76b9809f5de20ec641aa5016d7eecc889de41`
- [run 47539645304](https://github.com/riyuewuxing/PhysForge/actions/runs/47539645304): [cl5-overnight-e10-views 15941086895](https://github.com/riyuewuxing/PhysForge/actions/runs/47539645304/artifacts/15941086895) `sha256:c8939c0cac7cae4a247be1d2ce8fda9af39bd502c1d5c286732379f1595a90d9`; [cl5-overnight-b1-core 15940946524](https://github.com/riyuewuxing/PhysForge/actions/runs/47539645304/artifacts/15940946524) `sha256:85c14caf74b27bb2a4545c1300a63332c0c6e6aadc9d86db32344f9b983b10dd`; [cl5-overnight-b1-story 15940867025](https://github.com/riyuewuxing/PhysForge/actions/runs/47539645304/artifacts/15940867025) `sha256:a8cc7ba30558bbf2a35d74977d953d27c69e7d61817fbf16809a57c31b4e113b`; [cl5-overnight-b1-views 15940459012](https://github.com/riyuewuxing/PhysForge/actions/runs/47539645304/artifacts/15940459012) `sha256:b0de4bec987e8bfb4b1e670e365d2c7def01a94be35d4033ac28c18362a3446d`; [cl5-overnight-e10-core 15940114714](https://github.com/riyuewuxing/PhysForge/actions/runs/47539645304/artifacts/15940114714) `sha256:bc89598dd94b1d778d1c6d2d326c8570b26b957c86e524cfbb49b7c89c0b6b98`
- [run 47539360266](https://github.com/riyuewuxing/PhysForge/actions/runs/47539360266): [luna-cloud-2-47539360266-66aabec40749c1517d2470acb01c5d3040711b00 15941325559](https://github.com/riyuewuxing/PhysForge/actions/runs/47539360266/artifacts/15941325559) `sha256:f1c26bf4ed5364fcc5f4bea88dbe972c2bfa0a5b24c462852f2cba4849456b0f`
- [run 47539401719](https://github.com/riyuewuxing/PhysForge/actions/runs/47539401719): [luna-cloud-3-m07-turntable-breakout 15941320595](https://github.com/riyuewuxing/PhysForge/actions/runs/47539401719/artifacts/15941320595) `sha256:bb7dbf919bfd48621e8bd510e853928139a45bafbbb4abe0fd260cfb380a1bde`; [luna-cloud-3-build-evidence 15940926959](https://github.com/riyuewuxing/PhysForge/actions/runs/47539401719/artifacts/15940926959) `sha256:e90cf03020b5fc0c1c9bbfca1704c41d8a4a43a503d64d03db02c2313fcbeef7`; [luna-cloud-3-exact-viewport-evidence 15940303775](https://github.com/riyuewuxing/PhysForge/actions/runs/47539401719/artifacts/15940303775) `sha256:b963c5d0f7433c1e835b1e147187da58f1d8fa9c99b1d76459d1cbd183fb3b55`

## CL5 独立交付 · 自报 STOPPED 16:15:09 UTC，已读回
- 候选产品按同源 `453365a4279b215a0aac2802737f8b9ba1d49522`，远端状态和 [完整分线索引](https://github.com/riyuewuxing/PhysForge/blob/fc11e6f55c31e185e5b28865eefe15c5b6fa8e69/docs/ui-reference-replica/DOT_OVERNIGHT_CL5_GEOMETRY_20261205.md) 固定于 `fc11e6f55c31e185e5b28865eefe15c5b6fa8e69`。没有产品文件变动或严格签收；14/14 标准交互、23额外环境、548实际时点、160原图、两VP9（299/364帧）、21真实分镜、12真SVG、6场景JSON、6真断网文件为分线可复核交付。
- B1 出演说并真实 3D→2D→回工作台 11/11，原件 [47540608405/15941053898](https://github.com/riyuewuxing/PhysForge/actions/runs/47540608405/artifacts/15941053898) ZIP `f5c45f5b542927223ffe421b06c9855c6a68a59482902ef7c145a3697c957652`。保留旧探针误等 2D 红。
- 交 Sol：E10 t≈3.546s B 字落在舞台右缘外，手机 E10 Story/B1 direct/Story 标题截断，B1 手机 B/轴冲突与UHD HUD 12px、共享手柄11px；不得把机械证据完备写作视觉签收。
- 外部 CL2 `46e766f1fdde3785f8ff1f6ae4911865e297a38c`、CL3 `e73cc4e11324f1adacbca735ddfef86e4afa913b`最新实际核查仍自报RUNNING。当前其他可执行范围已有明确所有者，CL5空位先保留，不抢原外部后续或主动复验有效工件；有独立未领缺口再立即复用。

## 16:16 UTC · CL4 接续交付与各线保留项
- CL4 在 `f7d9e25de0570094e674b6ae2f20bcf3928c075e` 实际 STOPPED，all_assigned_tasks_done=false 指 Sol 待处理缺口；[完整回执](https://github.com/riyuewuxing/PhysForge/blob/f7d9e25de0570094e674b6ae2f20bcf3928c075e/docs/V4_DOT_NIGHT_CL4_ELECTROSTATIC_20261205.md)。E01 113/114机械，剩1024三点等分末式实际可见、名义可滚4却未发生，非裁切结论。E02 23/88、65视觉HOLD：多例Story板、表或读数进入公式区；手机恒压实体符号文字行序反常，窄离线裁字，交Sol查宿主/排版，不能把它作为物理求解反号的结论。两模型39个真实发现并通过的定向断言，14真SVG+14真file存档，代码/严格台账均未修改。末查4项绿3/4，留红与原件。
- CL1 远端 `7c3ee5e7adc784dcc0ee5ac0f5ee60f58e75c1d7` last RUNNING，四早期模型局部补证 5/5 与真实断网4/4已得（N02/S01两类遮挡明确不代签），X02/T02同源修证47540958581成功，等交付复读。
- CL6 远端 `59c9d9998e105e7621def3bde67bd69e7a48de6c` last RUNNING。B5只补谐振密度，146解码帧、模型1.6625秒至少一周期；C02 390真图例修复证据已产生、公开run绿色，等原图和最终回执（宽区几何/标签未改变不能只凭CI）。C03窄屏和共享标题问题归Sol。
- CL2最新定向 W01 run47540684257已经成功，旧自报仍RUNNING，不能据此接手；CL3 M07复验run47540224755失败并有真原件，同样不抢线。外部进程本 Dot 无控制通道。两已明确停的内部slot待外部队列可领取，不重复已有工作。

新增可获取档案（API digest）：
- [run 47540846250](https://github.com/riyuewuxing/PhysForge/actions/runs/47540846250): [cl4-residual-interactions-58ec8ddf525c849cddad41eadacec09f5a2c6af7 15940709162](https://github.com/riyuewuxing/PhysForge/actions/runs/47540846250/artifacts/15940709162) `sha256:ccdcc8e8283a7e8e54eee86ae5177b48a02e805e0866460c40ab91c4e596deb6`
- [run 47540958581](https://github.com/riyuewuxing/PhysForge/actions/runs/47540958581): [cl1-scoped-recheck-T02-MD 15941456661](https://github.com/riyuewuxing/PhysForge/actions/runs/47540958581/artifacts/15941456661) `sha256:1bd2965884fd802c678f4f6150f0055b50396096f409314398d45bb3b2a7159f`; [cl1-scoped-recheck-T02-PV 15941208855](https://github.com/riyuewuxing/PhysForge/actions/runs/47540958581/artifacts/15941208855) `sha256:739e8ed9e030b3e3bfc29d62d7aa31e8e9fd9e75d7762c0a5c75acebf4091d82`; [cl1-scoped-recheck-X02 15940664440](https://github.com/riyuewuxing/PhysForge/actions/runs/47540958581/artifacts/15940664440) `sha256:430e373ddf32c53969f884d25b126a9a7033fa4f6f9c3463dcffe99b45955df2`
- [run 47540902935](https://github.com/riyuewuxing/PhysForge/actions/runs/47540902935): [v4-night-cl6-c02-legend 15940664442](https://github.com/riyuewuxing/PhysForge/actions/runs/47540902935/artifacts/15940664442) `sha256:7e2f3761d4d7122ed48adc55dacc4b7c7679e0f46c489f09651add32927e57fc`
- [run 47540278545](https://github.com/riyuewuxing/PhysForge/actions/runs/47540278545): [v4-night-cl6-b5-media 15941167714](https://github.com/riyuewuxing/PhysForge/actions/runs/47540278545/artifacts/15941167714) `sha256:9d9a380ab02eee0f308f5ed8cb48a3cf55b0aa6a820e10d0a6819f49f90d1905`
- [run 47540684257](https://github.com/riyuewuxing/PhysForge/actions/runs/47540684257): [luna-cloud-2-47540684257-46e766f1fdde3785f8ff1f6ae4911865e297a38c 15941735413](https://github.com/riyuewuxing/PhysForge/actions/runs/47540684257/artifacts/15941735413) `sha256:bb77b9e9d3baf8156da3a0c0f98f577e5dee1bd781f8cf4c6b0c33c74ba7e005`

## CL6 独立交付 · 自报 STOPPED 16:17:06 UTC，已读回
- [完整分线回执](https://github.com/riyuewuxing/PhysForge/blob/c1e4e3dff630b9a329028181c02d6c3e782158da/docs/v4-night-cl6-teaching-final.md)，独立 RUN_STATE 同 HEAD 确认 STOPPED。12个指定库存、53条候选浏览器记录、12真SVG、10实际分镜、3真断网切片、11实际录像。只两套民用制动，不打开混合分镜、不产出混合离线件。
- 唯一生产改动为C02模型局部图例，产品 `59c9d9998e105e7621def3bde67bd69e7a48de6c`，[47540902935/15940664442](https://github.com/riyuewuxing/PhysForge/actions/runs/47540902935/artifacts/15940664442)，ZIP `7e2f3761d4d7122ed48adc55dacc4b7c7679e0f46c489f09651add32927e57fc`。390初态和t≈5.346s晚态图例实际有4px净空；1080p/4K物理、相机、图元和文字记录未变。22/22目标断言、类型/构建通过；旧红保留。不自行集成或严格签收。
- 给Sol：C03手机轴/标题标签溢出、公共标题截字。未声称所有原图和录像逐件独立目视、真机或L3。B5一次真实补影片通过，其他原档保留。
- CL1 `8556c892f592f60b5b8f68114d8c60364100337a` 有可读总交接，状态写入STOPPED待核。旧外部CL2最新 `46e766f1fdde3785f8ff1f6ae4911865e297a38c` 有W01成功但无STOP；CL3 `77ddbfbfb7f00e1a206bb577687214405c19d3b9` 继续47541077979，同样无STOP。不抢尚属外部的队列。

## CL1 全线定向交付 · 真实 STOPPED 已读回
- [CL1 六模型回执](https://github.com/riyuewuxing/PhysForge/blob/af62f99e49fb56052a4f64cc272ef59ca4c7bb9e/docs/ui-reference-replica/LUNA_CLOUD_1_OVERNIGHT_HANDOFF_20261205.md) 和状态固定于 `af62f99e49fb56052a4f64cc272ef59ca4c7bb9e`。真实产品仍 `453365a4279b215a0aac2802737f8b9ba1d49522`，零生产 diff。N01/N02/O01影响域/S01，再X02/T02，累计329原生PNG、190实际连续CDP画面、1089实状态、13实际SVG、6真断网HTML及17文件150/150定向测试（含共用构建，不能并入strict）。
- X02真实尺与校准、库存复位、切换图层/镜头/Story补证通过。T02 727 MD真实时点，多窗真实运行、四个P–V静态/非法拒绝案、18连续原生帧及交互证据。局部补采公开结果5/5和3/3，参照分线原字节档索引；原红保留。
- Sol待处理：N02紧凑标题确实叠字、紧凑/UHD下探针刻度接近或被工具遮；S01手机θ₀被控制条挡、z_c贴公式；X02手机仪表小，T02初屏数值部分裁切/该手机用例外层未滚动但末式可见。未改共享宿主、引擎、正式台账或发布。
- 截至CL1真实STOP，四内部夜班包均已交付；原CL2/3在真实STOP前仍保留所有权。出现可信STOP立即复用空位接其独立扩展，不创建重复旧包。

## CL2 original: STOPPED; isolated induction successor released

- External author checkpoint [edef92b4](https://github.com/riyuewuxing/PhysForge/blob/edef92b442749b62e03188489fdea426e4db6692/LUNA_CLOUD_2_RUN_STATE.json) reads STOPPED, owner-scope complete. Product (49b0824c789e96749bf39bea81fb8df27061104a); final test-inclusive source (3301b2f06c89f007c3ae298313b4dfe0bbe3b88b). Verified public [47544355115](https://github.com/riyuewuxing/PhysForge/actions/runs/47544355115) success and [15943365521](https://github.com/riyuewuxing/PhysForge/actions/runs/47544355115/artifacts/15943365521) available at handoff, ZIP SHA-256 `e8daace4799a2f5cc03341e5211802f26f16500af6dddbdc74df3b0fde9286c8`. Owner records 112 assertions, 160/160 studio, 32/32 direct speech, 32/32 Story, 4 interaction and one deliberate invalid W02 case. The owner reported manual review; this is not root strict acceptance.
- For Sol: W01 shared Story lower formula rail initially scrolls out of view and E08 shared Story title clips at the top; hardware/GPU NOT_RUN. No strict ledger, integration or deployment changes.
- The freed CL2 logical line has been assigned the independent model-local induction package (8 wireframe rotation presets, then 7 eddy vortex presets) to a completed internal Luna slot on planned `assist/v4-dot-overnight-cl2-induction`, using the shared exact candidate only for compatible baseline evidence. No old CL2 files or workload are being duplicated. CL3 is still externally owned, with no STOPPED evidence.
