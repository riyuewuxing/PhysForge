# N03 半衰期课堂图示：静态呈现/原生控制候选（R590）

## 范围与结论

只覆盖已批准的合成课堂预设 `modern-nuclear-recoil-decay / half-life-mc-ensemble`。本候选不调用任何其他 N03 预设或模式，不运行衰变链/反冲等内容，不使用材料、源项、装置或工程情境，也不编辑模型、共享 UI、工作流或正式进度台账。

**当前结论：候选审计已保存；真实 Web/离线浏览器复验尚未运行，不能计为 PASS。N03 全模型严格验收仍为 OPEN。**

## 既有证据复核（R590）

- `docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv` 的半衰期行记录：Web 与 File 均为 `SCOPED_PASS`，来源 run `48025399524`；范围是原生样本量控件、2 秒样本/理论均值比较、重置及 Web/File 配对。
- 该运行关联 artifact `16150894153`，SHA-256 `67ded1332ab6f52220f82eeadd584cea0ee8296106a88b8eeaf39935e7b270cb`，3,440,740 bytes，源 commit `8b8c0de591c125a1ecf774c03970617ffea5213d`；Actions 元数据显示 Web job `147336657944` 成功。artifact ZIP 本轮未下载或重新检查像素，因此不声称本轮重新视觉审图。
- 既有 `scripts/audit-dot-direct-modern-teaching.mjs` 的 R51 来源及上述 receipt 已证明一次 1440×900 场景下的半衰期数值与时序锁；本候选不重跑该物理序列，也不重复触控件、推进或重置。
- R590 的模型汇总仍列 N03 为 `OPEN`（4 行、1 组 Web/File 配对）；其他范围不在此包中处理。现有配对证明不是当前多视口呈现证据。
- 旧审计脚本是在页面加载后选择预设。本候选改为 Web URL 直接指定唯一安全预设，并在离线导出时直接传入该预设；不会先打开其它模式。

## 新候选的精确范围

新增 `scripts/audit-dot-direct-n03-half-life-static-presentation.mjs`。它固定在 12 个模型/宿主/呈现源依赖 blob 上；任一依赖改变即 fail-closed。本脚本拟在 Web 和独立 File 入口各检查 1280×720、1920×1080、3840×2160，共 6 个静态场景：

- 确认唯一半衰期预设实际处于初始状态 (t=0)，固定种子与初始样本参数一致；仅读取该模式的显式渲染帧数据。
- 检查画布、样本/理论读数面板、实际数值标签和原生 N₀ 按钮在视口中的边界；记录按钮实际矩形/字号/可见性/命中中心，并通过 `elementFromPoint` 检查中心命中该按钮本身或其子节点。
- 将按钮中心与源代码定义的图上 (t=0) 样本锚点比较；检查实际显示样本与理论均值匹配初始渲染帧，不操作控件、不改变模型。
- 等待 120 ms 并确认真实渲染状态保持原样；每个场景保存整视口 PNG 及其 SHA-256。记录外网请求、失败响应、控制台/页面错误；外网请求不放行。
- 明确复用既有活动时序/锁定/重置证据；新候选不冒称覆盖该项。

源文件精确 pins 包括：N03 plugin/engine/presets/portraitLayout；Web App、SimulationStage、DirectScalarControls、RightControlPanel、index.css；SingleFileApp、exporter、visual-audit helper。R590 isolated branch 中核对这些文件内容均与基准 R590 一致；Web Readout 的 RightControlPanel blob 为 `c5e93d85ab46b2ac8a8898e209e775639122d23e`。

## 提交与验证记录

- 隔离分支：`cloud/v4-direct-dot-n03-half-life-static-r590`
- 基准：`63bc96cb69bf52df0a1e0312515822834b782a80`
- 审计脚本 commit：`6af35af0cb80990438038e58a036329e55fca42a`
- 脚本 blob：`e05cc64271f2af81fd96d1a722a9188f8b303958`
- 复核：已从隔离分支重新读取 GitHub 上的脚本，并通过 `node --input-type=module --check`（退出码 0）。
- **NOT_RUN：** 本工作区没有 PhysForge checkout/build artifact；本轮没有构建、启动 Actions、浏览器运行或截图。六个 Web/File × 视口结果及 PNG 哈希均待根施工线运行脚本后写入实际 JSON 报告。不得将语法检查视为视觉/浏览器验收。

## 恢复/后续

根施工线可从本分支 cherry-pick `6af35af0cb80990438038e58a036329e55fca42a`，在匹配的 R590 产品 pins 与已批准 dist 上运行脚本。若集成基线有任一依赖变更，脚本将因源 pin 不匹配而停止；应由集成人复核真实影响并更新精确 pins，不得跳过门禁。