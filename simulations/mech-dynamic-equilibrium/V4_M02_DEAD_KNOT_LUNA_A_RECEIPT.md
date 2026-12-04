# PhysForge V4 M02 死结课堂预设 · Luna A 隔离回执

**SAVE + STOPPED；不签严格、不合入产品候选。** 本包只针对 `mech-dynamic-equilibrium/dead-knot-triangle`。真实原件证实两条拉绳与同结点的竖向等效外载 mg，无独立第三根实体绳或下端载荷几何。权威 PHYSICS_SPEC、stock 题面及引擎没有授权虚构悬挂结构。准静态角扫描的 t 是演示时间，不是运动或施工预测。

## 精确源与证据

- canonical 预映像 `63e45f28efacd4018dd2c90c02071c0c4aa2262d`；阶段 R1 `50cb5fcca1548b9f29548ed3b304948ed0dd7cc6`，R3 `f355cdde42c8195d51e9e33f6803656feb168003`。共用 Stage 精确 `8ece60584a90a901561f1cb1bba7d5d591fdfdd1` 未改。R3 的 model-local worksheet-only plugin `4ef4ed66daef218da1f56c7f956a199b6641df04` over `8f0f521c31ea0b4f32f8b4f54f863683567021b5`。没有编辑引擎、Canvas、公式、默认预设、共享 Stage、exporter 或唯一台账；无部署、用户设备、真实荷载施工或 TeX 编译。
- [Sol 原件 47347270427/15847759603](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847759603)，ZIP `08c69e115bd118b5b7f54c6c9dba98b7f4d6889b531dafb3521ea8d09c7654f6`，140 条 CRC 正确。旧源 `ac561dc73e919799202f09ce24c25214ee0a8433`；engine、presets、analysis、死结普通几何/公式及 telemetry tag 同源；其余 Case 的非死结专用分支不影响。四尺寸/两主题/两模式共16张；实际 4K projector original `94976fb60e5519f3444d6eedd768aeb22fc591ae76a2ac0f833dc0f7dbaf247e` 亲阅；真 WebM SHA `a0149b8417f7a922ee5e3661e56b4a3b1bc4b03c4781499a2314c3741a4b7daa` 已实解码297帧、1920×1080、最大相邻40ms，沿用运动形态而非旧非原子同步。同行 [原生控件/量测/4K手柄 15847193879](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847193879)，与 [原生边界 15699516118](https://github.com/riyuewuxing/PhysForge/actions/runs/47064386987/artifacts/15699516118) 的 α75、β−16/−15/−14/+75 略图和力值未重跑。
- [R1 47446721477/15901565066](https://github.com/riyuewuxing/PhysForge/actions/runs/47446721477/artifacts/15901565066)：10,199,501 B，23 条 CRC 正确，ZIP `2355f174af769880865f205a96619917f27dff4cce11a1be0c72a6dd9ebf9cf1`；产品646文件摘要 `9ab359e75a34e52a1c855c9b7080d05fe719c37e1e28a247d16195dd96285ac5`。实际控件/Story1/断网/导出原始红。
- [R2 47447436685](https://github.com/riyuewuxing/PhysForge/actions/runs/47447436685) 保留真失败：旧 active-pulley 的“其他任何预设不应有 mathLabel”负控未排除本轮新授权 dead-knot，28过1失败，未构建、未浏览器、无原件。R3 只收窄这一旧否定预期，正控/其余老负控保留。
- [R3 47447560493/15900891299](https://github.com/riyuewuxing/PhysForge/actions/runs/47447560493/artifacts/15900891299)：514,963 B，7 条 CRC 正确，ZIP `32dc1d8284099c35bd77c575089f7098404f6072ede63fe27b131f3c8b288bd8`；646文件摘要 `25192236d014e8f18e20b15422b8ca7986e342be0e939dfdce571eb9653f20fe`，index `7aa866fdc772780cd0b7bd2a962d2ee07924a5f103b4a0b772071979b54c24f8`；五文件 29/29 单测（另有2项 preimage fixture 步）。其他5个 stock 加修改 α 的 custom，在 t0/1.35 的 SVG/TikZ 实际字节哈希前后相同；未重跑其它预设浏览器或任何已通过的 Story/文件。

## A–G 实际判定

- **A / C / G 结构和力真值：** 原 Canvas 笔画记录逐坐标证实两根结构线起于同一结点，各自叠同向 T₁/T₂，mg 向下也从同一点起，三角是另一处首尾相接的力域复制。该图不是三根实体绳或现场建议。独立计算 W=19.6N，u₁=(−sinα,cosα)，u₂=(cosβ,sinβ)，T₁=Wcosβ/cos(α−β)，T₂=Wsinα/cos(α−β)。stock α=β=37° 时 u₁·u₂=0，T₁=15.653255997N、T₂,min=11.795574454N。真实 α65 β−30 不可平衡，−25奇异，−24却有真实有限 1025.961149/1017.832852N，闭合残差3.55e−14N；前两态 Canvas 只画竖外载，遥测省略未知张力、不画假闭合三角。旧 solver 和尺度全程不改。
- **B / F 真实界面与控件：** R1 真实鼠标 37°→17°（11 move）→请求−42°而实际−30°（16 move），用真正键盘 α37→65 及 β 跨无解窗。两力、原绳和题式量对应；四层 ropes/triangle/aux-circle/angle-curve 分别改变 backing，复原 SHA 一致且状态/视图不动。真 Step t+1/60、β 37→37.755208947°，真 Reset 恢复精确 stock，旧测量/随动/缩放进一步继承。实际 1024×576 生成第1镜与正常退出保存 `dead-knot-triangle` 名和状态；“力矢量三角形”粗 bbox 碰大标题预留矩形 694px²，我回看原像素在标题下面的空白，不是字或主体遮住。只声明这一真实 stock 帧，不扩张所有尺寸/主题/角度。
- **D 短真自动扫描，与每帧对照仍 HOLD：** 一次相同浏览器 RAF 读实际 Canvas、React/KaTeX 数值和绘制 uPlot 的真实采样端。41个不同状态 t=0→.6625s、37参与稳定窗口比较、7组真实 formula 时间和12组 plot 时间。软件 RAF 中位16.7ms、p95 16.8ms、最大50ms；31/37时真正改变的 β/T 值不对应当刻画布。公式最长落后87.5ms、图表66.67ms；读数峰值差β3.5984°、T₁ .76306N、T₂ .27513N。独立重新算过实际 41 运动样本，物理最大差3.55e−15；所有 React 数值和 KaTeX 对自己已发布的 t 达到 3 位/1位角及2位牛顿舍入，不是 DSL 公式错。暂停 Canvas/读数/uPlot 时间相同，值正确。精确 Stage 的 RAF 每步画，通用 emitTelemetrySummary 默认90ms、uPlot 50ms；active-pulley 窄 guard 才逐帧同步 flush，当前死结候选没有。这是实际播放同期显示 HOLD，根线独占后续共享措施。
- **E 印刷真实双红/候选不合入：** R1实际SVG原来两个 T 的文字分别压在对应实绳上；R3在不动任何原箭、绳、三角、坐标、单位及其它输出字节的前提下解决了文字—绳的净空（0/0→19.673/18.500 native CSS px）。但原生900×860读回确证**新的 T₂ 末尾 N 与三角 T₁ 开头 T 相贴**，原生图 x518–521/y225附近，T₂盒 x460.597–519.169/y216.923–231.923，三角 T₁盒 x516.950–576.722/y220.677–235.677。不能凭 CI/局部净空签表；完整SVG保留真实红。候选 rb 不推进产品；可考虑另一精确工作包只将右字槽水平偏移从 +.15收为+.075（预测右字尾距约6.78px、仍约13px绳净空，需要 native 实验，不是已实测）。页下力角图保留原样：两条同色实线相交，不声称其印刷追迹另已签。
- **F 文件原点实际 PASS：** export studio 用户下载原JSON `ac00fda65b1b20ad3e1114083d6afdb59c79d8585338253bceeb2accac169d56`；真正单文件2,158,161B `4318e5518f199a58aa13089a18ffe56fd7de4d271be8f61f31d7b7de88eae756`，Chrome `file:` 离网零外链请求。原生 Step/Reset 与力角图切换正确；回读 1280×800 原件两绳/竖外载和力三角/可选视图可辨。已验 runner CJK，不冒称无系统字体或物理 iPad/GPU/投影。打印改动不改变单文件这条绘图/控件。

## 永久原件清单

保存在 `v4-dead-knot-triangle-evidence/`。完整证据在上方两个已核ZIP。下列均是 byte-identical 原件，非拼图或重放。

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `r1-real-exported-scene.json` | 427 | `ac00fda65b1b20ad3e1114083d6afdb59c79d8585338253bceeb2accac169d56` |
| `r1-real-compact-story1.png` | 252197 | `2f89b48c13083e19e1d5dbc85205a491c0ed6ce95ffa3c3794e9c554280a921f` |
| `r1-before-stock-worksheet.svg` | 27702 | `1a712406cd7be328e6e69ee322c8f33dc3e9c74abb74cd2b4eb376a019f581af` |
| `r1-before-native-900x540.png` | 23752 | `28bd42ba8b50f59111c5c203d5bd43fc7c68b9380547800dcb41bebbcae40f77` |
| `r3-stock-rope-clear-caption-conflict.svg` | 27662 | `eb7975efeb64049e133970d5a61fce3dec243028792f6db574f304c5dfe3b169` |
| `r3-native-900x860-caption-conflict.png` | 49972 | `9831bc08f5c8507e9e398c36736a512d3edd762d6bf9ec40b31f7e1d829dde43` |
| `r3-actual-short-live-atomic-raf.json` | 55401 | `28ca01f70fce1407c911f94ccc6eee281bc8482ab1eec8ae9c19ec6c6e43998b` |
| `r3-actual-report.json` | 11599 | `53c33c83586e2f36286c983a127d2ea74d0ad13da4c4244685ad8bd65985b7d5` |
