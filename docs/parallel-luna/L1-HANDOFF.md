# L1 交接：P0/P1 验收债与 43×8 矩阵

日期：2026-11-30

分支：`local/luna-v4-parallel-20261130`

远端候选基线：`744254990001d7e1e0236e1e316d20ad1c72e5ff`

最终代码 SHA、父 SHA、实际运行时间、命令退出码及证据哈希以 `artifacts/local-delivery/L1/<SHA>/manifest.json`、`gate-results.json` 和 `evidence-index.json` 为准。

## 结果

- 已在六个授权模型目录中处理 E02 的实际公式裁切：多关系公式改成 KaTeX 分行，保留公式 ID、物理关系和实时数值；新增独立回归测试。
- 已建立本地视觉审计隔离包装器和 L1 证据/矩阵生成器，原始审计脚本不改写，截图按候选 SHA 隔离。
- 六模型定向测试在基线候选上为 10 个测试文件、109 项通过；E02 修改后又运行原 E02 引擎测试与新增公式测试，2 个文件、13 项通过。冻结 SHA 上的最终重跑记录在 gate-results 中。
- P0/F04、B1 定向浏览器审计通过；E02 定向浏览器审计通过。Windows Chrome、真实 NVIDIA GPU、WebGL2 和帧样本记录均随每 SHA 的原始 JSON/PNG 保存。
- 两个仓库课件浏览器套件通过；涵盖三套课程示例、跨模型播放、教师私密提词隔离、离线重放、主副屏同步、相机缩放/尺寸变化及恢复。模拟设备视口不代表 iPad 实机。
- 全量在线审计在 C01/F10 的 `rolling-energy` 公式宽度断言处失败：内容宽 195 px、可视宽 186 px，溢出 9 px。该模型与共享 UI 属 C 线所有权，L1 未改动其生产文件；复现、日志和截图位置列于最终交付证据。该失败不计为在线全量 PASS。

## 文件变化

- `simulations/em-capacitor-millikan/plugin.ts`：将电容模式、电场/电势和油滴数值关系分行显示，避免窄投影卡片横向裁切。
- `simulations/em-capacitor-millikan/parallel-luna-formulas.test.ts`：检验关键公式关系、稳定 ID 和油滴读数的分行契约。
- `scripts/parallel-luna/run-visual-audit.mjs`：输出隔离至 L1 候选目录，保留 canonical 脚本 SHA；增加 B1/E02 定向入口，E02 测量 1024×768 投影主题符号/数值公式的实际 DOM 横向溢出。
- `scripts/parallel-luna/run-v4-lesson-suite.mjs`：对仓库课件审计使用本机 Chrome 和 `apps/web` 的本地 Vite CLI，保留原套件源码哈希及原始结果。
- `scripts/parallel-luna/build-l1-delivery.mjs`：由 canonical registry 与历史证据生成 43×8 JSON/CSV、按文件 SHA256 的证据索引及候选 manifest。

## 验收范围与限制

43 个 canonical ID、8 个维度逐格记录为 `PASS`、`FAIL`、`NOT_RUN` 或 `N/A`。旧 P0 证据保留原 SHA；只有未受改动影响的证据才沿用。当前截断于 C01/F10 的在线审计与没有本轮截图的适用项保留为失败或未测，不用旧 PASS 抵消。单独查看 `matrix-43x8.csv` 与 `matrix-43x8.json` 的每格 rationale 和 evidence source SHA。

未执行完整仓库最终门禁的项目在 `gate-results.json` 明确列为 `NOT_RUN`，不与定向测试或历史 CI 混记。Corepack `pnpm` 引导因当前网络 DNS 不可用；使用仓库已有本地 Vitest/Vite 可执行文件运行对应定向命令。未安装或访问真实 iPad，因此该项为 `NOT_RUN`。

双线任务书的文件所有权将 `docs/WRITER_HANDOFF_LOG.md` 留给 C 线/总控；L1 只在 `docs/parallel-luna/` 留交接材料，没有修改共享日志。开工前已存在的两份未跟踪任务书继续保留。

## C 线最小移交

在当前候选运行 `node scripts/visual-audit.mjs` 的在线 F10 断言，或查看 L1 原始全量在线日志：`rolling-energy` 的可见宽度 186 px、KaTeX 内容宽度 195 px。归属 `comp-rigid-rolling-slip` 及共享公式/舞台代码；建议由 C 线以同一模式、参数、主题和视口修复并重新检查，不由 L1 改写共享所有权文件。

## 复现入口

- E02 公式定向测试：`node_modules/.bin/vitest.cmd run simulations/em-capacitor-millikan/parallel-luna-formulas.test.ts simulations/em-capacitor-millikan/engine.test.ts`
- 六模型定向测试：以 `gate-results.json` 的确切命令为准。
- E02/P0/B1 浏览器截图和报告：`artifacts/local-delivery/L1/<SHA>/screenshots/{e02-focus,p0-focus,b1-focus}/`
- 三套课件：`artifacts/local-delivery/L1/<SHA>/screenshots/lesson-suite/`
- 43×8 矩阵及全部文件哈希：`artifacts/local-delivery/L1/<SHA>/matrix-43x8.{json,csv}`、`evidence-index.json`
