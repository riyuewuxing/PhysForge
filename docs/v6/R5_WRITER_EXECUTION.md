# PhysForge V6.0 第五轮续建与交付施工单

**执行人是反重力 HE。Codex 负责独立验收和问题分级。当前 S6 HOLD。** 本单接续 fix-r4 和总控中断时留在同一工作树的修改。先按下列顺序施工，逐包自检、留证、继续。不要停在完成某一条反例，也不要把本单当作验收通过记录。

## 0. 先认清要接手的版本

1. 在 PowerShell 进入下列工作树。外层同名仓库有另一套源码。核对仓库顶层、分支和当前修改清单，路径不符先查 `git worktree list`，不要把两棵树互相覆盖。

```powershell
Set-Location -LiteralPath 'D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final'
git rev-parse --show-toplevel
git branch --show-current
git rev-parse HEAD
git status --short -uall
git diff --stat
git hash-object apps/web/src/index.css
```

2. 交接时分支为 `local/v4-a07-final-acceptance`，HEAD 为 `99786679d77bdef6cae97d82095d5c7fb8b367d7`，含大量未提交和未跟踪文件。基线 HEAD 不能代表这些文件。先保存进场清单和源码摘要，包含新模型、脚本及独立样式。避免 reset、clean、stash、覆盖未跟踪文件、整仓格式化和未经授权的提交推送。
3. 依次读 [仓库规则](../../AGENTS.md)、[主方案](../V6_UNIFIED_ARCHITECTURE_AND_NATIVE_PLAN.md)、[迁移矩阵](MIGRATION_MATRIX.md)、[验收规程](ACCEPTANCE_AND_HANDOFF.md)、[进度账本](PROGRESS.md) 的 fix-r4 和本单。旧数字 84/425 是历史保护集。当前交接清单为 93 模型、457 组模型与预设、20 个实验、146 个外部参考和 4 个别名。开工时从注册表重算并核对差异。新增预设会扩大分母。
4. 总控交接文件位于本机 `artifacts/ui-audit/v6/codex-review-r5/`。其中 `manual-two.png` 是 J08 第二次采样后仍只有一个点的现场。四张 `*-preview.png` 是样式试调图，不能作为最终构建实图。保留旧轮目录，不依赖跨机器一定存在这些忽略文件。若找不到，按本文步骤重现。
5. 新证据使用新的唯一批次，例如 `writer-r5-01`。工程日志在 `artifacts/v6/<batch>/`，浏览器证据在 `artifacts/ui-audit/v6/<batch>/`。每个批次写清实际 UTC 起止、运行命令、退出码、工作树差异、锁文件、构建路径和摘要。失败重试用新子目录或批次。不要覆盖 fix-r4 和总控目录。
6. 只保留当前工作树中真实有效的改动。旧账本记载的 150 PASS 与后来聚合器按新口径重算的 111 PASS 不可混用。两个数字均未获总控签认，不能通过重算把已有实测失败抹去。

### 0.1 已落盘改动与未完成边界

| 接手位置 | 已有工作 | 写手接续 |
|---|---|---|
| `apps/web/src/v6-workbench-layout.css` | 独立覆盖 48/48/272、顶栏居中、关闭按钮避让、公式字号和滚动边界、任务栏宽度 | 新构建复测所有入口和主题。中断前只验证过部分试调尺寸 |
| `apps/web/src/v5-scene/DeclarativeSimCanvas.tsx`、`vectorFrames.ts`、`vectorFrames.test.ts` | MotionLayer 局部订阅、60 Hz 发布上限、仪表限频、相机投影引用 | 定向 3 文件 10 测试曾通过。动态层还会调用 renderScene，须继续量测和优化，不能写纯 DOM 改造完成 |
| `simulations/junior-series-parallel/`、`junior-ohms-law/` | 开路内部值有限化，边界、去重和清空测试补充 | 开路读数语义、网页与离线多点采集仍需施工 |
| `simulations/tb-b1-hooke-spring/`、`apps/web/src/experiments/experimentCatalog.ts` | 已补 20 N 教学告警及对应说明 | 量程是教学设定，不是普适弹性极限。继续验证报警时的实际显示和卸载 |
| `scripts/v6-matrix-728.mjs`、`verify-r4-singlefile-offline.mjs` | 已支持批次隔离、切片摘要、部分缺证据处理 | 清理仍然宽松的判据，完成下文负例。另两份生产证据的脚本仍硬编码 fix-r4 |
| J08 宿主、静态时钟、完整浏览器回归 | 确认调电压导致采样丢失。曾完成一次子路径构建 | 未修完，未整体验收。不要复用已有 dist 作为本次候选 |

### 0.2 执行顺序与停工条件

先做 A 的失败用例和批次隔离，再做 B、C 修复模型与宿主，随后 D、E 修复布局和运行时，最后 F、G、H 补实测、矩阵及交付。每包在进度账本记录修改路径、原失败、修后结果、未覆盖项。单点受阻先继续无依赖项。涉及公共状态、时间线、SDK、构建或注册时扩大回归范围。设备缺失写 NOT_RUN。没有额外授权不改冻结样式文件、不发布、不触发身份授权。

## A. 先让自动化能够抓住现存错误

### A1. 隔离输出与固定输入

1. 改 `scripts/verify-v6-fix-r4.mjs` 和 `scripts/v6-audit-449.ts`。沿用矩阵脚本的 `--batch=<name>` 语义，校验单段名称，拒绝绝对路径、目录跳转和斜杠。先核对 `scripts/run-v6-audit-449.mjs` 的 Vite SSR 加载方式，确认参数实际传到模块，不能只让包装脚本识别。
2. 将浏览器脚本中的 `basePrefix`、资源入口和本地服务路由统一读取本次构建的基础路径。保留根路径与子路径各自日志。报告记录实际读取的 index.html、入口 JS 和构建摘要。校验缺产物、入口不匹配或服务错误时直接失败。
3. 旧文件名 `matrix-91x8-and-449.json` 仍可能被聚合器读取。可保持文件名兼容，内容必须写真实模型数、预设数和逐项结果。若更名，同步更新全部读写位置和负测。不要从文件名推断数量。
4. 第一轮失败用例在隔离的红灯批次执行。新批次先断言旧报告不存在。测试失败时保存截图、页面错误、实际选择值、测量值和输入顺序，再非零退出。不要因首个断言失败丢失其余已采集结果。

### A2. 必须先失败的回归

| 编号 | 如何制造失败 | 新校验必须报告 |
|---|---|---|
| A-01 | J08 空白预设采点，改电压再采点 | 当前观测 n=1→0→1，第二点后应为 2 |
| A-02 | 路由正确，但把真实图轴调换，或测试夹具提供相反的轴 | 轴向断言失败，不能依靠脚本内预填正确标题 |
| A-03 | 只改顶栏时间，保留错误公式和数值 | 交互冒烟可以记录，教学定量不得 PASS |
| A-04 | 少一行投影主题、同时保留一行已失败面积数据 | 已实测失败仍为 FAIL，另列缺失项 |
| A-05 | 将两个相同预设 ID 冒充两个不同预设，或只传 allPresetsCovered=true | 不得认作覆盖完整 |
| A-06 | 离线测试后替换一份 HTML，或给出一份失败与一份成功的报告夹具 | 摘要冲突和失败定位到各自单元，成功项不受无关项拖累 |
| A-07 | 控制卡高度足够但公式子容器裁掉末行，或关闭按钮覆盖预设箭头 | 即使面积合格也必须报裁切或点击冲突 |
| A-08 | 切换实验后重放旧 action nonce，或快速重复点击同电压采点 | 不重复执行旧动作，不重复插入同电压数据 |

负例使用独立夹具或受控浏览器测试，不破坏交付模型。负测运行器沿用当前故意退出 1 的模式时，逐项核对被拒绝原因。启动错误、模块缺失、超时同样可能返回 1，不能只检查退出码。

## B. 优先修 J08 多点采集与两端一致性

### B1. 固定复现，不先改算法

进入 `/PhysForge/?experiment=exp-j08-ohms-law`。打开“显示数值”，选择 `manual-blank-10ohm`，用 `[data-testid="btn-action-record-sample"]` 采点。在 `#param-voltageV` 按一次右箭头，从 3.0 V 调至 3.5 V，再采点。每步等公式、画布和仪表稳定后分别读值。总控实测 3 V 时 0.30 A、3.5 V 时 0.35 A 都正确，但第一次数据在调压时消失。

按以下顺序写测试。n 只计当前电阻组有效点。比较原始数值按模型已有公差，显示读数按末位舍入比较。

| 动作 | U / V | R / Ω | I / A | n | 额外断言 |
|---|---:|---:|---:|---:|---|
| 空白预设 | 3 | 10 | 0.30 | 0 | 不出现四个示例点 |
| 采集一次 | 3 | 10 | 0.30 | 1 | 数据表与点坐标一致 |
| 只调电压 | 3.5 | 10 | 0.35 | 1 | 原 3 V 点保留，不自动采点 |
| 再采集，重复按一次 | 3.5 | 10 | 0.35 | 2 | 同电压去重，拟合 0.1 A/V |
| 改到 5 V 再采集 | 5 | 10 | 0.50 | 3 | 三点横坐标为 3、3.5、5 |
| 只换电阻 | 5 | 20 | 0.25 | 0 | 旧组归档，当前未拟合，不显示假拟合 |
| 分别在 5、3 V 采集 | 3 | 20 | 0.15 | 2 | 新斜率 0.05 A/V，无 0.075 混合斜率 |
| 清空 | 3 | 20 | 0.15 | 0 | 当前组、历史组及拟合按 clear-samples 现有语义清空 |
| 选零阻预设 | 按预设 | 0 | 无有限解 | 0 | 显式告警，禁止记录无效点，不画零电流正常直线 |

再测切回带四个示例点的预设、重置、换模型返回、撤销和重做。明确区分“清空采点”“重置当前工况”“加载预设”三类行为。自定义参数下的重置沿用仓库规则，测试中写明预期。不得把示例点数当作真实采集次数。

### B2. 修复路径与契约

1. 读 `simulations/junior-ohms-law/engine.ts` 的 `syncGroup`、`fitOriginSlope`、`applyOhmsLawAction`、`step(s,p,0)`。现有零步已能保留同电阻组、切换时隔离旧组，先写无头回归证明这点。确认空组、纯零电压组返回不可拟合，理论斜率 1/R 和实测拟合来源分别标识。
2. 沿 `apps/web/src/store/useClassroomStore.ts` 的 `updateParam → updateParamsBatch` 跟踪。当前编辑会递增 resetNonce，`apps/web/src/components/SimulationStage.tsx` 约 4113 行的 resetEngine 随后重建状态。这是本次优先修复路径。保留全局重置协议和其他模型的行为。
3. 建议在 `packages/sim-sdk/src/index.ts` 的 SimulationPlugin 增加可选的测量参数编辑钩子。名称可按现有约定调整。输入为当前状态、旧新已校验参数和实际变更键，返回新状态或显式要求重建。只允许明确接入的模型保留测量数据。将纯分派函数放在 SDK，Web、切片各调用一次。禁止在公共宿主判断 junior-ohms-law、voltageV 或某个实验编号。
4. 在 J08 plugin 实现该钩子。仅电压改变时复用零步同步，保留旧样本。电阻改变时复用 syncGroup 的分组语义，不重复推导电学公式。样本初始化方式改变、切换预设、切换模型、显式重置时重新创建。旧状态及已归档点不得被原地改写。
5. 让 store 显式区分本次更新原因。推荐把包含 modelId、与本次 resetNonce 对应的序号、变更来源和实际变更键的编辑记录与参数原子写入。经 `App.tsx` 传给 Canvas 宿主。编辑、撤销、重做、拖动和公式输入走同一分类。预设、故事复位、切课、显式重置均不能误命中旧编辑。不要只以 activePresetId 为空推断来源。
6. 在 SimulationStage 执行参数编辑前核验旧状态所属模型、上一有效参数和当前序号。一个编辑只执行一次，快速连续滑动时按“上一已应用参数 → 最终参数”求差。先决定复用还是重建，再处理 disposeState，不能先销毁准备复用的对象。没有钩子时保留原重建路径。
7. 继续沿用宿主的初态、当前态、快照、观测量、绘图、事件、时间和仪表同步逻辑。静态记录动作不推进时间。更新 `lastActionNonceRef` 附近的动作处理，确保同一时刻只替换尾样本、不丢旧时间点、不重复记录，操作结果同时到达图形、公式、仪表和导出。参数编辑与动作相邻发生时先应用最新参数，再派发未消费动作。
8. 在 `apps/singlefile-exporter/src/SingleFileApp.tsx` 的参数输入、预设切换、resetNonce effect 和动作区接入同一契约。当前常规切片重建入口约 959 行，数值滑块约 1697 行。使用插件声明的 actions 和 applyAction，沿用网页的可见性与禁用条件。只有声明动作的模型才出现动作栏，不将整个 Web 外壳带入切片。
9. 区分教学静态与动态。J08 静态调参和采点不依赖播放。更新离线测试以点击真实预设和采样按钮，逐步读取 n 和 U、I。打开文件后先断网，再重复 B1 全表。不能仅以页面文本变化判定成功。
10. 补四层测试。引擎验证分组和非有限边界，SDK 验证钩子选择与默认重建，store 验证编辑来源与旧命令隔离，浏览器验证 Web 与切片动作序列。对未接入的普通动态模型另测改初值仍复位，剪断动作仍保留绝对时间。

### B3. 修正 J08 视觉判据

`scripts/verify-v6-fix-r4.mjs` 约 480 行目前向校验函数传入固定轴标题。删除这一自证。优先使用与实际坐标轴同源的可观测绘制信息，或在 Playwright 初始化时记录目标 Canvas 的实际文字、坐标变换和边界。按帧清空，不能用上一个预设的残留文字。检查 U 沿横轴增大、I 沿纵轴向上增大、刻度单位正确；在调压前后读取工作点和两个已录点的位置。禁止只检查标题字符串或使用估算的标题矩形。记录真实标题框与任务栏交集，要求为零。截图中同时保留公式和数据表。

## C. 静态实验、量程和电路边界

### C1. 时钟和示波器分开处理

1. 对照 SDK 的 `classroomStatic`、`timeSemantics`，Web 的 `apps/web/src/stage/clockPolicy.ts`、store 中 `isNonTimeSeriesModel`，以及普通切片 `thermoStaticSliceFor`。列出每个模式是否真实随时间变化、是否默认展开示波器、是否允许单步与动作。
2. 对 J02、J04、J07、J08、J09、J10 的纯解析模式优先用插件 `classroomStatic` 声明课堂锁。无头引擎仍推进内部时钟时不要误报零步求解。只有确实满足无头静态契约才用 `timeSemantics='static-analytic'`。J10 目前在 R4 脚本被归动态，实际光学静态模式须按 85% 验收。若确有动态扫描，逐模式判断。
3. J03 测量模式下轻物块可以松绳上浮，不能把整个 measured 模式一律锁死。自由沉浮、松绳、绷紧转换均要验证。剪断实验的运行能力也不得由收起示波器推断。
4. 核对 Web 运行、单步、倍速、快捷键、演说、切片行为。静态模式保留拖动、调参和采点，禁止空转时钟、空示波器与“点击运行后采样”的误导文案。动态切静态立即停机，换回动态不自动补进时长。
5. 同步更新 `scripts/verify-r4-singlefile-offline.mjs`。动态项读实际时间和运动量，静态项改一个有效参数并校验对应物理读数，再切预设恢复。J08 额外运行 B1。切片里缺少目标舞台、只有装饰 SVG、发生外网请求或页面异常都算失败。

### C2. 量程与无效值

- **J05** 复核 `simulations/tb-b1-hooke-spring/{engine.ts,plugin.ts,engine.test.ts,PHYSICS_SPEC.md}`。保留新增 20 N 作为本仪器的教学量程，明示来源和适用范围。4 个 0.5 kg 钩码为 19.6 N，5 个为 24.5 N。超量程时载荷仍可显示，刻度和公式不能把理想外推量标为有效实测。将短告警放在默认可见区，长解释用普通文本，避免把整句话塞进不换行的数学行。核验卸载归零和量程两侧。补齐矩阵的 40 N/m × 0.05 m = 2 N 入口，离散钩码无法精确提供时增加独立标定工况，不修改历史钩码质量凑结果。
- **J07** 核对 `simulations/junior-series-parallel/engine.ts` 的开路内部哨兵。当前 reqOhm=0 不能直接成为公开的开路 0 Ω。用明确状态或可用性标志区分开路、有限电阻、故障短路。检查 computeObservables、公式、画布、试卷图、CSV、离线。开路标开路或 ∞，总电流为 0；理想电源短路显式无有限解，不把保护占位值作为正常零电流。
- **J03** 回归水中 100 cm³、物体密度 200 kg/m³ 的轻块上浮，另验 2500 kg/m³ 重块触底。核对松绳与绷紧、支持力、拖曳力和测力计可见性。实图检查 50、100、1000 cm³ 半浸、全浸、贴底和标签。事件定位沿用 bisectEvent。

## D. 共享工作台布局与视觉回归

### D1. 先量后改

1. 保持 `apps/web/src/index.css` blob 为 `26790f989ced6018e1541347b59ad3a13c541674`。仅改 `apps/web/src/v6-workbench-layout.css` 或对应组件。核对 main.tsx 引入顺序和实际选择器优先级。保留冻结文件已有的触控热区与数学字形安全间距要求。
2. 在 1280×720、1440×900、1920×1080 逐一打开 20 个实验。每个视口分别切黑板和投影，核对 documentElement 的实际 data-theme，收起设置面板并等字体、ResizeObserver 与布局稳定。每个入口应得到 6 行，共 120 行。重新加载后复测实验 ID、模型 ID、预设和任务内容。
3. `scripts/verify-v6-fix-r4.mjs` 的 measureStage 同时识别 simulation-canvas、three-stage-container 内画布及 v5-svg-canvas。确认取到当前可见主舞台。对 Canvas、SVG、Three 和布局浮层使用同一 CSS 像素坐标系。缺舞台写 MISSING_STAGE_ELEMENT 并失败。
4. 记录原始矩形、可见性、交集、并集及分母。右卡、任务栏、示波器、展开按钮、工具组、可见的 SVG 相机控件和压在舞台上的公式浮层均纳入。先裁到舞台，再去重取并集。不要用未扣遮挡的画布占视口面积。比较阈值用未舍入值，报告再保留小数。不同主题、视口、窗口与全屏各自保留证据。
5. 设舞台面积 S、遮挡并集 A，可见率为 (S−A)/S。静态至少 85%，动态至少 72%。以 1232×672 实测舞台为例，静态遮挡最多 124185.6 px²，动态最多 231813.12 px²。实际按 DOM 重算。超标时输出各浮层的独占面积，优先调整占用最大的组件。

### D2. 接手中断前的样式

| 项目 | 具体处理 | 拒收条件 |
|---|---|---|
| 播放区 | 核对 topbar-transport 居中和高度。修前 1280 宽时 top=−4。确认按钮与倍速选择器上下边界和焦点环均在顶栏内 | 顶部裁切、长标题压按钮、任一主题无法点击 |
| 预设与关闭 | 核对 preset-select 与 btn-close-parameter-panel 的实际点击框。修前两者重叠。按选择器和关闭区分别点击验证 | 选预设误关闭、关闭误打开下拉、箭头被覆盖 |
| 控制卡 | 48 px 顶栏、48 px 左轨、272 px 右卡。检查 max-height、外层滚动、滚动到底后的末个读数与返回顶部。主滑块和预设首屏可见 | 减少热区、隐藏关键参数、给少数模型硬编码缩放或改分母 |
| 公式 | 检查 .pf-right-formula .katex 实际字号，旧规则曾把字号放大到 22.5 px。当前试改 14 px，取消 108 px 嵌套截断。逐行比对 DOM 滚动尺寸与字形外接框 | 分式、下标、末行被切，出现两个套叠竖向滚动区。长公式先分行，保留必要的横向阅读能力 |
| 任务栏 | 试改宽度 27vw。核对长题目完整显示、展开与收起、C10 顶部量子图标题、J08 图轴、J03 吊点。必要时由舞台预留安全区 | 仅使面积达标但关键内容相交或文字压线 |
| 全屏 | 传送带同时开公式和示波器，从 t=0 连续运行，检查多个时刻的带速、物速、划痕、标尺、热量和公式末行 | 公式内部完整但遮挡图中矢量、标签或题目。不能只取一个幸运帧 |

fix-r4 原始失败集中在 J03 83.77%、J09 84.60%、C08 71.09%、C10 70.96%。总控注入试调曾分别测到 85.61%、86.45%、72.80%、72.67%，随后还改过任务栏和控制区。上述数字只供定位。新源码必须重新构建，再测所有 120 组合和额外交互状态。标签检查覆盖 J03 体积与重力、C01 力矩与相图、C07 场边界、C08 曲线、C10 势垒。

## E. SVG 运行时与跨端一致性

### E1. 确认现有改造的有效边界

1. 读 `apps/web/src/v5-scene/DeclarativeSimCanvas.tsx`、`vectorFrames.ts`、`vectorFrames.test.ts`、`scopeModel.ts`、`Camera2D.ts`、`DeclarativeSceneRegistry.ts`、`SvgPrimitives.tsx`。沿 `settleFrame → advancePhysicalTime → simStateRef → frames.publish → MotionLayer` 追踪。切片入口是 `apps/singlefile-exporter/src/V5SingleFileStage.tsx`。确认两宿主实际共用哪些代码。
2. 进场版本已去除旧 setRenderTick，动态层仍用 useSyncExternalStore 和 scene.renderScene。60 Hz 的订阅可能每帧重新建动态 JSX；父级又可能因遥测、闭包或相机对象变化重复工作。先用开发期计数器记录根组件、MotionLayer、五个场景、图表和公式的提交次数，采集真实浏览器性能轨迹。日志按秒汇总，避免每帧写文件。交付前清除临时调试代码。
3. 把物理推进、舞台绘制、图表采样、UI 遥测分开。步长沿用 PHYSICS_DT，单步沿用 SINGLE_STEP_QUANTA，物理状态只有一个写入源。禁止新建第二个独立物理循环。不能因显示掉帧、切屏或低频仪表跳过求解步骤。保留最大追赶预算和实际 advancedTime。
4. 优先用传送带做样板。静态边框、defs、器材和不变文字只在主题、参数、图层、尺寸或结构变化时重建。把移动物块、皮带纹理位移、矢量端点、读数、轨迹的计算整理成无副作用的投影函数；输出少量坐标和文本。React 负责创建节点和事件绑定，ref 只更新自己拥有的 transform、坐标、路径、文字等动态属性。不要让 JSX 和帧回调同时写同一属性，不用 innerHTML 替换树，不把引擎搬进组件。
5. 用相同方法推广。剪断场景更新绳索显隐、弹簧形变、相对时间；碰撞弹簧更新两物体、弹簧及能量；动态圆更新轨迹、边界和法向；三段场更新粒子、轨迹与碰撞点。保留 SmartLabelLayer 避让、DragHandle 指针捕获、主题切换和选层。轨迹历史有界，使用缓存与分段追加。只对实际变化的元素写 DOM。
6. 保留同一投影给 viewBox、clientToWorld、拖拽和指针缩放。移动相机时检查投影引用与最后已提交图像一致，特别关注动态 fit 和 dead-zone follow 同时工作的传送带。相机变动不能造成全宿主帧级 setState。处理挂载前投影为空、缩放中换主题、尺寸变化和卸载。
7. 暂停、终止、单步、重置和动作时强制刷新最后一帧。作用时刻只有一个状态快照，写入时间、曲线末点、表头、公式和导出。相同物理时刻不要重复插入多个尾点。检查第三量纲保护、单位切换和取消再选。暂停后不得有已排队帧写回旧读数。
8. 在 effect 清理取消 rAF、订阅和观察器，丢弃旧 epoch 的回调。空闲暂停期间避免无用的连续绘制。隐藏页面后恢复要重置墙钟，不能补演后台时间。针对快切模型、切课、换预设和重复挂载补回归。

### E2. 验收动作

| 对象 | 操作与证据 |
|---|---|
| 时钟 | 60/120/144/240 Hz 合成调度对比同一物理时长，另测 30 Hz、掉帧、长停顿和动作强制帧。分别统计实际求解步数、绘制、遥测、丢帧。合成调度不代替实机性能 |
| 剪断 | 30 次单步到 0.5000 s，发动作前后绝对时间相同，位置、速度、弹簧形变连续，绳张力解除；再走 6 步至 0.6000 s。重置再剪，旧命令不得重放 |
| 碰撞弹簧 | 四个历史预设各 480 次 1/240 s，末时刻 2 s。校验碰撞、脱离事件时间、剩余子步、能量与动量适用条件 |
| 复合场与磁场圆 | 入场、近切、相切、碰板、穿出、反向电荷、零场。按规格比对几何和事件，终止后时间与计数保持，单步不重复触发 |
| 传送带 | 跟随中缩放拖动、换图层和全屏。选 m/s、m 后加 J 应阻止并解释，移除 m 再加 J 应落右轴。暂停读数、曲线末点、导出同源 |
| 双端 | 同一组输入在 Web 和 file:// 各跑，比较事件类型与顺序、时间、状态、终止原因和关键读数。复测普通 Canvas、混合 Three、SVG、普通单文件、SVG 单文件各至少一条完整路径 |

不允许仅凭 vectorFrames 单测宣称 60 fps 或纯 ref 完成。按原验收规程保存真实时间序列、设备和 GPU、浏览器版本、分辨率、DPR 和采样窗口。不能运行硬件项就保持 NOT_RUN。

## F. 二十个实验逐项施工卡

所有行均按“目录点击 → 搜索 → 深链 → 刷新 → 核对任务、实际模型与预设 → 操作 → 定量比较 → 边界 → 复位”执行。以 [迁移矩阵](MIGRATION_MATRIX.md) 为教学规格。历史预设若参数不同，保留原预设并提供可达的实验工况，不能只改题目、测试期望或名称迎合旧模型。复用正确的已有能力，缺失的部分在模型和宿主中补齐。下表是最低动作集。

| 编号 | 操作与改动要点 | 必须断言 |
|---|---|---|
| J01 | 调支点、力方向、杆角。绘制力作用线和垂距 | 2 N×0.30 m 与 3 N×0.20 m 平衡；作用线穿支点时力矩为 0；倾斜时独立算二维叉积 |
| J02 | 选两股承重、100 N，拖到升高 0.2 m。切 1 至 4 股，加入动滑轮自重 | 两股理想拉力 50 N、绳端 0.4 m；各股满足绳长约束，效率与附加重量一致 |
| J03 | 执行 C2，再调液体密度 1000→1050、完全浸没后改变深度 | 排液 100 cm³ 时 0.98→1.029 N，显示 1.03 N；轻块稳态约 20% 入水，重块触底支持力 1.47 N |
| J04 | 改水深、容器形状、密度和连通器模式。拖到自由液面 | 0.20 m 水深为 1960 Pa，等深同压、自由面表压 0；连通横管在底部 |
| J05 | 依 C2 标定、挂载、卸载和越量程，切串并联 | 2 N 标定点、归零和告警可见；串联倒数相加，并联刚度相加 |
| J06 | 使法向力为 10 N、静/动摩擦系数为 0.4/0.3。若现有质量步距无法精确构造，增设可解释的法向载荷入口或独立精确工况 | 2 N 拉力对应静摩擦 2 N，阈值 4 N，滑动 3 N，方向与相对运动相反；匀速时合力为零 |
| J07 | 6 V 理想电源、两只 6 Ω，依次做串联、并联、断开、短路。另回访原高级 MNA | 总电流 0.5/2 A，串联各 3 V，并联各 1 A；开路零电流与短路警告。高级预设不受影响 |
| J08 | 在 Web 与切片逐行执行 B1，采集三个点，换阻后再采两个 | U 横轴、I 纵轴，0.1 与 0.05 A/V 分组，前后原始点和拟合来源可追溯 |
| J09 | 拖物体、旋转镜面、缩短镜长、移观察点 | 物距和像距均 0.30 m，间距 0.60 m。物像中点落镜面，连线垂直；有限镜面影响可见性 |
| J10 | 保留 f=20 cm、u=30 cm 的放大预设，再切 f=10 cm、u=30 cm。移动物体跨过焦点并调整光屏 | 两组 v 分别为 60、15 cm，倍率 −2、−0.5。焦点无有限像，虚像不能投屏，检查特殊光线 |
| C01 | 拖杆端、质心并释放，切竖直、偏心和转动惯量对照 | 独立核对杆长、力矩、相轨迹、能量；竖直对称工况无伪转动 |
| C02 | 相同初态运行两次，再给第二轨迹微扰 | 重复可复现，短时与细步参考一致，长时能量漂移守规格；不以最终分离作唯一证据 |
| C03 | 在圆盘、球等惯量间切换，调摩擦跨过滑滚转换 | 纯滚时 v=ωR，静摩擦足够时加速度符合斜面解析式，滑动耗散与接触状态一致 |
| C04 | 等质量双振子设同相、反相、单端激励，再设耦合为零 | 两角频率为 √(k/m)、√((k+2kc)/m)，无耦合不传能，拍频与差频一致 |
| C05 | 地面系和转盘系同屏，置零转速再反转 | 坐标变换还原惯性系直线；零转速两图一致，相同相对速度下科里奥利项反向 |
| C06 | 小角、大角、无驱动阻尼、受迫扫频分别采样 | 小角周期趋于 2π√(ℓ/g)，大角对照独立积分，无驱动阻尼机械能不增 |
| C07 | 改速度、电场与磁场，构造无偏转、纯磁场、零电荷、撞板和出界 | E+v×B=0 时直行，磁场半径正确，零场退化正确，临界事件唯一；SVG 舞台必须可测 |
| C08 | LC 自由振荡、线性 RLC 扫频、三种阻尼各取读数 | 周期 2π√(LC)、电流谐振角频率 1/√(LC)，计入电阻耗散；公式和末个读数可访问 |
| C09 | 比较第三体不同质量并复测近遇，另做 2–3 先碰 | 三体互相施力、质心惯性、守恒量与尺度换算成立。三质量 1、半径 0.14、步长 1/240 的既有近遇参考约 0.6860972726930967，独立回算接触边界 |
| C10 | 改势垒高度宽度和波包能量，检查零势、反射及边界 | 总概率预算闭合，矩形势垒对照解析或网格收敛。分区占据与透射通量分开标识，标题不被任务栏盖住 |

每个实验输出唯一 code、真实 modelId、presetId、输入顺序、读数来源、原始值和单位、独立预期、容差、差值、失败步骤、截图和日志。直接复用被测函数计算期望不能充当独立对照。无头和浏览器分别保留结果，不能互相顶替。

## G. 验收矩阵与反误判施工

### G1. 报告契约

1. 修改 `scripts/verify-v6-fix-r4.mjs` 的 EXPERIMENTS、measureStage、实验循环、负例和最终退出判断。把通用身份检查、交互冒烟和学科定量检查拆开。去掉“静态公式长度大于 4”或“顶栏文本有变化”即可通过的捷径。20 项逐个登记独立验证函数，无函数或未执行必须报告缺项。
2. matrix3Viewport 每行至少保存 code、expId、modelId、presetId、theme、viewport、stageKind、headerHeight、railWidth、panelWidth、原始与裁后矩形、canvasArea、unionOccludedArea、unobstructedVsCanvas、threshold、尺寸/面积/遮挡结果和截图路径。theme 从实际 DOM 读，viewport 用实际宽高。每个组合唯一，分母 20×2×3。把 projector 测量移进三视口循环，避免只在 1280 运行一次。
3. 逐项判断时以明确观测和独立期望为准。建议保存如下单条明细，实际读数由浏览器产生。这里是结构示例，不得复制到交付结果。

```json
{
  "code": "J08",
  "modelId": "junior-ohms-law",
  "presetId": "manual-blank-10ohm",
  "action": "record-second-voltage",
  "inputs": {"voltageV": 3.5, "resistanceOhm": 10},
  "assertions": [
    {"key": "currentA", "unit": "A", "expected": 0.35, "actual": 0.35, "absTol": 0.005},
    {"key": "sampleCount", "unit": "1", "expected": 2, "actual": 2, "absTol": 0}
  ]
}
```

4. 在聚合器读取时重新计算差值，拒绝非有限数、空断言、单位冲突、错误模型、错误预设和重复组合。显示容差只用于屏幕舍入，底层误差按规格。失败保存最小可复现参数和截图。没有原始观测的手填 PASS 不得计入。

### G2. 修 `scripts/v6-matrix-728.mjs`

| 函数或分支 | 具体修改 | 必须拒绝的输入 |
|---|---|---|
| viewportEvidence | 先收集真实失败，再查缺失和重复；按 code、两主题、三视口核对，并校验截图可读取 | 少主题时吞掉已有 FAIL、重复一条补足六行、截图缺失 |
| hasFullPresetCoverage | 从实际插件清单取得每模型预设 ID 集，对照每个预设成功完成的操作记录，核对集合、重复及额外项 | 仅布尔 true、仅分子等于分母、报告自己声明一个缩小的分母 |
| hasQuantitativeTeachingEvidence | 删除仅凭 quantStatus、dynamicStepUpdated、staticFormulaLen 通过的分支。要求 F 对应的独立数值和行为断言、任务与教材依据 | 正确路由配错物理结果、静态公式只有非空文本 |
| 物理 | 核对同候选 Vitest 的实际文件、执行状态、断言、无跳过、有效规格、解析/约束、边界和事件。查清别名目录 | 只有文件存在、跳过断言、错误模型映射、空测试数组 |
| 二维与交互 | 将面积、标签、手柄和动作覆盖分别留底，再按验收规程合并。某一入口合格不能代表同模型其他入口 | 只测默认预设、只看主舞台、不操作手柄 |
| 公式与数据 | 核对同一快照中的值、单位、采样、回放与导出，公式 ID 集对照所有适用模式。单独裁切测试只作子项 | 因未裁切就推断公式全正确、声称全覆盖但无具体清单 |
| 三维与课堂展示 | N/A 需要预登记依据。具备 3D 的模型检查拾取、故障恢复、展平、性能和设备记录 | 没有 GPU 被标成 N/A，或把自动截图当人工金图通过 |
| 离线 | 核对同批次原件、测试前后与当前 SHA-256、字节、模块图、无外网、真实动作和课堂包关联 | 回退历史 HTML、同名换内容、静态项只读到标题、单项失败被总计吞掉 |

状态优先顺序为适用项已实测失败 → FAIL；未失败但证据不全 → NOT_RUN；全部达标 → PASS。N/A 只能用于预先说明的不适用项。对缺失、冲突和重复分别输出清单。已执行且失败的原始行不因新增字段缺失自动变成未跑。输出汇总必须满足各状态之和等于实时模型数乘 8。现有文件名保留兼容，当前为 744 格。另保留旧 43 单元视图和历史 84 模型保护集。

### G3. 避免污染旧证据

给矩阵生成器增加输出存在保护，默认新批次、显式指定输出目录，禁止调试时无参重写历史矩阵。缺少有效清单时不能输出空表成功。将“报告已生成”和“候选通过”分开，最终封板命令对任一 FAIL、适用 NOT_RUN、分母异常、摘要不符返回非零。负例测试走生产校验函数；故意制造的失败必须保留在隔离目录。

## H. 执行命令、证据与交回总控

### H1. 先做定向验证

以下命令在实际工作树根执行，分别记录退出码。PowerShell 中原生命令失败后要读取 $LASTEXITCODE，不要让后续打印或截取日志掩盖错误。仅使用已安装且与锁文件匹配的工具链。下列内容是施工指令，未在本次文档交接中重新执行。

```powershell
node node_modules/vitest/vitest.mjs run simulations/junior-ohms-law simulations/junior-series-parallel simulations/tb-b1-hooke-spring simulations/junior-buoyancy-archimedes
node node_modules/vitest/vitest.mjs run apps/web/src/store/useClassroomStore.test.ts apps/web/src/stage/clockPolicy.test.ts apps/web/src/v5-scene apps/web/src/experiments
node node_modules/typescript/bin/tsc -p apps/web --noEmit
node node_modules/typescript/bin/tsc -p apps/singlefile-exporter --noEmit
node node_modules/typescript/bin/tsc -p simulations --noEmit
node node_modules/typescript/bin/tsc -p scripts/tsconfig.json --noEmit
git diff --check
git hash-object apps/web/src/index.css
```

新增 SDK、单文件、宿主和脚本回归也加入对应命令。若工具不可用，优先用仓库现有入口解决并记录差异。公共代码改动后按 L2 扩展到完整影响域。不要仅做文档修改就启动运行门禁。

### H2. 新批次命令模板

**先完成 A1 的参数接线，再使用下面的批次命令。** 当前浏览器脚本和 449 审计脚本均有固定旧路径。未改好之前传参不会自动隔离。先用不存在的批次确认读写路径指向新的目录。以下以子路径候选为例，根路径另建独立批次或子目录，保留两者关联。

```powershell
$batch = 'writer-r5-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
$proof = Join-Path 'artifacts/v6' $batch
$shots = Join-Path 'artifacts/ui-audit/v6' $batch
New-Item -ItemType Directory -Path $proof,$shots -ErrorAction Stop
New-Item -ItemType Directory -Path (Join-Path $proof 'singlefile') -ErrorAction Stop
node scripts/v6-inventory.mjs --check-baseline "--out=$proof/inventory.json"
node scripts/run-v6-audit-449.mjs "--batch=$batch"
node node_modules/vitest/vitest.mjs run --maxWorkers=4 --reporter=json "--outputFile=$proof/vitest-results.json"
node scripts/run-verify-vault.mjs
node scripts/run-verify-packs.mjs
node scripts/run-verify-scenes.mjs
```

最终测试结果应包含真实 engine.test.ts 路径、断言明细和失败数。若使用上述本地 CLI 生成证据，核对与工作区正式命令的配置、测试范围及所需构建前置步骤。JSON 报告不能替代未覆盖的正式门禁。头部 24 步体检不能替代长时守恒或交互。异步 WASM 预设需等初始化完成，验证实际步进和释放。

按 [验收规程第 2 节](ACCEPTANCE_AND_HANDOFF.md) 完成当前基础路径构建和 E2E 后，执行该路径的浏览器脚本。最终一次相关源码更改后重建对应产物。切换路径前归档构建清单，不能拿子路径产物冒充根路径。

```powershell
node scripts/verify-v6-fix-r4.mjs "--batch=$batch"
node scripts/verify-v6-fix-r4.mjs "--batch=$batch" --negative-selftest
```

正例应退出 0。目前负测约定命中故障时故意返回 1，先核对逐项结果和所有预期故障，再记录“负例有效”。若后续改为测试框架断言，则写清新约定。禁止复用正例的 report.json 保存负例。

### H3. 单文件和离线专测

先串行导出本轮重点清单。导出器使用共享构建目录，未证明隔离前不要并发写入。下面清单用于回归，最终依全部适用模型和变更闭包补齐。

```powershell
$models = @(
  'junior-ohms-law','junior-series-parallel','junior-buoyancy-archimedes',
  'junior-liquid-pressure','junior-pulley-system','junior-lever-balance',
  'junior-plane-mirror','tb-b1-hooke-spring','gk-optics-thin-lens-mirror-combo',
  'mech-block-conveyor','gk-mech-instant-cut-acceleration',
  'gk-mech-collision-spring-energy','gk-em-particle-magnetic-boundary',
  'gk-em-three-stage-combo-field'
)
foreach ($model in $models) {
  node apps/singlefile-exporter/export.mjs "--model=$model" "--out=$proof/singlefile/$model.html"
  if ($LASTEXITCODE -ne 0) { throw "Export failed for $model" }
}
node scripts/verify-r4-singlefile-offline.mjs "--batch=$batch"
node scripts/v6-matrix-728.mjs "--batch=$batch" --negative-selftest
node scripts/v6-matrix-728.mjs "--batch=$batch"
```

先从实际 SVG 注册表核对五个目标 ID，未覆盖项补齐。扫描文件夹只能得到已产出项，必须与应交付清单做双向差集。对每份切片记录源模型、预设、字节、模块图、文件摘要、离线前后读数、操作结果、请求日志和截图。无关 three、WASM、mathjs、Excalidraw 及全量模型不得进入教学切片。完整课堂包、PWA 断网冷启动与升级另测。测试仅在独立本地浏览器配置执行，不接触用户凭据。

### H4. 最后交付

1. 更新 [进度账本](PROGRESS.md) 和 [写手交接日志](../WRITER_HANDOFF_LOG.md)，分开记录进场既有修改、反重力本次修改和总控待验。加上真实轮号与 T0/T1/T2，缺样写明，不能用估计填补。
2. 文件清单至少包括当前源码摘要、差异清单、构建标识、所有命令与退出码、失败前后证据、逐预设明细、20 项定量报告、120 组布局记录、跨端动作对照、设备与性能记录、八列矩阵、原图和剩余问题。保留单项失败输入与可重新执行的命令。
3. 维护 `docs/ui-benchmark/` 四幅原始金图不变。按主方案覆盖八样板与 E04、四旗舰、全量历史模型及新增项。总控将实际打开原图并排复核。不要为补证据修改金图或仅保留通过截图。
4. 交回前重读报告、核验路径和摘要、统计 PASS/FAIL/NOT_RUN/N/A、核对分母和重复。检查 `git diff --check`、`git status --short -uall` 和冻结样式 blob。没有授权不要提交、推送、部署或发布。
5. 自行修复所有可复现且在范围内的问题。若仅剩真实硬件、权限或外部依赖阻塞，列明已尝试的命令、具体缺口和风险，保持 HOLD。最终候选未固定或证据不足也保持 HOLD，不以“已交给总控”代替完成。

### H5. 总控收到交付后独立执行

先从空白预设现场复做 J08 三点采集、换阻和清空，再做 J07 开短路、J03 松绳和沉底、J05 量程、J10 成像。随后核对六种布局组合、手柄和公式，抽查 SVG 同帧读数及生命周期，复做负例、挑选离线原件断网操作。最后逐格追踪矩阵依据与构建一致性，按 S6 门禁给结论。总控负责验收、复现、分级和退回清单，产品修改统一由反重力负责。

## 可直接交给反重力的启动指令

> 进入 PhysForge 的 scratch/wt-local-v4-a07-final 工作树，先读 docs/v6/R5_WRITER_EXECUTION.md，再按该文件 A 到 H 施工。保留进场已有修改，先用 J08 空白预设复现调电压丢点，再修网页和离线宿主。按二十个实验逐项验证物理含义，补齐布局、SVG、矩阵及交付证据。无需逐包等待总控确认。禁止用硬编码期望或自报 PASS 替代实测，不能覆盖旧证据。完成可执行工作后一次性交回 Codex 独立验收，未满足封板门槛保持 HOLD。
