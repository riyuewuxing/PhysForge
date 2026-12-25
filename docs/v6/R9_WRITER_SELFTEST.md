# 第九轮修订版 · 反重力施工、自测和交付单

本单是下一批交付入口。反重力负责修改、主动寻找反例、实机看图与留证，总控随后独立复验。执行目录为 `D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`。沿用 [R5 原施工单](R5_WRITER_EXECUTION.md) 和 [S6 规程](ACCEPTANCE_AND_HANDOFF.md)。历史证据在 [第九轮验收单](../../artifacts/ui-audit/v6/codex-r602/REVIEW.md)，不要改动旧批次。即使历史文件不在另一台机器上，也能按本单施工。

**交付判定**　下列三项均需先复现失败，再修复，再在末次相关修改后的同一候选上自测。正例失败、负例没被拦下、缺实图或未看图时继续施工。环境阻塞标明 BLOCKED 和可复现原因。尚未完成的全版本工作保留 NOT_RUN，局部完成可以交回，不宣布 S6。

## 1. 我怎样发现问题，写手如何复现

第九轮对现有 /PhysForge/ dist 和原 HTML 复验，未自行重建。全仓 395 文件 2843 项通过，20 实验、120 布局、5 演说通过。原全扫描 93 模型各测默认入口的 3 尺寸 × 2 主题，再切 457 个预设采集公式。它不测每次切换后的面积。总控在此基础上做了三项独立操作。新增脚本把原临时操作固定下来，不需要再自行拼接浏览器代码。

### 1.1 修改前运行，保存红灯

下面是本地已有旧产物时的复现命令。旧清单来自 writer-r6-01，旧切片来自 writer-r6-02。第一条使用当前 dist，若已换版本先记录摘要，不要冒充旧基线。没有旧产物时在未修源码上按第 2 节生成自己的基线，替换两个来源名。

```powershell
$red = 'writer-red-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
node scripts/v6-writer-preflight.mjs "--batch=$red" --source=writer-r6-02
$layoutExit = $LASTEXITCODE
node scripts/v6-audit-all-models-browser.mjs "--batch=$red-negative" --audit-batch=writer-r6-01 --models=optics-wave-interference --inject-preset-mismatch
$negativeExit = $LASTEXITCODE
```

旧版第一条应退出 1，38 行布局有 12 行失败，48 个角度读数均通过。第二条旧版错误退出 0。可以对照[重放报告](../../artifacts/ui-audit/v6/codex-r602-replay/preflight/report.json)和[错配负例](../../artifacts/ui-audit/v6/codex-r602-replay-negative/all-models-report.json)。产物路径不可复用。已修复后应分别为 0 和 1，并符合下文内容断言。

### 1.2 真实浏览器操作与整改

1. 用隔离的无头 Chromium，新上下文、禁用 Service Worker、拦截外网，按 `?model=<id>` 打开本机生产包。额外脚本用 1280×720，切 chalkboard、projector，依次真实选择全部预设，等 250 ms 后读取宿主、选择器、舞台、遮挡矩形、公式截断和截图。布局记录第 n 行对应 layout-n.png，n 从 1 起。若出现时序抖动，等待宿主及绘制帧就绪再读，不能反复重试只取绿灯。
2. 传送带 4 预设、波动光学 11 预设、瞬时加速度 4 预设。顶栏/侧轨/右卡保持 48/48/272 px。舞台可见比例按 1 减去浮层在舞台内的矩形并集面积除以舞台面积，动态 ≥72%，静态光学 ≥85%。使用未四舍五入的数据判定。传送带原为 73.29%，空气劈尖 85.26%。牛顿环 newtons-rings-standard、newton-bright-center、newton-dense-outer-rings 为 83.91%，光栅 grating-missing-order-3、grating-rational-missing 为 80.40%，grating-overlap-invalid 为 83.71%。两主题均失败。
3. 先修改 RightControlPanel.tsx 和 v6-workbench-layout.css 的短视口内容排布，压缩重复说明和空白，保留关键控件、无效工况警告、公式与读数。不得缩小字号掩盖问题、改冻结 index.css 或改阈值。将光学 11 预设在 1440×900、1920×1080 两主题也补测，另存 44 行。新增脚本只覆盖 1280，不能用全扫描的默认入口顶替此项。
4. 调劈尖夹角时总控通过原生 input 的 value setter 写入，再依次派发 input、change，读取输入值、相邻可见标签及间距。网页两主题和离线各测 0 至 0.030°、步长 0.002°。非零角用 0.000589/(2 tan(απ/180)) mm 对照，允许五位小数舍入误差 0.0000051 mm。0.002° 应为 8.43680 mm，0.004° 应为 4.21840 mm。真零角不出现有限间距。另亲手拖动一遍、切预设恢复，核对画布标注。自动脚本不替代手柄测试。
5. 逐张对照 layout-n.png 与行数据。特别看投影主题传送带 m₁、深底物体 B、牛顿环中心截面和峰顶、示波器末项。记录具体文件和差距。离线 J06 在参数展开和收起两态测试 N=49/50/0，m=6、μs=0.8、μk=0.3、8 N/s。49 在 4.9 s 起滑，50 和自动载荷 0 在 6 s 仍静止。力标不压质量和测力计，横轴显示秒，无日期。再测 5→3 N 匀速和 5→2 N 减速停驻。看图不能由退出码替代。

### 1.3 错配注入和离线误报

- 注入入口仅允许单个波动光学模型和独立以 -negative 结尾的批次。选择 air-wedge-flat-fringes 后只在隔离页面把 data-active-preset 改为 injected-mismatch。原脚本吞掉等待超时并只认 selectedValue。修 scripts/v6-audit-all-models-browser.mjs，等待失败应保留诊断，采集时核对 modelId、pid、selectedValue、activePresetAttr 和实际渲染就绪状态。缺失、空值、滞后均不能记覆盖。不同预设允许同样公式。增加缺失、空串和滞后负例。验收时必须有注入证据及具体失败原因，不能根据命令行标记直接返回失败。
- 原离线脚本错判 O01 为动态，真实产品禁用播放且能调参。改 scripts/verify-r4-singlefile-offline.mjs 的预期分类，与 SingleFileApp.tsx 的 waveOpticsSlice 和实际模式对齐。验证播放、单步均锁定，读真实物理量、真零角、恢复预设，保留动态模型意外禁用时失败的反例。禁止仅因按钮禁用或整页文字变化放行。原批 2 件为 1/2，J06 通过。要复现可把两份旧 HTML 原样复制到独立新红灯批次的 singlefile 目录，核对复制前后 SHA256 后运行离线脚本，仅用于重现。不要向旧目录写报告。

## 2. 末次修改后的正式自测

从工作树根运行 PowerShell。使用同一新批次，命令后立即记录退出码。任一正例失败先收集失败证据，修复后用新批次重测。记录 T0/T1/T2，保存控制台日志。以下是待施工的交付流程，总控第九轮未代执行重新构建和 16 份导出。

```powershell
$batch = 'writer-r6-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
$proof = "artifacts/v6/$batch"
$shots = "artifacts/ui-audit/v6/$batch"
New-Item -ItemType Directory -Path "$proof/singlefile",$shots -ErrorAction Stop
function Assert-PhysForgeResult([string]$step) {
  if ($LASTEXITCODE -ne 0) { throw "$step failed with exit $LASTEXITCODE" }
}
git rev-parse HEAD
git status --short -uall
git diff --check
Assert-PhysForgeResult 'diff'
if ((git hash-object apps/web/src/index.css) -ne '26790f989ced6018e1541347b59ad3a13c541674') { throw 'Frozen CSS changed' }
pnpm typecheck
Assert-PhysForgeResult 'typecheck'
node scripts/v6-inventory.mjs --check-baseline "--out=$proof/inventory.json"
Assert-PhysForgeResult 'inventory'
node scripts/run-v6-audit-449.mjs "--batch=$batch"
Assert-PhysForgeResult 'headless audit'
node node_modules/vitest/vitest.mjs run --maxWorkers=4 --reporter=json "--outputFile=$proof/vitest-results.json"
Assert-PhysForgeResult 'Vitest'
$env:VITE_BASE_PATH = '/PhysForge/'
$env:PF_E2E_BASE_PATH = '/PhysForge/'
pnpm build
Assert-PhysForgeResult 'build'
$models = @(
  'gk-em-particle-magnetic-boundary',
  'gk-em-three-stage-combo-field',
  'gk-mech-collision-spring-energy',
  'gk-mech-instant-cut-acceleration',
  'gk-optics-thin-lens-mirror-combo',
  'junior-buoyancy-archimedes',
  'junior-lever-balance',
  'junior-liquid-pressure',
  'junior-ohms-law',
  'junior-plane-mirror',
  'junior-pulley-system',
  'junior-series-parallel',
  'mech-block-conveyor',
  'tb-b1-friction-transition',
  'tb-b1-hooke-spring',
  'optics-wave-interference'
)
foreach ($model in $models) {
  node apps/singlefile-exporter/export.mjs "--model=$model" "--out=$proof/singlefile/$model.html"
  Assert-PhysForgeResult $model
}
$files = Get-ChildItem "$proof/singlefile" -Filter '*.html' -File
if (Compare-Object ($models | Sort-Object) ($files.BaseName | Sort-Object)) { throw 'Slice IDs differ' }
$files | Get-FileHash -Algorithm SHA256 | Export-Csv "$proof/slices.csv" -NoTypeInformation
node scripts/verify-v6-fix-r4.mjs "--batch=$batch" --base-path=/PhysForge/
Assert-PhysForgeResult '20 experiments'
node scripts/v6-audit-all-models-browser.mjs "--batch=$batch" "--audit-batch=$batch" --shots
Assert-PhysForgeResult 'all models'
node scripts/v6-writer-preflight.mjs "--batch=$batch"
Assert-PhysForgeResult 'extra layouts and angles'
node scripts/verify-r4-singlefile-offline.mjs "--batch=$batch"
Assert-PhysForgeResult 'offline'
```

15 份旧清单仅 J06 在上批重导，O01 新增，旧清单还有 14 件待重导。最终新批次统一串行生成 16 件，避免共享输出相互覆盖。[文件差集](../../artifacts/ui-audit/v6/codex-r602/slices.json)。新增模型另补，不得缩减既有清单。正式自测不要用 --source 指向旧批。

### 三组负例与矩阵

```powershell
node scripts/v6-audit-all-models-browser.mjs "--batch=$batch-negative" "--audit-batch=$batch" --models=optics-wave-interference --inject-preset-mismatch
$exit = $LASTEXITCODE
$neg = Get-Content "artifacts/ui-audit/v6/$batch-negative/all-models-report.json" -Raw -Encoding utf8 | ConvertFrom-Json
if ($exit -ne 1 -or $neg.injectedFault -ne 'preset-mismatch' -or $neg.summary.passedModels -ne 0 -or $neg.summary.presetFailModels -ne 1) { throw 'Mismatch not rejected' }
foreach ($script in @('verify-v6-fix-r4','v6-matrix-728')) {
  $raw = node "scripts/$script.mjs" "--batch=$batch" --negative-selftest
  $exit = $LASTEXITCODE
  $raw | Set-Content "$proof/$script-negative.json" -Encoding utf8
  $result = ($raw -join [Environment]::NewLine) | ConvertFrom-Json
  $ok = if ($script -eq 'verify-v6-fix-r4') { $result.allRejected } else { $result.allOk }
  if ($exit -ne 1 -or $ok -ne $true -or !$result.checks -or ($result.checks.PSObject.Properties | Where-Object { $_.Value -ne $true })) { throw "$script negative control failed" }
}
node scripts/v6-matrix-728.mjs "--batch=$batch" --strict
$matrixExit = $LASTEXITCODE
Get-Content "$proof/matrix-93x8.json" -Raw -Encoding utf8 | ConvertFrom-Json | Select-Object counts,binding
```

人工核对错配报告中的两个 ID、目标预设及失败原因。浏览器崩溃、缺文件、错误参数和注入未发生均不能算负例通过。未修前错配会返回 0，属于要修的红灯。严格矩阵若有 FAIL 或 NOT_RUN 会返回 1，必须记录原码并保持 HOLD。无报告按执行失败处理。当前矩阵不会自动读取新增 preflight 报告，交回时附独立结果，若有实测失败必须同步到相应格，不能被默认入口结果覆盖。

## 3. 写手交回格式

在 docs/WRITER_HANDOFF_LOG.md 和 docs/v6/PROGRESS.md 写入以下内容，并把原件留在批次目录。

1. 工作树、HEAD、未提交差异、批次、命令和退出码、入口 JS 与 HTML 摘要、16 个切片的 ID 与 SHA256，注明是否在末次编辑后构建。
2. 三项各写“原失败输入 → 修复文件 → 修后读数 → 证据路径”。附 38 组复测、44 组补测、48 次读数、离线原图和人工判断。保留反例失败证据。
3. 列出全仓通过和失败数、20/120/5、默认入口数、逐预设明细、浏览器错误、外网请求、离线成功数与分母。核对新增模型后的实际分母；本批基线是 93/457/558。逐维列 PASS、FAIL、NOT_RUN、N/A，核对总和及重复项。
4. 列未执行项、风险和原因。根路径、PWA、课堂包、WASM、四旗舰金图、真实硬件等按原规程另行验收。无授权不提交、不推送、不部署。交回总控后由总控另起批次独立复验。
