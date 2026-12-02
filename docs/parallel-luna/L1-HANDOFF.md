# L1 交接：P0/P1 验收债与 43×8 矩阵

日期：2026-11-30

分支：`local/luna-v4-parallel-20261130`

远端候选基线：`744254990001d7e1e0236e1e316d20ad1c72e5ff`

L1 代码冻结 SHA：`60c2980db2a98119cb060679e01f605cdb7f604b`（父提交即远端候选基线）。该 SHA 的代码和所有运行截图/日志保持冻结；本次补充提交只修复 L1 证据生成器的根路径 bundle 取值，并更新交接记录。补充提交 SHA 记录在本文件末尾。

实际时间记录：代码冻结提交时间为 `2026-11-30T15:08:36+08:00`；看门狗记录的首个定向测试起始时间为 `2026-11-30T15:09:27+08:00`，最终离线全量审计结束时间为 `2026-11-30T07:29:14.778Z`。最早的准备工作未单独打点，因此不推算总施工时长。各长任务的起止时间、首次检查时间和退出码在 `logs/l1-watchdog.json`；在线审计首个实时进度观察没有打点，已在看门狗中明确标记。

最终代码 SHA、父 SHA、实际运行时间、命令退出码及证据哈希以 `artifacts/local-delivery/L1/<SHA>/manifest.json`、`gate-results.json` 和 `evidence-index.json` 为准。

## 结果与冻结验证

- 已在六个授权模型目录中处理 E02 的实际公式裁切：多关系公式改成 KaTeX 分行，保留公式 ID、物理关系和实时数值；新增独立回归测试。
- 已建立本地视觉审计隔离包装器和 L1 证据/矩阵生成器，原始审计脚本不改写，截图按候选 SHA 隔离。
- 冻结 SHA 上六模型定向 Vitest：11 个测试文件、111 项通过，退出码 0；M05 变更候选引擎定向测试：1 个文件、23 项通过，退出码 0。日志分别为 `logs/l1-six-model-vitest.log`、`logs/l1-m05-vitest.log`。
- Web 根路径与 `/PhysForge/` 子路径构建均退出码 0；根路径主入口 gzip 323.34 kB，子路径 323.35 kB。证据生成器现从根路径构建日志提取最大的 `index-*.js` gzip 行，不再读可能被后续子路径构建覆盖的 `dist/index.html`。
- P0/F04、B1 定向浏览器审计通过；E02 定向浏览器审计通过。Windows Chrome、真实 NVIDIA GPU、WebGL2 和帧样本记录均随每 SHA 的原始 JSON/PNG 保存。
- 两个仓库课件浏览器套件通过；涵盖三套课程示例、跨模型播放、教师私密提词隔离、离线重放、主副屏同步、相机缩放/尺寸变化及恢复。模拟设备视口不代表 iPad 实机。
- 全量在线审计在 C01/F10 的 `rolling-energy` 公式宽度断言处失败：内容宽 195 px、可视宽 186 px，溢出 9 px。该模型与共享 UI 属 C 线所有权，L1 未改动其生产文件；复现、日志和截图位置列于最终交付证据。该失败不计为在线全量 PASS。
- 全量离线模型审计退出码 0：175 张 PNG、214 个文件、106,702,780 字节。在线审计因上述 C 线问题退出码 1；没有将其计为 PASS。

43×8 状态矩阵按维度汇总：物理 `PASS 43`；教材 `PASS 43`；2D `PASS 40 / NOT_RUN 3`；3D 适用性 `PASS 3 / NOT_RUN 3 / N/A 37`；交互 `PASS 38 / NOT_RUN 5`；公式/数据 `PASS 42 / FAIL 1`；课堂展示 `PASS 7 / NOT_RUN 36`；离线交付 `PASS 43`。在线公式/数据 FAIL 为 `comp-rigid-rolling-slip`（C01/F10）；不属于 L1 可改生产目录。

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

## 原始证据索引与补充提交

- 冻结 SHA 的证据目录：`artifacts/local-delivery/L1/60c2980/`；`evidence-index.json` 索引 756 个文件，其中 666 张截图。索引逐文件保存相对路径、字节数及 SHA256；矩阵、门禁结果和运行 manifest 均在同目录。该目录被 Git 忽略，不提交大型截图和日志。
- 关键文件 SHA256：`evidence-index.json` `8648958d73cb3b0b395f927fee014551e5d5600cc43a7ecb604c33d913f41562`；`matrix-43x8.json` `9d7910aff5f50dd063a76f38d3f1599c8ff8eee4e721006ca937b8384b2c82d5`；`matrix-43x8.csv` `8e1f6c21aaecb1a47d3708698009879bb3ab91cae960ceb0d2aca77870efa51d`；`gate-results.json` `54c376f1db8c0ad0219ebf71fc2a8e2408f51903e2ed282c7fc153b6e1423933`。
- 根路径主包 gzip 之前被错误读成 `null` 的问题只影响 L1 汇总生成结果，不影响构建本身。修复后的门禁结果在冻结 SHA 目录中重新生成，记录 `index-CL3mUJ6L.js`、323.34 kB、`mainGzipUnder350KB: true`。
- 人工核图记录见 `docs/parallel-luna/L1-visual-review.md`；四张基准图的构图差异、同态视觉比较未运行项、六模型检查和未实测 iPad 均如实列出。
- L1 补充代码提交：`ba9a474aeaf2a30cefbff6a43a9b28ffb993d07f`（根路径 bundle 证据提取修正）。该提交不改变 L1 冻结模型代码 SHA 或冻结截图/测试的被测代码。交接文档与视觉记录在随后独立文档提交中更新。
