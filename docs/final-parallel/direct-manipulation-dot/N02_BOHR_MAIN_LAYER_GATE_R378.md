# N02 Bohr 主层显隐门候选（R378 基线）

状态：**候选已保存，真实浏览器验收未运行（NOT_RUN）**。本文件及脚本不代表 N02 严格验收通过，也不修改正式进度台账。

## 范围与理由

唯一范围是安全的课堂 Bohr 预设 `bohr-balmer-ensemble-vs-single` 中 `n02-bohr-emission` 原生局部控制组与其所有者图层 `main` 的关系，在 Web 与离线单文件宿主中真实隐藏、恢复及命中区域检查。插件把该组绑定到 `main`，而 R362/R367 的既有证据没有切换该图层；故这是比重放已通过的输入比较更小且独立的缺口。

复用而不重跑：R362/R367 已在 Web 与 disconnected file 上使用可信原生键盘事件，在固定 12.5 eV 下完成 electron→photon 比较，并有已核对产物。此候选不触碰该比较，不编辑探针或参数，不选散射模式，不涉及真实实验、材料、辐射源或其他模型/预设。

## 候选门禁

`scripts/audit-dot-direct-n02-bohr-main-layer.mjs` 固定安全预设和 R378 产品源指纹，分别针对 Web 与断网 file-origin：

1. 确认初始 `bohr`、n=6 ensemble、12.09 eV photon、15 条谱线、时间为零；
2. 检查局部组只包含 `excitedLevelN` 与 `populationMode`，并对可见组按钮真实中心做 hit-test；
3. 由各宿主真实图层 checkbox 关闭 `main`，要求事件为 trusted、控件组消失且不可命中，Bohr 渲染状态不变，画布真实像素改变；
4. 重新打开 `main`，要求组和命中区恢复，状态与初始一致，画布截图 SHA-256 与初始帧一致；
5. 每一宿主保留独立 checks、截图哈希和错误记录。任何门禁失败均为 HOLD。

脚本只在实际执行时构建单文件导出并运行浏览器；当前本候选作者没有执行导出、构建、浏览器、Actions 或设备测试。只有根总控在确认精确集成源后运行并归档产物，才可记录该 scoped gate 的结果。

## 来源与交接

- 候选分支：`cloud/v4-direct-dot-n02-bohr-layer-r378`，从提交 `1f48a33ec1b2e1e6f556fb0def1c0435345886f8` 建立。
- 创建候选时，规范分支已在 R378 之后前进 3 个提交（含 T01/O01 文档及 workflow/进度变更）；该候选刻意保持独立，不覆盖规范分支。总控集成前需重新比较分支与 R378 以来的变更；脚本的模型/宿主/组件证据指纹必须仍完全匹配。
- 关键已复用证据：`RECEIPT_R367_O01_M01_N02_SCOPED.md`（R362 N02 键盘比较，run 48141753912，artifact 16204581996）。
- 所有被读作候选固定指纹的文件均在脚本 `PINS` 中；其一旦改变，脚本将 fail-closed。
- 不更新 `PRESET_DIRECT_PROGRESS.tsv`，不声称代表覆盖或正式验收。

脚本源的静态检查：在本执行环境对去除 ESM import 并替换 `import.meta.url` 的源做了 JavaScript V8 解析；通过。该检查不等同于 `node --check`，也不等同于运行脚本。

Root integration retains source pins, fixes browser callback scope, and checks exact canvas backing hashes separately from composited PNGs. Product sources unchanged.
