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
