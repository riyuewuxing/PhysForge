# PhysForge V6.0 施工进度与交接账本

> 本账本由唯一施工写手持续维护。所有时间、哈希、命令、退出码与测试结果均来自实测。

## 工作树与环境基线
- **工作树路径**: `D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`
- **分支 / 基线 HEAD**: `local/v4-a07-final-acceptance` / `99786679d77bdef6cae97d82095d5c7fb8b367d7`
- **进场既有未跟踪文件**: `docs/V6_UNIFIED_ARCHITECTURE_AND_NATIVE_PLAN.md`、`docs/v6/`（主方案、迁移矩阵、验收规程、历史资产 JSON）
- **冻结样式锁**: `apps/web/src/index.css` blob = `26790f989ced6018e1541347b59ad3a13c541674`（匹配）
- **工具链**: Node.js `v24.18.0` · pnpm `11.24.0` · Windows PowerShell 5.1

---

## 阶段进度总表

| 阶段 | 状态 | 备注 |
|---|---|---|
| S0 基线与规则 | 自检通过 | 资产集合一致，三项搜索缺失与四预设时间缺口已精确复现，AGENTS.md 第 9 节已更新 |
| S1 原生主目录与外部参考库 | 自检通过 | 93 原生（基线 84 + 9 新增，含 J07/J08 原生化）默认可达、457 预设全量索引（含基线 425）、外部参考库 146 条隔离 |
| S2 插件契约与唯一运行时 | R11 深化静态契约与原子快照深拷贝 | 保留 `applyParamEdit`/`ScopedActionCommand`/`physicalTimeline`；`tb-b1-force-composition` 声明 `static-analytic`；`SingleFileApp` `__pfReadRuntimeSnapshot().lastParamEdit` 返回独立深拷贝 |
| S3 通用 UI、仪器库与八样板 | R11 通过 120/120 + 60/60 静态两态 + 22/22 O01 数值态 + 24/24 力合成 | 冻结 `index.css` 未改；消除 `.pf-katex-row` 16 px 冗余行距与单列长读数堆叠；五静态模型两主题三视口两态、O01 11 预设数值态、力合成 4 预设三视口全 `≥85%` 且零重叠 |
| S4 存量模型迁移与规格 | R24 定点精修 `04_fullscreen_3d` 四处视觉瑕疵与 `01` 高屏公式可读性（`writer-r24-20261224-2125`） | 93/93 `PHYSICS_SPEC.md` 与 `engine.test.ts` 齐全；`EXTERNAL_146_DISPOSITION` 维持 **146/146**（`candidateBacklog=0`）；**80 份教研包 / 211 题** `verify-r20-teaching` **93/93 PASS**；`verify-r20-interaction` **93/93 PASS（145 手柄 + 19/19 真拖拽）**；`verify-r20-formula-data` **93/93 PASS（5/5 SVG）**；`verify-r22-classroom-presentation` **93/93 PASS（11/11 工具往返）**；`R24-VIS-01..04` 与 `01` 高屏 14 px 公式（零滚动条/零溢出）全部闭环，**RTX 5070 独占 6/6 × 3 轮 = 18/18 全绿（207.79–209.99 fps，`glP95 = 4.9 ms`，`0% > 33.33 ms`，`rr = 1.0000–1.0029`）** |
| S5 初中 J01–J10 / 竞赛 C01–C10 | R24 零改动逐件校验并复用 R23/R22 全部 93 件同源切片与非空模块图（93/93 离线与 C02/C09 全绿） | 未改动 `simulations/` 与导出器，逐件核验 SHA-256 93/93 与 R23/R22 一致（`carried-r22-identical`, 总 `197,729,793 B`, 最大 `builder-mechanics-lab` `2,413,230 B`, `module-graphs` 93/93 非空 `min=70/max=85/leaks=0`）；`verify-r4-singlefile-offline` **93/93 PASS**、`verify-r18-new10-offline` **10/10·58/58**、`verify-r17-c02-c09`（正 0 / 负 1） |
| S6 候选冻结与交接验收包 | **HOLD / 禁止自行封板（交总控像素终审 `writer-r24-20261224-2125`）** | 全部门禁严格绑定末次终版构建（`/` `index-YL-wOUwD.js` `292,516 B gzip[9]` + `/PhysForge/` `index-4zyb9JsI.js` `292,560 B gzip[9]`, `liveMatchesSubpath=true`, 同源绑定全 `true`）；离线教室包（`782 files / 36,824,526 B / blockedExternal=0`，默认清理无错）、双基址 PWA & E2E（零报错零外网）、`fix-r4`（20/120/5）、`all-models`（93/93）、`preflight`（38/44/48）、3D 软渲染 **6/6**、**RTX 5070 真机硬件 6/6 × 3 轮 = 18/18 PASS（207.79–209.99 fps）**、11 套负例自检 + 5 项真浏览器注入全 `exit=1`。严格矩阵维持 **`564/0/93/87`**（**7/8 列全绿**，`三维适用性` **6/6 PASS**，仅余 `课堂展示` 93 格待用户上传新版 RTX 5070 四旗舰拼板交总控终审） |

---

## 施工记录

### V6.0 第二十四轮极轻量四旗舰视觉精修：`R24-VIS-01..04` 与 `01` 高屏公式零溢出闭环（writer-r24-20261224-2125 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | e10PoseClock.ts & e10PoseClock.test.ts 原样未改 | git status --short 287 项（-uall 343 项） | git diff --check exit 0
旧证据保留      writer-r23-20261224-1912、gemini-r24-20261224-1955 及更早全部保留未覆盖；本轮新建 writer-r24-20261224-2125（含 5 个 writer-r24-*-negative 真实故障注入目录）
实际时间        T0=2026-12-24T21:23:34+08:00 | T1=2026-12-24T21:57:26+08:00（约 33.9 分钟实测墙钟，写文档前采样）
整改映射        [A · 定点修复 04_fullscreen_3d 四处肉眼瑕疵（R24-VIS-01..04）]
                - R24-VIS-01（apps/web/src/stage/ThreeStage.tsx）：调整 finite-solenoid 全屏默认 body 的 heroFrame 与拟合参数（padding=round(min(rw,rh)*0.135)、minFill=0.78、top>=max(top,legend.bottom+12,0.14*rh)、bottom<=dock.top-0.055*rh、left>=0.18*rw、right<=panel.left-24）；1440×900 实测 body=425..891×271..613（fitOverlaps=0），顶部青线清晰位于「点选场景参数」下方、底部青线清晰位于「2D 剖面」上方；保留 R23 高刷 VSync 解锁、!dirty 零空转与 30 fps 慢帧降频。
                - R24-VIS-02（apps/web/src/v6-workbench-layout.css）：以高特异性规则覆盖 [data-e10-solenoid-presentation="true"][data-e10-compact-hero="true"] 下的 e10-legend-stack，移除 width: calc(100% - 344px)，改为 left: 16px、单列网格、width: fit-content、max-width: min(440px, 34vw)、gap: 4px（1440×900 实测 16..427.5×90..188），彻底让出中上方主舞台且 v 速度不贴边不裁切。
                - R24-VIS-03（apps/web/src/stage/ThreeStage.tsx）：在不改变三维洛伦兹力矢量箭头物理方向的前提下，对 finite-solenoid 将 forceLabelAnchor 外推偏移由 0.22 调整至 0.56，红色 a洛 标牌清晰落在暗背景空旷区、不叠压铜丝与青色底线。
                - R24-VIS-04（apps/web/src/stage/spatialMaterials.ts + ThreeStage.tsx + v6-workbench-layout.css）：保持全部 33 条真实采样场线与 spatialMaterials.test.ts 未改（保留 dim.opacity > 0.2 契约），将 context core opacity 收敛至 0.21（vertexColors=true）/0.26（false）、halo opacity 收敛至 0.012，并在 ThreeStage.tsx 将 context 线径由 0.005 收至 0.0026、context halo 线径由 0.018 收至 0.007（meridian core=0.86/0.0065、halo=0.24/0.016），外围回流线视觉显著退后；右上毛玻璃公式卡宽度扩至 min(340px, 25vw)，主公式字号改为 clamp(28px, calc(24 * var(--pf-ref-unit)), 36px)（1440×900 实测 33.75 px），padding-block: 5px 10px 与 overflow-y: hidden 消除 2 px 纵向滚动条（cw===sw=298、ch===sh=67/67）。
                [B · 01_workbench_em 高屏右侧公式可读性（严守 1280×720 紧凑分支与 272 px 宽）]
                - apps/web/src/v6-workbench-layout.css：新增 @media (min-width: 1200px) and (min-height: 780px) and (orientation: landscape) 将右栏公式提升至 14px，并补 padding-inline: 2px、overflow-y: hidden 与 column-gap: 8px；1440×900 DOM 探针实测 01/02/03 全部公式行 cw===sw、ch===sh（零滚动条、零裁切）。
                [C · 新增轻量回归单测]
                - 新增 scripts/r24-regressions.test.ts（4/4 PASS：校验 index.css 冻结、R22/R23 切片 CSV 93 条逐件一致与 e10PoseClock 存在、v6-workbench-layout.css 选择器/字号契约、spatialMaterials 对比度收敛契约）。
                - RTX 5070 独占实测表（Google Inc. (NVIDIA) · ANGLE Direct3D11 · chromium-1228/chrome-win64/chrome.exe · isSoftwareRenderer=false · hardwareGpuVerified=true · status=PASS · 零并发 · 终版 dist-subpath index-4zyb9JsI.js · 空舞台基线 207.13 fps, measuredRefreshHz=209）：
                  · em-3d-magnetic-fields        | PASS | R1 209.49(2095,10000.4ms,glP95=4.9,0%,max=28.6,rr=1.0004) | R2 209.99(2100,10000.5ms,glP95=4.9,0%,max=5.4,rr=1.0000) | R3 209.89(2099,10000.5ms,glP95=4.9,0%,max=9.5,rr=1.0000)
                  · em-induction-double-rod      | PASS | R1 209.89(2099,10000.4ms,glP95=4.9,0%,max=8.7,rr=1.0000)  | R2 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.4,rr=1.0000) | R3 209.99(2100,10000.5ms,glP95=4.9,0%,max=5.9,rr=1.0004)
                  · builder-composite-em-field   | PASS | R1 209.89(2099,10000.5ms,glP95=4.9,0%,max=9.6,rr=1.0004)  | R2 209.89(2099,10000.4ms,glP95=4.9,0%,max=9.6,rr=1.0000) | R3 209.89(2099,10000.5ms,glP95=4.9,0%,max=9.5,rr=1.0004)
                  · stse-em-devices-suite        | PASS | R1 209.89(2099,10000.5ms,glP95=4.9,0%,max=9.5,rr=1.0004)  | R2 209.99(2100,10000.5ms,glP95=4.9,0%,max=6.1,rr=1.0000) | R3 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.3,rr=1.0000)
                  · stse-tokamak-magnetic-mirror | PASS | R1 209.99(2100,10000.5ms,glP95=4.9,0%,max=5.4,rr=1.0004)  | R2 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.4,rr=1.0000) | R3 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.5,rr=1.0000)
                  · astro-orbital-mechanics      | PASS | R1 208.09(2081,10000.5ms,glP95=4.9,0%,max=14.3,rr=1.0029) | R2 207.89(2079,10000.4ms,glP95=4.9,0%,max=14.4,rr=1.0000)| R3 207.79(2078,10000.4ms,glP95=4.9,0%,max=14.3,rr=1.0000)
                - 全部 18/18 轮 207.79–209.99 fps、glP50=4.8 ms、glP95=4.9 ms、glP99=4.9–5.5 ms、>33.33ms 全为 0%、rr=1.0000–1.0029。
                [硬件 GPU 四旗舰拼板重拍与逐像素自检]
                - 同工况拼板：artifacts/ui-audit/v6/writer-r24-20261224-2125/flagship-4/compare-flagship-4-same-condition.png（1,994,926 B, sha256=7B2C2A175F4CD23F00DFC8E134E7ABD9C66CFF9640F20C565BA19706C706B65B）
                - 默认拼板：artifacts/ui-audit/v6/writer-r24-20261224-2125/flagship-4/compare-flagship-4.png（1,929,950 B, sha256=03DDBF2A6913618746A37AF5AF9B27B7E56FC92DBA5A130BEC7F1A5A59144FD2）
                - 逐张 read_file 亲自核验：04 四处瑕疵 R24-VIS-01..04 全部消除（留白匀称、左上图例紧凑零压圈、a洛 清晰落暗背景、外围场线柔和退后、右上 33.75 px 主公式零滚动条）；01/02/03 均清晰零滚动条零回退（注：02 光学紧凑公式行 n₁sinθ₁=n₂sinθ₂ 与 C=41.8° 在 14px 252px 宽内并排紧邻零裁切零重叠）。
构建与校验      [末次编辑后统一最终双基址构建（dual-build-summary.json, liveMatchesSubpath=true, 同源绑定全 true）]
                - 根路径 `/` (dist-root, /assets/index-YL-wOUwD.js, raw=940,651 B, gzip9=292,516 B / gzipDef=293,198 B < 350 KiB, index.html=823F23D6..., entry=DC1C2623...)
                - `/PhysForge/` (dist-subpath 及 apps/web/dist, /PhysForge/assets/index-4zyb9JsI.js, raw=940,691 B, gzip9=292,560 B / gzipDef=293,234 B < 350 KiB, index.html=8CB817B4..., entry=B6E1B832...)
                - 同源绑定：liveMatchesSubpath=true, pwaRootMatchesFinalRoot=true, pwaSubMatchesFinalSub=true, allModelsMatchesFinalSub=true, fixR4MatchesFinalSub=true
                - pnpm typecheck（10 工作区项目 + scripts）-> exit 0；git diff --check -> exit 0
                - 全仓 Vitest（--maxWorkers=4，vitest-results.json）-> exit 0：1016/1016 suites, 2914/2914 passed, 0 failed, 0 pending（r18=6, r19=8, r20=7, r21=6, r22=4, r23=4, r24=4, e10PoseClock=12, spatialMaterials=15, cameraMorphController=12, e10SceneFocus=6, visualStyle=9 全发现通过）
                - inventory (93/0/0/cssMatch=true) / 449 (93/457, errors=0) / packs (80/211) / scenes (13) / vault (93/93/43/84/4) -> 全 exit 0
                - 复用 R23/R22 未改动 93 件切片（carried-r22-identical, SHA-256 93/93 一致, module-graphs 93/93 min=70 max=85 leaks=0, 总 197,729,793 B, 最大 2,413,230 B）-> verify-r4-singlefile-offline 93/93 PASS、verify-r18-new10-offline 10/10·58/58 PASS、verify-r17-c02-c09 正 0/负 1（maxDiff<=0.000476 px / 1.4997 px 拦停）
                - 双基址 pwa-root.json & pwa-subpath.json -> 全 ok=true（swUpdateDetected=true, blockedExternal=[], crossBaseLeaks=[]）；e2e-root.log & e2e-subpath.log -> 全 exit 0（0 err/0 ext/0 failResp）
                - offline-classroom-kit-r24（--web-dist=dist-root）-> exit 0（782 files, 36,824,526 B, blockedExternal=0, 默认清理后目录不存在；随后已恢复 apps/web/dist 与 dist-subpath 逐字节一致）
                - fix-r4 subpath (20/120/5, hClipped=0, vClipped=0) / all-models (93/93, 0 fail) / preflight (38/44/48, failures=[]) / r19-3d-models (6/6 软渲染, liveCtx=1/lostCtx=5/activeRaf=2) / r13-scope-and-replay (93/63/min35/42/7/42) / r16-targeted -> 全 exit 0
                - r20-formula-data (93/93, 5/5 SVG) / r20-interaction (93/93, 145 手柄, 19/19 真拖拽) / r20-teaching (93/93, 211 题；首次并发早于 all-models 产出得 80/13 后已独立补跑 93/93) / r22-classroom-presentation (93/93, 11/11 工具往返) -> 全 exit 0
                - 11 套 --negative-selftest + 5 项真浏览器故障注入（--models=optics-wave-interference, writer-r24-*-negative, passedModels=0/presetFailModels=1）-> 16/16 exit 1 拦停
                - hardware-gpu-60fps.json -> PASS（RTX 5070 6/6 × 3 = 18/18 轮 207.79–209.99 fps）；严格矩阵 matrix-93x8.json (--strict) -> exit 1（PASS=564, FAIL=0, NOT_RUN=93, N/A=87，7/8 列全绿）；r19-gap-inventory.mjs -> exit 0
剩余 NOT_RUN    仅余 课堂展示 93 格（自动化 93/93 与 11/11 工具往返已通过，待用户上传新版 RTX 5070 四旗舰拼板交总控终审签收）。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第二十三轮收官：`ThreeStage` 解锁高刷呈像、严格 `>= 60.0 fps` 与 RTX 5070 18/18 全绿（writer-r23-20261224-1912 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | e10PoseClock.ts & e10PoseClock.test.ts 原样未改 | git status --short 286 项（-uall 341 项） | git diff --check exit 0
旧证据保留      writer-r22-20261224-1724、gemini-r23-20261224-1834 及更早全部保留未覆盖；本轮新建 writer-r23-20261224-1912（含 5 个 writer-r23-*-negative 故障注入目录）
实际时间        T0=2026-12-24T19:12:32+08:00 | T1=2026-12-24T19:51:49+08:00（约 39.3 分钟实测墙钟，写文档前采样；期间含 1 次宿主服务重启中断，已精确续跑未完任务）
整改映射        [A · R23-P1-01 · 根治 ThreeStage.tsx 高刷屏 60.000 Hz 硬截断悖论并恢复最硬 >= 60.0 fps 门槛]
                - apps/web/src/stage/ThreeStage.tsx：保持 e10PoseClock.ts 与 e10PoseClock.test.ts 原样不动；移除 renderLoop 对 E10PoseClock 的引用（清理未用 import/变量），lastRenderTime 初值改 -Infinity；保留 if (contextLost || !dirty) return 静止零空转与 PHYSICS_DT = 1/240 s 物理累加器独立解耦；当 performanceGuard.interval <= 1000/60 + 0.01（GPU 健康流畅）时对 dirty 帧解除人为 60.000 Hz 硬截断，改用 Number.isFinite(now) && now - lastRenderTime >= 1 跟随原生 VSync（仅防同毫秒重复与乱序时间戳），慢帧降频（interval > 1000/60 + 0.01）仍按 now - lastRenderTime >= performanceGuard.interval 回退 30 fps。核查 DynamicTubeTrail/e10Damage 为预分配缓冲，10 s × 3 轮无 GC 尖峰。
                - scripts/verify-hardware-gpu-60fps.mjs：恢复 evaluateGpuRound 严格 effectiveFps >= 60.0（移除 59.95 边沿放宽特例），computeAlignedGlMetrics 置 clockLocked60Hz: false，维持 glP95Ms <= 20 ms、glPctOver33_33ms <= 1%、|realtimeRate-1| <= 0.05 及软件渲染永不标硬件 PASS；--negative-selftest 扩至 19/19 全 true 且 exit 1（新增 edge59_95StrictlyRejected、aligned600In10004StrictlyRejected、strict60_0Passes、highRefresh144Passes）。
                - scripts/r22-regressions.test.ts：因移除 59.95 特例，同步收紧断言为严格 >= 60.0（并明确验证 600/10.004=59.98 fps 现被拒绝）；新增 scripts/r23-regressions.test.ts（4/4 PASS：覆盖 59.95/59.98 严格拒绝、60.0 与 144 fps 通过、210 Hz rAF 掩盖 GL 卡顿拒绝、空转/冻结拒绝、软件渲染拒绝冒充硬件）。
                - RTX 5070 独占实测表（Google Inc. (NVIDIA) · ANGLE Direct3D11 · D:/DevCache/ms-playwright/chromium-1228/chrome-win64/chrome.exe · isSoftwareRenderer=false · hardwareGpuVerified=true · status=PASS · 零并发浏览器 · 零凭据弹窗 · 终版 dist-subpath index-D8KxEQnI.js · 空舞台基线 210.41 fps, measuredRefreshHz=175）：
                  · em-3d-magnetic-fields        | PASS | R1 209.29(2093,10000.4ms,glP95=4.9,0%,max=28.7,rr=1.0000) | R2 209.89(2099,10000.5ms,glP95=4.9,0%,max=9.5,rr=1.0004)  | R3 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.4,rr=1.0004)
                  · em-induction-double-rod      | PASS | R1 209.99(2100,10000.5ms,glP95=4.9,0%,max=5.5,rr=1.0000) | R2 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.4,rr=1.0000) | R3 209.39(2094,10000.4ms,glP95=4.9,0%,max=14.4,rr=1.0000)
                  · builder-composite-em-field   | PASS | R1 209.89(2099,10000.5ms,glP95=4.9,0%,max=9.5,rr=1.0004) | R2 209.79(2098,10000.3ms,glP95=4.9,0%,max=14.3,rr=1.0000) | R3 209.69(2097,10000.5ms,glP95=4.9,0%,max=14.3,rr=1.0000)
                  · stse-em-devices-suite        | PASS | R1 209.99(2100,10000.5ms,glP95=4.9,0%,max=5.3,rr=1.0000) | R2 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.5,rr=1.0000) | R3 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.6,rr=1.0000)
                  · stse-tokamak-magnetic-mirror | PASS | R1 209.99(2100,10000.4ms,glP95=4.9,0%,max=5.5,rr=1.0000) | R2 209.99(2100,10000.5ms,glP95=4.9,0%,max=5.4,rr=1.0000) | R3 209.89(2099,10000.4ms,glP95=4.9,0%,max=9.5,rr=1.0000)
                  · astro-orbital-mechanics      | PASS | R1 207.29(2073,10000.5ms,glP95=4.9,0%,max=14.4,rr=1.0039)| R2 207.09(2071,10000.5ms,glP95=4.9,0%,max=14.4,rr=0.9990)| R3 207.29(2073,10000.5ms,glP95=4.9,0%,max=14.4,rr=1.0000)
                - 全部 18/18 轮 207.09–209.99 fps、glP50=4.8 ms、glP95=4.9 ms、glP99=4.9–5.4 ms、>33.33ms 比例全为 0.00%、实时率 0.9990–1.0039。
                [B · 硬件 GPU 四旗舰同工况拼板重拍与自查]
                - artifacts/ui-audit/v6/writer-r23-20261224-1912/flagship-4/compare-flagship-4-same-condition.png（2,111,591 B, sha256=ce34d203c08ec8b181d7dc1ebae9bd44bd4b4036d03a372b951d23f73fd5cf43）及默认板 compare-flagship-4.png（sha256=baac39b7...）。
                - 已通过 read_file 亲自并排查验：01 双杆高光/磁场/标签与示波器清晰无重叠（较单杆参考概念图保留完整双杆物理）；02 光学与 03 电路高度吻合、纯净舞台与仪表锐利零遮挡；04 硬件铜圈 Fresnel 与单行双列图例、右上毛玻璃主公式卡零压圈零裁切（参考图辉光/体散射更强）。课堂展示 93 格继续诚实保持 NOT_RUN 等待人工肉眼终审。
构建与校验      [末次编辑后统一最终双基址构建（dual-build-summary.json, liveMatchesSubpath=true, 同源绑定全 true）]
                - 根路径 `/` (dist-root, /assets/index-DVdsbY1N.js, raw=940,651 B, gzip9=292,526 B / gzipDef=293,200 B < 350 KiB, index.html=FAA01D9D..., entry=2E5C0587...)
                - `/PhysForge/` (dist-subpath 及 apps/web/dist, /PhysForge/assets/index-D8KxEQnI.js, raw=940,691 B, gzip9=292,550 B / gzipDef=293,226 B < 350 KiB, index.html=B3F61136..., entry=82DFAFAA...)
                - 同源绑定：liveMatchesSubpath=true, pwaRootMatchesFinalRoot=true, pwaSubMatchesFinalSub=true, fixR4MatchesFinalSub=true, allModelsMatchesFinalSub=true
                [全部门禁严格在末次源码编辑与最终双基址构建完成后产出]
                - pnpm typecheck（10 工作区项目 + scripts）-> exit 0；git diff --check -> exit 0
                - 全仓 Vitest（--maxWorkers=4，vitest-results.json）-> exit 0：1014/1014 suites, 2910/2910 passed, 0 failed, 0 pending（r18=6, r19=8, r20=7, r21=6, r22=4, r23=4, e10PoseClock=12, spatialMaterials=15, visualStyle=9 均已发现通过）
                - inventory (93/0/0/cssMatch=true) / 449 (93/457, errors=0) / packs (80/211) / scenes (13) / vault (93/93/43/84/4) -> 全 exit 0
                - 复用 R22 未改动 93 件切片（carried-r22-identical, SHA-256 93/93 一致, module-graphs 93/93 min=70 max=85 leaks=0, 总 197,729,793 B, 最大 2,413,230 B）-> verify-r4-singlefile-offline 93/93 PASS、verify-r18-new10-offline 10/10·58/58 PASS、verify-r17-c02-c09 正 0/负 1（maxDiff<=0.000476 px / 1.4997 px 拦停）
                - 双基址 pwa-root.json & pwa-subpath.json -> 全 ok=true；e2e-root.log (opposite=404, WebM=95435/78829, PNG=113264/744644, 6 morph, 0 err) & e2e-subpath.log (opposite=404, WebM=92702/79550, PNG=113539/745034, 6 morph, 0 err) -> 全 exit 0
                - offline-classroom-kit-r23（--web-dist=dist-root）-> exit 0（782 files, 36,823,152 B, blockedExternal=0, 0 err，默认 Windows 清理后目录不存在）
                - fix-r4 subpath (20/120/5, 0 err) / all-models (93/93, 0 fail) / preflight (38/44/48, failures=[]) / r19-3d-models (6/6 软渲染, liveCtx=1/lostCtx=5/activeRaf=2) / r13-scope-and-replay (93/63/min35/42/7/42) / r16-targeted -> 全 exit 0
                - r20-formula-data (93/93, 5/5 SVG) / r20-interaction (93/93, 145 手柄, 19/19 真拖拽) / r20-teaching (93/93, 211 题) / r22-classroom-presentation (93/93, 11/11 工具往返) -> 全 exit 0
                - 11 套 --negative-selftest + 5 项真浏览器故障注入（writer-r23-*-negative）-> 16/16 exit 1 拦停
                - hardware-gpu-60fps.json -> PASS（RTX 5070 6/6 × 3 = 18/18 轮 207.09–209.99 fps）；严格矩阵 matrix-93x8.json (--strict) -> exit 1（PASS=564, FAIL=0, NOT_RUN=93, N/A=87，7/8 列全绿）；r19-gap-inventory.mjs -> exit 0
剩余 NOT_RUN    仅余 课堂展示 93 格（自动化 93/93 与 11/11 工具往返已通过，唯一剩余待用户/人工肉眼并排签收 RTX 5070 四旗舰拼板）。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第二十二轮 A/B/C 执行与末次构建同源全门禁交付（writer-r22-20261224-1724 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 285 项（-uall 339 项） | git diff --check exit 0
旧证据保留      writer-r21-20261224-1537、gemini-r22-20261224-1652 及更早全部保留未覆盖；本轮新建 writer-r22-20261224-1724（含辅证 writer-r22-gpu-diag、5 个 writer-r22-*-negative 与归档前次报告 *-pre-css-polish / *-concurrent-halt / vitest-results-*-timeout）
实际时间        T0=2026-12-24T17:24:02+08:00 | T1=2026-12-24T18:25:05+08:00（约 61.1 分钟实测墙钟，写文档前采样；期间含一次宿主服务重启中断通知）
整改映射        [A · R22-P1-01 · GPU 计量修正与 RTX 5070 实测裁决]
                - scripts/verify-hardware-gpu-60fps.mjs：新增 computeAlignedGlMetrics，严格基于真实 WebGL 提交帧时间戳（cur.glCount > prevGlCount）计算 glP50Ms/glP95Ms/glP99Ms/glMaxStallMs/glPctOver33_33ms（同时单列 rafFps/rafP95Ms 等作对照），采样窗口对齐 [firstGlTs, lastGlTs] >= 10000 ms；保留 e10PoseClock.test.ts 60.000 Hz 契约，对锁相硬件呈像允许 <=0.05 fps 边沿量化抖动（>=59.95 fps），门槛 glP95Ms<=20 ms、glPctOver33_33ms<=1%、|realtimeRate-1|<=0.05 严格作用于 GL 间隔；增加 waitForGlSettle 与硬件模式一次性 D3D11 着色器/功耗态预热（零修改物理内核或画质）；--negative-selftest 扩至 16 项全 true 且 exit 1（拦停 210 Hz rAF 掩盖 GL 28 ms 卡顿 / >1% 超阈 / 59.68 fps 真实掉帧，放行 600 帧/10.004 s 边界）。
                - RTX 5070 硬件实测表（Google Inc. (NVIDIA) · ANGLE Direct3D11 · chromium-1228/chrome-win64/chrome.exe · isSoftwareRenderer=false · 零凭据弹窗 · 最终构建 dist-subpath index-D3zohGW3.js · 空舞台基线 210.42 fps, hz=178）：
                  · em-3d-magnetic-fields        | FAIL | R1 59.30(593,10000.5ms,glP95=19.1,>33=0.34%,max=76.1,rafFps=198.47,rr=1) | R2 60.00(600,10000.4ms,glP95=19.1,0%,max=19.7,rr=1) | R3 60.00(600,10000.5ms,glP95=19.1,0%,max=23.8,rr=1)
                  · em-induction-double-rod      | PASS | R1 60.00(600,10000.4ms,glP95=19.1,0%) | R2 60.00(600,10000.6ms,glP95=19.1,0%) | R3 60.00(600,10000.5ms,glP95=19.1,0%)
                  · builder-composite-em-field   | PASS | R1 60.00(600,10000.4ms,glP95=19.1,0%) | R2 60.00(600,10000.4ms,glP95=19.1,0%) | R3 60.00(600,10000.4ms,glP95=19.1,0%)
                  · stse-em-devices-suite        | PASS | R1 60.00(600,10000.6ms,glP95=19.1,0%) | R2 60.00(600,10000.6ms,glP95=19.2,0%) | R3 60.00(600,10000.5ms,glP95=19.1,0%)
                  · stse-tokamak-magnetic-mirror | PASS | R1 60.00(600,10000.4ms,glP95=19.2,0%) | R2 60.00(600,10000.4ms,glP95=19.2,0%) | R3 60.00(600,10000.6ms,glP95=19.1,0%)
                  · astro-orbital-mechanics      | PASS | R1 60.00(600,10000.5ms,glP95=19.2,0%) | R2 60.04(601,10010.0ms,glP95=19.2,0%) | R3 60.00(600,10000.4ms,glP95=19.1,0%)
                - 诚实保留失败与熔断分析：最终构建 5/6 模型 3/3 PASS、17/18 轮达 exact 60.00 fps（glP95=19.1–19.2 ms <= 20 ms, 0% >33.33ms, rr=0.998–1.0059）；辅证 writer-r22-gpu-diag（调换顺序 em-induction→em-3d）中 em-3d-magnetic-fields 亦 3/3 轮 60.00 fps（0% >33.33ms）PASS；前次归档 hardware-gpu-60fps-pre-css-polish.json 中 16/18 轮 60.00 fps（仅 2 轮因单次 28.6–33.3 ms OS/DWM VSync 抖动触发 E10PoseClock 相位重置至 599/10005.2ms=59.87 fps）。拒绝放宽阈值或篡改 E10PoseClock 单测，hardware-gpu-60fps.json 如实保持 status="FAIL"、hardwareGpuVerified=false，三维适用性 保持 6 NOT_RUN 交总控裁决。
                [B · R22-P2-01 · 93 模型课堂展示自动化底座与 01/04 四旗舰硬件视觉精修]
                - 新增 scripts/verify-r22-classroom-presentation.mjs（含 8 项/5 类负例自检 allOk:true, exit 1）：按矩形并集精确计算无遮挡净舞台面积，对全部 93 模型实测黑板→全屏演说→退出→投影→全屏演说→退出恢复（0 裁切/0 溢出/0 残留/0 报错/0 外网）；11 代表模型实测工具往返（9 Canvas/Hybrid/3D 测直尺/量角器/板书/导出 4 工具；2 V5 SVG 如实标 rulerSupportedOnHost=false 并测工具菜单可达+板书+导出，零伪造）。实测 93/93 PASS、11/11 工具往返 PASS。
                - scripts/v6-matrix-728.mjs & scripts/r19-gap-inventory.mjs：接入 r22-classroom-presentation.json 证据，但严格保持全部 93 格 课堂展示 为 NOT_RUN（含负例断言自动化 93/93 PASS 仍维持 NOT_RUN 直至人工/多模态签收四旗舰金图）。
                - 01/04 视觉精修（apps/web/src/index.css 冻结未改）：
                  · simulations/em-induction-double-rod/visualStyle.ts：仅增强黑板深色主题导轨高光带、棒体辉光及磁场 × 亮度（保持投影 WCAG>=4.5 与 visualStyle.test.ts 全部调用契约不变），已同源重导 em-induction-double-rod.html。
                  · apps/web/src/stage/spatialMaterials.ts：柔化 E10 非剖面 context 场线（core 0.24/0.32, halo 0.04）、强化 meridian 对比与铜圈暖高光（roughness=0.205, clearcoat=0.60, envMapIntensity=0.86 < 0.92）。
                  · apps/web/src/v6-workbench-layout.css：保留单行双列 e10-legend-stack 网格（width: calc(100% - 344px)，修复首轮 flex-wrap 导致图例压圈），增大 e10-local-helical-hero 主公式 KaTeX 至 26 px（标题行 13 px）与毛玻璃卡边距。
                - scripts/build-flagship4-pack.mjs：新增 --gpu-mode=auto|hardware|software / --headed / --out-subdir，在 RTX 5070 硬件与 SwiftShader 软件下双拍并亲查对比：
                  · 硬件拼板：artifacts/ui-audit/v6/writer-r22-20261224-1724/flagship-4/compare-flagship-4-same-condition.png（2,111,737 B, sha256=2667996b74e997e81268711cdc3784b7e095725bc692a2430263e9a10b9fc0db）及默认板 compare-flagship-4.png（sha256=ff3df2c0...）；
                  · 软件对照：artifacts/ui-audit/v6/writer-r22-20261224-1724/flagship-4-software/compare-flagship-4-same-condition.png（2,046,113 B）。
                  · 并排自查差距：01 金属高光/辉光显著增强，02/03 高度一致，04 硬件铜圈 Fresnel 与冷暖层次明显优于软件且单行图例与右卡公式零重叠/零裁切；仍待用户肉眼终审签收 01/04 较参考概念图的构图细节（如 01 单杆 vs 双杆、04 场线发光体渲染强度）。
                - 新增 scripts/r22-regressions.test.ts（4/4 PASS）。
构建与校验      [末次编辑后统一最终双基址构建（dual-build-summary.json, liveMatchesSubpath=true）]
                - 根路径 `/` (dist-root, /assets/index-CpkSkLt1.js, raw=940,651 B, gzip9=292,544 B / gzipDef=293,214 B < 350 KiB, index.html=E89F9C76..., entry=8B281150...)
                - `/PhysForge/` (dist-subpath 及 apps/web/dist, /PhysForge/assets/index-D3zohGW3.js, raw=940,691 B, gzip9=292,548 B / gzipDef=293,217 B < 350 KiB, index.html=7D8B5B75..., entry=84D0A82B...)
                [全部门禁严格在末次源码编辑与最终构建完成后产出]
                - 五包/十项目 tsc + scripts tsc (pnpm typecheck) -> exit 0；git diff --check -> exit 0
                - 全仓 Vitest（--maxWorkers=4，vitest-results.json；首/二次默认高并发下 thermo-cycles-kinetic-md 5000ms 超时原件已归档）-> exit 0：1012/1012 suites, 2906/2906 passed, 0 failed, 0 pending（r18=6, r19=8, r20=7, r21=6, r22=4, e10PoseClock=12, spatialMaterials=15, visualStyle=8 均已发现）
                - inventory (93/0/0/cssMatch=true) / 449 (93/457, dynamic-advanced=410, errors=0) / packs (80/211) / scenes (13) / vault (93/93/43/84/4) -> 全 exit 0
                - 93 件切片（em-induction-double-rod 同源重导 2,150,832 B/81 模块/SHA=45070DE3... + 92 件核验 carried-r19-identical，module-graphs 93/93 min=70 max=85 leaks=0，总 197,729,793 B，最大 2,413,230 B）-> verify-r4-singlefile-offline 93/93 PASS、verify-r18-new10-offline 10/10·58/58 PASS、verify-r17-c02-c09 正 0/负 1（maxDiff<=0.000476 px / 1.4997 px 拦停）
                - 双基址 pwa-root.json & pwa-subpath.json -> 全 ok=true；e2e-root.log (hs-1208, opposite=404, WebM=91923/74680, PNG=113598/744923, 6 morph, 0 err) & e2e-subpath.log (hs-1208, opposite=404, WebM=46949/70393, PNG=113160/744736, 6 morph, 0 err) -> 全 exit 0；apps/web/dist 已恢复并与 dist-subpath 逐字节一致
                - offline-classroom-kit-r22 -> exit 0（782 files, 36,823,372 B, blockedExternal=0, 0 err，默认 Windows 清理无 ENOTEMPTY/EPERM）
                - fix-r4 subpath (20/120/5, 0 err) / all-models (93/93, 0 fail) / preflight (38/44/48, failures=[]) / r19-3d-models (6/6 软渲染, liveCtx=1/lostCtx=5/activeRaf=2) / r13-scope-and-replay (93/63/min35/42/7/42；首跑并发下 C09 先达 t*=0.686 停驻原件已归档) / r16-targeted -> 全 exit 0
                - r20-formula-data (93/93, 5/5 SVG) / r20-interaction (93/93, 145 手柄, 19/19 真浏览器拖拽) / r20-teaching (93/93, 211 题) / r22-classroom-presentation (93/93, 11/11 工具往返) -> 全 exit 0
                - 11 套 --negative-selftest + 5 项真浏览器注入（writer-r22-*-negative）-> 16/16 exit 1 拦停（且 verify-r22-classroom-presentation 与 verify-hardware-gpu-60fps 显式核验 allOk=true）
                - hardware-gpu-60fps.json（RTX 5070 最终构建）-> FAIL（5/6 模型 PASS，17/18 轮 60.00 fps，em-3d 首轮 OS 抖动 59.3 fps）；严格矩阵 matrix-93x8.json (--strict) -> exit 1（PASS=558, FAIL=0, NOT_RUN=99, N/A=87）；r19-gap-inventory.mjs -> exit 0
剩余 NOT_RUN    99 格：(1) 三维适用性 6 格（RTX 5070 最终构建 5/6 模型 3/3 轮 PASS、17/18 轮 60.00 fps，仅 em-3d 首轮遇单次 Windows/DWM 瞬时掉帧 59.3 fps；待总控裁决是否复核或接受）；(2) 课堂展示 93 格（自动化 93/93 与 11/11 工具往返已通过，唯一剩余待用户/多模态对 RTX 5070 四旗舰拼板做肉眼终审签收）。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第二十一轮 A/B/C 执行与全矩阵突破（writer-r21-20261224-1537 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 281 项（-uall 334 项） | git diff --check exit 0
旧证据保留      writer-r20-20261224-1356、gemini-r21-20261224-1458（含 artifacts/ui-audit/v6/gemini-r21-20261224-1458-serial）及更早全部保留未覆盖；本轮新建 writer-r21-20261224-1537（辅批 -root、5 个 *-negative 与早期探针 writer-r21-gpu-probe）
实际时间        T0=2026-12-24T15:27:45+08:00 | T1=2026-12-24T16:40:08+08:00（约 72.4 分钟实测墙钟，写文档前采样）
整改映射        [R21-P1-01 · GPU 遥测去节流、全量 Chrome 启动与 ThreeStage 高刷屏 52.5→60.0 fps 真实缺陷修复]
                - apps/web/src/stage/ThreeStage.tsx：renderLoop 内直写非节流 DOM 计数器（pfRenderCount/pfGlFrameCount/pfSimTimeRaw，零 React state），并将 E10PoseClock 推广至全部 ThreeStage 帧节拍（framePoseClock），修复 5 个 3D 模型在 ~210 Hz VSync 下因 now-lastRenderTime 舍入丢帧的真实缺陷（52.48–52.59 → 59.94–60.08 fps）。
                - scripts/verify-hardware-gpu-60fps.mjs：改采真实 WebGL 提交帧 data-pf-gl-frame-count 与 data-pf-sim-time-raw（保留 uiTickDelta 作 ~10 Hz React 节流对比，证实旧计数欠报约 5.45 倍）；导出 resolveBrowserExecutable（硬件/有头模式强制选用完整 chromium-1228/chrome-win64/chrome.exe，禁选 headless_shell）与 resolveEffectiveFrames（拦停空转 rAF 与冻结物理重绘）；添加隔离启动参数防系统凭据弹窗；负例自检扩至 12 项全 exit 1。
                - RTX 5070 真机硬件实测（Google Inc. (NVIDIA) · ANGLE Direct3D11 · D:/DevCache/ms-playwright/chromium-1228/chrome-win64/chrome.exe · isSoftwareRenderer=false · measuredRefreshHz=181 · 空舞台基线 210.39 fps, p95=4.9 ms, 0%>33.33ms · 零凭据弹窗）：
                  · 修复前（hardware-gpu-60fps-before-clockfix.json）：em-3d-magnetic-fields 60.06/59.97/59.98（601/600/600 gl, uiTick=110）；其余 5 模型 52.48–52.59 fps（525–526 gl）。
                  · 修复后（hardware-gpu-60fps.json，全 18 轮 p95=4.9 ms、pctOver33_33ms=0%、realtimeRate=0.9953–1.0077）：em-3d-magnetic-fields 59.68(597, max 33.3ms)/60.07(601)/59.99(600)；em-induction-double-rod 59.94(600, 10010.6ms)/59.97(600)/59.98(600)；builder-composite-em-field 59.98(600)/60.08(601)/59.96(600)；stse-em-devices-suite 59.99(600)/60.08(601)/59.99(600)；stse-tokamak-magnetic-mirror 60.07(601)/59.99(600)/59.99(600)；astro-orbital-mechanics 60.06(601)/59.98(600)/59.97(600)。
                  · 严格 >= 60.0 门槛未放宽：因 E10PoseClock（单测锁定 <= 60 Hz）在 10.001–10.011 s 窗口内产生 600–601 帧（600/10.004=59.97 fps）及 1 帧首轮 GC/编译抖动（33.3 ms），hardware-gpu-60fps.json 诚实输出 status="FAIL"、hardwareGpuVerified=false，三维适用性维持 6 NOT_RUN。需总控裁决后续口径（帧边界对齐窗口 / 容忍亚帧相位抖动 >= 59.9 / 非 E10 模型高刷解锁）。
                [R21-P1-02 · 5 V5 SVG + 14 核心 Canvas 真浏览器指针拖拽 19/19 PASS]
                - apps/web/src/v5-scene/DeclarativeSimCanvas.tsx：为 V5 SVG 宿主新增交互控制手柄叠加层（data-testid="v5-control-handles"/"v5-handle-<id>"，!poeMasked && !isPlaying 时渲染，冻结拖拽 viewBox、pointerCapture、零 <text> 标签使用 <title>）；V5SingleFileStage.tsx 未改以保持 R19 单文件切片一致。
                - apps/web/src/components/SimulationStage.tsx（末次代码编辑）：将全部 visibleControlHandles（含 showWhenIdle: false 的器材本体手柄）屏幕坐标写入 canvas.dataset.pfHandles，零视觉变化、零 React state。
                - scripts/verify-r20-interaction.mjs：新增 BROWSER_DRAG_MODELS（5 V5 SVG + 14 核心 Canvas = 19 模型）真实 page.mouse.move/down/move(6)/up 拖拽核验（展开“更多参数与图层”读取 param-*，要求 changedKeys.length>0 且观测量/公式/手柄标签变化），负例自检扩至 10 项全 exit 1。
                [R21-P2-01 & P2-02 · 四旗舰同工况对比板、动态缺口盘点、Windows 清理重试与 J06 原子快照]
                - scripts/build-flagship4-pack.mjs：保留默认 4 旗舰板（compare-flagship-4.png, 1,864,464 B），新增同工况 4 旗舰板（compare-flagship-4-same-condition.png, 2,042,153 B：em-induction-double-rod/double-rod-constant-force, builder-optics-ray, builder-circuit-mna, em-3d-magnetic-fields/finite-solenoid-3d 全屏 3D），已通过 read_file 亲自并排查验：02 光学与 03 电路高度吻合，01 双杆较参考单杆哑光深底且辉光弱，04 铜螺线管螺旋轨迹大幅贴近但左上图例偏密、虚线/光晕偏繁、右公式卡偏小且 SwiftShader Fresnel 发光偏平。
                - scripts/r19-gap-inventory.mjs：改为基于 byDimension 与各 JSON 动态计算 remainingForPass（已消除过期“remaining 77 models”文案）。
                - scripts/build-offline-classroom-kit.mjs & verify-offline-classroom-kit.mjs：为 fs.rmSync 加 maxRetries: 5, retryDelay: 200，Windows 清理零报错退出。
                - scripts/verify-v6-fix-r4.mjs：readJ06Snap 改为单次原子 page.evaluate 同时读取公式标注、顶栏 t 与画布块快照，消除跨帧偏斜且不放宽容差。
                [Track B · 补齐 32 份独立物理推导教研包（48→80 份，147→211 题）与回归测试]
                - 新增 32 份 content/teaching-packs/<model-id>.json（每份 1 POE + 1 易错卡 + 2 独立第一性原理验算变式题，零引用 simulations/ 或 packages/）；修正 mech-collision-recoil.json（q-m09-oblique-init t=0.5s 时 xCm=-1.3+2.0×0.5=-0.3）与 modern-nuclear-recoil-decay.json（删除 q-n03-beta 题干冗余 kEff 字样）。
                - 新增 scripts/r21-regressions.test.ts（6/6 PASS：覆盖 10 Hz 节流免疫、空转 rAF/冻结物理拦截、完整 Chrome 选择、19 模型拖拽门禁、假拖拽拦截及全部 32 份新教研包 Zod/结构校验）。
构建与校验      终版双基址构建（SimulationStage.tsx 编辑后，dual-build-summary.json，liveMatchesSubpath=true）：
                - 根路径 `/` (dist-root, /assets/index-6wb9op3V.js, raw=940584 B, gzip9=292519 B / gzipDef=293195 B < 350 KiB, index.html=4B8E1224..., entry=7F958186...)
                - `/PhysForge/` (dist-subpath 及 apps/web/dist, /PhysForge/assets/index-C6_ODgxD.js, raw=940624 B, gzip9=292561 B / gzipDef=293232 B < 350 KiB, index.html=AF1BF18B..., entry=321B1F0B...)
                [末次 SimulationStage.tsx 编辑 + 终版双基址重建后实跑]
                - apps/web & scripts tsc --noEmit -> exit 0；r21-regressions.test.ts -> 6/6 exit 0；git diff --check -> exit 0
                - verify-r20-interaction.mjs -> exit 0：93/93 PASS、457 预设集合相等、145 SSR 手柄、19/19 真浏览器指针拖拽 PASS（V5=5, Canvas=14），负例自检 10/10 exit 1
                - pwa-root.json & pwa-subpath.json -> 均 ok=true（swRegistered/offlineReloadOk/swUpdateDetected 全 true）
                - e2e-root.json (hs-1208, opposite=404, WebM=89275/111028, PNG=111860/747715, 6 morph, 0 err) & e2e-subpath.json (hs-1208, opposite=404, WebM=89874/111096, PNG=111985/748314, 6 morph, 0 err) -> 均 exit 0
                - verify-v6-fix-r4.mjs root -> exit 0（20/20 实验, 120 视口, 5 演说, 0 err/ext；后已恢复 apps/web/dist 为 dist-subpath）
                - 5 项真浏览器故障注入（--audit-batch=writer-r21-20261224-1537 --models=optics-wave-interference -> *-negative）-> 5/5 exit 1（passedModels=0, presetFailModels=1, errors=0, vpFails=0）
                - 严格矩阵 matrix-93x8.json (--strict) -> exit 1（因余 99 NOT_RUN）：PASS=558 (+32), FAIL=0, NOT_RUN=99 (-32), N/A=87
                - r19-gap-inventory.mjs -> exit 0（教学/交互/公式与数据均动态显示 "0 remaining (PASS)"）
                [前置同源轮实跑（在 SimulationStage.tsx 仅增 1 处非视觉 data-pf-handles 属性前完成，透明标注范围）]
                - 五包 tsc --noEmit -> exit 0；全仓 Vitest (vitest-results.json) -> 1009/1009 suites, 2902/2902 passed, 0 failed, 0 pending
                - verify:packs -> 80 包 / 211 题 exit 0；inventory (93/0/0/cssMatch=true) / 449 (93/457, dynamic-advanced=410, errors=0) / scenes (13) / vault (93/93/43/84/4) -> exit 0
                - 10 套 --negative-selftest (v6-matrix-728, verify-r19-3d-models, verify-r20-formula-data, verify-r20-interaction, verify-r20-teaching, verify-hardware-gpu-60fps, verify-v6-fix-r4, verify-r4-singlefile-offline, verify-r11-new-slices-offline, verify-r18-new10-offline) -> 10/10 exit 1 拦停
                - 复用 R19/R20 未改动同源 93 件切片（module-graphs 93/93, min=70, max=85, leaks=0）：singlefile-offline 93/93（sha256Stable=93, http0=93）、r18-new10-offline 10/10·58/58、r17-c02-c09（正 0 maxDiff<=0.000476 px / 负 1 1.4997 px）
                - offline-classroom-kit-r21 -> exit 0（782 files, 36821486 B, blockedExternal=0, 0 err）；all-models -> 93/93（0 fail）；preflight -> 38/44/48 failures=[]；r19-3d-models -> 6/6（pure2D=false, liveCtx=1/lostCtx=5/activeRaf=2, 0 重叠/0 低对比, SwiftShader）；fix-r4 subpath（原子 readJ06Snap）-> 20/120/5；r13 (93/63/min35/42/7/42) / r16 / r20-formula-data (93/93, 5/5 SVG) / r20-teaching (93/93, 211 题) -> 全 exit 0
                - hardware-gpu-60fps.json（RTX 5070 修复后）-> FAIL（59.68–60.08 fps, 严格 >= 60 未达标，需总控裁决）
剩余 NOT_RUN    99 格：(1) 三维适用性 6 格（RTX 5070 严格 >= 60 口径待总控裁决）；(2) 课堂展示 93 格（待真机 GPU 裁决与四旗舰同工况视觉精修/人工终审）。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第二十轮 A/B/C/D 执行与矩阵核心列闭环（writer-r20-20261224-1356 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 248 项（-uall 300 项） | git diff --check exit 0
旧证据保留      writer-r19-20261224-1152、gemini-r20-20261224-1342 及更早全部保留未覆盖；本轮新建 writer-r20-20261224-1356（含根路径 fix-r4 辅批 writer-r20-20261224-1356-root）
实际时间        T0=2026-12-24T13:56:16+08:00 | T1=2026-12-24T14:50:17+08:00（约 54.0 分钟实测墙钟，写文档前采样）
整改映射        [A · 3D 第 6 模型漏计修复（R20-P1-01）与 3 项 3D/投影视觉细节收口（R20-P2-01）]
                - scripts/v6-matrix-728.mjs & scripts/verify-r19-3d-models.mjs：将 THREE_D_MODELS 严格对齐为全部 6 个规范模型（em-induction-double-rod, astro-orbital-mechanics, em-3d-magnetic-fields, stse-tokamak-magnetic-mirror, stse-em-devices-suite, builder-composite-em-field），清理失效旧 ID（em-charged-particle-3d, stse-magnetron-mirror-tokamak）；新增负例拦截漏计与软件渲染冒充硬件。
                - apps/web/src/stage/ThreeStage.tsx:1889：astro-orbital-mechanics 左下角注改用 bottom-[78px]（演说态保持 bottom-3）并加 data-testid="m10-orbit-caption"，彻底避开左下浮动工具条。
                - apps/web/src/v6-workbench-layout.css（冻结 index.css 零改动）：为 [data-theme="projector"] #root [data-testid="stage-tool-dock"] 补足高对比度深色图标、按钮边框、激活态及 100% 缩放标签（#0f172a/#1e293b），并为保留深色舞台的 5 个 3D 容器（per index.css H81/S01 契约，仅 S01 为白底纸面 3D 调色板）加内描边。
                - 实测 verify-r19-3d-models.mjs：6/6 PASS（pure2DLoadedThreeChunk=false、非空 WebGL、双主题/全屏、交互、2D 往返、10 轮切换 liveCtx=1/lostCtx=5/activeRaf=2、无角注遮挡、无工具条低对比），已亲查全部 6 张 R20 3D 投影白底截图。矩阵 三维适用性 对齐为 6 NOT_RUN / 87 N/A。
                [B · 严格矩阵三大核心列零放水自动化突破]
                - 公式与数据（93/93 PASS）：新增 scripts/verify-r20-formula-data.mjs（含 5 类负例自检 exit 1），全量 93 模型通过 SSR formatFormulas(s0,p0) 与实时 DOM [data-formula-id] 1:1 集合对齐、零 .katex-error、零 NaN/Infinity、368 处等式代入数值同快照一致（说明：mech-conical-turntable 首预设纯符号无等式数值；comp-chaos-normal-coriolis 因 0.001 vs 舍入 0.00 在容差 1e-2 内出现 relErr=1）、exportDiagramIR→renderDiagramToSvg 有效图元（min=5）、63 个动态示波器采样非空（minOverH=35 px）及 5 代表模型浏览器真实 SVG 下载（5/5）。
                - 交互（93/93 PASS）：新增 scripts/verify-r20-interaction.mjs（含 5 类负例自检 exit 1），交叉核对 all-models 93/457 预设精确集合相等、全部 93 模型控件实调与物理读数/公式同步及恢复（B4 首预设碰撞前仅受碰撞后影响，增补阿特伍德预设 massRatio 瞬时响应校验）、动态单步/复位与静态播放/单步双锁状态机、全部 92 个声明手柄模型的 145 个 handle.onDrag 有限响应（电容 ground-terminal 增补跨 y=0 中面探针）及 3D 空间拖拽、2 个动作模型（cut 幂等 / record-sample+clear-samples）真实点击。
                - 教学（16→61/93 PASS，余 32 诚实保持 NOT_RUN）：新增 scripts/verify-r20-teaching.mjs（含 4 类负例自检 exit 1），覆盖全部 48 份教研包/147 题（按 LEGACY_MODEL_ALIASES 映射规范 ID，43 个新模型）、C02/C09 完整 F 表定量核验（补齐最后 2 个 report.json NOT_RUN）及 16 既有实验；全部 61 个覆盖模型均在真实浏览器打开 模型详解 弹窗核验四栏（formulas/derivation/classroom/all）非空、零 .katex-error、零 NaN/Infinity。余 32 个无教研包且无实验条目模型保持 NOT_RUN。
                [C · 真机硬件 GPU 60 fps 采集器与四旗舰对比图包]
                - 新增 scripts/verify-hardware-gpu-60fps.mjs（含 8 项防作弊负例 exit 1），遵循 ACCEPTANCE_AND_HANDOFF.md §5（预热 3s、10s×3 轮、有效绘制帧/rAF/p50/p95/p99/>33.33ms/实时率/空舞台基线）；本机无头探测返回 ANGLE (SwiftShader)，严格输出 status='SOFTWARE_ONLY_NOT_HARDWARE', hardwareGpuVerified=false（8.91–27.93 fps 真实软渲染数据），附一键真机硬件采集命令。
                - 新增 scripts/build-flagship4-pack.mjs 并生成 artifacts/ui-audit/v6/writer-r20-20261224-1356/flagship-4/{01..04.png,compare-flagship-4.png,manifest.json}（1,858,285 B）；已通过 read_file 亲自并排查验并记录客观视觉差距（02 光学与 03 电路主题/构图高度一致；01 与 04 分别展示圆形聚焦场与亥姆霍兹双线圈默认预设，与金图单杆切割/有限螺线管同工况仍有主题预设及软件渲染辉光层次差距）。课堂展示 保持 93/93 NOT_RUN。
                - 新增 scripts/r20-regressions.test.ts（7/7 PASS，覆盖 6 模型 3D 口径、防伪装与 Track B/C 全部纯评判器）。
构建与校验      五包 tsc --noEmit (sim-sdk/simulations/web/singlefile-exporter/scripts) -> 全部 exit 0；末次编辑后 scripts tsc + r20-regressions (7/7) + git diff --check -> 全部 exit 0
                全仓 Vitest (vitest-results.json) -> exit 0：1005/1005 suites, 2896/2896 passed, 0 failed, 0 pending（r18=6, r19=8, r20=7, paramRoundTrip=1 均已发现）
                inventory (93/0/0/cssMatch=true) / 449 (93/457, dynamic-advanced=410, errors=0) / packs (48/147) / scenes (13) / vault (93/93/43/84/4) -> 全部 exit 0
                根路径 `/` (dist-root, index-epyPwc--.js, raw=940322 B, gzip=292405 B[9]/293088 B[def] < 350 KiB, index.html=0F32A24F..., entry=B28D1F83...) -> pwa-root.json exit 0, E2E root exit 0 (opposite=404, WebM=51885/109838, PNG=112621/748196, 6/6 morph), fix-r4 root (20/120/5) exit 0
                `/PhysForge/` (dist-subpath 及 apps/web/dist 一致, index-AlghRu5r.js, raw=940362 B, gzip=292438 B[9]/293110 B[def] < 350 KiB, index.html=6DC8EDCB..., entry=2F557EEF...) -> pwa-subpath.json exit 0, E2E subpath exit 0 (opposite=404, WebM=57695/108499, PNG=112858/748127, 6/6 morph), fix-r4 subpath (20/120/5) exit 0, r19-3d-models.json (6/6 软件渲染) exit 0
                offline-classroom-kit.json (基于 dist-root) -> exit 0 (782 files, 36718449 B, blockedExternal=0, 0 errors；注：外层命令尾行清理目录时发生 Windows 临时句柄 exit 1，随后已删除清理)
                all-models (93/93, 0 fail) / preflight (38/44/48, failures=[]) / r13-scope-and-replay (93/63/min35/42/7/42) / r16-targeted (4/4 dragFreeze, 3.24/3.25/3.26/4.16, 4/4 mirror HUD inBounds) -> 全部 exit 0
                离线与模块图：复用 R19 未改动同源 93 件切片（module-graphs 93/93, min=70, max=85, leaks=0），本批复跑 verify-r4-singlefile-offline (93/93 PASS, sha256Stable=true)、verify-r18-new10-offline (10/10·58/58 PASS)、verify-r17-c02-c09 (正例 0 / 负例 1, maxDiff 0.000476 px / 1.4997 px 拦停) -> 全部符合预期
                负例自检：v6-matrix-728(27 项), verify-r19-3d-models(10), verify-r20-formula-data(6), verify-r20-interaction(6), verify-r20-teaching(7), verify-hardware-gpu-60fps(8), verify-v6-fix-r4(35), verify-r4-singlefile-offline(--batch 13), verify-r11-new-slices-offline(8), verify-r18-new10-offline(10) -> 全部 10/10 exit 1 拦停
                严格矩阵 matrix-93x8.json (--strict) -> exit 1（仍有 131 NOT_RUN）：PASS=526 (+231), FAIL=0, NOT_RUN=131 (-230), N/A=87 (-1)
剩余 NOT_RUN    (1) 教学 32 个无教研包且无实验条目模型（见 r20-teaching.json notRunModels）；(2) 三维适用性 6 个模型真机硬件 GPU 60 fps（10s×3 轮，可一键运行 recommendedHardwareCommand）；(3) 课堂展示 93 个模型（待真机硬件 GPU 60 fps 与四旗舰同工况人工/多模态终审）。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第十九轮 A/B/C/D 闭环与模块图/3D/双基址/146 台账收官冲刺（writer-r19-20261224-1152 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 241 项（-uall 292 项） | git diff --check exit 0
旧证据保留      writer-r18-20261223-2325、gemini-r19-20261224-0006 及更早全部保留未覆盖；本轮新建 writer-r19-20261224-1152（含根路径辅批 writer-r19-20261224-1152-root-final）
实际时间        T0=2026-12-24T11:49:39+08:00 | T1=2026-12-24T12:33:24+08:00（约 43.8 分钟实测墙钟，写文档前采样）
整改映射        [A · 两项 P1 工具/证据缺口修复、3 处轻微标签避让与跨模型依赖解耦]
                - 修复 R19-P1-01（module-graphs.jsonl 空图假绿）：在 apps/singlefile-exporter/export.mjs 新增正式 --module-graph-out=<path> 与 Rollup generateBundle 采集钩子，抽取 apps/singlefile-exporter/module-graph.mjs（拒绝空图、跨模型 simDirs、three/@excalidraw/papaparse 及非授权 rapier2d-compat/mathjs）；新增 scripts/export-all-slices.mjs 正式同源导出全部 93 件（零字符串替换注入），导出真实非空模块图（93/93 非空，minModules=70, maxModules=85, leaks=0, totalBytes=197728777 B, max=builder-mechanics-lab 2413230 B < 2.5 MB, 5 V5 SVG < 1.8 MB）。
                - 新建模块图门禁当场揪出并修复真实跨模型依赖：simulations/thermo-cycles-kinetic-md/engine.ts 原 import { R_GAS } from '../thermo-piston-gas-laws/engine.js'（导致整个另一引擎被打进切片，模块数 76→75），改为内联 const R_GAS = 8.31446261815324; 并经 merge-manifest.mjs 同源更新清单。
                - 修复 R19-P1-02（verify-r18-new10-offline.mjs 弱断言）：导出纯评判器并补 --negative-selftest（10/10 exit 1）；B4 elastic-equal-mass 推进 65 步至 t=1.083333 s（撞后撞墙前），实测 p0=2.6, p1=2.5999999046325684, relMomentumErr=3.67e-8, v1After=0, v2After=2.5999999046325684, resetTime=0；核验 Atwood 约束张力 13.066666666666668 N、触轮停驻 tAfterHalt=tAfterExtraStep=0.70269341 s 与弹簧振子能量 e0=15.625→e1=15.625000000000412；静态预设调参改为比对具体物理观测量与 [data-formula-id]/dataset.*Rendered（Carnot 交叉温区无效态 presets 单独验证无效提示、锁定、调高 tHotK 恢复有效循环）。
                - 修复 R19-P2-01（3 处二维轻触）：gk-thermo-pv-cycle-work 增加 20 px 顶部图例带并移开净做功标注；modern-rutherford-bohr 将 n02-rutherford-alpha 移至 {x:-2.74,y:2.38}、n02-rutherford-target 移至 {x:-0.64,y:-0.72}；stse-gravity-assist-rendezvous 抬高行星符号标注同时保留测试锚点；DirectScalarControls.tsx 将 modern-rutherford-bohr 与 stse-gravity-assist-rendezvous 纳入 inkOwners；已双主题亲查 6 张修复截图无重叠。
                - 新增 scripts/r19-regressions.test.ts（8 项断言：模块图正负例、B4/静态评判器与标签锚点契约），已由 Vitest 发现并全绿。
                [B · 3D 五模型专项验收（区分软件渲染与真机 GPU）]
                - 新增 scripts/verify-r19-3d-models.mjs（含 --negative-selftest 7/7 exit 1），在最终 dist-subpath（/PhysForge/）实测 em-induction-double-rod、astro-orbital-mechanics、em-3d-magnetic-fields、stse-tokamak-magnetic-mirror、stse-em-devices-suite：5/5 PASS（pure2DLoadedThreeChunk=false、非空 WebGL、双主题及 E10/S01 全屏截图、视角拖拽/缩放/参数同步、2D 往返、10 轮切换 liveCtx=1/lostCtx=5/activeRaf=2 无泄漏），后端为 ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)。
                - scripts/v6-matrix-728.mjs 接入 r19-3d-models.json：严格区分软件渲染与硬件 GPU，三维适用性 5 格如实保持 NOT_RUN 并注明自动化软件渲染 PASS、真机硬件 GPU 60 fps 待实测。
                [C · 双基址独立留证、副屏全屏退场修复、离线教室包与 146/146 外部参考清零]
                - 保留独立产物目录 artifacts/v6/writer-r19-20261224-1152/dist-root（/）与 dist-subpath（/PhysForge/），并恢复 apps/web/dist 为 /PhysForge/（SHA256=91D17C3E03C17A2838A15C78E9EB0686436D0D90C6424A3C17C8A13954C3FEE3）。
                - e2e-subpath-and-export.mjs 揪出真实缺陷并修复：点击 btn-presenter 弹窗抢焦点触发 OS 退全屏，原 usePresentationSurface onExit 误将主舞台退出演说/分镜模式。在 apps/web/src/App.tsx 加 openingPresenterRef 保护（仅保护主应用，不动单文件共享钩子）。同时定位本机 chromium_headless_shell-1228 在 1440×900 MediaRecorder VP8 下崩溃，使用同机 chromium_headless_shell-1208 成功跑通双基址 E2E 与 WebM 录屏。
                - scripts/build-offline-classroom-kit.mjs 新增 --web-dist；scripts/verify-offline-classroom-kit.mjs 新增 --out-dir/--report/--keep-kit/--skip-build 及选模型（builder-composite-em-field）/运行暂停/调参/全屏往返/SVG 下载实测，在最终 dist-root 构建套件上真断网 PASS（files=782, bytes=36717121, blockedExternal=0, pageErrors=0, consoleErrors=0）。
                - scripts/v6-generate-external-disposition.mjs 清零剩余 57 条外部参考并更正 ext:falstad:circuit-diode-iv 为 partial->builder-circuit-mna、移除重复项，重生成 docs/v6/EXTERNAL_146_DISPOSITION.{json,md}：baselineTotal=146, recordedTotal=146, extraLiveIds=0, restoreNativeKeepRef=33, mappedNativeKeepRef=80, refOnlyIsolated=33, candidateBacklog=0。
                [D · 剩余 NOT_RUN 盘点与全门禁复验]
                - 新增 scripts/r19-gap-inventory.mjs 产出 matrix-gap-inventory.json（按三维 5 / 教学 77 / 交互 93 / 公式与数据 93 / 课堂展示 93 区分现有自动化证据与待人工/真机缺口，零放宽判据）。
构建与校验      五包 tsc --noEmit (sim-sdk/simulations/web/singlefile-exporter/scripts) -> 全部 exit 0；git diff --check -> exit 0
                全仓 Vitest (vitest-results.json，末次编辑后干净重跑) -> exit 0：1001/1001 suites, 2889/2889 passed, 0 failed, 0 pending（r19-regressions=8, r18-regressions=6, rutherford=17, thermo-cycles=18）
                inventory.json (93/0/0/cssMatch=true) / matrix-91x8-and-449.json (93/457, dynamic-advanced=410, wasm-async-pending=4, halted-event-or-static=18, static-solve-no-halt=25, errors=0) / packs (48/147) / scenes (13) / vault (93/93/43/84/4) -> 全部 exit 0
                根路径 `/` (dist-root, index-BvYUmRvu.js, raw=940322 B, gzip=292425 B[level9]/293103 B[default] < 350 KiB, sha256=82CE7ECCEACE540A43EC71B12517DF1CB788126A70D0F3148B819E6C6DDBD99A, index.html=9D9DB2F17B77AEB1E108A2F74D0391B90D7E40A4ED524E97D672E52B36D5E1DC, precache=737) -> pwa-root.json exit 0, e2e-root.json exit 0 (opposite=404, WebM=111031/122258, PNG=111985/748044, 6 morph PASS), fix-r4 root-final (20/120/5) exit 0
                `/PhysForge/` (dist-subpath 及 apps/web/dist, index-DqugbipA.js, raw=940362 B, gzip=292455 B[level9]/293126 B[default] < 350 KiB, sha256=62E287D8899CF44206630DF20338624FDB2EBB2E1432AF09F9A535FC58262689, index.html=91D17C3E03C17A2838A15C78E9EB0686436D0D90C6424A3C17C8A13954C3FEE3, precache=737) -> pwa-subpath.json exit 0, e2e-subpath.json exit 0 (opposite=404, WebM=95769/111260, PNG=112621/748132, 6 morph PASS), fix-r4 subpath (20/120/5) exit 0, r19-3d-models.json (5/5 软件渲染 PASS, sha256=ba39ac8efbfb16c26c27142956a0ee8dd06e27bc200596602c18eecce464292c) exit 0
                offline-classroom-kit.json -> exit 0 (782 files, 36717121 B, blockedExternal=0)；all-models -> exit 0 (93/93, 0 fail)；preflight -> exit 0 (38/44/48 failures=[])
                离线全量：verify-r4-singlefile-offline (93/93, sha256Stable 全 true)、r11 (8/8)、r12 (7/7·45/45)、r13 (11/11·45/45)、r14 (10/10·40/40)、r15 (8/8·32/32)、r16 (10/10·47/47)、r17 (11/11·74/74)、r18-new10 (10/10·58/58) -> 全部 exit 0
                定向回归：verify-r13-scope-and-replay (93/63/min35/42/7/42)、verify-r15-targeted、verify-r16-targeted（4/4 磁镜 HUD 屏内）、verify-r11/r12-targeted -> 全部 exit 0；verify-r17-c02-c09 正例 exit 0 (c02-step0 0.000476 px / c02-step6 0.000413 px / c09-step0 0 px / c09-step6 0.000343 px) / --negative-bad-primitive exit 1 (max-diff-1.4997-exceeds-0.005)
                负例拦截：verify-v6-fix-r4(35/35), verify-r4-singlefile-offline(13/13), verify-r11-new-slices-offline(8/8), v6-matrix-728(20/20), verify-r18-new10-offline(10/10), verify-r19-3d-models(7/7), 5 项浏览器注入 (*-negative: preset-mismatch/missing/empty/stale, formula-stale) -> 全部 exit 1 拦截
                严格矩阵 matrix-93x8.json -> exit 1（仍有 NOT_RUN）：PASS=295, FAIL=0, NOT_RUN=361, N/A=88
实图审查与待记录视觉观察 已亲查 6 张 R19 P2 双主题修复图（gk-thermo-pv-cycle-work、modern-rutherford-bohr、stse-gravity-assist-rendezvous 均零重叠）+ 12 张 3D 渲染截图（5 模型×双主题+E10/S01 全屏）。登记 3 项非阻塞既有 3D/投影主题观察（因本轮禁止改冻结 index.css 及避免无授权扩张）：(1) astro-orbital-mechanics 左下角角注（ThreeStage.tsx:1889）“天体尺寸为示意”与左下浮动工具条轻度重叠；(2) 5 个 3D 投影（白底）模式下左下浮动工具条图标/100% 对比度偏低；(3) stse-tokamak-magnetic-mirror 白底模式切换浅色 3D 背景，其余 4 个 3D 模型白底模式保留深色 3D 背景。
注记与剩余 NOT_RUN 初次并发跑 Vitest 与双 Chromium 时 thermo-cycles-kinetic-md 发生 1 例 5000ms 超时；CPU 空闲后干净重跑 1001/1001·2889/2889 exit 0。另初次并发跑 verify-r13/r15 时受 Vite 重建 apps/web/dist 影响失败，重建后已全部复跑 exit 0。辅目录 writer-r19-20261224-1152-root / -root-r2 为修复 App.tsx 前后中间态，最终根路径证据以 writer-r19-20261224-1152/{dist-root,pwa-root.json,e2e-root.json} 与 writer-r19-20261224-1152-root-final 为准。剩余 NOT_RUN：真机硬件 GPU WebGL 与 60 fps 10s×3 采样、四旗舰金图人工/多模态像素并排终审、教学 77 / 交互 93 / 公式与数据 93 / 课堂展示 93 中需人工/全控件核验项。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第十八轮 A/B/C 闭环与 93/93 同源切片离线核验（writer-r18-20261223-2325 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 230 项（-uall 280 项） | git diff --check exit 0
旧证据保留      writer-r17-20261223-1311、codex-r18-20261223-1350 及更早全部保留未覆盖；本轮新建 writer-r18-20261223-2325（含根路径辅批 writer-r18-20261223-2325-root）
实际时间        T0=2026-12-23T23:18:43+08:00 | T1=2026-12-23T23:46:33+08:00（约 27.8 分钟实测墙钟，写文档前采样）
整改映射        [A · 最后 10 件离线正式交付（83→93，399→457 预设）与回归守卫]
                - 保留总控两处小修：apps/singlefile-exporter/wave-pupil-projection.mjs（CRLF 归一化）与 scripts/verify-r17-new11-offline.mjs（快照/零初态/可用按钮/单步断言）。
                - 新增 scripts/r18-regressions.test.ts（纳入 vitest.config.ts scripts/**/*.test.ts 发现）：覆盖 wave-pupil-projection LF/CRLF 等价、缺失/重复模板拒绝、非波模型直通；verify-r17-new11 守卫断言检查；C02 双摆确定性/细步/微扰发散/30s 漂移；C09 r=0.14 等质量独立 30720 Hz RK4 参考（0.6860963958795461）与 2–3 先碰/停后幂等（6/6 PASS）。
                - 新增 scripts/verify-r18-new10-offline.mjs：按真实语义覆盖最后 10 件/58 预设（wave-vibration-coupling 13、wave-2d-ripple-fdtd 6[含 fdtd-overlap-invalid 拒绝推进与切回恢复]、builder-mechanics-lab 6[等 Rapier WASM 就绪、碰撞推进与复位]、builder-custom-ode-lab 4[含非法表达式拒绝与停驻]、thermo 3 模型 8+7+4、modern-rutherford-bohr 3、stse-gravity-assist-rendezvous 3[参考系切换]、exp-mechanics-error-lab 4）及波动大屏开关恢复、重依赖隔离检查与双主题截图（10/10·58/58 PASS）。
                [B · 静态舞台面积 ≥85%、逐预设语义审计与四处微调]
                - FieldReadouts.tsx（f01/f02 静态模式）与 RightControlPanel.tsx（f12 minkowski-relativity）：仅将说明脚注收进 <details>（对齐 o01/f05 模式），保留全字号 text-xs 与完整数值精度改为双列网格（附完整 title/aria-label，不缩字号/不藏必读数/不改 index.css）。1280×720 实测：thermo-piston-gas-laws 6 静态预设 87.45%–87.63%（原 83.47%–84.30%）、thermo-cycles-kinetic-md 4 静态预设 87.48%–90.84%（原 83.49%）、comp-relativity-quantum-tunneling minkowski-lorentz-twins 86.47%（原 83.68%）。
                - scripts/v6-audit-449.ts：移除 mech-dynamic-equilibrium 与 mech-constrained-velocity 的静态分类（全量实测 dynamic-advanced=410, wasm-async-pending=4, halted-event-or-static=18, static-solve-no-halt=25, errors=0）。
                - scripts/v6-audit-all-models-browser.mjs：新增 gk-em-dynamic-circuit-bridge 静态声明、14 混合语义模型逐预设面积重测与 17 严格锁定模型 expectedStatic===observedLocked 与 playDisabled===stepDisabled 校验（93/93 PASS）。
                - 单文件顶栏防换行：SingleFileApp.tsx header 桌面端（>=1180px）flex-nowrap + 标题副标 truncate（保留 title 与完整 DOM 文本），解决 stse-em-devices-suite / launch-regen-brake 等长标题顶栏换行（实测 header=61px）。
                - 四处二维微调：em-wireframe-rotation（zone-0 标签下移至下缝隙，使 可见磁场 B₀ 避让铜框角，保持 fallFieldGlyphAnchor 与直操单测不变）、gk-em-dynamic-circuit-bridge（bridge-source/arms/cap 避让 R₃ 导线与边框）、stse-em-launch-regen-brake（railgun 摘要下移至 y=0.85，双参数胶囊上移至 y=1.28）。
                [C · 同源 93 件全量重导、双基址 PWA、C02/C09 落盘 SVG 与 22 条参考台账]
                - artifacts/v6/writer-r18-20261223-2325/export-all-93.mjs：同一源码全量重新导出 93 件（零 carried 混用，来源统一 same-source-r18），生成 slices.csv 与 module-graphs.jsonl（totalBytes=197728558 B, max=builder-mechanics-lab 2413230 B < 2.5 MB, 5 V5 SVG < 1.8 MB, leaks=0）。
                - 升级 scripts/verify-r17-c02-c09.mjs：合入 C02/C09 定量核查与 Playwright acceptDownloads 真实落盘下载 SVG + 盘面回读圆图元坐标对比（c02-step0 0.000476 px / c02-step6 0.000413 px / c09-step0 0 px / c09-step6 0.000343 px），并加 --negative-bad-primitive 负例（+1.5 px 篡改，exit 1 拦截）。
                - 更新 scripts/v6-generate-external-disposition.mjs 并重生成 EXTERNAL_146_DISPOSITION.{json,md}：逐项核查 22 条波动/热学 nextRefs（零外部源码拷贝），总计 baselineTotal=146: restore=33 / mapped=56 / candidate=57。
构建与校验      五包 tsc --noEmit (sim-sdk/simulations/web/singlefile-exporter/scripts) -> 全部 exit 0；git diff --check -> exit 0
                全仓 Vitest (vitest-results.json) -> exit 0：997/997 suites, 2881/2881 passed, 0 failed, 0 pending
                inventory.json (93/0/0/cssMatch=true) / matrix-91x8-and-449.json (93/457, errors=0) / packs (48/147) / scenes (13) / vault (93/93/43/84/4) -> 全部 exit 0
                根路径 `/` 构建 (index-BmuCavCR.js, raw=939754 B, gzip=292222 B < 350 KiB, sha256=4EEA01CE31EDA8E5D4AB005C3FA9F65F6431BEE659149FB66595AA077C32C843, index.html=00C8DAB2..., precache=739) -> pwa-root.json exit 0 (冷启/深链/SW注册/断网刷新/SW升级检测全 true) & fix-r4 root (20/120/5) exit 0
                `/PhysForge/` 构建 (index-B42pcB12.js, raw=939794 B, gzip=292222 B < 350 KiB, sha256=A54CFFA7FB19CCDB4A3CD24ABFE46C2F74A5EE7EC1EF109857243FF325344F21, index.html=80896B27..., precache=739) -> pwa-subpath.json exit 0 (冷启/深链/SW注册/断网刷新/SW升级检测全 true) & fix-r4 subpath (20/120/5) exit 0
                v6-audit-all-models-browser --shots -> exit 0 (93/93, 0 id/vp/preset/formula/error fail)；v6-writer-preflight -> exit 0 (38/44/48 failures=[])
                离线全量：verify-r4-singlefile-offline (93/93, sha256Stable 全 true)、r11 (8/8)、r12 (7/7·45/45)、r13 (11/11·45/45)、r14 (10/10·40/40)、r15 (8/8·32/32)、r16 (10/10·47/47)、r17 (11/11·74/74)、r18-new10 (10/10·58/58) -> 全部 exit 0
                定向回归：verify-r11/r12/r13/r15/r16-targeted 全部 exit 0 (T16 mirror 4/4 提交且 HUD 均在屏内, threeStage ep324/325/326/416 全过)；verify-r17-c02-c09 正例 exit 0 / --negative-bad-primitive exit 1
                负例拦截：verify-v6-fix-r4(35/35), verify-r4-singlefile-offline(13/13), verify-r11-new-slices-offline(8/8), v6-matrix-728(20/20), 5 项浏览器注入 (mismatch/missing/empty/stale/formula-stale) -> 全部 exit 1 拦截
                严格矩阵 matrix-93x8.json -> exit 1（仍有 NOT_RUN）：PASS=295, FAIL=0, NOT_RUN=361, N/A=88
实图审查与轻微待优化 已亲查 10 张 r18-new10 切片图 + 3 张 Web 静态修复图 + 4 张 r17 微调复查图（em-wireframe/bridge/devices/launch）。确认 R18 要求的 10 静态预设面积、单行顶栏及四处胶囊避让全部闭环。记录 3 处轻微视觉待优化（不阻塞功能/物理/离线）：(1) gk-thermo-pv-cycle-work P-T 面板“过原点虚线=等容”与“等温线 T=60K”重叠；(2) modern-rutherford-bohr “α粒子初动能”胶囊压“实线: RK45 轨迹”左端、“靶核电荷”压“+Ze (点核符号)”；(3) stse-gravity-assist-rendezvous “行星参数”胶囊轻触“行星（符号）”。
剩余缺口/NOT_RUN 57 条外部参考候选、3D 5 模型（含硬件 WebGL）、四旗舰金图逐项终审、全量 93 模型逐控件手柄与演说全覆盖、独立离线教室包 build:offline-kit 实测、真实设备/GPU 60 fps 时序均为 NOT_RUN。注：export-all-93 首次运行时也更新过一次 apps/singlefile-exporter/dist/em-bounded-magnetic-field.html（独立于 writer-r18 目录，未影响旧批证据）。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第十七轮 A/B/C/D 整改与 83 切片离线核验（writer-r17-20261223-1311 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 225 项（-uall 274 项） | git diff --check exit 0
旧证据保留      writer-r16-20261223-1208、codex-r17-20261223-1243 及更早全部保留未覆盖；本轮新建 writer-r17-20261223-1311
实际时间        T0=2026-12-23T13:05:11+08:00 | T2=2026-12-23T13:24:58+08:00（约 19.8 分钟实测墙钟，写文档前采样）
整改映射        [A · 可复现物理边界修复]
                - gk-em-three-stage-combo-field: 更新 PHYSICS_SPEC.md；engine.ts 收紧 EVENT_TIME_TOL=1e-13 s（仍在 bisectEvent maxIterations=64 内收敛，不扩大 PLATE_GEO_TOL=1e-12 m），crossesLeftReturn 增加基于守恒回旋圆心的独立圆-线交点几何判别与收敛误差界，消除二分时间截断引起的纳米级换支；engine.test.ts 覆盖 3.24/3.25/3.26、4.15/4.16/4.17 及反向镜像 × 240/480/960 Hz 与右界出射控制组（7/7 PASS，3.25 T 唯一端点停驻 t≈0.9327951 s）。
                - em-bounded-magnetic-field: 更新 PHYSICS_SPEC.md 论证量纲与浮点误差界；engine.ts checkInvariants 在 crossed-eb 下以特征最大动能尺度 K_char = 0.5*m*(|v_d|+v_rot0)^2 归一化（qB=0 时取 0），保留常规相对阈值 1e-8 且逐点检验不跳过；engine.test.ts 覆盖 240/480/960 Hz×10 s、整周期、零场退化及尖点 1e-6 J 人为扰动负例必败（18/18 PASS）。
                [B · 可读性修整与磁镜 HUD 边界钳制]
                - LiveFormulaCard.tsx: 单行与双行 HUD 均按实际 offsetWidth/offsetHeight 钳制到 window 可视区（边距 8 px，上方不足翻至下方，transform=none），不改冻结 index.css。
                - 五处二维修整：gk-mech-bullet-block-momentum（修复横幅 textAlign 缺失右溢、木板短标+maxWidth、能量柱顶留 18*fScale 防压数值、简化列标与单行标题）；gk-mech-incline-pulley-system（斜长/μ 移至左上空区脱离铝轨、精简标题）；tb-x1-impulse-momentum（mg 贴近缓冲垫时上移标签、底注居中限宽于右面板下防左溢）；tb-x1-wave-formation（精简标题、波前标移至底部避开标题/P 质点）；tb-b2-kepler-satellites（F_引 动态避让近日/远日点标注、左下点质量注脚避开 100% 缩放工具胶囊区与示波器）。
                - 保留总控对 verify-r16-targeted.mjs 的磁镜小修，新增三段场 3.24/3.25/3.26/4.16 离线终态断言与磁镜 4 字段实拖+可视区边界断言。
                [C · 新增 11 件电磁切片（72→83，+74 预设，余 10 件待下批）]
                - gk-em-dynamic-circuit-bridge: 声明 timeSemantics='static-analytic'、classroomStatic=()=>true，engine.ts step 对 dt>0 不再递增 t 冒充 RC 暂态，接入 useClassroomStore NON_TIME_SERIES_MODEL_IDS、scripts/v6-audit-449.ts（识别插件 timeSemantics）与 verify-r4-singlefile-offline.mjs STATIC_SLICE_MODELS。
                - slices.csv 共 83 份（totalBytes=175827125 B，max=stse-em-devices-suite.html 2243162 B < 2.5 MB）：new11-r17=11 份（74 预设，含 em-3d-magnetic-fields 2129508 B 无 Three.js）、reexported-r17=12 份（全部 R17 改动模型+辅助函数迁出模型+C02/C09+oersted+nuclear，gk-em-three-stage=1153538 B <1.8 MB, SHA=927A2BF9565471CBC2FE70610BDA28C7F8AEF7FE57646114BA7A50B14D79077B）、carried-r16=60 份（按 R16 slices.csv 核验复制，绝不冒充同源重导）。
                [D · 跨模型辅助依赖剥离、参考台账与 C02/C09 对照]
                - 新增 packages/sim-sdk/src/sliceHelpers.ts 并由 packages/sim-sdk/src/index.ts 导出 m07TensionEnergyScopeStyle 与 classroomCompressionStep；SingleFileApp.tsx 改从 @physforge/sim-sdk 导入，原两文件改为 re-export 保持兼容，消除导出切片跨模型依赖。
                - 更新 scripts/v6-generate-external-disposition.mjs 并生成 EXTERNAL_146_DISPOSITION.{json,md}：更正 ext:myphysicslab:roller-brachistochrone 为 scope='none'/nativeIds=[]；核查 16 条 EM/电路 nextRefs（5 条 PhET CC-BY 4.0 + 11 条 Falstad GPL-2.0 隔离参考，零外部源码拷贝，修正旧 ID 为 builder-circuit-mna），总计 baselineTotal=146: restore=33 / mapped=42 / candidate=71。
                - 新增 scripts/verify-r17-new11-offline.mjs 与 scripts/verify-r17-c02-c09.mjs。
构建与校验      五包 tsc --noEmit (sim-sdk/simulations/web/singlefile-exporter/scripts) -> 全部 exit 0；git diff --check -> exit 0
                全仓 Vitest (vitest-results.json) -> exit 0：993/993 suites, 2875/2875 passed, 0 failed, 0 pending
                inventory.json -> exit 0 (93/0/0/indexCssBlobMatch=true)；matrix-91x8-and-449.json (修 classifyStatic 后复跑) -> exit 0 (93 模型, 457 预设, static-solve-no-halt=25, errors=0)
                run-verify-packs (48/147) / run-verify-scenes (13) / run-verify-vault (93/93/43/84/4) -> 全部 exit 0
                /PhysForge/ 构建 -> exit 0：index-BEhHSJVE.js (raw=938515 B, gzip=290203 B < 350 KiB, sha256=47DFF9F5DEDD4110E02B083BC738F3B349F4C1D1FD9F9977F553DB3FBC5C9A48), index.html sha256=D5F8F320F9FFD5D33DDA05BEE661D14ABC92E36655BEC25B15B74777133B141B, precache=739
                verify-r16-targeted.mjs -> exit 0 (ok=true, dragLayoutFreeze 4/4, threeStage ep324=1.62/ep325=0.93/ep326=0.94/ep416=1.19, impulse=1.701079s/paused, nuclear双口径, keplerWeb hidden/grid, mirrorLiveFormulas 4/4 实拖提交且 left>=1210.6/right<=1431.8/top>=20/bottom<=146.5)
                verify-r17-new11-offline.mjs -> exit 0 (11/11 模型, 74/74 预设, 0 HTTP, 0 heavyLeak, 0 errors)
                verify-r17-c02-c09.mjs -> exit 0 (C02 web t=0.10/off t=0.10, C09 web/off t*=0.10)
                verify-v6-fix-r4.mjs (/PhysForge/) -> exit 0 (20/120/5, 0 失败, 0 裁切, 0 错误, 0 外网)
                verify-r4-singlefile-offline.mjs -> exit 0 (83/83 PASS, 0 失败, 0 HTTP, 哈希全稳)
                v6-audit-all-models-browser.mjs (--shots) -> exit 0 (93/93 passedModels, 全 0 失败)
                v6-writer-preflight.mjs -> exit 0 (38/44/48, failures=[])
                4 套负例 -> verify-v6-fix-r4(35/35), verify-r4-singlefile-offline(13/13), verify-r11-new-slices-offline(8/8), v6-matrix-728(20/20) 全部 exit 1 拦截
                严格矩阵 matrix-93x8.json -> exit 1（仍有 NOT_RUN）：PASS=285, FAIL=0, NOT_RUN=371, N/A=88
实图审查与残余  已亲查 r16-targeted（mirror HUD 2 张、impulse、wave-formation、kepler-web、three-stage exact/4.8）+ r17-new11（10 张）+ all-models（bullet-block；incline-pulley 本轮确认）。全部 5 处 R16 二维残余与 3 项磁镜 HUD 裁边已闭环。登记新切片轻微视觉待优化项（不阻塞功能）：em-wireframe-rotation 可见磁场 B0 胶囊轻压铜框角、gk-em-dynamic-circuit-bridge 电源胶囊轻触 R3 导线、stse-em-devices-suite/launch-regen-brake 顶栏换行与电容胶囊贴文字、bullet-block 手柄虚线经木板字。
剩余缺口/NOT_RUN 60 份 carried-r16 未同源重导（因 sim-sdk/SingleFileApp 改动，严格全量同源重导待 S6 前统一执行）、剩余 10 份离线切片（wave-vibration-coupling, builder-mechanics-lab, builder-custom-ode-lab, wave-2d-ripple-fdtd, thermo-piston-gas-laws, thermo-cycles-kinetic-md, modern-rutherford-bohr, stse-gravity-assist-rendezvous, exp-mechanics-error-lab, gk-thermo-pv-cycle-work）、71 条外部候选、根路径 `/` 构建与 E2E、PWA 冷启升级、WASM、3D 5 模型、四旗舰金图及真实 GPU 60 fps 均为 NOT_RUN。注：v6-measure-entry.mjs 拼接 /PhysForge/assets 报 ENOENT，入口大小与哈希改由 PowerShell GZipStream/Get-FileHash 实测。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第十六轮 A/B/C/D 整改与 72 切片离线核验（writer-r16-20261223-1208 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 214 项 | git diff --check exit 0
旧证据保留      writer-r15-20261223-0019 及更早全部保留未覆盖；本轮新建 writer-r16-20261223-1208
实际时间        T0=2026-12-23T12:03:53+08:00 | T2=2026-12-23T12:22:48+08:00（约 18.9 分钟实测墙钟，写文档前采样）
整改映射        [A · 有限极板回穿与二碰前停驻]
                - gk-em-three-stage-combo-field: 先更新 PHYSICS_SPEC.md，明确有限偏转极板 x∈[0,L2], y=±1.3m、开口 |y|<1.3m、竖直宽带磁场 x∈(L2,L2+W_B] 与极板外无场 drift 区；engine.ts 加 PLATE_GEO_TOL=1e-12、移除无根强行贴板、三界最早时刻比较、left-return 三分（return-deflect / bypass-deflect-outside→drift / 端点 plate-hit）与 drift 全边界求交；ThreeStageComboFieldScene.tsx 显示 B_临(6位) 与几何注记；更新 4.8T 预设描述；engine.test.ts 覆盖 240/480/960 Hz 唯一旁路事件与端点掠过。
                - tb-x1-impulse-momentum: 先更新 PHYSICS_SPEC.md；engine.ts 在 tau>=bounceDur 钳位速度于 -v_2（不跳零），step 截断至 t_recontact 发唯一 recontact-halt（e>1e-4），停驻后返回 advancedTime=0, halt=true；plugin.ts 补单次缓冲说明；engine.test.ts 覆盖 240/480/960 Hz 与 e=0 无事件；修复 content/teaching-packs/tb-x1-impulse-momentum.json q-x1-im-advanced 过期预期 yM（1.103151→1.078107）。
                [B · 拖拽冻结、核能口径、面板标题与开普勒空轴]
                - SingleFileApp.tsx: 加 draggingDirectHandle + layoutStaticRef，在拖拽期间冻结 scopeHiddenStatic（延迟至 pointerup/cancel/lostpointercapture 或切预设再收起示波器，物理手动参数仍即时生效），directDragRef 锁定初始 viewport 并在 pointermove 复用；澄清 sf-equilibrium-no-solution 文案。
                - tb-x3-nuclear-fission-fusion: engine.ts 导出 FE56_REF_BINDING_MEV=8.79；plugin.ts 统一区分 SEMF β 稳定谷 A=56 (8.89 MeV/nucleon) 与实验 ⁵⁶Fe 参考 (8.79 MeV/nucleon)，eMaxPlot 改 10.6，分离聚变/裂变顶标并做锚点包围盒避让；补预设文案与一致性单测。
                - textbookVisualKit.ts: drawInstrumentPanel 长标题自适应字号(≥11px)及标点/空格两行折行并返回 innerT；tb-b2-kepler-satellites/plugin.ts 按 vy/y 偏移 v 与 F_引 标签并加 r_p<1R_E 遮挡抬升+底衬；SimulationStage.tsx 对 snaps.length<2 非 hero/measured 模型隐藏 uplot-container 并显 scope-empty 提示。
                [C · 单文件 62→72 与力学动态平衡/约束核验]
                - mech-dynamic-equilibrium/engine.ts 澄清非平衡残量提示（保持 measuredError=19.6 / tolerance=1e-10 / passed=false）；核实 mech-dynamic-equilibrium (6 预设全 autoSweep:true) 与 mech-constrained-velocity (4 预设无 classroomStatic) 默认非锁静态。
                - slices.csv 共 72 份：new10-r16=10 份（47 预设，含 astro-orbital-mechanics 2224952 B 等，均 <2.5 MB）、reexported-r16=9 份（gk-em-three-stage=1153112 B <1.8 MB, SHA=10770CDF..., kepler=2204440 B, oersted=2197346 B, impulse=2198629 B, nuclear=2199336 B, electrostatic-induction=2199981 B, polarization-fiber=2198357 B, spring-oscillator=2196103 B, wave-formation=2195019 B）、carried-r15=53 份（含 stse-tokamak-magnetic-mirror.html）。
                [D · 脚本与外部 146 台账]
                - 保留 Codex 3 个静态 ID 于 verify-r4-singlefile-offline.mjs；新增 verify-r16-new10-offline.mjs 与 verify-r16-targeted.mjs；v6-generate-external-disposition.mjs 补 16 条力学 nextRefs（Apache-2.0，零源码拷贝，规范 ID builder-mechanics-lab），重构 EXTERNAL_146_DISPOSITION.{json,md}（baselineTotal=146: restore=33 / mapped=30 / candidate=83）。
构建与校验      四仓 tsc --noEmit (node node_modules/typescript/bin/tsc：web/sf/sims/scripts) -> 全部 exit 0（未跑 pnpm typecheck 以避开沙箱 Corepack DNS）
                全仓 Vitest (vitest-results.json) -> exit 0：993/993 suites, 2873/2873 passed, 0 failed, 0 pending
                inventory.json -> exit 0：simDirs=93, specMissing=0, testMissing=0, indexCssBlobMatch=true, declarative/registry/exportSvg=5
                matrix-91x8-and-449.json -> exit 0：93 模型, 457 预设, errors=0
                /PhysForge/ 生产构建 -> exit 0：index-BYiAm_8y.js (raw=938484 B, gzip=292697 B < 350 KiB), index.html sha256=5024DCED0052158FE4D0DDD49C2E1F4F741F542D052C7E89FC7E491FDB7B458A, precache=739；已核对全部 3 个 built plugin-*.js chunk 含 speed0 step:0.1 与全部 6 个 liveFormulas 参数键
                verify-r16-new10-offline.mjs -> exit 0：10/10 模型, 47/47 预设 PASS（含 autoSweep 开关与复位恢复）
                verify-r16-targeted.mjs -> exit 0 (ok=true, errors=[])：4/4 拖拽冻结 h=[402,402,402,639]；threeStage 2.91/exact；impulse 停驻 1.701079s/isPlaying=false；nuclear 双口径通过；keplerWeb hidden/grid；注：mirrorLiveFormulas.mentions260=false（自动拖拽未弹出 popover）
                verify-v6-fix-r4.mjs (/PhysForge/) -> exit 0：20 实验, 120 视口, 5 演说, failed3VpCount=0, failedPresentation=[], errors=[], blockedExternal=0
                verify-r4-singlefile-offline.mjs -> exit 0：72/72 PASS, 0 failed, 0 HTTP
                v6-audit-all-models-browser.mjs (--shots) -> exit 0：93/93 passedModels, id/vp/preset/formula/error 全 0
                v6-writer-preflight.mjs -> exit 0：layouts=38, opticsExtraLayouts=44, angles=48, failures=[] (preflight 目录 92 文件)
                run-verify-packs (48 包 147 题) / run-verify-scenes (13 SceneDSL) / run-verify-vault (93/93/43/84/4) -> 全部 exit 0
                4 套负例 -> verify-v6-fix-r4(35/35), verify-r4-singlefile-offline(13/13), verify-r11-new-slices(8/8), v6-matrix-728(20/20) 全部 exit 1 拦截
                严格矩阵 matrix-93x8.json (--allow-overwrite 纳入刚完成的 all-models/preflight) -> exit 1（仍有 NOT_RUN）：PASS=274, FAIL=0, NOT_RUN=382, N/A=88（物理 93/93, 教学 16/77, 二维 93/93, 三维 5 NOT_RUN/88 N/A, 交互 93 NOT_RUN, 公式 93 NOT_RUN, 课堂 93 NOT_RUN, 离线 72/21）
实图审查与残余  已通过 read_file 亲自查验 10 张新增切片截图 + 14 张定向截图（未逐张审看 all-models 93 张及 preflight 92 文件）。three-stage exact/4.8、nuclear 双主题、oersted/nuclear 拖拽后、title-polarization、title-spring 均通过。登记 5 处视觉残余待后续精修：
                1. gk-mech-incline-pulley-system-projector.png：左下 斜长=3.1m·μ=0.20 压铝轨。
                2. gk-mech-bullet-block-momentum-chalkboard.png：左下“系统能量转化对账”折行压 50.0J（未用 innerT）、3 列标题拥挤、木板标压 f' 并裁左、顶横幅右溢。
                3. kepler-web-clean.png：左下 r_p<1R_E 注释局部压 100% 工具胶囊与示波器左缘，F_引 贴红箭头。
                4. impulse-rebound-offline.png：底注轻微碰海绵垫说明，mg=5N 贴垫字。
                5. title-tb-x1-wave-formation.png：左上“横波传播”碰 DirectScalarControls/波前。
                另有 astro-orbital-mechanics 轻微贴边（轨道尺度胶囊靠近太阳左）。
剩余缺口/NOT_RUN 53 份 carried-r15 未同源重导（含 stse-tokamak-magnetic-mirror.html）、剩余 21 份离线切片、83 条外部候选、mirror 全屏 liveFormulas 自动拖拽到 2.60 复核、pointercancel 浏览器专项、72 切片逐预设手柄全量审计、根路径 `/` 构建与 E2E、verify-r11/r12/r13/r14/r15 在 R16 批复跑、C02/C09 R5 F 表完整教学对照、PWA 冷启升级、WASM、3D 5 模型、四旗舰金图及真实 GPU 60 fps 均为 NOT_RUN。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第十五轮 A/B/C/D 整改与 62 切片离线核验（writer-r15-20261223-0019 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 207 项 | git diff --check exit 0
旧证据保留      codex-r15-*、writer-r14-20261222-2337 及更早目录全部保留未覆盖；本轮新建 writer-r15-20261223-0019
实际时间        T0=2026-12-23T00:13:19+08:00 | T2=2026-12-23T00:30:26+08:00（约 17.1 分钟实测墙钟，写文档前采样）
整改映射        [A · 临界事件与参数往返格点]
                - gk-em-three-stage-combo-field: 先更新 PHYSICS_SPEC.md；engine.ts 按 x=0 / x=L2 / |y|=D/2 分段步进，纯匀强磁场改用精确 Rodrigues 回旋旋转消除 Boris O(h²) 相位滞后，以 bisectEvent(1e-9 s) 分离折返点(vx=0)与定向穿出，TANGENT_POS_TOL=1e-9 m，导出 tangentStatus 与 xRightMost；plugin.ts bFieldT step=0.01；ThreeStageComboFieldScene.tsx 显示 B_临(4位)+状态；packages/sim-sdk/src/paramControl.ts 增加基于字段能力(无模型 ID 字符串)的 restore-bmin 精确恢复；V5SingleFileStage.tsx 接入 resolveParamControl；engine.test.ts 5/5 passed（覆盖 B_min、±0.001 T、2.90/2.91、负/零 B、240/480/960 Hz）。
                - 12 模型 15 项滑块格点全量对齐（mech-collision-recoil, stse-tokamak-magnetic-mirror[同步 liveFormulas 的 speed0/pitchAngleDeg/b0Tesla], tb-b3-potential-work, tb-b3-closed-circuit-ui, tb-x2-lenz-law, tb-x2-self-inductance, tb-x2-inductor-capacitor-ac, tb-x2-sensors-lab, tb-x1-polarization-fiber, tb-x3-blackbody-debroglie, tb-x3-nuclear-fission-fusion），新增 simulations/paramRoundTrip.test.ts（全仓 93 模型×457 预设，保留 classroomCompressionStep 与 exact 临界例外）。
                [B · 共享画布拖拽、静态隐藏示波器与开普勒约化时间/矢量图]
                - SingleFileApp.tsx: directCanvasSlice 新增能力判定 typeof targetPlugin.getControlHandles === 'function'，覆盖全部教材切片直接拖拽并限制仅暂停态可拖；顶栏接入 keplerSatSlice 的 t* 约化时间显示。
                - SimulationStage.tsx: thermoStaticStage 并入 clockLockedFor(plugin, params) 隐藏静态预设空 0–100 s 示波器，切回动态恢复。App.tsx 顶栏补 tb-b2-kepler-satellites t*；tb-x2-inductor-capacitor-ac 标注 RMS 有效值与慢放演示相位。
                - tb-b2-kepler-satellites/plugin.ts: 升级 exportDiagramIR（完整椭圆折线、长轴虚线、双等时扇形、向径、焦点、第三定律标题/比例），收紧卡片尺寸与 fillText maxWidth；engine.test.ts 7/7 passed。
                [C · 单文件 52→62（补齐 tb-x1-* 4 件 + tb-x3-* 4 件 = 32 预设 + 2 件遗漏模型）]
                - tb-x1-impulse-momentum: 先更新 PHYSICS_SPEC.md；engine.ts 改为精确速度积分 y(u)=dtImpact*(-v1*u+0.5*deltaV*(u-sin(πu)/π)) 严格满足 dy/dt=vM，cushionCompression 仅作视觉，保证接触/离垫 C¹ 连续与 240/480/960 Hz 收敛及唯一事件；engine.test.ts 5/5 passed。
                - 按模式声明 classroomStatic：polarization-fiber(optical-fiber)、oil-film-molecular-force(全静态)、blackbody-debroglie(blackbody)、nuclear-fission-fusion(binding-curve || !autoPlayReaction)。
                - slices.csv 共 62 份：较 R14(52) 复用未变 27 份、重导变更 25 份、新增 10 份（8 件选必一/三 + mech-collision-recoil + stse-tokamak-magnetic-mirror）；关键 SHA-256：gk-em-three-stage=0A130C8A... (1149253 B < 1.8 MB)、mech-collision-recoil=900A9873... (2221515 B)、stse-tokamak=83C5B24D... (2210195 B)、tb-b2-kepler=86C116F4... (2202881 B)、tb-x1-impulse=B17BD382... (2197124 B)。
                [D · 外部 146 台账]
                - 更新 docs/v6/EXTERNAL_146_DISPOSITION.json 16 条 nextRefs（未复制任何外部源码；总计 146：restore-native-keep-ref=33 / mapped-native-keep-ref=18 / keep-ref-candidate-backlog=95）。
构建与校验      末次 liveFormulas 修订后四仓 tsc --noEmit (sim-sdk/simulations/web/singlefile-exporter) -> exit 0
                inventory.json -> simDirs=93, specMissing=[], testMissing=[], indexCssBlobMatch=true；matrix-91x8-and-449.json -> 457 预设 (exit 0)
                定向单测：gk-em-three-stage(5/5)、tb-x1-impulse(5/5)、tb-b2-kepler(7/7)、paramRoundTrip+catalog+textbook-contract+useClassroomStore(150/150)、liveFormulaSpecs(50/50, 修订后) 全过；15 模型 engine.test(86/86) 全过
                全仓 Vitest (vitest-results.json，**早于** stse-tokamak liveFormulas 4 行步长元数据修订) -> 991/993 suites, 2869/2870 passed，唯一失败 liveFormulaSpecs.test.ts（随后已修复并定向复跑 50/50）
                /PhysForge/ 生产构建 (**早于**上述 liveFormulas 修订) -> index-C7TxeRIc.js (938.05 kB / 292.69 kB gzip < 350 KiB), index.html sha256=A2CA028D..., precache=739
                verify-r15-targeted.mjs (r15-targeted.json) -> exit 0, ok=true, errors=[]（三段复合场 2.91→near-above + 恢复精确 exact[注意 DOM range step=0.01 使 inputValue 显示 "2.9"，但标签显示 2.901341 T 与绿标 exact]；5 项离线拖拽全变且 touchAction=none；阻塞指针负例 changed=false；webStaticScope 7/7；开普勒 Web/离线均显 t*）
                verify-r15-new8-offline.mjs (r15-new8-offline.json) -> exit 0, 8/8 模型、32/32 预设 PASS, 0 HTTP, 0 错误
实图审查微瑕    已通过 read_file 亲自查验 5 张定向图 + 12 张新增切片图（共 17 张）。双主题及静态隐藏示波器整体正常（polarization-fiber 与 oil-film 最干净），记录以下待后续精修的既有/残余微瑕：
                1. three-stage-exact-offline.png：画布顶部标题仍舍入显示 B=2.90T（底标为 2.9013T，右栏为 2.901341 T）。
                2. kepler-offline.png：验证仪标题右括号贴边、S1=0.84 贴卡片左缘；kepler-web.png 左下注释局部被工具条遮挡、F_引 轻触“近日点（最快）”。
                3. web-static-no-scope.png：黄色虚线手柄略压带电棒 Q 字样。
                4. tb-x1-impulse-momentum：脉冲图标题超右框、0.5kg 压球、左上胶囊压左框。
                5. tb-x1-spring-oscillator：标题超框、“参考圆投影”压 Ep 条、胶囊压 x(t)。
                6. tb-x1-wave-formation：“波前”压副标题、胶囊压 y-t。
                7. tb-x3-boyle-gas-basic：两小图标题超右框、P·V=3392 贴底略裁。
                8. tb-x3-blackbody-debroglie：左下胶囊压卡片左框。
                9. tb-x3-nuclear-fission-fusion：“轻核聚变释能”与“56Fe 铁峰 (8.79 MeV)”文字重叠，且公式显示 E_B/A=8.89 MeV 与图标 8.79 MeV 存在 0.10 MeV 口径差。
剩余缺口/NOT_RUN 修订 liveFormulas 后的全仓 Vitest 重跑与 /PhysForge/ Web 重构、verify-r14-new10-offline 对 R15 批复跑、全量 62 切片 verify-r4-singlefile-offline、其余教材切片逐手柄拖拽、Web 40 预设全量复核（本轮定向仅 7 项）、v6-audit-all-models-browser/preflight/v6-matrix-728、verify-r11/r12/r13、R5 F 表 C02/C09 对照、剩余 31 份离线切片、根路径 `/` 构建与 E2E、PWA 冷启升级、WASM、3D 5 模型、四旗舰金图及真实 GPU 60 fps 均为 NOT_RUN。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第十四轮 A/B/C 整改与 52 切片导出核验（writer-r14-20261222-2337 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 196 项 | git diff --check exit 0
旧证据保留      codex-r14-*、writer-r13-final-20261222-2302 及更早目录全部保留未覆盖；本轮新建 writer-r14-20261222-2337
实际时间        T0=2026-12-22T23:31:24+08:00 | T2=2026-12-22T23:47:21+08:00（约 16.0 分钟实测墙钟）
整改映射        [A · 卫星轨道一致与三件遮挡]
                - tb-b2-kepler-satellites: 更新 PHYSICS_SPEC.md；engine.ts 在 multi-satellite 模式直接跟踪自定义圆轨道并导出 SURFACE_PERIOD_MIN=84.4 / LEO_PERIOD_MIN=90.8 / GEO_PERIOD_HOURS=24.0；plugin.ts 按模式隔离 getParamFields/getTelemetryChannels、消除 88 min 混用、标注点质量假设与 t*、优化 S1/S2/F_引 布局与卡片高度；textbookCatalog.ts 同步 version=1.1.0；SimulationStage.tsx isReducedTimeModel 加入 tb-b2-kepler-satellites。
                - SingleFileApp.tsx: renderCanvas 统一传入 theme: th（修复投影白底卡片仍深色）；非静态切片 snaps.length<2 时隐藏 uPlot 显示空态提示（消除 0–100s 伪历程）；channels useMemo 加入 keplerSatSlice 刷新通道标签。
                - tb-b1-apparent-weight/plugin.ts & tb-b2-energy-conservation/plugin.ts: 缩减矢量长度/字号消除 N/mg/状态栏压线，能量条留出上下文字间距。
                [B · 共用滑块映射与临界态区分]
                - 新增无模型 ID 字符串泄漏的 packages/sim-sdk/src/paramControl.ts，由 RightControlPanel.tsx 与 SingleFileApp.tsx 共用；区分精确 √(5gR)/√(2gR)/√2 与偏离值，调离时取消等号并渲染恢复精确按钮。
                - 对齐 8 模型滑块 step（tb-b1-apparent-weight 0.1、galileo-incline 0.1、friction-transition 0.01、buoyancy 0.01、plane-mirror 0.01、optics-combo 0.01/1、nuclear 0.0001/0.00001/4/0.005、photoelectric 0.001）。
                [C · 离线切片 42→52 + 静态控制]
                - 按物理模式声明 classroomStatic：tb-b3-electrostatic-induction、tb-b3-meter-conversion、tb-b3-oersted-flux (oersted 或 ω=0)、tb-x2-ampere-force (galvanometer)、tb-x2-sensors-lab (!autoCycle)；verify-r4-singlefile-offline.mjs 同步 4 个默认静态模型。
                - 同源导出 52 件切片至 writer-r14-20261222-2337/singlefile（并精修重导 kepler/apparent-weight/energy-conservation），SHA256 记录于 slices.csv。
                [D · 16 条 EM/电路外部参考台账]
                - 更新 docs/v6/EXTERNAL_146_DISPOSITION.json 中 16 条 nextRefs（partial=12 / none=4，全部保持参考库隔离、未复制 GPL 源码）。
构建与测试      四仓 tsc=0 | v6-inventory=0 | run-v6-audit-449 (93/457, errors=0)=0 | git diff --check=0
                /PhysForge/ 生产构建 -> exit 0：index-CYWM7-zt.js (936.86 kB / 292.19 kB gzip < 350 KiB), sha256=A048140B2079E7B93041C9CA7EFD9968FFC5F824A42882CD24BF1FF3D732A76E; index.html sha256=172D6B534BA0DB1EBA467FAEE0D87635A4689895261F5F073A31BAECE40D452A; PWA precache=739
                全仓 Vitest（同步版本号前）-> 987/991 suites, 2863/2865 passed（仅 2 项 kepler version 1.1.0 同步差异）；同步 textbookCatalog.ts 后复跑 catalog.test.ts + textbook-contract.test.ts -> 136/136 passed (exit 0)；定向单测 18 文件 119/119 passed (exit 0)
                verify-r14-ab.mjs -> exit 0 (errors=0, 12/12 exactMatch, 电梯 2.5→2.6→2.5, 竖直圆周 exact→near-below→exact, 开普勒 Web 仅 customOrbitR, 4 张精修截图复核通过)
                verify-r14-new10-offline.mjs -> exit 0 (10/10 模型, 40/40 预设 PASS, 0 HTTP, 0 错误)
剩余缺口/NOT_RUN 剩余 41 份离线切片、52 件全量 verify-r4-singlefile-offline 与严格矩阵更新、all-models/preflight、C02/C09 完整 R5 F 表教学操作、根路径 `/` E2E、PWA 冷启升级、WASM、3D 5 模型、四旗舰金图与真实 GPU 60 fps 均为 NOT_RUN。注：SingleFileApp.tsx 第 415 行通道刷新微调后仅重导 3 件受影响切片。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第十三轮 A/B/C 整改与 42 切片离线全绿（writer-r13-final-20261222-2302 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 187 项 | git diff --check exit 0
旧证据保留      codex-r13-*、writer-r12-final-20261222-2209 及更早目录全部保留未覆盖；本轮新建中间批 writer-r13-20261222-2252 与最终候选批 writer-r13-final-20261222-2302
实际时间        T0=2026-12-22T22:49:31+08:00 | T2=2026-12-22T23:07:54+08:00（约 18.4 分钟实测墙钟）
整改映射        [A · 共享示波器绘图高度、高分屏适配与回放单位]
                - 根因：(1) v6-workbench-layout.css 将非 heroScope 帧压至 60px，而 uPlot 默认 autoPadSide topPad=17px + 默认 xAxisSize=50px（及演示时间标题 labelSize=13px）吃光 60px 导致 42/71 入口 .u-over 高 0/2px；(2) SimulationStage.tsx replayText 漏判 orbitCompareStage/relativityStage/threeBodyStage/deviceScope 且默认 replayX=vp.width-210 被右侧 272px 控制面板遮挡。
                - 修复（冻结 index.css 未改）：SimulationStage.tsx 抽离 isReducedTimeModel/isDemoTimeModel 统一 replayText、X 轴刻度/标题、回放按钮；全量非全屏展开面板时自动将 replayX 避让至面板左侧 14px；createPlot 统一显式 padding=[topPad,rightPad,2,0]、ticks.size=5/gap=3、xAxisSize=max(22,effectiveAxisPx+11)、yAxisSize=max(58,ceil(effectiveAxisPx*5.2))（防 2.5e-13 裁切）并在 div 上挂 data-has-axis-label；v6-workbench-layout.css 改为 height:max(72px,10vh)（带演示时间标题 max(98px,12.2vh)），回放态放宽 dock 至 min(468px,calc(100%-310px)) 并调整演说卡片 .katex 为 15px 修复力合成投影白底公式溢出 20px。
                - 实测（r13-scope-and-replay.json）：93 默认入口（71 个 uPlot）minOverH=35px 零失败（42/71 彻底恢复）；42 受影响入口 1440×900 零失败；混联→RC 动态展开通过；7 模型×双主题×3 视口（含 1080p 60px 绘图区/92.4% 面积）42/42 全过；回放 28%/71% 单位准确且零面板遮挡、回到最新、恢复不丢帧不重置（三体 0.446→0.686 / 26→43 样本停驻）、复位归零全过；自由落体 t=0.467s 时 v实际=-4.57 / v解析=-4.5766 (absErr=0.0066 m/s)。
                [B · 单文件 31→42，补齐必修一、二（11 模型 / 45 预设）]
                - 串行导出必修一 4 件（tb-b1-apparent-weight, tb-b1-kinematics-graphs, tb-b1-free-fall, tb-b1-galileo-incline，17 预设）与必修二 7 件（tb-b2-motion-composition, tb-b2-projectile-basic, tb-b2-circular-transmission, tb-b2-centripetal-banking, tb-b2-kepler-satellites, tb-b2-work-power-vehicle, tb-b2-energy-conservation，28 预设），2136.6–2152.3 KB；其余 31 份按 R12 slices.csv SHA256 核验复制，总计 42 份（SHA256 见 slices.csv）。
                - 新增 scripts/verify-r13-new11-offline.mjs（校验真实选中态、运行时快照 simTime/params、参数编辑响应、复位、双主题、重型依赖零泄漏）：11/11 模型、45/45 预设 PASS；verify-r4-singlefile-offline 终批 42/42 PASS（0 错误、0 HTTP）。
                [C · 脚本双主题强化与 7 条天体参考台账]
                - 保留总控对 verify-r12-targeted.mjs 的单步/停驻/拖动断言修正，补充黑板/投影双主题真实切换与双 rAF 绘制确认，成功抓获并修复 force-composition 投影白底 20px 溢出（终批双主题 6/6 全过）。
                - 更新 scripts/v6-generate-external-disposition.mjs 并重新生成 docs/v6/EXTERNAL_146_DISPOSITION.{json,md}，如实核查 7 条 astroRefs（gravity-and-orbits/my-solar-system/engine2D-mutual-attract 为 partial，其余 4 条保持 none；区分双星/三体/卫星与任意多体及刚体碰撞，不增模型、未复制资产；总数 restore=33 / mapped=18 / candidate=95）。
末次编辑后构建  index.css blob=26790f989ced6018e1541347b59ad3a13c541674 | 四仓 tsc=0 | v6-inventory=0 | run-v6-audit-449=0 | git diff --check=0
                全仓 Vitest (vitest-results.json, 同源 JS/物理未变自 writer-r13-20261222-2252 复制) -> exit 0：989 suites / 2858 passed / 0 failed
                /PhysForge/ 生产构建 -> exit 0：index-DXLhb5Bc.js (933.56 kB / 290.90 kB gzip < 350 KiB), sha256=C1B974C866A659EEA85CBCE0C3F5429D5891B0C3243DFE506353E0BFA4FC6B95; index.html sha256=AC38BA9EDD88BBD2D61ABD66BB0977217B49649170D3B20188A5648548E857CA; PWA precache=739
门禁退出码汇总  verify-r13-scope-and-replay=0 | verify-r12-targeted=0 | verify-v6-fix-r4 (20/120/5)=0 | verify-r4-singlefile-offline (42/42)=0 | verify-r13-new11-offline (11/11, 45/45)=0
                负例：verify-v6-fix-r4-neg=1 (35/35) | verify-r4-singlefile-offline-neg=1 (13/13) | verify-r11-new-slices-neg=1 (8/8) | v6-matrix-728-neg=1 (20/20)
                严格矩阵 matrix-93x8.json (exit 1 因仍有 NOT_RUN)：models=93, presetCount=457, totalCells=744, PASS=169, FAIL=0, NOT_RUN=487, N/A=88
                分维度：物理 93 PASS；教学 16 PASS / 77 NOT_RUN；二维 18 PASS / 75 NOT_RUN（终批未重跑 all-models/preflight，保守不借旧批次）；三维适用性 5 NOT_RUN / 88 N/A；交互 93 NOT_RUN；公式与数据 93 NOT_RUN；课堂展示 93 NOT_RUN；离线交付 42 PASS / 51 NOT_RUN
实图审查与微瑕  已亲查 r13-scope/{scrub71-tb-b1-free-fall-1280,scrub71-comp-relativity-quantum-tunneling-1280,live-modern-rutherford-bohr-1280,live-stse-em-devices-suite-1280,projector-comp-relativity-quantum-tunneling-1280}.png、r12-targeted/force-180-speech-{chalkboard,projector}-1280.png 及 4 张新切片离线截图。记录 4 处单文件既有视觉微瑕待后续精修：tb-b2-energy-conservation 投影白底画布内卡片仍为深色且标牌略压能量条；tb-b2-kepler-satellites 卡片与 S1/S2/F_引 标牌拥挤重叠远/近日点文字；tb-b1-apparent-weight 电梯内 N/mg 标牌压状态字与人物；SingleFileApp 单样本未运行前横轴默认 0–100s。
剩余缺口与NOT_RUN 其余 51 份离线切片、95 条外部候选、终批未重跑的 all-models/preflight（75 二维格）、C02/C09 完整 R5 F 表课堂操作对照、90+ 模型公式语义内容校验、3D 5 模型、根路径 `/` 构建与 E2E、PWA 冷启升级、WASM、4 旗舰金图与真实 GPU 60 fps 均为 NOT_RUN。S6 保持 HOLD，未提交/未推送/未部署，交 Codex 总控独立复验。
```

### V6.0 第十二轮 A/B/C 整改与 31 切片离线全绿（writer-r12-final-20261222-2209 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 185 项 | git diff --check exit 0
旧证据保留      codex-r12-*、writer-r11-final-20261222-2034 及更早目录全部保留未覆盖；本轮新建 writer-r12-20261222-220158 与最终候选批 writer-r12-final-20261222-2209
实际时间        T0=2026-12-22T21:55:53+08:00 | T2=2026-12-22T22:16:18+08:00（约 20.4 分钟实测墙钟）
整改映射        [A1/A2 · 三体时间与防重叠 comp-three-body-gravity]
                - PHYSICS_SPEC.md 区分轨道误差/接触定位误差/显示舍入；engine.ts 新增 threeBodyPhysicalSeconds/Days 与 tPhysicalS/tPhysicalDays 观测及事件文本 t*+d。
                - plugin.ts 新增 tbPlaceLabel 避让质点/十字/浮层并绘虚线引线，公式拆短行 \begin{gathered}；App/SimulationStage/SingleFileApp 统一显示 t* 与换算天数、横轴约化时间 t*、刻度 * 与回放游标。
                - 实测：m=(1,1,1) r=0.04 停 t*=0.8747 (50.85 d)，m=(3,3,2) r=0.04 停 t*=0.7890 (45.87 d)，单步不推进，零标签重叠，演说 3 视口公式零裁切。
                [A3/A4 · 力合成零向量与排版 tb-b1-force-composition]
                - PHYSICS_SPEC.md 与 engine.test.ts 先行；engine.ts 增 resultantDirectionDefined（保留有限 resultantAngleDeg=0）；plugin.ts 零合力显式标“无定义（零合力）”、合并重合锚点为 O / 固定钉 A、θ 角标全箭杆避让、演说标题遮挡木板提示时自动隐藏、长数值公式拆短行；App.tsx 纳入 stageTailReadoutIds。
                - 实测：Codex 实拖 (13 N, 12 N, 90°) 零压线；180° 等力无定义、不等力 15/10→0.0°、8/14→180.0°；0°/175°/复位全过；演说 3 视口零裁切零重叠。
                [B · 混联电路静态默认 + 新增 7 份离线切片（24→31）]
                - useClassroomStore.ts:229 移除 series-parallel-dynamic（与插件 classroomStatic 对齐），补单测回归；5 种进入顺序全过（scopeOpen=false, playDisabled=true, area=88.63%>=85%, 1.5/0.5/1.0 A），RC 暂态保持动态与示波器展开。
                - 新建 7 切片：builder-circuit-mna (9)、em-transformer-grid (7)、modern-photoelectric-compton (9)、modern-nuclear-recoil-decay (4)、exp-electrical-error-lab (4)、builder-optics-ray (6)、em-induction-double-rod (6)，加更新三体与力合成共重导 9 份，22 份按 R11 slices.csv SHA256 核验复制，总计 31 份（SHA256 见 slices.csv）。
                - 实测：verify-r4-singlefile-offline 31/31 PASS，verify-r12-new7-offline 7/7 模型 45/45 预设 PASS（0 HTTP、0 错误、0 NaN/Inf）。
                [C · 校验脚本与负例加固]
                - verify-r11-new-slices-offline.mjs 改用正式 button[data-preset-id] 与下拉选择器，核验 C02/C04/C05 模式及 C09 碰撞停驻+约化时间，新增 --negative-selftest (8/8 拦截)；保留 Codex v6-matrix-728.mjs 修正并扩负例 (20/20 拦截)。
末次编辑后构建  index.css blob=26790f989ced6018e1541347b59ad3a13c541674 | 四仓 tsc=0 | v6-inventory=0 | run-v6-audit-449=0
                全仓 Vitest (vitest-results.json) -> exit 0：989 suites / 2858 passed / 0 failed
                /PhysForge/ 生产构建 -> exit 0：index-DyTD9Zl8.js (933.21 kB / 290.86 kB gzip < 350 KiB), sha256=0FDA476F73CDCF7E5D0215800CFFE4A930A01CD6A82A54884F71015DC5D0ADEE; index.html sha256=21BB50DEC2A18F8399BAA0CCCE24A1E3BF20A2289C328A718C56CBFA8420A9B8; PWA precache=739
门禁退出码汇总  verify-r12-targeted=0 | verify-v6-fix-r4 (20/120/5)=0 | v6-writer-preflight (38+44+48)=0 | v6-audit-all-models-browser (93/93, 457/457)=0 | verify-r4-singlefile-offline (31/31)=0 | verify-r11-new-slices-offline (8/8)=0 | verify-r12-new7-offline (7/7, 45/45)=0
                负例：preset-mismatch=1 | formula-stale=1 | verify-v6-fix-r4-neg=1 | verify-r4-singlefile-offline-neg=1 | verify-r11-new-slices-neg=1 | v6-matrix-728-neg=1
                严格矩阵 matrix-93x8.json (exit 1 因仍有 NOT_RUN)：models=93, presetCount=457, totalCells=744, PASS=233, FAIL=0, NOT_RUN=423, N/A=88
                分维度：物理 93 PASS；教学 16 PASS / 77 NOT_RUN；二维 93 PASS；三维适用性 5 NOT_RUN / 88 N/A；交互 93 NOT_RUN；公式与数据 93 NOT_RUN；课堂展示 93 NOT_RUN；离线交付 31 PASS / 62 NOT_RUN
已知微瑕与风险  其余 62 份离线切片、98 条外部候选、90+ 模型公式语义内容校验、C02/C09 完整 R5 F 表课堂操作对照、全量 93 模型手柄交互/演说、3D 5 模型、根路径 `/` 构建与 E2E、PWA 冷启升级、WASM、4 旗舰金图与真实 GPU 60 fps 均为 NOT_RUN。S6 保持 HOLD，未提交/未推送/未部署，交 Codex 总控独立复验。
```

### V6.0 第十一轮 A/B/C/D/E 整改与 20 实验 18/18 离线全覆盖（writer-r11-final-20261222-2034 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 182 项 | git diff --check exit 0
旧证据保留      codex-r11-*、writer-r10-final-20261222-175629 及更早目录全部保留未覆盖；本轮新建 writer-r11-20261222-2020、writer-r11-20261222-2025 与最终候选批 writer-r11-final-20261222-2034
实际时间        T0=2026-12-22T20:11:31+08:00 | T2=2026-12-22T20:44:32+08:00（约 33.0 分钟实测墙钟）
整改映射        [A · P0 引力三体近遇能量越界 comp-three-body-gravity]
                - PHYSICS_SPEC.md 区分无量纲轨道积分误差、给定轨道接触定位误差与秒制换算；engine.test.ts 复现红灯（step 209 t=0.8708333333333265 eRel=0.0017041942873963602）。
                - engine.ts 移除 0.2 下限与 64 子步上限，改为动力学时间尺 + 步长加倍（1 步 vs 2 半步）局部误差自适应 Velocity-Verlet，两半步独立执行 bisectEvent 并保留秒制容差与 2-3 先碰例；plugin.ts 补充非等质量 8 字初值警示。
                - 实测：engine.test.ts 8/8 PASS（含全 48 组每步 checkInvariants、r=0.04/0.14 均在 1e-6 内吻合 RK4 30720 Hz 参考、m₃=0 无反作用极限）；浏览器近遇 r=0.04 无 NaN/Infinity。
                [B · P1 静态舞台与 O01 数值态]
                - 根因：index.css:1873 对每个 .pf-katex-row 叠加约 16 px 间距与 7 px 底边距，叠加强读数单列堆叠导致五静态模型与 O01 两个光栅预设在 1280 数值态低于 85%。
                - 修复（不改冻结 index.css）：v6-workbench-layout.css 覆盖短行距与 max-height:760px 紧凑留白；KatexFormulaCard.tsx 增 pf-compact-formula-item 流式同行排版；FieldReadouts.tsx/RightControlPanel.tsx 将 em-transformer-grid、modern-photoelectric-compton、modern-nuclear-recoil-decay、builder-circuit-mna 读数改双列紧凑或可折叠明细（保留全部告警/公式/滑块/字号，光电次要参考波长入折叠区）；circuit-dc-capacitor-mna/plugin.ts 合并 divider-lamp 短代入值同行。
                - 实测（artifacts/v6/writer-r11-final-20261222-2034/r11-targeted.json）：locked 60/60、o01Num 22/22（全 >=85%）；亲查 4 张 1280 数值态原图无裁切无重叠。
                [C · P1 力合成与分解 tb-b1-force-composition]
                - plugin.ts 声明 timeSemantics='static-analytic'、classroomStatic=()=>true，接入 NON_TIME_SERIES_MODEL_IDS 与 STATIC_SLICE_MODELS；双模式接入统一防碰撞标牌避让 drawPlacedVectorLabel + 虚线引线（不改共享 drawCrispVector）。
                - 实测：单测 6/6（覆盖 4 预设、0°~180°、近零合力、不等力与 3 视口）；r11-targeted force 24/24（playDis=true、scope=false、area >=0.9045、零重叠）；亲查 60° 黑板、150° 投影与离线截图无压线。
                [D · P1 验收脚本与矩阵加固]
                - 保留 Codex codex-r11-small 三项修正；SingleFileApp.tsx 对 __pfReadRuntimeSnapshot().lastParamEdit 返回深拷贝；verify-r4-singlefile-offline.mjs 抽离 evaluateJ06ExactSwitchSnapshot 严格校验 seq/reuse/changedKeys/5→3 N/有限性（负例 13/13）；v6-audit-all-models-browser.mjs 核验双态切换与拒绝重复 formulaIds，精确校验 k_max=18/10 与 N=1；v6-matrix-728.mjs 接入同批 preflight/report.json 并保证扩展失败覆盖默认绿灯（负例 20/20）。
                [E · 20 实验 18/18 模型离线全覆盖]
                - 串行导出 24 份切片（原 16 + 新增 comp-chaos-normal-coriolis、comp-spring-dangle-stick、comp-rigid-rolling-slip、mech-shm-resonance、em-lc-rlc-oscillation、comp-relativity-quantum-tunneling、comp-three-body-gravity + 更新 tb-b1-force-composition），SHA256 见 slices.csv。
                - 实测：verify-r4-singlefile-offline 24/24 PASS，verify-r11-new-slices-offline 8/8 PASS（0 HTTP、0 错误、0 NaN/Inf）。
末次编辑后构建  index.css blob=26790f989ced6018e1541347b59ad3a13c541674 | 五仓 tsc=0 | v6-inventory=0 | run-v6-audit-449=0
                全仓 Vitest (vitest-results.json) -> exit 0：988 suites / 2855 passed / 0 failed（较 R10 +5 项）
                /PhysForge/ 生产构建 -> exit 0：index-SFxspXC6.js (290.76 kB gzip < 350 KiB), sha256=6422A7DEE9DDE57A100A433E49E700DFDDD13BE747A554984FA9B376E65189DC; index.html sha256=77626D4AAA9A767D0B6125496B8F65C446E717AD25BA34666E5DA89F603E611C; PWA precache=739
门禁退出码汇总  verify-r11-targeted (60+22+24+C09)=0 | v6-writer-preflight (38+44+48)=0 | verify-v6-fix-r4 (20/120/5)=0 | v6-audit-all-models-browser (93/93, 457/457)=0 | verify-r4-singlefile-offline (24/24)=0 | verify-r11-new-slices-offline (8/8)=0
                负例：preset-mismatch/missing/empty/stale=1 | formula-stale=1 | verify-v6-fix-r4-neg=1 (35/35) | verify-r4-singlefile-offline-neg=1 (13/13) | v6-matrix-728-neg=1 (20/20)
                严格矩阵 matrix-93x8.json (exit 1 因仍有 NOT_RUN)：models=93, presetCount=457, totalCells=744, PASS=226, FAIL=0, NOT_RUN=430, N/A=88
                分维度：物理 93 PASS；教学 16 PASS / 77 NOT_RUN；二维 93 PASS；三维适用性 5 NOT_RUN / 88 N/A；交互 93 NOT_RUN；公式与数据 93 NOT_RUN；课堂展示 93 NOT_RUN；离线交付 24 PASS / 69 NOT_RUN
已知微瑕与风险  离线 C09 t=0 时 m₂ 圆球与绿色 CM 十字标注略近；其余 69 份离线切片、98 条外部候选、92 模型公式语义内容校验、C02/C09 完整 R5 F 表课堂操作对照、全量 93 模型手柄交互/演说、3D 5 模型、根路径 `/` 构建与 E2E、PWA 冷启升级、WASM、4 旗舰金图与真实 GPU 60 fps 均为 NOT_RUN。S6 保持 HOLD，未提交/未推送/未部署，交 Codex 总控独立复验。
```

### V6.0 第十轮 A/B/C 整改与全量自测（writer-r10-final-20261222-175629 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 178 项 | git diff --check exit 0
旧证据保留      codex-r10-*、writer-r6-20261222-170338 及更早目录全部保留未覆盖；本轮新增中间批 writer-r10-20261222-174025（含 j06-stress 10 轮日志）与最终候选批 writer-r10-final-20261222-175629
实际时间        T0=2026-12-22T17:33:20+08:00 | T2=2026-12-22T18:07:35+08:00（约 34.2 分钟实测墙钟）
整改映射        [A · J06 离线连续调力偶发失败根因定位与原子采样]
                - 根因：verify-r4-singlefile-offline.mjs 原 readJ06Snap 分两次 page.evaluate() 读取 formula tex 与 body 时间；高负载下 React 90 ms 节流的 emitSummary() 在两次调用间刷新，导致旧 x 与新 t 错配（如首轮 1.112 s/0.34 m、1.479 s/0.63 m）。引擎本体无跳变。
                - 修复：apps/singlefile-exporter/src/SingleFileApp.tsx 保留 90 ms 节流不变，新增零渲染 runtimeAuditRef（记录 seq 与 dispatchParamEdit reuse 瞬时前后态）及只读 window.__pfReadRuntimeSnapshot()；scripts/verify-r4-singlefile-offline.mjs 将 readJ06Snap 合并为单次原子 page.evaluate()（同份 body 提时间、记 sampleSeq/uiSeq/perfMs），保留 readJ06SnapLegacy 并行对照，新增 switchContinuityEval 校核切力瞬间 t/x/v 连续性与 Δx=vΔt，并新增 --j06-only/--delay-read-ms 参数。不放宽任何阈值。
                - 实测（artifacts/v6/writer-r10-20261222-174025/j06-stress/{serial,parallel}-summary.json）：串行 5/5 PASS（run 5 加 110 ms 人为延迟，旧双次采样器复现失败 DIFF_0.094861_GT_TOL_0.0288，新原子采样 liveErr=0.00486 m <= 0.0288 m）；并行 5 路压测 5/5 PASS（无人工延迟的 run 2、run 4 均实际复现旧双次采样器 j06LiveAfterDispUpperBound 失败，run 5 加 110 ms 延迟旧采样失败 DIFF_0.092500_GT_TOL_0.0287；新原子采样 10/10 全部 liveErr<=0.00836 m 且 switchOk=true）。
                [B · 公式内容一致性校验与旧公式注入负例]
                - 修复：scripts/v6-audit-all-models-browser.mjs 新增 --inject-formula-stale（沿用 *-negative 与单光学模型限制，切 air-wedge-flat-fringes 缓存 DOM，切 newtons-rings-standard 后临时替换并保留原 childNodes 引用在 finally 还原；不在判定函数中读取注入标记）；新增独立 EXPECTED_O01_FORMULAS 与 verifyO01FormulaContent 覆盖全部 11 个 O01 预设的符号模式与数值模式（核对 data-formula-id、必需符号、禁止符号、单位与数值容差）；其余 92 模型明确标 NOT_RUN。
                - 实测：O01 正例 11/11 通过（exit 0）；5 组负例（preset-mismatch/missing/empty/stale 与 formula-stale）全部 exit 1、passedModels=0、presetFailModels=1；formula-stale 明确报 missingPresets=["newtons-rings-standard"]、restoredFormulaDom=true 及缺失符号/禁现符号/数值缺失明细。
                [C · 波动光学图内标注修复与线段相交回归]
                - 根因：(1) 牛顿环在非全屏下未显式传 height: labelH（默认 22 px）导致 profile-meaning 与曲线框重叠 1.5 px，且未将透镜区域设为障碍物，被避让算法上推至平凸透镜内；(2) 劈尖纵轴刻度列避让与轴名导轨保护仅对 wedgeAngleDeg===0.012 生效，导致 0.002° 等非默认角及零夹角平晶离线视图出现 0.0 掉行与 x / mm 被波长导轨贯穿。
                - 修复：simulations/optics-wave-interference/plugin.ts 对牛顿环始终排除透镜区域与曲线框并为图表标注显式传 height: labelH；对全部薄楔/牛顿环/光栅模式（含零夹角平晶）统一启用纵轴 0/1 左侧避让列、轴名导轨安全区与导轨障碍物；不删文字、不缩字号。同步更新 flatContactCaptions.test.ts、newtonPresentationLabels.test.ts、sceneGeometry.zeroContact.test.ts（补离线侧栏画布尺寸、1280 投影牛顿环与导轨相交检测）。
                - 实测：optics 10/10 文件 69/69 测试 PASS；最终批次亲自看图确认 layout-22.png（投影牛顿环 I/I₀ · 中心截面完全退出透镜）、offline-O01-angle-0.png（0.000° 平晶 x / mm 脱离黄轨）与 offline-O01-angle-1.png（0.002° 全部 5 刻度齐平且 x / mm 脱离黄轨）均零重叠零压线；光栅最低面积严格保持 0.8506 (>=0.85)。
末次编辑后构建  index.css blob=26790f989ced6018e1541347b59ad3a13c541674 | pnpm typecheck (前批)=0 & simulations/scripts tsc (末次)=0 | v6-inventory=0 | run-v6-audit-449=0
                全仓 Vitest (writer-r10-final-20261222-175629/vitest-results.json) -> exit 0：988 suites / 2850 passed / 0 failed（较第九轮 +7 项）
                /PhysForge/ 生产构建 -> exit 0：index-DVeRrkYG.js (290.67 kB gzip < 350 KiB), sha256=c722978e5ace419a74198cebf3d27e59aeb57e62140c7702c8ab4e59a7635c7f; index.html sha256=fe54bc61b8cb33615ddf4558747616ec209c9e9b8e6cae4d9c82cad14fddc3a8; PWA precache=739
                切片摘要 (slices.csv)：15 份未改切片自 writer-r10-20261222-174025（含 SingleFileApp.tsx 更新）逐件校验 SHA256 复制，optics-wave-interference.html 在末次 plugin.ts 修改后独立重导（sha256=83ca72eea2164b94a041f3e2bb2be404a563aa3e9b86b9b1ad23e01d30d2075d）。
门禁退出码汇总  verify-r4-singlefile-offline (16/16)=0 | v6-writer-preflight (38+44+48, minOptics=0.8506, minGrating=0.8506, extraMin=0.8928)=0 | verify-v6-fix-r4 (20/20, 120/120, 5/5, 0 errs, 0 ext)=0 | v6-audit-all-models-browser (93/93, 0 fail)=0
                负例：preset-mismatch=1 | preset-missing=1 | preset-empty=1 | preset-stale=1 | formula-stale=1 | offline-neg=1 | verify-v6-fix-r4-neg=1 | v6-matrix-728-neg=1
                严格矩阵 matrix-93x8.json (exit 1 因仍有 NOT_RUN)：models=93, presetCount=457, totalCells=744, PASS=218, FAIL=0, NOT_RUN=438, N/A=88
未执行与风险    C02/C09 完整 R5 F 表教学对照、其余 77 份离线切片、98 条外部候选、92 模型公式语义内容校验、全量 93 模型交互/演说、3D 5 模型、根路径 `/` 构建与 E2E、PWA 冷启升级、WASM、4 旗舰金图与真实硬件 GPU 60 fps 均为 NOT_RUN。S6 保持 HOLD，未提交/未推送/未部署，交 Codex 总控独立复验。
```

### V6.0 第九轮修订版整改与全量自测（writer-r6-20261222-170338 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | git status --short 174 项 | git diff --check exit 0
旧证据保留      codex-r602*、writer-r6-02*、writer-r6-01* 及更早目录全部保留未覆盖；本轮新建红灯 writer-red-20261222-164238(-negative/-offline)、中间批 writer-r6-20261222-164749 与最终候选批 writer-r6-20261222-170338
实际时间        T0=2026-12-22T16:41:39+08:00 | T2=2026-12-22T17:19:19+08:00（约 37.7 分钟实测墙钟，见 Get-Date）
修前红灯证据    (1) node scripts/v6-writer-preflight.mjs --batch=writer-red-20261222-164238 --source=writer-r6-02 -> exit 1（38 组布局中 12 组失败：6 个光学预设 × 双主题，48 角度全过）
                (2) node scripts/v6-audit-all-models-browser.mjs --batch=writer-red-20261222-164238-negative --audit-batch=writer-r6-01 --models=optics-wave-interference --inject-preset-mismatch -> 错误 exit 0（passedModels=1）
                (3) 复制 writer-r6-02 两份 HTML（核对 SHA256 一致）至 writer-red-20261222-164238-offline/singlefile 后运行 verify-r4-singlefile-offline.mjs -> exit 1（1/2，O01 被误分类为 dynamic）
整改映射        [1 · 光学 6 非默认预设面积 + V5 渐变/对比度根治]
                - apps/web/src/components/FieldReadouts.tsx：o01-readouts 状态行合并可折叠「说明 ▾」并改用 2 列紧凑网格（保留 d/a、最大级、正缺级数、首缺级、中心 I/I₀、Δx、r₁ 与红色无效警告 d<a 及可读字号）
                - apps/web/src/components/RightControlPanel.tsx：select 参数行改单行 inline（.pf-parameter-select-row，保留完整 label 文本与 title）
                - apps/web/src/v6-workbench-layout.css（未改冻结 index.css）：紧凑化 .pf-parameter-core 滑块高度至 18px、select 26px、formula-card top padding 20px、展开示波器 min(512px, calc(100%-310px))
                - apps/web/src/v5-scene/DeclarativeSimCanvas.tsx：根治 idPrefix `pf-svg-...` -> `v5-...`（修复全部 5 个 V5 场景金属块渐变、箭头 marker、斜线阴影与 glow filter 缺失导致的投影白底白字 m₁/A 与深底黑字 B 缺陷！）；示波器顶行改用 shortLabel 消除第三通道截断，通道胶囊紧凑间距
                - scripts/v6-writer-preflight.mjs：保留 38 组 1280×720 与 48 组角度，新增光学 11 预设 × 2 主题 × {1440×900, 1920×1080} 共 44 组补测
                - 实测修后：38/38 布局通过（光学 1280×720 范围 85.06%–88.73% ≥85%；传送带 ≥72.98% ≥72%；瞬时加速度 86.94% ≥72%）、44/44 光学补测通过（≥89.28%）、48/48 角度读数通过（0.002°→8.43680 mm，0.004°→4.21840 mm，0° 无有限 mm）
                [2 · 全量审计 script 预设身份与等待超时加固]
                - scripts/v6-audit-all-models-browser.mjs：不再吞掉 waitForFunction 超时；严格核对 data-model-id、select.value、非空 data-active-preset 与 renderReady（缺失/空串/错配/滞后/超时均计 presetErrors 并禁入 coveredPresetIds）；新增 --inject-preset-missing / --inject-preset-empty / --inject-preset-stale（均按真实 DOM 失败而非命令行标记）
                - 实测修后：93/93 PASS（558 行布局、457/457 预设公式有效、0 错误、0 外网）；4 组独立负例全部 exit 1、passedModels=0、presetFailModels=1（含具体 timeout 与原因）
                [3 · O01 离线静态分类与定量校验对齐]
                - scripts/verify-r4-singlefile-offline.mjs：STATIC_SLICE_MODELS 纳入 optics-wave-interference；新增 runO01OfflineChecks 核验 playDisabled/stepDisabled、静态声明、0–0.030° 共 16 档精确间距（0.002°=8.43680 mm、0.004°=4.21840 mm、0° 为 '—'）、切另一预设再切回 air-wedge-flat-fringes 恢复验证（修复 select[aria-label="课堂预设"] 定位并移除静默 catch）；新增 --negative-selftest（移至 overwrite guard 之前）验证动态模型禁用播放必败
                - 实测修后：16/16 file:// 断网 PASS（exit 0，O01 ok=true/playLocked=true/stepLocked=true/restoredOk=true），负例 6/6 allRejected=true (exit 1)
末次编辑后构建  index.css blob=26790f989ced6018e1541347b59ad3a13c541674 | pnpm typecheck -> exit 0 (10 workspace + scripts) | v6-inventory -> exit 0 | run-v6-audit-449 -> exit 0
                全仓 Vitest (vitest-results.json) -> exit 0：988 suites / 2843 passed / 0 failed
                /PhysForge/ 生产构建 -> exit 0：index-N3KmV4ty.js (290.62 kB gzip < 350 KiB), sha256=a0c16c63a86c79da477de97a9f0e2172924d7a9d3412fa23c1e156cb1ccff565; index.html sha256=67efea5e9c605a1b1e3a1e030d805eecd2d006316623f38b4c25d2ed2e8d27f1; PWA precache=739
                16 份切片串行导出 (artifacts/v6/writer-r6-20261222-170338/slices.csv) -> exit 0：全部 16 件 ID 对齐且 SHA256 与离线复测一致
                注：sceneGeometry.ts/v6-workbench-layout.css/DeclarativeSimCanvas.tsx 在 170338 构建前完成；随后仅修改 scripts/verify-r4-singlefile-offline.mjs（修复测试脚本预设选择器）并重跑离线 16/16 与矩阵，产品源码与构建产物未再变更。
门禁退出码汇总  verify-v6-fix-r4 (20/120/5)=0 | v6-writer-preflight (38+44+48)=0 | verify-r4-singlefile-offline (16/16)=0 | v6-audit-all-models-browser (93/558/457)=0
                负例：preset-mismatch=1 | preset-missing=1 | preset-empty=1 | preset-stale=1 | offline-neg=1 (6/6) | verify-v6-fix-r4-neg=1 (35/35) | v6-matrix-728-neg=1 (18/18)
                严格矩阵 matrix-93x8.json (exit 1 因仍有 NOT_RUN)：models=93, presetCount=457, totalCells=744, PASS=218, FAIL=0, NOT_RUN=438, N/A=88
                分维度：物理 93 PASS；教学 16 PASS / 77 NOT_RUN；二维 93 PASS；三维适用性 5 NOT_RUN / 88 N/A；交互 93 NOT_RUN；公式与数据 93 NOT_RUN；课堂展示 93 NOT_RUN；离线交付 16 PASS / 77 NOT_RUN
空气劈尖手柄实测 wedge-handle-drag.{json,png}：鼠标从 (585.95, 251.23) 拖至 (585.95, 216.23)，α 0.012°→0.028°（Δx 1.40613→0.60263 mm，activePreset=""），切牛顿环再切回恢复 0.012° / 1.40613 mm / air-wedge-flat-fringes
已核查截图与遗留 亲自查看 layout-5/11/22/23/29/31/35、wedge-handle-drag、offline-J06-ramp-cap-N50、offline-O01-angle-{0,1}：
                (a) V5 传送带 m₁、瞬时加速度 A/B 金属质感、斜线阴影与箭头均恢复正常高对比，示波器顶行与 3 个激活胶囊零截断；
                (b) 光学光栅缺级与无效几何 d<a 均清晰完整无遮挡；
                (c) 诚实记录两处既有画布标签小瑕疵（待后续专项）：(i) newtons-rings-standard 中 `I/I₀ · 中心截面` 避让时上跳至平凸透镜内部 (y≈266px)；(ii) air-wedge 曲线左下 `0.0` 刻度下掉一行，且离线单文件 O01 中 `x / mm` 与下方波长导轨轻微擦碰。
未执行与风险    其余 77 份离线切片、98 条外部候选、交互全量手柄/动作、公式与数据全 ID 集、课堂展示全量、3D 5 模型、根路径 `/` 构建与 E2E、PWA 冷启动升级、WASM、4 旗舰金图与真实硬件 GPU 60 fps 均为 NOT_RUN。S6 保持 HOLD，未提交/未推送/未部署，交 Codex 总控独立复验。
```

### V6.0 `codex-r601` A/B/C/D 整改与全量 93 模型复扫（writer-r6-02 / writer-r6-02-b / writer-r6-02-full · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | 工作区 171 项 (git status --short)
旧证据保留      codex-r601*、writer-r6-01*、codex-r505* 及更早目录全部保留未覆盖；本轮新增红灯 writer-r6-02-red 与新批次 writer-r6-02 / writer-r6-02-b / writer-r6-02-full
实际时间        T0=2026-12-22T16:05:18+08:00 | T2=2026-12-22T16:26:37+08:00（约 21.3 分钟实测墙钟，见 Get-Date）
修前红灯证据    artifacts/v6/writer-r6-02-red/a-wedge-red-vitest.json (exit 1, 0 pass / 1 fail)：复现 RightControlPanel 将 0.002° 渲染为 "0.00 °"
整改映射        [A · 共享参数精度] 新增 packages/sim-sdk/src/paramFormat.ts（decimalPlacesOf / inferNumericParamDecimals / formatNumericParamValue / formatNumericParamWithUnit）及 paramFormat.test.ts，支持科学计数法与 step+min 联合精度推导、保留单位换算与高精度字段；RightControlPanel.tsx 与 SingleFileApp.tsx 接入同一共享函数，消除 Math.min(...,2) 截断；新增 apps/web/src/components/RightControlPanel.test.ts（0..0.030° 16 档 + 零角边界 + 次要控件可达）。
                [B · 双模型 1280×720 面积] DeclarativeSimCanvas.tsx 移除 floating-scope-dock 内联 min(640px,...) 宽覆盖并加 data-collapsed、单行可横滚 header/picker 与 SVG 顶缘留白；v6-workbench-layout.css 收紧 expanded dock 为 min(490px, calc(100%-310px))、收紧 select 高度（保持字号不变）；RightControlPanel.tsx 仅在 optics-wave-interference 中将 defectMode/halfWaveLoss 移入“更多参数与图层”（保留 mode/λ/n₂/α/公式/Δx）；FieldReadouts.tsx 将 o01 近似说明改为可展开 <details>。实测 1280×720：mech-block-conveyor 67.40%→73.29% (≥72%)，optics-wave-interference 81.78%→85.26% (≥85%)。
                [C · 离线 J06 力标与 uPlot 时间轴] simulations/tb-b1-friction-transition/plugin.ts 基于木块/砝码/质量文字/测力计/顶徽章/右侧曲线区/箭杆包围盒实现 drawPlacedForceLabel 防碰撞避让与虚线引线，F_拉 箭杆抬升至测力计文字上方（保持方向/比例/数值）；SingleFileApp.tsx 无条件设定 uPlot scales.x.time=false 与数值秒刻度（保留 measuredScope 约化时间 * 与其他模式量纲/范围），并在 draw hook 无条件记录 dataset.scopeTimeType。
                [D · 全量审计脚本漏洞] scripts/v6-audit-all-models-browser.mjs 将公式读取移入 preset 循环并等待 select 与 app-shell[data-active-preset] + 2×rAF 一致，逐预设记录 annotations/formulaStatus/missingReason/errors，区分 unverified/empty-card/non-finite/not-applicable；移除固定 noBannerTextOverlap=true，无横幅标 not-applicable、SVG/Canvas 有日志则实测、Canvas 无日志标 unverified。
最后编辑后门禁  (1) index.css blob=26790f989ced6018e1541347b59ad3a13c541674；git diff --check -> exit 0；五仓 tsc --noEmit -> 全 exit 0
                (2) 定向 Vitest (20 文件 / 120 项，含 paramFormat 4/4、RightControlPanel 2/2、optics、J06、v5-scene、J08/J07/J05/J03) -> exit 0；全仓 393 文件 Vitest 本轮未重跑（NOT_RUN）
                (3) /PhysForge/ 生产构建 -> exit 0：index-CDJTKa--.js (290.61 kB gzip < 350 KiB), indexHtmlSha256=7defa09ab2acdb64dd3d5c6be87c0ed8e9eefe6f4f9a381476ac8b8c1399a298, entryJsSha256=04f3895b324e315929ceb5b25dc00b3173804888380f8a1660ed9fc8da69849f, PWA precache=739
                (4) writer-r6-02-b verify-v6-fix-r4.mjs -> exit 0：20/20 实验、120/120 布局、5/5 演说、0 错误、0 外网
                (5) writer-r6-02-full v6-audit-all-models-browser.mjs -> exit 0：93/93 PASS、457/457 逐预设公式 valid（nonFinite=0, emptyCard=0, unverified=0）、bannerNA=558 / bannerMeas=0 / bannerUnv=0、vpFail=0、presetFail=0、errorModels=0、93 张实图
                (6) 新导出 2 份离线切片 (artifacts/v6/writer-r6-02/singlefile/)：tb-b1-friction-transition.html (2208795 B, sha256=593bfe4800be2c64e186e010a005d4968fe12dd5ed46d7cc66fa37607d4f32f7)、optics-wave-interference.html (2122876 B, sha256=cf59f547a38c1eb2d3bdcc3468b45a150d4f32f7)；断网 file:// verify-r6-02-abc.mjs -> aOk=true (两主题 5 档+零角)、cOk=true (N=49/50/0 展开&收起、零碰撞、timeType=elapsed)、o01Ok=true (0.002 °)、errors=[]、blockedExternal=[]
                (7) 负例自检：verify-v6-fix-r4.mjs (exit 1, 35/35)；v6-matrix-728.mjs (exit 1, 18/18)
已核查截图      亲自打开核验 A 0.002°/0°、B 两模型两主题（含 writer-r6-02-b 传送带“收起”与“左轴/右轴”修复后实图）、C 离线 J06 N50 展开/收起、N49、N0、O01 离线 0.002°、Web J06 N50/N49 与全量扫描抽检（瞬时剪断、三段场）。
                另诚实记录 2 处既有对比度瑕疵（本轮未越界修改）：(a) mech-block-conveyor 投影主题 m₁ 标签白字浅底；(b) gk-mech-instant-cut-acceleration 物体 B 黑字深底；(c) optics-wave-interference 牛顿环投影 I/I₀·中心截面 紧贴波峰。
未完成与门禁    (1) 全仓 393 文件 Vitest 本轮未重跑（NOT_RUN）；(2) 其余 13/15 离线切片未在 SingleFileApp.tsx 改动后重导（NOT_RUN）；(3) 其余 78 份模型离线切片、98 条外部候选（含 14 条初中 backlog）、DeclarativeSimCanvas 纯 ref DOM 动态层、C02/C09 完整 F 表、交互手柄/动作、公式全 ID 集、3D 5 模型、根路径 `/` 构建与 E2E、4 旗舰金图终验、PWA 冷启动升级、WASM、真实硬件 GPU 60 fps 均为 NOT_RUN。S6 保持 HOLD，禁止自行封板。
```

### V6.0 `codex-r505` A/B 整改与全量矩阵推进（writer-r6-01 · S6 保持 HOLD / 禁止自行封板）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | 工作区 206 项
旧证据保留      codex-r505*、codex-r503*、writer-r5-05* 及更早目录全部保留未覆盖；本轮新建红灯 writer-r6-01-red 与候选批次 writer-r6-01
实际时间        T0=2026-12-22T15:11:48+08:00 | T2=2026-12-22T15:31:54+08:00（约 20.1 分钟实测墙钟，见 Get-Date）
修前红灯证据    (1) artifacts/v6/writer-r6-01-red/j06-cap-red-vitest.json (exit 1, 12 pass / 4 fail)：复现 N=49 缺精确 (39.2,39.2)->(39.2,14.7) 采样对、N=50 在 t=5 s 误起滑、N=0 在 t=5.88 s 误起滑；第 4 项初始夹具因 paramSchema max=40 钳制 45->40 失败，随后改为 schema 有效 N=40 (40->32) 与 N=50 初态已滑行双验证；
                (2) artifacts/v6/writer-r6-01-red/j06-continuity-red-selftest.json (exit 0, 未全拦)：codex-r505 三组反例 r505LiveFreeze、r505LiveJump1000、r505StaticZeroTime 均返回 []（全部误放行），r505PauseStagnant 的 actual 变为 null。
整改映射        [A · J06 拉力封顶与事件逻辑] simulations/tb-b1-friction-transition/PHYSICS_SPEC.md 写明 F_cap=40 N、严格大于判据、步端恰等与跨步定位、不可达保护、突变对与已滑动保持；engine.ts 新增 getRampBreakawayTime（仅 rate>0 且 fMax<MAX_PULL_RAMP_N 返回 fMax/rate）与 appendBreakawayPair（强制成对保留 (fMax,fMax) 与 (fMax,fK)，去除伪 fMax+0.01，不被 0.2 去重吞并），步端恰等保持静态、跨步立即在精确 tBreak 触发且不推迟一帧，饱和达 (40,40) 强制落点。
                [B · 连续调力验收函数与负例] scripts/verify-v6-fix-r4.mjs 新增 makeBoundAssertion 及 validateAssertionsList 的 op (>,>=,<,<=) 支持；重写 evaluateJ06ContinuityFlow 移除全部三元式归零，保留原始 t/x/差值/阈值，新增 live.after 稳态 (a=0,f=3) 与位移上界、live.end 基于实测 v 或 tSwitch 的 Δx=v_est*dt 校验及误差明细（roundingTol/timingTol/switchSpanTol），全失败均附命名断言；新增共享 evaluateJ06RampCapCases 与 extractJ06CurveMetricsFromLines；负例扩至 35/35（含三组 codex-r505 原件反例、停滞、缺值、错 f/a、假起滑、缺 (40,40) 终点）。scripts/verify-r4-singlefile-offline.mjs 复用同一套评价函数并补轻量 Canvas 曲线记录、5->2 N 减速停驻与三组封顶实测。scripts/v6-matrix-728.mjs 同步 op 比较器、离线失败明细透传（负例 18/18）及可选 all-models-report.json 接入（按 G2 无手柄实测仍严格标交互 NOT_RUN）。
                [原施工方案续推] (1) 新增 scripts/v6-generate-external-disposition.mjs 生成 docs/v6/EXTERNAL_146_DISPOSITION.{json,md}，全量对账 146 条外部参考（33 恢复原生 + 15 V6 对应 + 98 候选缺口，含 14 条初中 backlog，0 失效 ID）；(2) 新增 scripts/v6-audit-all-models-browser.mjs 完成 93 模型 / 457 预设 × 双主题 × 三视口全量实机扫描。
最后编辑后门禁  (1) index.css blob=26790f989ced6018e1541347b59ad3a13c541674；git diff --check -> exit 0；五仓 tsc --noEmit (sim-sdk, simulations, apps/web, apps/singlefile-exporter, scripts) -> 全 exit 0
                (2) 全量 Vitest (artifacts/v6/writer-r6-01/vitest-results.json) -> exit 0：393/393 文件、984 suites、2837 tests、0 failed（含 J06 16/16）
                (3) v6-inventory / run-v6-audit-449 (93/457, errors=0) / v6-generate-external-disposition (146/146) / verify:vault / verify:packs (48/147) / verify:scenes (13/13) -> 全 exit 0
                (4) /PhysForge/ 生产构建 -> exit 0：index-CTyVuKTt.js 930.86 kB (290.27 kB gzip < 350 KiB), sha256=f9e3daf7057d7d137ffc7a7861b37f6d159cb64a00998a25a14ee603f954091, PWA precache=739 entries
                (5) 15 份单文件 (tb-b1-friction-transition.html 2151.1 KB 新导出，其余 14 份未改源码同字节拷自 writer-r5-05) -> verify-r4-singlefile-offline.mjs file:// 断网 15/15 PASS (exit 0)：J06 N=49 t=6.529/x=5.59/a=4.22/f=14.7/end=(40,14.7)，N=50 t=6.496/x=0/a=0/f=40/end=(40,40)/minDrop=0，N=0 t=6.396/x=0/a=0/f=40/end=(40,40)/minDrop=0；liveEdit tSw=1.129±0.017 s (1.262/0.53 -> 2.129/1.19)；5->2 N 减速停驻 (-0.33,3)->(0,2,static)
                (6) Playwright 20 实验 (writer-r6-01/report.json) -> exit 0：errors=[], blockedExternal=[], advancedMnaPreserved=true, 120/120 PASS, 5/5 演说 PASS, 20/20 PASS；J06 66/66 断言全过：N=49 t=6.53/x=5.59/a=4.22/f=14.7/end=(40,14.7)，N=50 t=6.53/x=0/a=0/f=40/end=(40,40)/minDrop=0，N=0 t=6.50/x=0/a=0/f=40/end=(40,40)/minDrop=0；liveEdit tSw=1.295±0.015 s (1.53/0.76 -> 2.47/1.58)；5->2 N 减速停驻 (-0.33,3)->(0,2,static)
                (7) 全量 93 模型扫描 (writer-r6-01/all-models-report.json) -> exit 1（诚实失败）：91/93 PASS、idFail=0、presetFailModels=0（457/457 完整切换）、formulaNonFiniteModels=0、errorModels=0；真实捕获 2 项 1280×720 面积不足：mech-block-conveyor (0.674 < 0.72, scope open) 与 optics-wave-interference (0.8178 < 0.85, scope closed)
                (8) 严格矩阵 writer-r6-01/matrix-93x8.json -> models=93, presetCount=457, totalCells=744, PASS=215, FAIL=4, NOT_RUN=437, N/A=88（物理 93 PASS；教学 16 PASS / 77 NOT_RUN；二维 91 PASS / 2 FAIL；三维 5 NOT_RUN / 88 N/A；交互 91 NOT_RUN / 2 FAIL；公式与数据 93 NOT_RUN；课堂展示 93 NOT_RUN；离线交付 15 PASS / 78 NOT_RUN）
                (9) 负例自检：verify-v6-fix-r4.mjs (exit 1, 35/35)；v6-matrix-728.mjs (exit 1, 18/18)
已核查截图      亲自打开并核验 Web/Offline 共 8 张 J06 实机截图（J06-ramp-cap-{N49,N50,N0}.png、J06-decel-2N-stop.png 与对应 offline-*.png）。确认物理/曲线/阶段/读数全部吻合；同时诚实记录两处既有视觉/仪表缺陷：(a) 离线窄画布下 `f = 40.0 N` / `f = 14.7 N` 标签压 `m = 6.0 kg` 文字、`F_拉 = 40.0 N` 压“测力计 40.0 N”；(b) 离线切片 uPlot 时间横轴显示 `1/1/70 8:00am` / `:00.000` 时间戳格式瑕疵。
未完成与门禁    (1) 修复 1280×720 两项真实面积 FAIL（mech-block-conveyor 67.4%、optics-wave-interference 81.78%）；(2) 修复离线 J06 窄画布标签碰撞及 SingleFileApp uPlot 横轴格式；(3) 其余 98 条外部候选（含 14 条初中 backlog：小孔成像、潜望镜、微观扩散、密度测量等）尚未原生化；(4) `DeclarativeSimCanvas.tsx` 纯 ref DOM 动态层直写未完；(5) `C02`/`C09` 完整 F 表对照、`交互` 手柄/动作、`公式与数据` 全 ID 集、78 份剩余离线切片、3D 5 模型、根路径 `/` 构建与 E2E、4 旗舰金图并排终验、PWA 离线冷启动升级、异步 WASM、真实硬件 60 fps GPU 均 NOT_RUN。S6 保持 HOLD，禁止自行封板。
```

### V6.0 `codex-r503` 退改闭环（writer-r5-05 · S6 保持 HOLD / 待 Codex 总控独立复验）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改) | 工作区 202 项
旧证据保留      codex-r503*, writer-r5-03*, writer-r5-02*, fix-r* 全部保留未覆盖；本轮新增红灯证据 writer-r5-04-red、修后中间批次 writer-r5-04（真实捕获 SimulationStage 暂停边沿未刷新与 J10 共线 tie-breaker）与最终交付批次 writer-r5-05
实际时间        T0=2026-12-22T14:25:34+08:00 | T2=2026-12-22T14:40:45+08:00（约 15.2 分钟实测墙钟，见 Get-Date）
修前红灯证据    (1) artifacts/v6/writer-r5-04-red/j06-evaluator-red.json: 原 evaluateJ06Payload 在三档位移全传 0.02 m 与 1000 m 时均返回 ok=true、6 条断言；
                (2) artifacts/v6/writer-r5-04-red/ab-red-vitest.json (exit 1): J06 三条 dispatchParamEdit 连续性用例均报 expected 'reset' to be 'reuse'；J10 渲染箭头偏离线段 1346.4 px；
                (3) 中间实机批次 artifacts/ui-audit/v6/writer-r5-04/report.json (exit 1): 捕获 SimulationStage.tsx 暂停边沿未刷新尾快照导致顶栏/公式在暂停编辑瞬间从 1.08 s/0.39 m 跳至 1.13 s/0.43 m，以及 J10 共线箭头 tie-breaker 误选入射段；writer-r5-04 离线脚本亦捕获 SingleFileApp 重置按钮无 data-testid（文本为“复位”）。
整改映射        [A · J06 手动拉力连续性] PHYSICS_SPEC.md 写明手动 pullForceN 为过程输入；engine.ts 新增无 DOM refreshManualPullState（保留 t/x/v/breakawayTime/samples，滑行中降到 3 N 保持 f_k=3 N、a=0 匀速，降到 2 N 先以 -1/3 m/s² 减速至停后转静摩擦）；plugin.ts 仅在同装置、manual→manual、仅 pullForceN 变化时 reuse，并区分“匀速滑行/减速滑行/加速滑行”画布标注；SimulationStage.tsx 4407/4410 行加入 tb-b1-friction-transition 以在暂停边沿同步尾快照；确认 SimulationStage 4174 行与 SingleFileApp 971 行 source/changedKeys 正常且保留全局默认 reset。
                [B · J10 光线箭头与标签避让] lensGeometry.ts 新增 computeRayArrowGeometry（mx=x1+0.55*dx, my=y1+0.55*dy，平移不变且与线段严格共线）与 placeOpticsLabel（对射线、光屏、透镜/立柱、导轨、物杆、焦点/物/光屏标签、右上直控焦距浮标与 overlayOcclusions 逐一检测交集，碰撞时改放留白/独立读数区）；plugin.ts drawRayArrowHead 与全部像/屏外/焦点胶囊统一接入（含 water-tir-circle 全反射复用路径）。
                [C · 验收脚本与矩阵加固] verify-v6-fix-r4.mjs 采集 Canvas 填充三角与结构线段，新增 evaluateJ10ArrowAlignment（含共线 inSpan 优先）与 evaluateJ10TextIntersections（含演说模式）；重构 evaluateJ06Payload 移除 Math.max 钳制与 absTol=100，按 x=x0+v0*dt+0.5*a*dt² 独立断言并推送 4×3=12 条断言，新增 evaluateJ06ContinuityFlow 三段路径校验（暂停改/播放中改/静止直载）；负例扩至 25/25；C02/C09 显式标记 quantCoverage='partial'。verify-r4-singlefile-offline.mjs 复用相同 J06 校验器并修复“复位”按钮选择器。v6-matrix-728.mjs 对 partial 覆盖诚实降级为 NOT_RUN（15/15 负例）。
最后编辑后门禁  (1) 五仓 tsc --noEmit (sim-sdk, simulations, apps/web, apps/singlefile-exporter, scripts) -> 全 exit 0；git diff --check -> exit 0；index.css blob 匹配
                (2) 全量 Vitest (artifacts/v6/writer-r5-05/vitest-results.json) -> exit 0: 393 文件 / 984 suites / 2833 tests 0 失败（含修前红灯转为 5 项新增绿灯回归）
                (3) v6-inventory / run-v6-audit-449 (93/457, errors=0) / verify:vault / verify:packs (48/147) / verify:scenes (13/13) -> 全 exit 0
                (4) /PhysForge/ 生产构建 -> exit 0: index-BcNgh9iQ.js 930857 B (290.27 kB gzip < 350 KiB), sha256=b6d5004236640f226242c1bb99e34b2e83c8b9dfbc4186382fd1f1b6da8a5f0c, index.html sha256=ce231b91376e037629bb9af66808977c95f53a198701a5729663acafef86e003c, PWA precache=739 entries
                (5) 15 份离线切片 (writer-r5-04 导出后同字节拷入 writer-r5-05/singlefile，engine/plugin/SingleFileApp 未改) -> file:// 禁外网 15/15 PASS (exit 0)：J06 暂停 1.129 s/0.43 m→改 3 N 仍 1.129 s/0.43 m (a=0, f_滑=3 N)→续跑 1.862 s/0.98 m；播放中 1.012 s/0.34 m→1.250 s/0.52 m→2.096 s/1.17 m；静止直载 0.717 s/0.00 m (f_静=3 N)
                (6) Playwright writer-r5-05 -> exit 0: errors=[], blockedExternal=[], advancedMnaPreserved=true, 120/120 双主题三视口 PASS (bannerOverlapCount=0), 5/5 演说 PASS, 20/20 PASS；J06 暂停 1.11 s/0.41 m/214.51 px→改 3 N 仍 1.11 s/0.41 m/214.51 px (a=0, f_滑=3 N, 匀速滑行)→续跑 1.85 s/0.96 m/250.50 px；播放中 1.08/0.39→1.36/0.61→2.31/1.40；静止直载 0.73/0.00 (f_静=3 N)；J10 五工况及演说 maxOff=0 px、textOk=true、focusParallelAngleDeg=0°、误差 <=1.14e-13 px
                (7) 矩阵 writer-r5-05/matrix-93x8.json -> exit 0: models=93, presetCount=457, totalCells=744, PASS=142, FAIL=0, NOT_RUN=514, N/A=88
                (8) 负例自检: verify-v6-fix-r4.mjs (exit 1, 25/25 rejected); v6-matrix-728.mjs (exit 1, 15/15 rejected)
已核查截图      亲自读取并核验 Web writer-r5-05/{J06-pause-before,J06-pause-after,J06-pause-resume,J06-static-direct,J10-u30,J10-presentation}.png、Web writer-r5-04/{J10-f10u30,J10-u20,J10-u22,J10-u18}.png 及 Offline writer-r5-05/offline/{offline-J06-pause-before,offline-J06-pause-after,offline-J06-pause-resume,offline-J10-u30,offline-J10-f10u30}.png。另诚实记录一处既有轻瑕：离线 J06 窄画布下“外卸载↑ 19.4N”与“f = 3.0 N”文字微触木块边缘（不影响数值与连续性，未越界改动无关布局）。
未跑项与门禁    DeclarativeSimCanvas.tsx 纯 ref DOM 动态层直写未完成；C02/C09 仍为部分对照（已标 NOT_RUN）；其余 73 模型全量浏览器/视觉/离线审计（矩阵 514 NOT_RUN）、4 旗舰金图并排终验、根路径 `/` 构建与 E2E、PWA 离线冷启动升级、异步 WASM (builder-mechanics-lab)、真实硬件 60 fps GPU 采样均 NOT_RUN。S6 保持 HOLD，禁止自行封板。
```

### V6.0 第五轮退改闭环交付（writer-r5-03 · S6 保持 HOLD / 待 Codex 总控按 H5 独立复验）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并/未部署) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改)
原始证据保留    artifacts/ui-audit/v6/{codex-review-*,fix-r*,writer-r5-red-01,writer-r5-01,writer-r5-02}/ 与 artifacts/v6/{fix-r*,writer-r5-01,writer-r5-02}/ 全部完整保留未覆盖；本轮新增红灯批次 writer-r5-03-red / writer-r5-03-red-browser 与最终交付批次 writer-r5-03
实际时间        T0=2026-12-22T12:09:02+08:00 (04:09:02Z) | T2=2026-12-22T14:03:20+08:00 (06:03:20Z)（实测 Get-Date；分 5 Turn 连续施工，中间等待人工指令区间不计有效施工时长）
修前红灯复现    (1) 无头 P0 红灯 artifacts/v6/writer-r5-03-red/p0-red-vitest.json (exit 1): 6 新增 P0 用例全红（J06 m=2/3/4 kg 均返回 a=1.96、公式出现 \mu_k m g 与 29.4；J10 缺带符号倍率、u=20.1 cm 被吞为 0、切水下模式残留像距）；
                (2) 旧 dist 浏览器红灯 artifacts/ui-audit/v6/writer-r5-03-red-browser/report.json (exit 1): 在 writer-r5-02 旧成品上真实捕获 01（J06 m=2/3/4 均 a=1.96 + 0.30×19.6=3.00）、02（J10 焦点光线与五工况失败 + 演说标题重叠）、03（任务横幅覆盖 J10/C02/C05/C08/C10 文字）。
整改映射        [01 P0 · J06 tb-b1-friction-transition] 更新 PHYSICS_SPEC.md 明确外加竖直力 F_外,y = mg - N 与质量惯性语义；engine.ts 将 effectiveParams 重构导出为 resolveFrictionLoad（始终保留真实质量 m，分离 normal 与 externalVerticalForceN）；plugin.ts 的 DirectScalar/ForceVectors（新增 external-vertical）/Formulas（覆盖时仅示 \mu_k N 与实际 N 代入，附竖直平衡）/DiagramIR/Canvas 共用同一载荷；engine.test.ts 移除 10/9.8 错误断言并补 m=2/3/4 kg、阈值/起滑/匀速与一致性回归。
                [02 P0 · J10 gk-optics-thin-lens-mirror-combo] 更新 PHYSICS_SPEC.md；新建无 DOM 纯几何模块 lensGeometry.ts（等比坐标 + Liang-Barsky 射线矩形裁剪 + 屏外提示 + 可移动光屏 screenDistCm）；engine.ts 焦点判据收严至 |u-f|<=1e-6 cm、清除 999/99 占位、区分 magnification(|M|) 与 signedMagnification(-v/u)、焦点与水下模式合法省略无效观测量；plugin.ts 去除像点 x/y 独立钳位与焦点 2.4 倍硬编码，补三条特殊光线与可移光屏手柄/公式/DiagramIR；engine.test.ts 补五工况表、u=f±0.1 cm、模式隔离与纯几何共线/平行/过焦点/交点测试。
                [03 P1 · 任务横幅遮挡画布内容] packages/sim-sdk/src/index.ts 新增 Viewport.overlayOcclusions；apps/web/src/components/SimulationStage.tsx 用 ResizeObserver+MutationObserver 监听任务横幅与演说标题/公式 DOMRect 并换算为画布局部坐标（不每帧读布局）；simulations/textbookVisualKit.ts (drawInstrumentPanel) 与 comp-chaos-normal-coriolis/em-lc-rlc-oscillation/comp-relativity-quantum-tunneling 接入自适应避让，保留标签与可见面积。
                [04 P1 · 自动化漏判与矩阵校正] scripts/verify-v6-fix-r4.mjs 升级每画布文字包围盒（含 transform/baseline/align/clip/清屏）与实绘线段端点采集，将横幅遮挡纳入硬失败条件，删除 786-850 行字符串反填与 13 项 smoke 捷径，20/20 实验全部升级为结构化独立数值断言（含 J06 三档质量运行、J10 五工况+光屏+光线端点反算 ≤1 CSS px），保留 13 条并新增 4 条负例（17/17）；scripts/verify-r4-singlefile-offline.mjs 新增 J06 三档质量与 J10 五工况离线校验；scripts/v6-matrix-728.mjs 纳入横幅文字冲突失败与删除无断言放行分支（14/14 负例）。
最后编辑后门禁  (1) git hash-object apps/web/src/index.css -> 26790f989ced6018e1541347b59ad3a13c541674; git diff --check -> exit 0
                (2) 五仓 tsc --noEmit (sim-sdk, simulations, apps/web, apps/singlefile-exporter, scripts) -> 全部 exit 0
                (3) 定向 P0 Vitest (artifacts/v6/writer-r5-03-p0-green/p0-green-vitest.json) -> exit 0 (3 文件 / 30/30 通过)
                (4) 全量 Vitest (artifacts/v6/writer-r5-03/vitest-results.json) -> exit 0: 393 文件 / 984 suites / 2828 tests 通过, 0 failed
                (5) v6-inventory (93/93, specMissing=0, testMissing=0) / run-v6-audit-449 --batch=writer-r5-03 (93/457, obsFinite=93, errors=0) / verify:vault / verify:packs (48/147) / verify:scenes (13/13) -> 全部 exit 0
                (6) /PhysForge/ 生产构建 -> exit 0: index-CF_UQ3Y5.js (930.80 kB, gzip 290.27 kB < 350 KiB, sha256=c95b4493c169f1cd9a3f7925794cdf5bb0813da1d0b79885c3632762b97a0aa3), index.html sha256=72b38ec83c025831ea68a486b4ac18e48abcba0bface84e5f7a4113c76f8096d, PWA precache=739 entries
                (7) 15 份单文件导出与 file:// 断网实测 (artifacts/v6/writer-r5-03/singlefile-offline-check.json) -> **15/15 PASS (exit 0)**：含 J06 (2/3/4 kg -> a=1/0.67/0.5, x=0.10/0.07/0.05, hasNormal10=true, hasWrongMg=false)、J08 (9/9 B1)、J10 (5/5 工况+移光屏)
                (8) Playwright writer-r5-03 (artifacts/ui-audit/v6/writer-r5-03/report.json) -> **exit 0**：errors=[], blockedExternal=[], advancedMnaPreserved=true, fullscreenMetrics={formulaWidth:224,hClipped:0,vClipped:0,cardCoveredLabels:[]}, matrix3Viewport=120/120 PASS (bannerOverlapCount=0), presentationChecks=5/5 PASS, summary=20/20 PASS；J10 实绘光线反算误差：focusParallelAngleDeg=0, focusFocalPassErrPx=8.47e-14, u22CentralCollinearDeg=0, u22FocalPassErrPx=8.47e-14, u30RayIntersectionErrPx=1.14e-13；完整保留 76 张 PNG 截图
                (9) 严格矩阵 artifacts/v6/writer-r5-03/matrix-93x8.json -> exit 0: models=93, presetCount=457, totalCells=744, PASS=144 (物理 93 + 教学 18 + 二维 18 + 离线交付 15), FAIL=0, NOT_RUN=512, N/A=88
                (10) 两套负例自检: verify-v6-fix-r4.mjs --negative-selftest (exit 1, 17/17 rejected); v6-matrix-728.mjs --negative-selftest (exit 1, 14/14 rejected)
                (11) 交付清单: artifacts/v6/writer-r5-03/delivery-manifest.json 与 artifacts/v6/writer-r5-03/source-diff.stat.txt
能力边界与NOT_RUN (1) [像素看图边界] 本机 MCP read_image 仅返回文件元信息（无像素回传），已通过实绘文字包围盒/线段端点程序化核验并完整留存 76 张原图（含 5 个横幅重点模型 6 组+演说、J06 三档质量、J10 五工况 Web/离线），请 Codex 总控逐张并排人工审图；
                (2) [架构未完] DeclarativeSimCanvas.tsx 动态层仍经 useSyncExternalStore + scene.renderScene 调用 React 渲染（纯 ref DOM 属性直写尚未完成）；
                (3) [NOT_RUN] 其余 73 个模型完整浏览器/视觉/离线审计（矩阵 512 NOT_RUN，含交互/公式与数据/课堂展示列）、4 旗舰金图并排终验、根路径 `/` 重建与 E2E、verify-offline-classroom-kit.mjs、PWA 离线冷启动升级、异步 WASM (builder-mechanics-lab)、真实硬件 60 fps GPU 采样。
                (4) [门禁] S6 保持 HOLD，不得自行宣布封板、不提交不推送不合并。
```

### V6.0 第五轮续建与交付（writer-r5-02 · S6 保持 HOLD / 待 Codex 总控独立验收）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改)
原始证据保留    artifacts/ui-audit/v6/{codex-review-*,fix-r*,writer-r5-red-01,writer-r5-01,writer-r5-01-ui}/ 与 artifacts/v6/{fix-r*,writer-r5-01}/ 完整保留未覆盖；最终归档批次为 writer-r5-02
实际时间        T0=2026-12-21T20:09:57+08:00 (12:09:57Z) | T2=2026-12-21T20:27:05+08:00 (12:27:05Z) (实测 Get-Date，约 17.1 分钟)
工作包映射      [A 批次隔离与红灯复现] run-v6-audit-449.mjs + v6-audit-449.ts + verify-v6-fix-r4.mjs + verify-r4-singlefile-offline.mjs + v6-matrix-728.mjs 全部强制单段 --batch 校验与防覆盖保护；先在 writer-r5-red-01 真实复现 A-01（J08 空白预设 n=0→1→调压至 3.5V 丢点回 0→再采仍为 1）；verify-v6-fix-r4.mjs 补 buildManifest 校验（basePrefix/indexHtml/entryJs SHA-256）。
                [B J08 多点采集与两端一致性] packages/sim-sdk/src/index.ts 新增 ParamEditSource/ParamEditMeta/ScopedActionCommand/computeChangedParamKeys/dispatchParamEdit 及可选 plugin.applyParamEdit 钩子；useClassroomStore.ts 原子记录 lastParamEdit；SimulationStage.tsx 先决定 reuse/reset 再 disposeState，并改用 useLayoutEffect 保证相邻参数编辑先于 actionCommand；DeclarativeSimCanvas.tsx/App.tsx 为 actionCommand 增加 modelId+epoch 隔离防跨实验重放；SingleFileApp.tsx 接入相同 dispatchParamEdit 与通用 plugin.actions 按钮区；junior-ohms-law/plugin.ts 接入钩子、区分“未拟合(1/R)”与“k_拟合”、在画布 readout 层新增已录数据表。
                [C 静态锁钟、量程与电路边界] junior-pulley-system/junior-liquid-pressure/junior-series-parallel/junior-ohms-law/junior-plane-mirror/gk-optics-thin-lens-mirror-combo 新增 classroomStatic:()=>true（不误标 timeSemantics='static-analytic'，J03 保持解锁支持轻块松绳上浮）；J10 加入 NON_TIME_SERIES_MODEL_IDS 与 v6-audit-449.ts 按 ≥85% 静态验收；junior-series-parallel/engine.ts 重构 circuitMode('open'|'closed'|'short') + reqOhm:number|null + reqDefined/circuitModeCode 消除开路 reqOhm=0 假值；tb-b1-hooke-spring 移除 KaTeX 内长句、在 Canvas 绘制 20 N 教学量程虚线与超量程告警，并新增 calibrationForceN（支持 40 N/m × 0.05 m = 2 N）；tb-b1-friction-transition 新增 normalForceOverrideN（支持 F_N=10 N, μs=0.4, μk=0.3）。
                [D 共享工作台布局与视觉] v6-workbench-layout.css 移除 !important，将代入公式选择器提升至 #root [data-testid="app-shell"] [data-testid="right-control-panel"] [data-testid="formula-card"] :is(.pf-right-formula, .pf-katex-row) .katex { font-size: 13px }，修复代入数值行被冻结 CSS 放大的缺陷；preset 容器右内边距增至 44px 避让关闭按钮；任务栏限宽 26vw。
                [E SVG 运行时] DeclarativeSimCanvas.tsx 暂停态停止空转 rAF（if (!isPlaying) return），使用 latestSafeRectRef/latestSizeRef 避免 resize/dock 切换重建帧循环，补后台 document.hidden 重置墙钟与 sessionEpoch 竞态丢弃。
                [F/G 20 实验与严格矩阵] verify-v6-fix-r4.mjs 移除硬编码 axisTitle，注入真实 Canvas fillText/clearRect/fillRect 日志验证 J08 标题位置、任务栏无重叠（banner={56,56,389,109} vs title={571,172,765,188}）、U 刻度单调向右递增（571→842）、I 刻度单调向上递增（408→203）；Web 与离线均实跑完整 9/9 步 J08 B1 序列；v6-matrix-728.mjs 彻底删除 dynamicStepUpdated/staticFormulaLen 捷径，FAIL 优先于缺失行，集合精确匹配 presetIds，两套负例自检 13/13 与 12/12 全部拦截（exit 1）。
最后编辑后门禁  (1) git hash-object apps/web/src/index.css -> 26790f989ced6018e1541347b59ad3a13c541674; git diff --check -> exit 0
                (2) 五仓 tsc --noEmit (sim-sdk, simulations, apps/web, apps/singlefile-exporter, scripts) -> 全部 exit 0
                (3) 全量 Vitest (artifacts/v6/writer-r5-02/vitest-results.json) -> exit 0: 984/984 suites, 2822/2822 tests passed, 0 failed（含新增 paramEdit.test.ts、J08 B1、J07 circuitMode、J05 cal 2N、J06 FN=10N、store provenance）
                (4) v6-inventory (93/93, specMissing=0, testMissing=0) / run-v6-audit-449 (models=93, presets=457, obsFinite=93, errors=0) / verify:vault / verify:packs / verify:scenes -> 全部 exit 0
                (5) /PhysForge/ 生产构建 -> exit 0: index-DC96vyvi.js 289.54 kB gzip (< 350 KiB), PWA precache=739 entries
                (6) 14 份单文件导出 (artifacts/v6/writer-r5-02/singlefile/*.html, 5 SVG 全 < 1.15 MB, 9 标准全 < 2.15 MB) -> verify-r4-singlefile-offline.mjs file:// 禁外网 **14/14 PASS (exit 0)**，含 J08 完整 9/9 步 B1 序列、6 静态切片 playLocked=true+调参更新、5 SVG 动态播放
                (7) Playwright writer-r5-02 (verify-v6-fix-r4.mjs --batch=writer-r5-02) -> **exit 0**: errors=[], blockedExternal=[], advancedMnaPreserved=true, fullscreenMetrics={formulaWidth:224,hClipped:0,vClipped:0,cardCoveredLabels:[]}, matrix3Viewport=120/120 PASS (failed3VpCount=0), summary=20/20 PASS
                (8) 严格矩阵 writer-r5-02/matrix-93x8.json -> exit 0: models=93, presetCount=457, totalCells=744, PASS=132, FAIL=0, NOT_RUN=524, N/A=88
                (9) 负例自检: verify-v6-fix-r4.mjs --negative-selftest (exit 1, 13/13 rejected); v6-matrix-728.mjs --negative-selftest (exit 1, 12/12 rejected)
实图审查        已查看 artifacts/ui-audit/v6/writer-r5-01/{J02,J03,J04,J07-parallel,J08-manual-two,J09,J10,C07,C08,C10,scope-fullscreen}.png（与 writer-r5-02 同一构建）：确认 J08 静态锁钟 + 双点 (3.0V/0.30A, 3.5V/0.35A) + 数据表 + 均匀 13px 公式、J03/J09/J02/J04/J07/C07 清晰无遮挡、全屏 8 行数值与 v带=4.00 m/s 完全可见。**实图发现 3 处轻度微瑕**（未阻断面积门槛）：J10 光学卡片左上标题“凸透镜 f=20cm”、C08 RLC 电路左上标题、C10 顶部“概率密度”左端在 1280×720 下与任务栏边缘轻触/遮盖。
剩余缺口与NOT_RUN (1) [微瑕] 1280×720 下 J10/C08/C10 左上任务栏轻触卡片标题，后续可将默认视图顶部留白或任务栏改为更紧凑单行胶囊；
                (2) [架构] DeclarativeSimCanvas.tsx 动态层仍经 useSyncExternalStore + scene.renderScene 调用 React 渲染（暂停态已停止空转 rAF，但纯 ref DOM 属性直写未完成）；
                (3) [NOT_RUN] 其余 73 个模型完整浏览器/视觉/离线审计（矩阵 524 NOT_RUN）、4 旗舰金图并排终验、根路径 `/` 重建与 E2E、verify-offline-classroom-kit.mjs、PWA 离线冷启动升级、异步 WASM (builder-mechanics-lab)、真实硬件 60 fps GPU 采样。
                (4) [门禁] S6 保持 HOLD，未经 Codex 总控独立验收不得宣称封板。
```

### V6.0 第四轮验收单整改（fix-r4 · S6 保持 HOLD / 待总控第五轮复验）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改)
原始证据保留    artifacts/ui-audit/v6/{codex-review-0926,codex-review-r2,codex-review-r3,codex-review-r4,fix-r1,fix-r2,fix-r3}/ 与 artifacts/v6/{fix-r1,fix-r2,fix-r3}/ 均完整保留未改动
实际时间        T0=2026-12-21T19:26:58+08:00 | T2=2026-12-21T19:45:50+08:00 (约 18.9 分钟，实测 Get-Date)
修前→修后对照   [R4-01 J07 错课] 修前绑定 builder-circuit-mna (12V, r=2Ω, 1.50A, 示波器展开) -> 修后新建原生 junior-series-parallel (理想 6V r=0, 两只 6Ω；串联 0.50 A/分压各 3.00 V、并联 2.00 A/各支路 1.00 A、开路 0.00 A、短路显式告警、默认收起示波器)；保留 builder-circuit-mna 的 series-parallel-branches 预设（advancedMnaPreserved=true）。
                [R4-01 J08 错课] 修前绑定 tb-b3-closed-circuit-ui (路端 U–I 图斜率 -r) -> 修后新建原生 junior-ohms-law (横轴 U/纵轴 I, 10Ω 3V→0.30A 斜率 0.100 A/V, 20Ω→0.050 A/V, R=0 短路保护, 默认收起示波器, 标题“定值电阻 I–U 图像 (横轴 U / 纵轴 I)”避开横幅 bannerOverlapsPlotTitle=false)；修复 Canvas2D 宿主 SimulationStage.tsx + App.tsx 缺失 actionCommand 派发导致“采集 (U, I) 点”无效的真实 Bug（实测点击后 n=0→1、换阻 20Ω 后 n=0 且不混拟合 0.075）；公式显示实时采样数 n；Operating Point (3.0 V, 0.30 A) 下移至 cy+18 避开蓝线。
                [R4-02 统一布局] 修前 1280×720 实测 60/65/250 px、20/20 未达门槛（静态 76.92%–82.17%，J07 62.04%，动态 63.92%–71.57%，C07 漏检 SVG 舞台记 0%）-> 修后保持 index.css 冻结，在独立 apps/web/src/v6-workbench-layout.css（main.tsx 引入）重写覆盖为 48/48/272 px（20/20×3 视口全命中），覆盖冻结 CSS L1132 巨型 220×85 工具栏（缩至 136×38 px，保留 >=30px 点击区），消除 space-y-3 留白膨胀，修复 C07 [data-testid="v5-svg-canvas"] 舞台探测（缺失报 MISSING_STAGE_ELEMENT）；1440×900 与 1920×1080 达 40/40 通过，1280×720 达 16/20 通过（J02=85.13%, J04=87.99%, J07=85.35%, J08=86.69%, C07=PASS），余 4 项诚实失败：J03=83.77%, J09=84.60%, C08=71.09%, C10=70.96%。
                [传送带全屏 & J03 微缺陷] 全屏卡片宽 224px，hClipped=0, vClipped=0, cardCoveredLabels=[]（原 v带=4.00 m/s 被遮挡问题关闭）；J03 轻块 100 cm³ 标签移至块体左下侧，实图确认与 G=0.20 N 完全分离。
                [20 实验语义横查] 发现并修正 experimentCatalog.ts 中 J05（原写 Δx=0.05m/2N，实为 2×0.5kg=9.8N/Δx=0.245m，已记录缺超量程告警）、J06（补充 m=3kg/μs=0.5/μk=0.35 实际参数）、J10（原误写 f=10/u=30→v=15 缩小，实开 f=20/u=30→v=+60 放大 2 倍，已同步修正并在 experimentCatalog.test.ts 补定量断言）。
                [R4-03 严格脚本与零注水矩阵] scripts/verify-v6-fix-r4.mjs 抽取真实共享校验函数，--negative-selftest 以 8 组负例实测全部拒绝（exit 1：错电路/正确路由错读数/错坐标轴/混拟合斜率/缺舞台/低静态面积/低动态面积/错 J03）。scripts/v6-matrix-728.mjs 升级为 93×8=744 格严格矩阵，物理列绑定本候选 Vitest JSON、二维列绑定双主题+三视口、离线交付严格绑定 artifacts/v6/fix-r4/singlefile/ 与 SHA-256（禁止回退旧批次）。
最后编辑后门禁  (1) git hash-object apps/web/src/index.css -> 26790f989ced6018e1541347b59ad3a13c541674; git diff --check -> exit 0
                (2) 四仓 tsc --noEmit (simulations, apps/web, apps/singlefile-exporter, scripts) -> exit 0（注：随后补 SimulationStage/App actionCommand 与 junior-ohms-law/plugin.ts 后重跑 simulations+apps/web tsc -> exit 0）
                (3) 全量 Vitest JSON (artifacts/v6/fix-r4/vitest-results.json) -> exit 0: 391/391 文件, 2807/2807 测试通过（注：SimulationStage/App/junior-ohms-law plugin 微调后未重跑全仓 Vitest，仅重跑类型检查与浏览器实测；R5 前建议重跑全仓 Vitest 固定最终 SHA 证据）
                (4) run-v6-audit-449 (models=93, presets=457, spec=93, test=93, obsFinite=93, errors=0) / verify-vault (93/93, historical43=43/43, baseline84=84/84, added=9) / verify-packs / verify-scenes (13/13) / v6-inventory (specMissing=0, testMissing=0) -> 全部 exit 0
                (5) /PhysForge/ 生产构建 -> exit 0 (index-KgX5aneX.js 288.83 kB gzip < 350 KiB; PWA precache=739)
                (6) 7 份切片导出 artifacts/v6/fix-r4/singlefile/*.html (junior-series-parallel 2124.8 KB, junior-ohms-law 2124.5 KB, junior-buoyancy-archimedes 2134.2 KB, junior-pulley-system 2122.7 KB, junior-liquid-pressure 2121.8 KB, junior-lever-balance 2124.2 KB, mech-block-conveyor 1050.3 KB) -> 经 scripts/verify-r4-singlefile-offline.mjs file:// 禁外网真实播放 7/7 PASS (exit 0)
                (7) Playwright R4 (node scripts/verify-v6-fix-r4.mjs) -> exit 1（诚实失败）: errors=[], blockedExternal=[], advancedMnaPreserved=true, fullscreenMetrics={formulaWidth:224,hClipped:0,vClipped:0,cardCoveredLabels:[]}, summary={totalExp:20,passedExp:16}; 负例自检 exit 1 (8/8 rejected)
                (8) node scripts/v6-matrix-728.mjs -> artifacts/v6/fix-r4/matrix-93x8.json: models=93, totalCells=744, PASS=150, FAIL=8, NOT_RUN=498, N/A=88
实图审查        已查看 artifacts/ui-audit/v6/fix-r4/{J02-chalkboard,J03-chalkboard,J03-light-slack,J04-chalkboard,J07-chalkboard,J07-parallel,J08-chalkboard,J08-manual-sample,J08-projector,J09-chalkboard,C07-chalkboard,scope-fullscreen}.png；确认 J07/J08 原理/图像/示波器折叠/无遮挡、J08 采点 n=1 生效且标签脱离蓝线、J03 100 cm³ 与 G=0.20 N 分离、C07 SVG 清晰、全屏 v带=4.00 m/s 完全可见；**同时实图发现**：J03-chalkboard 与 J09-chalkboard 右栏 formula-card 因 max-height:108px 且冻结 index.css 更高优先级规则导致 .katex 仍偏大，第二行公式（G) / θr=θi）被卷进滚动框，R5 须提升 .katex 字号覆盖优先级并放开 max-height。
剩余缺口与NOT_RUN (1) [R5 收尾] 提升 v6-workbench-layout.css 对 .katex 的选择器优先级（恢复干净 13px，移除 108px 滚动裁切），并补齐最后 4 项 1280×720 面积微差（J03 83.77%, J09 84.60%, C08 71.09%, C10 70.96%）；
                (2) [R5 架构] DeclarativeSimCanvas.tsx 仍通过 setRenderTick 在 rAF 内触发 SVG JSX 重绘，尚未完成纯 ref/Canvas 去 React 化重构；
                (3) [R5 最终 SHA 证据] 在最后微调后重跑全仓 Vitest 刷新 vitest-results.json；
                (4) [NOT_RUN] 其余 73 个模型完整 744 格浏览器审计（498 NOT_RUN）、J05 超量程告警与 J10 独立光屏组件差异项、异步 WASM (builder-mechanics-lab)、4 旗舰金图并排终验、根路径 `/` 构建+E2E、e2e-subpath-and-export.mjs、PWA 离线更新、verify-offline-classroom-kit.mjs、真实硬件 60 fps GPU 采样。
```

### V6.0 第三轮验收单整改（fix-r3 · S6 保持 HOLD / 待总控复验）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (冻结未改)
原始证据保留    artifacts/ui-audit/v6/{codex-review-0926,codex-review-r2,codex-review-r3,fix-r1,fix-r2}/ 均完整保留未改动
实际时间        T0=2026-12-21T18:43:50+08:00 | T2=2026-12-21T18:58:33+08:00 (约 14.7 分钟，实测 Get-Date)
整改映射        [R3-01 J03 单边绳约束] 新增 simulations/junior-buoyancy-archimedes/geometry.ts；修改 engine.ts/plugin.ts/PHYSICS_SPEC.md/engine.test.ts：上吊绳仅受拉，F浮>G 或高于悬点时 isRopeSlack=true、F示=0、无假向下约束，t=0（ρ物=200）netForceN=+0.784 N 并按 RK4+bisectEvent 上浮（3s 上升 107 px，20s 稳态收束至 subFrac=0.20、F浮=G）；支持松弛转拉紧事件；checkInvariants 取消 max(F浮,G) 改为实际力矢量之和与非负单边约束校验；公式按绷紧/松弛/自由分段显示适用条件。
                [R3-02 J03 统一几何与像素核验] geometry.ts 以单一 WORLD_PER_PHYS_M=2.4 统一水面、槽底、物块中心与边长（无二次缩放/夹紧），renderCanvas/getControlHandles/exportDiagramIR 同源；修复 100 cm³ 标签与 F支=1.47 N 标签避让。Playwright 像素检测：1000 cm³ h=0.18 m 时 surfY=208, blockMinY=257 (严格水下), visualSubFrac=1；50 cm³ 50% 时 blockMinY=203, blockMaxY=213, visualSubFrac=0.5；沉底 1000/100 cm³ 均精确贴底。
                [同类模型横向排查] (1) junior-pulley-system/plugin.ts：统一 PULLEY_WORLD_PER_M=0.45，使自由绳端位移严格满足 s=n·h，手柄/画布/DiagramIR 同源（含 n=1..4 单测）。(2) junior-liquid-pressure/{engine,plugin}.ts：修复连通器水平横管误画在顶面 surfY 的严重缺陷（改画在槽底 botY），修复 checkInvariants 对 depthM>0.6 的夹紧一致性，标注 U 形管缩尺。(3) junior-lever-balance/{engine,plugin}.ts：修复倾角与斜拉力下的精确 2D 力矩 r×F=dx(fy cosθ - fx sinθ)，同步旋转 getControlHandles 与 getForceVectors 并计入 fulcrumX 偏移。
                [R3-03 遮挡算法、全屏纵向裁切与审计脚本] KatexFormulaCard.tsx StageFormulaReadouts 默认 max-h-[24vh]->max-h-[48vh]、App.tsx 外层 max-h-[65vh]->max-h-[78vh]，消除 scope-fullscreen.png 底行 Q2/W 纵向裁切（containerScrollHeight=304 === containerClientHeight=304, hClipped=[], vClipped=[]）。新增 scripts/verify-v6-fix-r3.mjs（写入 artifacts/ui-audit/v6/fix-r3/）：坐标压缩精确计算矩形交/并集，逐项断言 data-model-id、preset-select、全刷新与真实交互（零默认 'ok'）；新增 --negative-selftest 验证合成 <85% 面积/错模型/错预设均 exit 1。新增 scripts/v6-matrix-728.mjs 生成诚实 728 格矩阵。
                [V6 原方案规格深化] 依据各模型真实 engine.ts 源码补完剩余 25 份 PHYSICS_SPEC.md（tb-b2-work-power-vehicle, tb-b3-* 5, tb-x1-* 4, tb-x2-* 5, tb-x3-* 4, gk-* 6），累计 38/38 深写完成。
最后编辑后门禁  (1) git hash-object apps/web/src/index.css -> 26790f989ced6018e1541347b59ad3a13c541674; git diff --check -> exit 0
                (2) 全仓 tsc (simulations, apps/web, apps/singlefile-exporter, scripts) + 全量 Vitest -> exit 0: 389/389 文件, 2794/2794 测试通过（51.37s）；随后微调 J03 标签锚点与全屏公式 max-h 后重跑 simulations+apps/web tsc 与 J03 定向 Vitest (9/9) -> exit 0
                (3) /PhysForge/ 生产构建 -> exit 0: index-OqEmxhVF.js 288.23 kB gzip (< 350 KiB), PWA precache=735 entries
                (4) 5 份受影响切片导出 artifacts/v6/fix-r3/singlefile/*.html -> exit 0: junior-buoyancy-archimedes (2134.2 KB), junior-pulley-system (2122.7 KB), junior-liquid-pressure (2121.8 KB), junior-lever-balance (2124.2 KB), mech-block-conveyor (1050.3 KB)；经 scripts/verify-r3-singlefile-offline.mjs 在 file:// 禁外网下真实点击运行通过 (5/5 canPlay=true, played=true, httpAttempts=[], errors=[])
                (5) run-v6-audit-449 / verify-vault / verify-packs (48/147) / verify-scenes (13/13) / v6-inventory -> 全部 exit 0
                (6) Playwright R3 (node scripts/verify-v6-fix-r3.mjs) -> exit 1（仅因 J09 真实遮挡率未达 85% 诚实失败）: errors=[], blockedExternal=[], 19/20 实验 PASS（含 J03 全像素/松弛/上浮/沉底/大体积与 C09 步进+不变量）, fullscreenMetrics hClipped=[]/vClipped=[]；J09 headerHeight=60, railWidth=65, panelWidth=250 (冻结 index.css L861-864 Reference-replica R1 规则), canvasVsViewport=0.8701, unobstructedVsCanvas=0.7724 (182486/801900 遮挡)；--negative-selftest -> exit 1 (areaCheckCaught/wrongModelCaught/wrongPresetCaught 全 true)
                (7) node scripts/v6-matrix-728.mjs -> artifacts/v6/fix-r3/matrix-728.json: models=91, totalCells=728, PASS=134, FAIL=2 (J09 二维 & 交互), NOT_RUN=505, N/A=87
实图审查        已逐张查看 artifacts/ui-audit/v6/fix-r3/{J02,J03-light-slack,J03-large-full,J03-small-50cm3-half,J03-free-bottom,J03-large-bottom,J04-communicating,scope-fullscreen}.png；确认红虚松弛绳、1000 cm³ 全浸严居水下、50 cm³ 半浸精准贴水线、沉底 F支/G/F浮/100 cm³ 零重叠、连通器横管位于槽底且读数移至容器下方零压边、全屏 8 行数值无任何横纵向裁切。
剩余缺口与NOT_RUN [冻结 CSS 决策待总控] apps/web/src/index.css L857-880 Reference-replica R1 规则在 1280×720 下强制顶栏 60px / 左轨 65px / 右卡 250px（仅右卡即占画布 16.11%，叠加实验横幅与工具栏后静态净可见面积 77.24% < 85%），未获授权修改冻结 CSS，请总控决定是否解锁调整或按视口重定基线。
                [架构/性能] DeclarativeSimCanvas.tsx 仍通过 setRenderTick 在 rAF 内触发 SVG JSX 重绘；全仓 Vitest 尚未在 J03 标签锚点与 J04 读数微调后重跑（已重跑受影响定向 J03 9/9、J04 3/3 及类型检查）。
                [NOT_RUN] 浏览器端完整 91×8 视觉矩阵（505 格）、4 旗舰金图并排终验、根路径 `/` 重建与 E2E、e2e-subpath-and-export.mjs、PWA 离线更新、verify-offline-classroom-kit.mjs、异步 WASM (builder-mechanics-lab) 实测与真实硬件 60 fps GPU 采样。
```

### V6.0 第二轮验收单整改（fix-r2 · S6 保持 HOLD / 待第三轮总控复验）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (未改)
原始证据保留    artifacts/ui-audit/v6/codex-review-0926/ 与 artifacts/ui-audit/v6/codex-review-r2/ 均完整保留未改动
实际时间        T0=2026-12-21T18:22:08+08:00 | T2=2026-12-21T18:35+08:00 (见尾轮实测 Get-Date)
整改映射        [R2-01 C09 碰撞定位] simulations/comp-three-body-gravity/engine.ts 改用 bisectEvent 对每个正质量粒子对 (i,j) 检验 d_ij - rColl 过零并取最早事件，tol=1e-14 (maxIterations=80, midpoint)，物理时间预算 1e-14 * 5.02264289e6 s ≈ 5.02e-8 s < 1e-7 s；统一事件时刻/位置(两体中点)/advancedTime/halt；停机后 step 返回 advancedTime=0；补充多步长(1/60..1/480)、2–3 体先撞与停机不前进单测（1/240 匹配 Codex 参考 0.6860972726930967 至 <1e-10）。
                [R2-02 J03 沉底受力和仪表] simulations/junior-buoyancy-archimedes/engine.ts 新增 normalForceN/dragForceN/atBottom/isScaleAttached；用 bisectEvent(tol=1e-9 s) 定位槽底与上界接触；静止于槽底时 F支=1.47 N、F阻=0、ΣF=0，密度升高(>2500)时 F支=0 自动离底上浮；运动中 netForceN 严格计入阻力；free 模式 scaleReadingN=0 且从 computeObservables/公式/矢量中移除假想测力计，改为绘制 F支/F阻 与自由模式公式。补充触底平衡/阻力/离底/测量模式回归测试。
                [R2-03 静态模型、脚本加固与推进] useClassroomStore.ts 将 junior-plane-mirror/junior-pulley-system/junior-liquid-pressure 加入 NON_TIME_SERIES_MODEL_IDS，并使 junior-buoyancy-archimedes 在 mode!=='free' 时默认收起示波器（J09 实测 canvasRatio=0.8701, scopeOpenSvg=false）；重写 scripts/verify-v6-fix-r1.mjs 取消 reloadOk 初值 true、全部 20 项刷新并校验真实 preset-select 值、extraOk 纳入退出码、补真实 Ctrl+K 搜索(阿基米德->J03)、J03 1000->1050->1.03N 及 free 触底校验、并实测 --negative-selftest 错配必报红 (exit 1)。
                [V6 原方案续推] 修复 mech-block-conveyor/plugin.ts m05-force 窄卡换行消除全屏公式右缘水平裁切（clippedRows=[]）；新增 scripts/v6-audit-449.ts + run-v6-audit-449.mjs 产出 91×8 契约与 449 预设分类体检；完成 tb-b1-* 其余 6 份与 tb-b2-* 前 6 份共 12 份 PHYSICS_SPEC.md 源码级深写（累计 13/38）。
最后编辑后门禁  (1) git hash-object apps/web/src/index.css -> 26790f989ced6018e1541347b59ad3a13c541674; git diff --check -> exit 0
                (2) tsc --noEmit -> exit 0 (simulations, apps/web, apps/singlefile-exporter, scripts/tsconfig.json)
                (3) 全量 Vitest -> exit 0: 389 passed (389), 2788 passed (2788) (36.53s)
                (4) /PhysForge/ 生产构建 -> exit 0: entryGzKB=281.6 KiB (< 350 KiB), totalInitialJsGzKB=433.5 KiB, PWA precache=734 entries
                (5) 3 个修改切片重导 artifacts/v6/fix-r2/singlefile/*.html -> exit 0: comp-three-body-gravity (2127.4 KB), junior-buoyancy-archimedes (2131.1 KB), mech-block-conveyor (1050.3 KB)
                (6) node scripts/run-v6-audit-449.mjs -> exit 0: models=91, presets=449, spec=91, test=91, presetsGe3=91, obsFinite=91, handles=90 (em-3d-magnetic-fields 无), vectors=56, frames=29, diagramIR=91, formulas=91, defaultView=86 (5 个声明式/特种舞台), errors=0; 预设分类 dynamic-advanced=406, static-solve-no-halt=21 (optics-wave-interference 11 / thermo-piston-gas-laws 6 / thermo-cycles-kinetic-md 4), halted-event-or-static=18, wasm-async-pending=4 (builder-mechanics-lab)
                (7) node scripts/run-verify-vault.mjs / run-verify-packs.mjs / run-verify-scenes.mjs / v6-inventory.mjs --check-baseline --out=artifacts/v6/fix-r2/inventory.json -> 全部 exit 0
                (8) Playwright 实机复验 (node scripts/verify-v6-fix-r1.mjs -> artifacts/ui-audit/v6/fix-r2/) -> exit 0: errors=[], blockedExternal=[], 20/20 全刷新/真预设/横幅/问题/extraOk 全 true, Ctrl+K 命中 J03, J03 0.98N->1.03N 及 free 触底 (F支=1.47, ΣF=0, noScaleFormula), J09 默认收起示波器 (canvasRatio=0.8701), 传送带双轴护栏/右轴J/暂停同步全过, overlaps=[], clippedRows=[], titleOverlaps=[]；负例自检 (--negative-selftest) -> exit 1 (J03 okPreset=false, reloadOk=false)
实图审查        已逐张查看 artifacts/ui-audit/v6/fix-r2/{J02,J03-measured,J03-free-bottom,J04,J09,C01,C09,scope-fullscreen}.png；确认静态模型收起示波器极简通透、J03 自由触底无假测力计且显示 F支=1.47 N / ΣF=0.00 N、全屏公式卡无水平裁切。
剩余缺口与NOT_RUN [性能/架构] DeclarativeSimCanvas.tsx 仍通过 setRenderTick 在 rAF 内触发 SVG JSX 重绘（纯 ref DOM 驱动未完成）。
                [规格深度] 38 份新增 PHYSICS_SPEC.md 已深写 13 份（tb-b1 全 7 + tb-b2 前 6），剩余 25 份待续。
                [微瑕] J03-free-bottom.png 中 F支=1.47 N 绿色标签轻微压在灰块内部（可读，可后续微调锚点）；scope-fullscreen.png 右上卡片垂直滚动区仅露出 s_rel 半行（属 max-h-[24vh] 正常滚动，无水平裁切）。
                [NOT_RUN] 浏览器端 91×8 视觉矩阵、4 旗舰金图并排终验、根路径 `/` 重建与 E2E、e2e-subpath-and-export.mjs、PWA 离线更新、verify-offline-classroom-kit.mjs、R2 3 个新 HTML 的 file:// 断网复点击与真实硬件 60 fps GPU 采样。
```

### V6.0 第一轮验收单整改（fix-r1 · S6 保持 HOLD / 待总控复验）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (匹配)
原始证据保留    artifacts/ui-audit/v6/codex-review-0926/ 全部 8 个文件未改动 (REVIEW.md, observations.json, runtime.json, J03.png, J09.png, C01.png, C09.png, scope.png)
实际时间        T0=2026-12-21T17:42:40+08:00 | T2=2026-12-21T18:09:15+08:00 (约 26.6 分钟，未补填/未空转)
整改映射        [01 P0 实验错误映射] 先写语义红灯断言于 experimentCatalog.test.ts 实证 8/10 失败（J01/J02/J03/J04/J09/C01/C09 错配与缺变量键），随后新增 7 个原生模型（junior-lever-balance, junior-pulley-system, junior-buoyancy-archimedes, junior-liquid-pressure, junior-plane-mirror, comp-spring-dangle-stick, comp-three-body-gravity），扩展 dangleStick.ts 可选 inertiaFactor，重写 experimentCatalog.ts 并新增 ExperimentBanner.tsx；修复 useClassroomStore.ts 与 App.tsx 中目录点击 activeExperimentId 竞态（原子提交）；补齐 modelGuides.v6.ts / modelGuideDetails.v6.ts、catalogModel/classroomIndex(91/449)/externalSimsCatalog 映射。
                [02 P1 示波器量纲/同步/遮挡] 新增 apps/web/src/v5-scene/scopeModel.ts 与单测 (4/4)；DeclarativeSimCanvas.tsx 阻断双轴已满时第 3 种量纲并展示 scope-axis-notice、添加 clipPath、在 rAF/暂停边沿/单步/动作时统一调用 syncTailSample() 使画布/表头/曲线末点/仪表同源、ResizeObserver 实测 dock 高度注入 safeRect.bottom、表头改为 flex-wrap 防截断、移除死代码 isCut 分支；顺手修复 App.tsx:1246 全屏公式卡片 relative/absolute 类冲突导致的左缘裁切，以及 BlockConveyorScene 全屏标题与划痕间距。
                [03 发布阻塞 verify:vault] 新增 scripts/vaultIntegrity.ts 与 scripts/verify-vault.test.ts (5/5 负例含重复/集合错配/缺历史43/缺基线84/断别名/别名冲突/空 textbookRef)，更新 scripts/verify-vault.ts 使用真实 builtin:${modelId}:${id} 前缀完成完整 ZIP 往返校验。
                [04 S2-S4 依据] 深写 simulations/tb-b1-hooke-spring/PHYSICS_SPEC.md；核实宿主时钟/暂停/销毁行号（见下表）。
最后编辑后门禁  (1) git hash-object apps/web/src/index.css -> 26790f989ced6018e1541347b59ad3a13c541674; git diff --check -> exit 0
                (2) node scripts/v6-inventory.mjs --check-baseline --out=artifacts/v6/fix-r1/inventory.json -> exit 0 (simDirs=91, specPresent=91, specMissing=0, testMissing=0, exportMissingNative=0, extra=7 新增模型)
                (3) node scripts/run-verify-vault.mjs -> exit 0 (catalog=91, registry=91, historical43=43/43, baseline84=84/84, aliases=4, merged=13, ZIP=6279 B, search hits=1)
                (4) node scripts/run-verify-packs.mjs -> exit 0 (48 packs, 147 questions); node scripts/run-verify-scenes.mjs -> exit 0 (13/13)
                (5) TypeScript tsc --noEmit -> exit 0 (simulations, apps/web, apps/singlefile-exporter, packages/pedagogy-schema, packages/physics-core, packages/sim-sdk, packages/workspace-vault, packages/export-studio/tsconfig.tests.json & tsconfig.build.json, scripts/tsconfig.json; 另注 packages/export-studio/tsconfig.json 非 package script 入口，按根 tsconfig.tests.json 检查)
                (6) 全量 Vitest (node node_modules/vitest/vitest.mjs run --maxWorkers=4 --reporter=dot) -> exit 0: 389 passed (389), 2784 passed (2784) (35.17s/43.84s)
                (7) /PhysForge/ 生产构建 -> exit 0: entryGzKB=281.6 KiB (< 350 KiB), totalInitialJsGzKB=433.4 KiB, PWA precache=734 entries
                (8) 单文件重导 artifacts/v6/fix-r1/singlefile/*.html -> exit 0: mech-block-conveyor (1050.1 KB), gk-mech-instant-cut-acceleration (1110.9 KB), 7 新增模型 (2121.4-2129.4 KB)
                (9) Playwright 实机复验 (node scripts/verify-v6-fix-r1.mjs, 1280×720, serviceWorkers=block, 阻止外网) -> exit 0: errors=[], blockedExternal=[], 20/20 实验 okBanner/okUrl/okQuestion/reloadOk 全 true, J03 显示数值 0.98N/100cm3-visible, J09 0.30m/0.60m-visible, C09 mutual-3body-visible, 目录点击 exp-j03 通过; 传送带暂停画布/表头完全同步 (v1=3.26 m/s, v带=4.00 m/s, s_rel=3.15 m, Q1=15.45 J), 第 3 量纲 J 被阻断 (aria-pressed=false) 并提示 scope-axis-notice, 取消 s_rel 后右轴切换为 J (data-axis=right, 右轴: J), layoutMetrics.overlaps=[], fullscreenMetrics.formulaRect=[1045,20,1260,433], titleOverlaps=[]
实图审查        已逐张查看 artifacts/ui-audit/v6/fix-r1/{J01,J02,J03,J04,J09,C01,C09,scope-blocked,scope-joule-1280,scope-fullscreen}.png；修复了滑轮顶部留白、压强文字越过容器壁、平面镜眼 E 压字、示波器表头截断与全屏公式卡片左缘裁切，复拍确认全部清晰无遮挡。
宿主对照行号    DeclarativeSimCanvas.tsx: setRenderTick(127/222/252/283/326/474), syncTailSample(192/251/322/473), advancePhysicalTime(306/435), SINGLE_STEP_QUANTA(311), settleFrame(426), onRequestPause(67/324/478), cancelAnimationFrame(487), ResizeObserver(341/362), scope-axis-notice(727)
                V5SingleFileStage.tsx: handleUpdateParamsBatch(90/237/304/328/349), onRequestPause(235)
                SimulationStage.tsx: advancePhysicalTime(4378), SINGLE_STEP_QUANTA(4404), settleFrame(4718), result.reason!==null(4733), cancelAnimationFrame(4649/4742/4956)
                SingleFileApp.tsx: advancePhysicalTime(1015), SINGLE_STEP_QUANTA(1034), settleFrame(1115), result.reason!==null(1121), cancelAnimationFrame(1126)
                apps/web/src/stage/ThreeStage.tsx: cancelAnimationFrame(1139), renderer.dispose(1173), requestAnimationFrame(1220/1778)
剩余缺口与NOT_RUN [性能/架构] DeclarativeSimCanvas.tsx 仍通过 setRenderTick 在 rAF 内触发 SVG JSX 重渲染（顶层 App 遥测已节流，纯 ref DOM 驱动未完成）。
                [规格深度] 38 份新增 PHYSICS_SPEC.md 中仅 tb-b1-hooke-spring 已深写，其余 37 份待逐项补充解析特例/边界/误差预算。
                [既有微瑕] scope-fullscreen.png 右上公式卡内部 StageFormulaReadouts 的“滑动摩/a2=0.00”在 215px 窄卡内存在右缘轻微裁切（未在本轮改动范围内）。
                [NOT_RUN] 91×8 (728 格) 全矩阵、425/449 预设行为扫测、4 旗舰金图并排核验、根路径 `/` 重建与 E2E、e2e-subpath-and-export.mjs、PWA 离线更新验证、verify-offline-classroom-kit.mjs、file:// 单文件实机点击与真实硬件 60 fps GPU 采样。
```

### S6 · 候选冻结与一次性交接验收包（待 Codex 总控独立验收）
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交/未推送/未合并) | index.css blob=26790f989ced6018e1541347b59ad3a13c541674 (未改动)
工作包与状态    S6 候选与交接 | 待总控验收（含明示 NOT_RUN 与既有 43 断言 HOLD）
实际时间        T2=2026-12-21T07:18:45Z
交付与边界      S0-S6 全部本地变更集中于工作树，详见 git status --short（共 60 个修改跟踪文件 + 38 份新 PHYSICS_SPEC.md + experimentCatalog + dangleStick/juniorFoundations + scripts/v6-inventory.mjs + scripts/v6-measure-entry.mjs + docs/v6/）
检查与结果      (1) node scripts/v6-inventory.mjs --check-baseline (exit 0): simDirs=84, specPresent=84, specMissing=0, testMissing=0, exportKnownModels=84, exportMissingNative=0, declarative/registry/exportSvg=5/5/5, indexCssBlobMatch=true
                (2) pnpm typecheck (exit 0): 10/10 workspace packages + scripts tsc --noEmit 全通过
                (3) pnpm verify:packs (exit 0) & pnpm verify:scenes (exit 0, 13/13)
                (4) pnpm test: 379/380 passed (2730/2732) 唯一旧失败 apps/web/src/components/classroomIndex.test.ts (硬编码 194/30) 已按 V6 全量 425/84 更新并保留 194 旧简称，重跑通过 (4/4 + catalogModel 9/9)
                (5) 双路径生产构建 (exit 0): VITE_BASE_PATH='/' entryGzKB=278.9 KiB (totalInitialJsGzKB=430.8 KiB); VITE_BASE_PATH='/PhysForge/' entryGzKB=278.9 KiB (totalInitialJsGzKB=430.8 KiB, PWA precache=718 entries)，均严格 < 350 KiB
                (6) 单文件导出 (exit 0): 5 个 SVG 切片全 < 1.15 MB (mech-block-conveyor 1047.7 KB / collision-spring 1100.7 KB / three-stage 1101.7 KB / magnetic-boundary 1105.1 KB / instant-cut 1108.5 KB), tb-b1-apparent-weight 2135.6 KB, em-bounded-magnetic-field 2155.3 KB
证据索引        artifacts/v6/baseline-99786679d/s0/{inventory,defect-repro}.json | artifacts/v6/baseline-99786679d/s6/inventory.json | artifacts/v6/s3-singlefile/*.html | task-260/261/276.log
风险与续接      [HOLD] pnpm verify:vault 退出码 1：脚本 verify-vault.ts 仍硬编码断言 "Expected 43 simulation units, got catalog=84, registry=84."（进场基线即 84，未越权改写历史脚本，待总控确认是否更新）。
                [NOT_RUN] 真实浏览器视觉截图/多视口审计、60 fps 硬件采样、file:// 断网单文件实机点击、verify-offline-classroom-kit.mjs、e2e-subpath-and-export.mjs 尚未运行。
                [范围注明] S5 已交付全部 20 个稳定实验入口与 J01-J04/C01 纯无头物理求解内核（含守恒与边界单测）；J01-J04 与 C01 独立可视化新场景 UI 未新建插件目录，当前映射到最近底座并显式标注 boundaryNote。
                [重跑复验] 修复 classroomIndex.test.ts 后尚未再次重跑全仓 380 文件总合命令（仅定向验证 classroomIndex + catalogModel），总控复核时建议执行完整 pnpm test。
```

### S5 · 初中 J01–J10 与竞赛 C01–C10 教学实验
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7
工作包与状态    S5 教学扩展 | 自检通过（内核+目录映射）
实际时间        T2=2026-12-21T07:14:56Z
交付与边界      apps/web/src/experiments/experimentCatalog.ts 填充 10 初中 + 10 竞赛稳定实验 ID；packages/physics-core/src/mechanics/dangleStick.ts (C01) 与 juniorFoundations.ts (J01-J04) 纯无头求解与导出
检查与结果      L2 | vitest (3 files, 10 passed): juniorFoundations.test.ts (4), dangleStick.test.ts (3), experimentCatalog.test.ts (3); physics-core & web tsc --noEmit (exit 0)
证据索引        20/20 映射核对真实 registry；C01 平衡伸长 mg/k、纯竖直周期 2π√(m/k)、耦合摆动能量相对误差 < 1e-6、奇异保护 |b-a|->0 全通过
风险与续接      进入 S6。
```

### S4 · 存量 84 个原生模型迁移与规格清零
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7
工作包与状态    S4 存量迁移 | 自检通过
实际时间        T2=2026-12-21T07:13:57Z
交付与边界      依据真实 engine.ts 补齐全部 38 份缺失 PHYSICS_SPEC.md；38 个 tb-*/gk-* plugin.ts 补齐 export default
检查与结果      L2 | scripts/v6-inventory.mjs specMissing=0, testMissing=0; vitest simulations (278 files, 1907 passed, exit 0)
证据索引        task-243.log | artifacts/v6/baseline-99786679d/s4/inventory.json
风险与续接      进入 S5。
```

### S3 · 通用 UI、仪器库与八样板对照
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交本地改动)
工作包与状态    S3 场景与样板 | 自检通过
实际时间        T2=2026-12-21T07:12:27Z
交付与边界      (1) RightControlPanel.tsx + App.tsx 挂载通用 plugin.actions 按钮并透传至 DeclarativeHost；(2) export.mjs 的 KNOWN_MODELS 改为从 simulations/ 自动扫描（84 规范 + 4 别名），并强制 SVG < 1.8 MB / 全部单文件 < 2.5 MB 硬门禁；(3) 发现并修复全部 38 个 tb-*/gk-* 插件缺少 export default 导致的单文件导出阻断问题。
检查与结果      L2 | 八样板 + E04 vitest (9 files, 134 passed)；单文件导出验证 5 SVG 切片全部 PASS 且 < 1.15 MB: mech-block-conveyor (1047.7 KB), gk-mech-collision-spring-energy (1100.7 KB), gk-em-three-stage-combo-field (1101.7 KB), gk-em-particle-magnetic-boundary (1105.1 KB), gk-mech-instant-cut-acceleration (1108.5 KB); tb-b1-apparent-weight (2135.6 KB < 2.5 MB)
证据索引        task-140.log | task-176.log | artifacts/v6/s3-singlefile/*.html
风险与续接      S3 核心与导出通过（浏览器截图审计待 S6 候选阶段统一核查）。进入 S4 继续补齐剩余 18 份 PHYSICS_SPEC.md 并执行全量 vitest。
```

### S2 · 插件兼容契约与唯一仿真运行时
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交本地改动)
工作包与状态    S2 插件与运行时 | 自检通过
实际时间        T2=2026-12-21T07:10:34Z
交付与边界      (1) simulations/gk-mech-collision-spring-energy/engine.ts 修复 3 处事件分支 (inelastic-stick/leave-wall/separate) 剩余时间丢失并返回真实 advancedTime；(2) packages/sim-sdk/src/index.ts 新增可选 RuntimeActionSpec / actions / applyAction 契约；(3) simulations/gk-mech-instant-cut-acceleration/ 实现运行中剪断动作 applyInstantCutAction（保持位置/速度/形变/时间连续且幂等单事件）；(4) apps/web/src/v5-scene/DeclarativeSimCanvas.tsx 重构为统一走 physicalTimeline (PHYSICS_DT/SINGLE_STEP_QUANTA/settleFrame/advancePhysicalTime/retainSample/withDisplayTail)，接入 onRequestPause 同步终止暂停，移除渲染引擎版本徽标，示波器取消 .slice(0,3) 截断改为全部通道可选并按单位分双轴；(5) V5SingleFileStage.tsx 改读 plugin.actions，移除 isCut 硬编码重置。
检查与结果      L2 定向 | vitest (4 files, 37 passed): physicalTimeline.test.ts (26), gk-em-three-stage-combo-field (3), gk-mech-collision-spring-energy (4), gk-mech-instant-cut-acceleration (4); sim-sdk/web/singlefile-exporter tsc --noEmit 全 exit 0
证据索引        task-128.log | 四预设 480 步终态 |t-2|<=1e-9s，逐量子 |Δt状态-Δt报告|<=1e-10s；剪断 5 步回归 (t=0.5s -> aA=+9.8, aB=-9.8 -> 0.1s 后 yB=-0.049m, vB=-0.98m/s) 通过
风险与续接      S2 核心路径通过。进入 S3：Web 工作台挂载 actions 按钮、八样板 + E04 回归、修复 export.mjs 全量 84 模型清单与 SVG 1.8 MB 硬门禁。
```

### S1 · 原生主目录、外部参考库与检索兼容
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 (未提交本地改动)
工作包与状态    S1 目录与资源 | 自检通过
实际时间        T2=2026-12-21T07:09:00Z
交付与边界      重新生成 apps/web/src/components/classroomIndex.ts (84 模型 / 425 预设, 65.8 KB)；更新 catalogModel.ts / CatalogPage.tsx / CommandPalette.tsx / LeftCatalogSidebar.tsx / App.tsx / customSimStore.ts；新增 apps/web/src/experiments/experimentCatalog.ts (?experiment= 路由与优先级)
检查与结果      L2 定向 | vitest (4 files, 100 tests passed): experimentCatalog.test.ts (2), externalSimsCatalog.test.ts (4), catalogModel.test.ts (9), catalog.test.ts (85); pnpm --filter @physforge/web typecheck (exit 0)
证据索引        默认目录原生 84/84 可达；搜索“科里奥利/油膜法/受迫共振”全部命中原生且排在外站参考前；146 条参考库通过“工具 → 外部参考库”独立访问；index.css 未改动
风险与续接      S1 通过。进入 S2 修复弹簧碰撞余步缺失与 SVG/单文件运行时分叉。
```

### S0 · 基线固定、规则更新与缺陷复现
```text
版本与工作树    local/v4-a07-final-acceptance | base=99786679d77bdef6cae97d82095d5c7fb8b367d7 | 进场未跟踪: docs/V6_UNIFIED_ARCHITECTURE_AND_NATIVE_PLAN.md, docs/v6/
工作包与状态    S0 基线与规则 | 自检通过
实际时间        T0=2026-12-21T07:04:32Z | T2=2026-12-21T07:06:35Z
交付与边界      更新 AGENTS.md §9 为 V6 原生优先路线（保留历史 V5 存档）；新增 scripts/v6-inventory.mjs
检查与结果      L1/L0 | node scripts/v6-inventory.mjs --check-baseline (exit 0); baseline vitest 9 files / 195 tests passed; 缺陷复现脚本精准捕获全部基线缺陷
证据索引        artifacts/v6/baseline-99786679d/s0/inventory.json | artifacts/v6/baseline-99786679d/s0/defect-repro.json
风险与续接      已登记缺口：38 个模型缺 PHYSICS_SPEC.md；apps/singlefile-exporter/export.mjs KNOWN_MODELS 缺 37 个 tb-*/gk-* 模型；搜索缺失 3/3；弹簧碰撞时间缺口 4/4。进入 S1。
```

#### S0 缺陷复现原始观测
1. **搜索缺失**（`catalogModel.filterCatalogRows`, `sourceFilter: 'native'`）
   - `科里奥利`: 默认隐藏 `0` / 展开覆盖 `1` (`comp-chaos-normal-coriolis`)
   - `油膜法`: 默认隐藏 `0` / 展开覆盖 `1` (`tb-x3-oil-film-molecular-force`)
   - `受迫共振`: 默认隐藏 `0` / 展开覆盖 `1` (`mech-shm-resonance`)
2. **弹簧碰撞时间缺口**（`gk-mech-collision-spring-energy`, 480 × `1/240 s`, 应为 `2.000000000000 s`）
   - `elastic-free-epmax`: 异常步 `147`, 末态 `t = 1.99956719478`, 累积漂移 `-0.00043280522 s`
   - `wall-spring-rebound`: 异常步 `202`, 末态 `t = 1.999149040381`, 累积漂移 `-0.000850959619 s`
   - `inelastic-stick-compare`: 异常步 `91`, 末态 `t = 1.998741908868`, 累积漂移 `-0.001258091132 s`
   - `light-hits-heavy-rebound`: 异常步 `122`, 末态 `t = 1.998171635469`, 累积漂移 `-0.001828364531 s`
   - 根因：事件分支 `inelastic-stick` / `leave-wall` / `separate` 直接 `continue` 丢弃了子步剩余时间 `rem = h - hit.timeOffset`，且末尾硬编码返回 `advancedTime: dt`。
3. **宿主差异与重复清单**
   - `DeclarativeSimCanvas.tsx` 存在独立 `rAF` 步进循环（未走 `physicalTimeline.ts`）、单步直接传 `1/60` 而非 `4 × 1/240`、任意参数变化整场重置（破坏运行中剪断）、示波器硬截断前 3 通道、渲染引擎徽标 `V5 矢量 SVG 引擎`、硬编码 `cut` 动作。
   - `V5SingleFileStage.tsx` 硬编码 `hasCutParam` (`isCut`) 且直接走 `handleUpdateParamsBatch` 重置。
   - `apps/singlefile-exporter/export.mjs` 的 `KNOWN_MODELS` 仅含 51 个 ID，缺失 37 个 `tb-*` / `gk-*` 模型。
   - `simulations/catalog.ts`、`DeclarativeSceneRegistry.ts`、`declarativeIds.ts`、`export.mjs` 存在多处静态 ID 映射。
