# PhysForge V4 · 发布候选验收交接

**施工检查点，尚未达到 Sol 正式验收条件。** 当前已核验生产候选 `d3573e91b523fcac879ba897853921c83ea6e1bc`，仍在草稿 [PR #237](https://github.com/riyuewuxing/PhysForge/pull/237)。[T08 双路径、单 HTML 与四档矩阵](v4-t08-post-f01-exact-evidence.json)绑定这一候选；[F01 字号与连续时序](v4-f01-motion-sequence-exact-evidence.json)、[E09 LC/RLC](v4-e09-rlc-timed-exact-evidence.json)、[E01 静电场](v4-e01-field-event-exact-evidence.json)及[E03 交变场](v4-e03-ac-cycle-exact-evidence.json)分别保留精确来源。B1 [二维标签原图](v4-b1-callouts-exact-evidence.json)及[此前离线](v4-t08-post-b1-path-offline-evidence.json)、[布局矩阵](v4-t08-post-b1-layout-evidence.json)按旧候选留档，不冒充新候选。以[施工台账](V4_DOT_REMAINING_PROGRESS.md)、[逐模型契约](V4_DOT_MODEL_VISUAL_CONTRACTS.md)和[逐预设台账](v4-visual-qualification-ledger.tsv)为准。

## 已实现及证实（含历史基线）

- T02-R：增强真 UHD 控件；uPlot 跨密度重排保留频道、历史和暂停时刻；E04 单杆磁场读数/KaTeX/Canvas 同步。同源 [8/8](https://github.com/riyuewuxing/PhysForge/actions/runs/46928473292)。
- T03：S04 扩大有效历史，保留真实端点；大屏速度箭头和读数避开教学区域，不改积分器。三预设时序及 [22 张已核验原图](https://github.com/riyuewuxing/PhysForge/actions/runs/46929339903/artifacts/15634405448)。四旗舰 E04/B3/B2/E10 用真正金图对应模式；E10 修正 UHD 标题/图例冲突，E04/B3/B2 接入大屏标记尺寸。
- T04–T07：在同一可追溯生产基线 `e01c4f0` 上对账 43 模型、259 条预设；258 项真实浏览器采证，1 项明确不验。初始/后期工作台与全屏进入目视筛查，证据链接逐行可查。不等于逐事件或严格目视签字。T04 有霍曼第二次变轨、追及和摆周期代表；T05–T07 有针对性独立物理断言，不覆盖所有模式。
- M11：最新候选测量实际标题、公式与控件，单独适配物理摆和参考卡，手动镜头不被接管。4 个实际预设、四档视口的 [16 张 GitHub 原图和读数](https://github.com/riyuewuxing/PhysForge/actions/runs/46933699078/artifacts/15635246290) 已验 SHA；暂停进全屏状态精确一致。在 1080p 小角摆杆约 400px，4K 约 833px。
- FDTD：历史候选 [3/3](https://github.com/riyuewuxing/PhysForge/actions/runs/46933851530)；6 项、33 张有 SHA 的原图核实。五个有效几何实际观测接收屏开始累计前后，初次出现非零接收估计；无效重叠确实拒绝推进。不是稳态衍射角或完整波前时序认证。
- W02 修复候选：单缝改用加性源片后，同构建实际浏览器长时窗口末两次变化率为 0.152% 和 0.221%，核验 24 张原图；不推定真实远场衍射角。
- T08 上一候选（单缝修复后）：主站与 Pages 双路径离线重载、导出与 1,277 项范围内测试通过；43 模型四档两视图共 344 张布局原图，另有 1 张 CJK 探针图；42 个独立页禁网操作。20 份 T08 归档已逐一比对 ZIP 摘要和内部证据，未替代严格目视或真实设备验证。
- B1 三场区物理定向复查：半平面／圆形／矩形出界补测 3 个预设，15 张 1440×900 软件 WebGL 原图摘要已核验；类投影目视尚未签字。
- 此前 B1 候选的二维短引线不改变出入界位置，三个预设三档视口两套调色板，18 张原图共 36 个标签均无轨迹或宿主浮层覆盖；仅定向二维合格，3D 和动态目视仍开。该候选 T08 已核验两部署路径断网重载、真实 PNG/WebM/批注导出、1,280 项范围内测试以及 42 个独立页禁网操作。同候选四档矩阵 12/12，172 个组合、344 张原图及 1 张 CJK 探针已核验。
- T08 历史候选 `dcd04be` [根路径与 Pages 2/2](https://github.com/riyuewuxing/PhysForge/actions/runs/46933851467)：两个路径实际过作用域/离线重载，真实 PNG 和 WebM，独立 B1 切片。132 个 scoped 测试文件、1274 个测试全通过，typecheck、packs/scenes/vault 通过。两份范围混合测试文件未运行，不冒称无排除全量。
- T08 历史同候选 [43 × 4 × 2 自动布局矩阵](https://github.com/riyuewuxing/PhysForge/actions/runs/46933851458) 12/12。四档 CSS 视口和工作台/全屏采用默认或明确民用预设；这不是逐预设复跑，也不是全部标签已原图签字。已下载核验 172 组合、344 原图哈希、零自动布局问题；完整浏览器未使用用户真机。

- 最新 T08 精确生产候选：双路径网络关闭重载、1,280 项作用域内测试与 PNG/WebM/批注导出；43 模型四档两模式共 344 张原图，加 1 张单独 CJK 探针；42 个实际单 HTML 页通过禁网交互。已读回 20 个归档并验证逐图摘要；矩阵通过不替代严格逐预设视觉、全部 L3 或真实设备。

## 尚未签字及复验顺序

1. 先用真实对应预设重看 1024 四旗舰原图、大屏/热缩放、S04 两参考系。再复核 M11 高风险长杆、受迫整周、窄视口，尤其切换后手动取景和公式不挡原图。[同候选共享回归](https://github.com/riyuewuxing/PhysForge/actions/runs/46933699060) 11/11，通过的颗粒度仍以各脚本为准。
2. 逐条处理台账 EVENT_PENDING / NOT_QUALIFIED；对事件前后连续采样、独立物理 oracle 和真实图像分别签字。优先 M05 接触全边界、弹簧后期跨度和竖直圆周自由段、E04 各端态、B1 场区边界、B3 各光路、FDTD 稳态、T07 仅有 Canvas+DOM 的模式。B4 [定向前后帧](https://github.com/riyuewuxing/PhysForge/actions/runs/46934092359/artifacts/15637117466) 已证实沿轨链式动量传递；离轨后落体另算。
3. 逐模型/预设把照片中的关键教学锚点和实际字体、标签、轨迹、遮挡复核。联系表是已看过初末帧的记录，不是逐个原图检查。对初筛疑点、金图、P0/P1 和生产修改处回看原始全分辨率；从动态短序列核对无意消失、错误方向和跳变。
4. 系统无中文字体的环境已实际复现缺字。不能把 GitHub 的 runner 字体说成产品内置；在没有做合规最小字集、体积和 Canvas/离线验证前，保留风险；任意用户文本继续依赖系统完整字库。
5. 未跑：真实 BYOK、实际 iPad/投影与物理 GPU/WebGL 设备性能，不可用云端预测替代。[42 个独立离线 HTML](https://github.com/riyuewuxing/PhysForge/actions/runs/46934189128) 均在 file:// 禁网运行并操作；38 个动态、4 个参数面板交互，未覆盖全部离线预设，未导出混合用途整文件。保留不在范围的预设，不能补记为过。候选定稿后重验证据对应生产 SHA，再由 Sol 独立签字，部署前另外核对设备责任和回滚点。

未使用 Work、未开 Codex 或其他施工会话；只在 Dot 云电脑与 GitHub 执行。Dot 或共享额度结算无法核实。没有合并、发布、打标签或访问真实密钥。
