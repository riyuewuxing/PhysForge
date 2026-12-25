# 第十轮总控复验与下一批施工单

验收对象 writer-r6-20261222-170338。**接收第九轮三项针对性整改，整版 S6 仍 HOLD。** 下一批按 A→B→C→D 执行。反重力负责产品、自动化和先行自验，总控另起独立批次复验。保留[第九轮自测流程](R9_WRITER_SELFTEST.md)及[版本验收规程](ACCEPTANCE_AND_HANDOFF.md)。

## A · 优先查清 J06 离线连续调力偶发失败

[首轮 15/16](../../artifacts/ui-audit/v6/codex-r10-1722/offline.json)与[同一原件复测 16/16](../../artifacts/ui-audit/v6/codex-r10-1722/recheck/offline.json)必须一起保留。首轮与全仓测试、网页审计等并行，复测时仍有全模型扫描。负载可能影响采样，实际根因未定，不能把一次复测通过当作消除问题。

1. 沿用 scripts/verify-r4-singlefile-offline.mjs 的 runJ06OfflineOverride。静板拉木块、手动 5 N、质量 3 kg、指定支持力 10 N、静动因数 0.4/0.3，播放约 1.1 秒，在播放中改为 3 N。首轮切换估计 1.237±0.025 s，读到 (1.479 s, 0.63 m) 和 (2.313 s, 1.42 m)。预期增量 0.687772 m，实际 0.790 m，误差 0.102228 m 超过当时容差 0.0401 m。更早一帧 t=1.112 s 时 x=0.34 m，按 x=t²/3 应约为 0.412 m，同样值得核查。
2. 先保留旧取样器并行对照。在约 134 行 readJ06Snap 将公式、时间和阶段改为同一次 page.evaluate 读取。readOfflineFormulaTex 已同时返回 body 和 tex，可从同一份 body 提取时间。记录采样序号和性能时钟。不要用截图前后的两次读数冒充同一帧。
3. 第 227–235 行从两次 UI 时间估计 tSwitch。SingleFileApp.tsx 的 emitSummary 约 940 行有 90 ms 节流。核对参数真正生效时的积分时间、速度、位置、施力前后状态与显示帧。必要时在测试模式提供只读快照或采集钩子，保留节流，禁止每物理步写 React。切力瞬间 t/x/v 连续，后段由真实切换时刻独立推导 v=2t切/3，再验证 Δx=vΔt。若引擎状态也跳变，继续修参数派发或时间线，不能只改采样。
4. 回归建议串行和并行负载各跑五次定向流程，覆盖正常与人为延迟读数。每次独立保留输入、时间、公式、误差、容差、日志。禁止扩大阈值、失败后只取最后通过结果。保留停帧、千米跳变、静止时钟不动及 5→2 N 减速负例。最终全套 16 份切片只需对最终版本再跑一轮。

## B · 将公式验收从检查宿主 ID 扩展到检查内容

四种预设标识负例都已拦截。现有 --inject-preset-stale 仍只改 data-active-preset。总控新增的[旧公式注入](../../artifacts/ui-audit/v6/codex-r10-formula-negative/all-models-report.json)保留正确模型、下拉框、宿主 ID、舞台尺寸，仅替换公式卡，结果错误通过 1/1。这是人工注入，未发现正常候选自行显示旧公式。

1. 在 scripts/v6-audit-all-models-browser.mjs 增加独立 --inject-formula-stale，沿用负例目录隔离限制。选 air-wedge-flat-fringes 时缓存 formula-card 的内容。切 newtons-rings-standard，等待宿主就绪及两次动画帧，在 readPresetFormula 前只对隔离测试页面临时用先前卡片的副本替换当前卡，保留原 DOM 引用，采集后在 finally 还原。不要修改正常报告的判定函数或根据注入标记直接返回失败。
2. 当前牛顿环应读 r₁=√(2Rh₁−h₁²)、h₁=λ/(2n)，注入后实际读到空气劈尖的 cos² 强度式。为预设建立独立预期公式 ID 集，按模型、模式、参数和公式显示状态核对实际卡内 ID、必要符号、单位及可用数值。核对真实快照版本，不能把期望值写进实测。不同预设可以合法共享公式，禁止用字符串变化作为唯一判据。
3. 先覆盖 O01 的 11 个预设及符号/数值切换。注入必须退出 1，明确标记目标 pid、实际及缺失的公式，正常 11 项通过。再扩展到其他模型，未核对 ID 和量纲的维度维持 NOT_RUN。矩阵应纳入 preflight、内容校验和人工失败，不能由默认布局覆盖同一候选反例。

## C · 修复波动光学图内标注

1. 对照[投影牛顿环](../../artifacts/ui-audit/v6/codex-r10-1722/preflight/layout-22.png)和[离线劈尖](../../artifacts/ui-audit/v6/codex-r10-1722/offline/offline-O01-angle-1.png)。前者中心截面标题进入平凸透镜，后者横轴零刻度掉行，x / mm 被波长导轨贯穿。
2. simulations/optics-wave-interference/plugin.ts 约 485–505 行的 profile-meaning、tick-*、轴名和导轨应共享图表保留区。按最终像素测量并为标题、刻度、轴名、滑轨各留独立空间。禁止将标题跨区推入装置，禁止删除文字或降低字号。补 flatContactCaptions.test.ts、newtonPresentationLabels.test.ts，加入离线实际画布尺寸、展开侧栏、投影模式和线段与文字相交检测。
3. 两主题三视口逐预设核对，离线展开/收起、大屏模式都要看图。保留已过面积，光栅最低 85.06%，不能消耗仅余的空间。每项交回前后同尺寸截图。

## D · 收口后继续推进原路线

- 按 R9 第 2 节跑全套，三组通用自检外加 missing、empty、stale、mismatch 及本单新增公式负例。预设负例命令沿用 R9，每种单独命名并以 -negative 结尾。负例退出 1 同时核对具体原因。原有脚本运行正常不代表新增负例已通过。
- 下批先补 C02、C09 的完整教学对照与 20 实验动作覆盖。按 [R5 F 表](R5_WRITER_EXECUTION.md) 逐项交出独立物理参考、参数边界、手柄动作、演说切换、公式与导出证据。随后分组补其余 77 份离线、5 个三维适用项和其他未验维度。外部候选按 [146 条处置表](EXTERNAL_146_DISPOSITION.md) 逐项核验，先查重、许可、课程对应和物理规格，候选数不等于必须新增的模型数。
- 在 WRITER_HANDOFF_LOG.md 和 v6/PROGRESS.md 列出同源证据、原始失败、已修、未跑项、命令与退出码。用新批次更新矩阵。未授权不提交、推送、部署，禁止自行封板。
