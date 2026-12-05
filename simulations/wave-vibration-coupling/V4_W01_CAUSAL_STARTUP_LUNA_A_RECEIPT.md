# W01 · 波源起振因果波前传播 · Luna A 独立分支回执

**SAVE+STOPPED。只完成 `wave-vibration-coupling / causal-wavefront-startup` 独占小包。局部起始字穿叠已真图验证修复；不是整行 strict 签收。** 未更改 canonical、台账、Stage/App、共享采样、已签横波斜率或其他模式；没有再开新任务。此前生成 Story2 取景与活动时外部读数时间差是保留的真实共享红点，根线独占；以下结论标定本分支的实际依赖和适用范围。

## 原物理与继承

基线 `8fc895c63c59537380f2cbe0ea21b0a20397cf39`；旧台账本行是 `FOCUSED_WAVE_TRACES_AND_CAUSAL_BRANCHES_PASS / FOCUSED_WAVE_TRACE_FRAMES_NOT_SIGNED`。模型规范及 `content/teaching-packs/wave-vibration-coupling.json` / `q-wave-basic`：理想静止源 (x=0)，右行横波，A=.65 m、f=1 Hz、λ=2 m、P=2.6 m，因此 c=2 m/s、tₐ=1.300 s。独立式为支集 (0≤x≤ct) 内 (y=.65\sin[2π(t-x/2)])，该侧 (v_y=.65·2π\cos[2π(t-x/2)])、(a_y=−(2π)^2y)，前沿未到及源左外域为零；起振前沿处按单侧导数解释，不假称导数连续。灰虚线是独立的 `t+Δt` 预测，不能当实波提前到达；有 4 个 R1 实际帧预测在 P 非零而粉色真实点/采样仍为零。

- [旧 1920×1080 原画](https://github.com/riyuewuxing/PhysForge/actions/runs/46931703389/artifacts/15633733744)：ZIP SHA-256 `ba177837d7a3680f7639ff61c63e0a97bbbb8452e813383cf0f46faa809de6af`（43 条 CRC）；本预设的 4 张真原图，含工作台初/中/后段及全屏，后段 t=3.2375 s。独立看过。仅继承相同波/探针语义，不把旧画面冒称同体量当前矩阵。
- [旧定向物理](https://github.com/riyuewuxing/PhysForge/actions/runs/47084489600/artifacts/15707998390)：ZIP SHA-256 `aee05394f7bb75e652cf8c2d9c1d7fcd278d879c89278232702dca3643778501`（14 条 CRC）；155 个真正已绘状态，79 个到达前 y/vᵧ 精确为零，76 个到达后与独立式相合，旧到达包络 1.295833→1.312500 s。该包只有一张相关 PNG，不是连续视频。本批 engine `537f61863b659607af66596db356bd36d2f29bea`、plugin `96be2d7595e652ed2a87797978d36b07b7f5046c` 保持同源；R3 还显式断言物理场景/坐标、DiagramIR 和已签斜率 helper 段与基线逐字节相同。

## 本包实际三步，不用绿灯代替目视

1. **R1 真实初证和红档。** 源 `2831da36992c97d95776bedc4efe55d063adb307`，Stage `4b8da432bd030c2f43720052de49e7503b7a50c2`、diagram `dcef3e1390a17cdbce5879bbba0117b29646c1fa`；[run 47450305223 / raw 15900928676](https://github.com/riyuewuxing/PhysForge/actions/runs/47450305223/artifacts/15900928676)，job 145450073672，9,698,002 B，48 条 CRC，ZIP SHA-256 `7425fa768fe0291b1f291b6d4f9d340c7daeea80b599d38f5ea8aa676284c9b8`。646 文件 dist 摘要 `de8604fadbd9711210b53dae8eea4aebeea84159febb2aed62314a46fde52cbf`。
   - 真红初始 1024×576 直接讲台 `09-direct-1024-fullscreen-start.png`（SHA-256 `d5c9672adb1e448c2b4d8d5fb1280eb40367a3b7dd17631aa14859a82fb7e618`）和真 `file:` 1280×800 `16-file-origin-actual-before-start.png`（`546bde105f41b8e8aac585c35bc9b7b94f876c15d7dc8f2f6b2e6f1a6f379a93`）。两张都目视到粉色 P 和金色波前相交，标签框重叠 113.146/241.138 px²；不是只凭框预警。
2. **R2 不准入。** 源 `8e0a72c88328d48bb31946856e5c841fc3f4372a`，[run 47452861717 / raw 15903825304](https://github.com/riyuewuxing/PhysForge/actions/runs/47452861717/artifacts/15903825304)，2,330,412 B，6 条 CRC，ZIP `978e82305636bc5dd0f41fe0d57e1078760ead6b84fa2ebd072dafbbdc862d0f`。文字间重叠虽归零，真实直接讲台初帧 `b76a3749c112a749c6c1069d5af4224237ad5df599a20d771b4ec1d0287d261c` 金字被自己 x≈347.5 的虚线穿过（y≈240–253，已看 1:1 原像素），且文件标签离 true x=481 过远。R2 仅留有效对照：1280 普通工作台初帧与 R1 **整个原 PNG 字节相同**（`cbe84bb3d3d862c394527af1d712f15c63e8e78737d2a6c3554671e047452806`）；实际直接 1024 在 t=1.45 s 远离起点（front x=2.9 m）已清楚，原图 `59385d969a5dc6c93a646d9c01b7a490d8d31d0941f8f59e2f82de7e59cec71f`。两例都处在 R3 新增布置条件之外，未为回执重复执行。
3. **R3 局部修复，两个确切表面实际目视通过。** 源 `ee34527276e439f1346db36c434ef878e6bc64c2`，只改生产 `diagram.ts` blob `6920d5aca76f0348a41f4e9b70ef24c7fadd8a71`；共享 Stage 仍 `4b8da432bd030c2f43720052de49e7503b7a50c2`。[run 47453274406 / raw 15904236065](https://github.com/riyuewuxing/PhysForge/actions/runs/47453274406/artifacts/15904236065)，job 145460220144，1,599,831 B，4 条 CRC，ZIP `cb00bf84fadba2db450a6c1aa88e1e5d270db0596b6b32206c4596c93ca31c9a`。646 文件 dist `e8aa6088c14f2ef5c28841f01667bb1296098ec16052123126aa7bab5f623f0f`、index `bed19606664d9a3c71983b23c606582832c340337377a8cbf16f6a6532fba6d2`；Chrome 158.0.8127.88，已验 runner CJK。绘图仅以真实 stock 输入签名作局部避障（物理参数相等时不假作独有 UI 预设 ID），对 width≤1060 或真 `sf-canvas`+`file:` 的 x∈[0,.6]m 早期金字先分配实际前沿上左槽；保留 P 文本自身位置和全部原物理。直接 1024 与断网文件 1280×800 初态世界投影、线端、P 与时钟对比 R1 完全一致。实际字框离所属竖线 9.9999/9.9999px，离线头纵向 9.8791/14.6375px，与 P 35.1430/47.0391px；全目标邻字重叠 0。两张真正原图均用 1:1 局部复看，金字自然贴前沿而无近邻、轴刻度或线墨穿字。对应原图及报告已入本分支。不是 R3 Story2 或完整矩阵的截图。

## 按原总任务书 A–G 分开，不上调台账

| 门 | 实际证据/范围 | 真正余项 |
| --- | --- | --- |
| A · 逐预设真浏览器和事件状态 | **本行已证**：真 1280×720 工作台初始、真实连续越 1.300s、保持停在 1.916667s、Step 后 1.933333s、Reset 复零；R1 真实面板、1024 直接/分镜进出；R3 两个受影响初态实证。 | 这不是对其他预设、全组合或当前生成二镜的推断。 |
| B · 多尺寸响应式及讲台 | **部分已证**：本行 1024 直接 1024×576 与 `file:` 1280×800 初始 R3、1280 工作台 R1/R2、旧 1920 四原图。实际打开原图，1024 直接波形 x79.81–615.19 不进右公式 x680–1000。 | 本包没新造本行 QHD/4K 全组合通过；旧生成二镜有真实遮挡，限根线修复后定向。不是已验 iPad/实体投影或主题全组合。 |
| C · 真正因果事件和独立 oracle | **本模型 Canvas 已证**：49 个单页同 RAF 的源、当前曲线、P、左/右预测、内部 y(t) 端与真实 clock 对独立式；残差 ≤9.44×10⁻¹⁶，真实 front x=2t。在真实 t=1.2791667 P 零；下一可见事件态 t=1.3125 时 front x=2.625、P y=.0509984122 m、vᵧ=4.07148062 m/s。旧更细包络独立复用。 | 外部式与 chart 活动发布不与本模型绘图同帧（D）。不把物理式充当硬边前沿双侧可微或实体试验。 |
| D · 真连续、时钟及动画 | **独立实际启动片段，不是 JSON 冒充视频**：R1 `real-cdp-frame-index.json` 索引 25/25 唯一 Chrome CDP 原帧，均 1280×720，真画面窗口对应 `real-raf-arrival-series.json` 的 49 实际帧、t=0.966667→1.762500；输出最大帧间 .033333s，软件 runner 页 RAF 最大 16.8ms；确切检查前/越/后原帧，P 先静后动，内部 y(t) 在真前沿前平零。该片段见证非稳态启动，不伪称采了完整到达后稳态周期，不外推硬件帧率。 | **实际共享 HOLD**：单一 RAF 同读，外部侧栏/KaTeX 有 24/49 帧在物理实际变化时仍旧值，DOM/式最大 87.5ms、uPlot 66.67ms，9/14 次可见更新；真实首非零 t=1.3125 时 DOM/公式仍是 t=1.2791667 的零值、plot 末端 1.300000 附近仍是前沿左侧；首非零 DOM 对应真实 Canvas t=1.3791667，实测墙钟滞后约 66.70ms。自有样本内公式值正确，暂停稳定后精确对齐，不掩盖活动滞后。根线负责共享真实发布和后续同帧取证。若需要另一个稳态周期的严格连续本体原件，本包未补。 |
| E · 真视觉和印刷 | **R3 两初态原件通过；真实 SVG 已证**：浏览器用户下载 `08-actual-prepost-arrival-worksheet.svg` 28,114 B（选取原件入库）；1000×640 raster SHA-256 `7fee5dd2f7b32e57628ba5c965654f072f7d4400655df34b280b3f530fa4ce15` 已独立目视，实/虚分离、t=1.3 刻线和真实 P 曲线先平后启动。R3 没改 DiagramIR/导出。 | **生成二镜真实 HOLD**：R1 固定 .72、offset 0，1024 下右公式 x680–1000 覆盖实际波形图右侧直到 x761.09。t=1.45 实原图，“波前”字框 x667.785–689.785/y129.299–142.299 右端进右公式，前沿 x678.785、P x656.338；该帧被盖的是标签与右侧平/尚未扰动区域，不夸称已观察到实际扰动主体被切。R3 未重测二镜。真 SVG ≠ 已实体打印或 TeX 编译。 |
| F · 适用应用交互 | **已证实操作**：真播放/暂停/Step+1/60、Reset（plot 116→117→1、时间归零），预测线与 y(t) 层独立真实 off/on，Canvas 复原 SHA `c7767dd11d58264e577a5ff8ce604e778a40973f27a2c3a6f6ddefae10ecf71c`，不改物理。真指针拖 P x2.6→1.4 m（771.273→659.686px y282.278），tₐ 1.3→.7 s；直接/生成二镜进入、退出物理 t=1.45 与参数保持。预设选择准备由测试 select，不冒称 trusted pointer；Play/Pause、分镜、退出是真可信事件。 | App 的实际合同：`SimulationStage` 进入生成分镜调用 `navigate(r.next)` 应用 beat0，按插件顺序，beat0 是横波斜率（causalFront=false），再点 beat1 才 true。真参数经历 true→false→true，即便没手动编辑，也不是无变更；`syncStoryParams` 合同不按相同末状态反推 stock ID。故 R1 退出 `preset-select=""` 但物理确切保持是现合同预期，不列修复。此包没有签 waveform/probeParticle 单独开关、速度/缩放/双自定义通道；靠独立旧同依赖证据另补而非宣传已实测。无本模式 3D/非横波验证。 |
| G · 修复原则 | **兑现**：无动力/规格改变，独立解保留；只消局部文本冲突，不挪物理投影、点、线或图。红 R1 与红 R2 保留；未弱化检验。 | 严格集成与最终发布由根线，不越界。 |

### 真文件路径（A/F 及最终门附项）

R1 实际通过用户界面导出该 stock 的 518B scene（入库），生成封存 HTML 2,168,349B，SHA `149b5daec9802f78c666f0efa5bfb6728c25cb10781d1b01f48b7a879ec04523`。真 Chromium `file:`、offline，无外网请求；真首步+1/60仍零，t=.766667仍零，t=1.495833真实 y=.6127169692 m、vᵧ=1.3632907297 m/s，内曲线与时钟吻合、Reset 精确复位。R3 同一真实 scene 生成新 HTML 2,169,472B、SHA `55cbe6e7c0c1e09d95c7049f462419bf3fe0155f54d8534283b008a87ccd6189`，离线实际确认所改起始字与所有几何；不重复 R1 手势。两者都不是无系统 CJK / 实体硬件签收。

### Git 原件索引

Git 内保留以下实际原件；全部 CDP、R1 两初始红原图、R2 冲线红、HTML、交互/图表数据和同次报告仍见各自固定 raw zip，不用二次合成替代。Git 图不冒称一张代表全序列。

| 本分支原件 | 字节 | SHA-256 | Git blob |
| --- | ---: | --- | --- |
| [r1-actual-stock-scene.json](v4-causal-wavefront-startup-evidence/r1-actual-stock-scene.json) | 518 | `4d090e27c9da31cc767dba0022aae28f5f29c7a9d653f3a83d14c95012f5edf4` | `7650f40637c421056008b14999a54e0a7ff0930d` |
| [r1-actual-same-raf-wavefront-series.json](v4-causal-wavefront-startup-evidence/r1-actual-same-raf-wavefront-series.json) | 89031 | `804383d010e1591d7657572e069b503e27ab20f1f412b06f77680903941f169b` | `ebc0c90b36a7e875b6241de36727b9c7f1beb144` |
| [r1-actual-cdp-index.json](v4-causal-wavefront-startup-evidence/r1-actual-cdp-index.json) | 6803 | `b875bd6ebf4fb0b0a40e8bd918d5f5d6c87c86a1b85c251635de35a141d5dde9` | `8db70fbb2e4c8cc571493cabf83afec66397e966` |
| [r1-actual-cdp-018.jpg](v4-causal-wavefront-startup-evidence/r1-actual-cdp-018.jpg) | 65391 | `b0a76f0f1e3c755bfb86add2f716d5162d14b9fc8f7978fbe646fac6daf232b8` | `176c97fcfbd7dea9d59f9909f9473e5b1edd20cc` |
| [r1-actual-story2-1024-past-front-red.png](v4-causal-wavefront-startup-evidence/r1-actual-story2-1024-past-front-red.png) | 271950 | `7cbb5918b94079364a63f968c9d9a45029dafd9731993d2769022cfb211a0785` | `66cebb52ce93f1d19754e09e92068d5ccb023b89` |
| [r1-actual-stock-worksheet.svg](v4-causal-wavefront-startup-evidence/r1-actual-stock-worksheet.svg) | 28114 | `2257be7fb47ea223fcb30b63d86285d4a51334b447976437966e899f2efba52c` | `8b620bd485d0d6b491a7fab4a605607447449846` |
| [r3-actual-direct-1024-front-tag-left.png](v4-causal-wavefront-startup-evidence/r3-actual-direct-1024-front-tag-left.png) | 284609 | `ee20ee5a413fbced1f0278d5abc362839bbbaf9efbec46fb5878f859aff6cd97` | `f8da320743def6a1b03073fc1f122d1e1195adbe` |
| [r3-actual-offline-front-tag-left.png](v4-causal-wavefront-startup-evidence/r3-actual-offline-front-tag-left.png) | 147422 | `b7e5e6908d6e41ffac7e420b64dde8e520a233e77662401c289937d29544a22a` | `9ebb0171a0d273e9a4b811ae41c8ced2df900692` |
| [r3-actual-native-report.json](v4-causal-wavefront-startup-evidence/r3-actual-native-report.json) | 21147 | `20f48f72020cd20a7bc7673507fad488a5ab6cc876b4bc5b03e10c66f769381a` | `55273289af7f6c0e58bde84575b91f784fce8101` |
