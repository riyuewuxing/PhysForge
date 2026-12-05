# V4 M08 原厂弹簧首次再接触 · Luna A 独立回执

**SAVE+STOPPED。仅 spring-recontact / 理想课堂斜面双块、k=30。模型局部修复已验；隔离产物的生成 Story4 遮挡与 live 跨样本仍保留真红，交根线共享合成，不更改严格计数。** 已签水平、k=40 的 30° 斜面是不同预设，不用其数值替代本例。无现实装置、工程建议或物体撞后结果。

## 1. 实际源码、隔离和校验

- 主施工线实际起点 **d72d7d4369921b1ed0c73b94ba66b052bcc10eda**，树 abad4be56e203aa1abff52b847432dc0a57f865a；独立分支 **cloud/v4-dot-luna-a-m08-spring-recontact**。R1 **9750d16b736fe44da3cbad969bf5cbef5628ea99** 只增原生探针和专用 workflow。R2 **455bc7f4cd55179adc1d1ea7fb6a16355b68394a** 唯一生产 delta 为 plugin.ts，blob **a83ec0a0c8d51362017c62efbeedb031e0a38289 → 7ea5c5ef5e9406a3b7977418a918a0cff15c0324**；专用测试 blob **d5feb08221fc7dd75e0b95e032235ac06cca1633**。不改解算器、引擎数据、运动、Canvas、控件行为或共享宿主，不回写主线/台账或发布。已签两套单测仅把新增 exact k30 正例从“必等于原型”负控中分出，原有断言与其他负控保留。
- [R1 真实 workbench/Story/打印/离线 47458253371](https://github.com/riyuewuxing/PhysForge/actions/runs/47458253371)，job 145477078448，[原件 15905796606](https://github.com/riyuewuxing/PhysForge/actions/runs/47458253371/artifacts/15905796606)，undefined bytes/18 CRC，ZIP SHA-256 **4a4cac8a341ade913dea5fd1c20e20f650df711580b7df644fcf80d929d91f2c**；646 文件实际 dist **efe92d4a6317c96169be5a9187039bfcba5403460d520abde84ef023ac71058f**，index **363a4231211c0b7b472902ae564cf331bf85d115e7c9dede8c33989cbff006cd**，[封存 dist 15905866537](https://github.com/riyuewuxing/PhysForge/actions/runs/47458253371/artifacts/15905866537)。工作流绿意味着原始见证与物理断言实际跑通，不覆盖人工确认的视觉/同步红。
- [R2 仅局部改动复验 47458729335](https://github.com/riyuewuxing/PhysForge/actions/runs/47458729335)，job 145478656535，[实际原件 15906681395](https://github.com/riyuewuxing/PhysForge/actions/runs/47458729335/artifacts/15906681395)，4513010 bytes/11 CRC，ZIP SHA-256 **d35f0d2e2aa640b9f3a3ed59ae690f0fd23d25c4df47603646f425b277d67b4d**；646 文件实际 dist **befbd5cf68cb9f93e7691182e6ef768d8cffbb8cacb12971d03081441eb4baa3**，index **2fad7eeb557d4a224892639aff0b41fd026cc3ec351e60d0215efdc17c315de1**，[封存 dist 15906606824](https://github.com/riyuewuxing/PhysForge/actions/runs/47458729335/artifacts/15906606824)。6 suites / **31/31**：本体、控件、两既有正例、本预设定向测试与用真 serializer 比较旧/新。对另外五个 stock（包括 horizontal/k40）和一改变压缩量的 custom，在初始、t=.96 及 t=2.05 可达终点，旧新 SVG 字符串逐字节相同，公式对象完全相同；没有以 Canvas 替代真实下载 SVG。
- 同源 R1/R2 的 Stage **b7844a105b1b3892cc96b36bd7543ab8a45b2228**、物理引擎 **fde1fa39b9b0813e693f34c1a458f575975b87ae**、预设 **f2f14ccf9fcbf4974bf932be92dbef5db16cfdfd**、图形共源 **ce32a3fcd70cf1c3603e84e13fe31d4156969889**，file 宿主 **c5adcf7fd59d4e3c41905aa5dc571b56127fae00**。真实 Chromium 158.0.8127.88、经 SHA 核定的 [runner CJK](https://github.com/riyuewuxing/PhysForge/actions/runs/47417328507)，不把已安装字体当成产品内置。仅隔离专用 workflow 的路径变化触发构建，本回执不触发重跑。

## 2. 再接触的独立物理与真实边界

[课堂规格](PHYSICS_SPEC.md)：沿斜面向上为正，m₁=1kg、m₂=2kg、k=30N/m、θ=30°、原厂 x₀=1.20m、沿坡外拉力 F=0；m₁拴理想弹簧，m₂未绑。块宽 .34m、高 .24m，实际沿坡中心间距 .34 + (s₂−s₁)，不能把两坐标或图面白线当成中心距离。只在共动相 y(t)=−.49−.71cos(√10t)、N=−20y(t)，初态 N=24.0N、a₁=a₂=+7.1m/s²、总能 3.96J。真卸载至自然长 tₛ=.7375949353217733s，s₁=s₂=0、v₁=v₂=+1.624807680927192m/s。之后以这组真实连续初值分段：m₁ 围绕 −4.9/30 振动（ω=√30），m₂ 匀加速 −4.9m/s²；g=s₂−s₁。独立在第一个由正到负的零点二分得到 t≈1.610379795787638s，速度仍异号，且 g-dot<0。真实程序停于 **1.6103797957873471s**（差约 2.91e−13s），实际间隙 **1.0640377468e−12m** 是终点二分取非穿透侧的数值余量、不是厘米级空隙；v₁=+1.00302666964、v₂=−2.65183813535m/s、相对速度 −3.65486480499m/s、N=0.000N。保留真实力线、不制造撞后反弹/合并，不声称未知碰撞系数。真实末帧 E=3.96J、W=0，没有误把总质心当速度守恒。

## 3. 原 A–G

| 门 | 真实见证和适用限制 |
| --- | --- |
| A · 现场预设/边界 | R1 原厂产品 workbench 真指针命中 Canvas 压缩握柄（461.37,336.19→493.38,317.70），x₀=1.2→.9m，仍 t=0、N=18.0N、a₁=a₂=4.1m/s²，原预设回选完全恢复。可信 Step 令共动最后 t=44/60 的 N=.13937137N → 第一个实际自由台步 t=45/60 的 N=0、g=1.53598721e−5m。终点不是 t=1.6167 伪延时；之后原生 Enter 单步确实不推进。 |
| B · 尺寸、投影与真实构图 | 优先复用 Sol 四分辨率×工作台/全屏×两主题 16 张本预设原图；物理和预设 blob 与本包完全相同，Canvas、控制手柄和默认视场入口逐段相同。图形函数只在既有共享 planned-bound 接口发生历史变化，几何主体段准确未动。不重拍 16 张。R1 真 1280 回碰与 3840×2160 终帧，R2 本次受影响 1280、4K 数学四行原图，紧凑 Story 图与工作台不是互相替代。见实际 4K，两物块轮廓和身份完整，m₁/m₂ 为 39px Canvas 字，速度反向同轴是实际物理，箭头合线时仍保留可辨方向与独立标记。实体 4K/iPad/投影未实测。 |
| C · 物理、渲染和图表的实际边界 | 88 个 Sol 原物理样本、R1 一步跨释放、实末帧均独立重算。R1 两条真实曲线跨单位：默认 Fₙ (N)/a₁ (m/s²) 双轴，分别切换 A/B 到 v₁/v₂（m/s 共轴），无造假数据；保持确切末时与 98 记录点，返回默认两通道后完全恢复。终态 Canvas/读数/图末 t 均 1.6103797957873471；实际 signed 速度均和定则一致。连续过程中不同钟，分列第4节。 |
| D · 连续原件 | [Sol 同一预设 47347270427/art15849415363](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15849415363)：112 CRC、16,045,476 bytes、SHA **a683ddf8fef29578e3b15497be8c4fe79f359ba5c9379c7549233c369bdb2e02**，源 ac561dc73e919799202f09ce24c25214ee0a8433；chat-m08-native/m08/spring-recontact/raw/ 89 张 **不同字节** 的原生 CDP JPEG（真1280×720），88 真物理时点，墙钟跨度 1.816961s / 最大原图间距 .167027s，不能宣称60fps。源报告 b6fe8def008ec0fb6d0d9545d3ff73208a140725b40e1ae13c78191d95a72d73；附属 WebM 从这些实帧编码 SHA 47116926308cb4698e6124e992c30e0c7cdd48800639f2771d48acf97cb76358。实际目视 t0→卸载→最大可见间隙附近→停前复接原帧；旧 trace t=1.35 最大观测 g=.461797681m，t≈1.60 还 g=.03720695m，t*=1.6103797958 精确停。绝非一个人工动画或假周期。R1 只附加新 workbench 观测，不重录旧连续。 |
| E · 实看视觉与已修项 | 真旧 4K projector 初始 original SHA 0b28d1e3e3c11cf0545c2a8e90f1c2278dfbeeac6982adf932c679d56b645f3b；本包独立回看真1280、4K标签、缩小联系图与关键原分辨率局部。旧印刷真实两质量/力线、F₂₁/线圈、F弹/F₁₂语义压线，冻结图接触文字和真实箭头拥挤；R2 真分行与两真 SVG 实物已目视改净。**生成 4/6 沿途仍存在实遮挡**（另见下），不因初态与终态可见而签。 |
| F · 适用控件与断网 | R1 实际握柄、初始恢复、单步/已停 Step、通道改复、工作台/4K、生成4/6及退出持精确状态；旧原生 [47347270427/art15847794265](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847794265) 47 CRC、SHA b9a206d125a5d1d0aeee05ee7390b7adf4ec0e2301db212e37223ac4546e3d3d，本行报告 3183e36b94f3b2bad51388faa00e8715d81a42bb8a645e700a8edb1e613e0ad3 可复用真实暂停步进、倍率、测量/参考系恢复。R1 真实 file: 安全断网，从 GUI 下载原场景生成，单步 1/60 →真实自动冻结，末帧 DOM/Canvas 实 t、N、±v 读数相合，末步不前进，可复位，无 HTTP 或浏览器错误。R2 只补受本体公式变化影响的 file 初始数学列，不重做 Step/停锁/复位或 Story。2D 模型无 3D；未给所有组合、无系统 CJK 或外设通关。 |
| G · 改变范围、真实数据和回归 | 原厂 predicate 按全部真实参数精确匹配 k30。公式只把现有数值和量纲拆可读 4 行，不重定义 d、夹角、力或微小数。印刷共动 5 字槽、冻结旁列；弹簧、真实斜面角、两个真实速度、箭头和界标全部未改。自由相 SVG、关闭受力标签及近原厂 custom 仍旧；五个其他 stock 逐字节负控与 31/31 实跑，未改引擎、Stage 或室外/现实任何系统。 |

## 4. 原红、模型修复与共享待办

1. **Story4 / 真实遮挡 (共享 HOLD)：** 1024×576 dark、生成原厂第 4/6 镜，R1 12-native-1024-Story4-real-gap.png。Canvas 1024×433，三态实际同镜头，scale 1.9079663402 / offsets +155.2948275862,+56.5，当前不命中其他 stock guard。t=1.3125s，明确分开 g=.453171855538m。m₂ 实际投影 x643.845–726.020、y169.901–244.819；公式覆盖 x680–1000、y24–350.719，所以包围矩形交 3447.691px²，更严格按真实块多边形得到遮 **1874.991 / 3207.967 CSS px² = 58.45%**，原像素粉色块和字真被挡。初态、末态同镜头不撞不能掩盖自由相红；根线负责只重验受影响镜头。
2. **活时钟 (共享 HOLD)：** 当前 1280 工作台，从约 .75 到停前，单次浏览器 RAF 同读实 Canvas 状态、DOM 的采样钟及 KaTeX、uPlot 真画布末样钟。51 个确实独立改变的有效帧，43/51 DOM 和 48/51 plot 不是同一时点；DOM 最大相差 87.5ms（Canvas t=.916667/a₁=−10.1211，公式自己 t=.829167/a₁=−8.575），plot 最大 62.5ms（Canvas t=.8125/图末 t=.75）。最大实际显示 a₁ 差 4.43588m/s²（Canvas t=1.2125 a₁=−.377119，公式 t=1.129167 显示 −4.813）。公式按自己的钟重算 max .000453m/s²（正确舍入）；不是解算误差。RAF median 16.65ms / p95 19.70ms / max20.20ms，软件云 Chromium，非外设承诺。暂停与末态持精确状态，这不排除真正运行时的不同步。未复验根线未来的共享修复。
3. **R2 模型已修 / 真数学：** 同一 1280 工作台被裁切的代入，旧 216 CSSpx 容器的实际 scroll 290（卸载两侧）/ 280（终帧），真 4K 811/829。R2 真工作台三相关键行 216/216、4K 811/811、同 scene 真 file 273/273；目视 −4.900 m/s²、+8.546 m/s² 及 d=1.06×10⁻¹² m 的指数、单位均完整，真实刚脱开 d=1.54×10⁻⁵ m 仍保留。实际 4K 修复后原件 36-after-UHD-stock-terminal-formula.png 位于原 ZIP，非仅测容器。
4. **R2 模型已修 / 真印刷：** 初始 960×540 真 SVG，五个改槽 m₁、m₂、F弹、F₂₁、F₁₂ 到旧真实几何的测量净空分别 11.911、3.651、14.448、12.645、20.854px；最近文字间 2.975px，原生 1:1 观察不压线，两个边向均保留正确 −30°。终态 1160×540 实际导出：所有原世界坐标、速度与力箭依旧，8 行读取旁列距离旧及实投影物理线至少 115.361px、行距 ≥38.279px。唯一省去的是重叠字本身，在独立旁列按真实块身份、tₛ=0.738s、t=1.610s、沿坡速度 +1.003/−2.652m/s 与力归属讲清。未审实体打印、PDF/TeX 或整个自由相每个输出时点。
5. **真离线原件：** 同一 GUI 下载场景 342B / SHA ab7518d62aeacb5de2b66384240a365c21129d5891cbb83df60fc933586843f0。R1 实际 HTML 2,156,941B / **5f5f3dbf70f2969202046c860d8155ed5683f70724a75fda171e5ed214c9b1f0**（包含上述真运行）。R2 同输入的数学版 HTML 2,157,121B / **2becca8718b2ce8e9c9bb7fb70e9fd1fd2d22c5d882ab9026a2ce2d9067a002d**。两份完整 HTML 留各自官方 ZIP；候选 R2 只静态文件 t=0 验改动数学。全站 L3/硬件/无系统 CJK 及正在进行的根线合成没有在此签字。

## 5. 逐字节入仓的实际抽样原件

| 原件 | Bytes | SHA-256 |
| --- | ---: | --- |
| [r1-actual-story4-formula-m2-occlusion.png](evidence/spring-recontact/r1-actual-story4-formula-m2-occlusion.png) | 265526 | 8680aa5168b68cd5932815e09492452b30891ffa44889126d26ae19062ac9639 |
| [r1-actual-workbench-truncated-terminal.png](evidence/spring-recontact/r1-actual-workbench-truncated-terminal.png) | 440185 | 1af3d634041a16da14901c56c078e04214d8d80ddc8fc3a957967aa586ed9f6c |
| [r1-actual-contact-worksheet.svg](evidence/spring-recontact/r1-actual-contact-worksheet.svg) | 8226 | 2b0a158689eed6f671820baf7ac5c827acc2f8250edc8c8af98099506ccb02f3 |
| [r1-actual-contact-worksheet-native.png](evidence/spring-recontact/r1-actual-contact-worksheet-native.png) | 28757 | 9de1338a0f69c2f9d9aa18003ed2e5523320c62d568d4f69f758fc5b06c2f5c0 |
| [r1-actual-terminal-worksheet.svg](evidence/spring-recontact/r1-actual-terminal-worksheet.svg) | 8900 | b5cebda5f4198b2fe6aac67e4a8d69fc27acbfc78b8e36ca890e014f0427b628 |
| [r1-actual-terminal-worksheet-native.png](evidence/spring-recontact/r1-actual-terminal-worksheet-native.png) | 35138 | 08fe5d4e697b929ba82b0c9efc91028f02adba52d76e40c90a552d97bcbea737 |
| [r1-user-download-scene.json](evidence/spring-recontact/r1-user-download-scene.json) | 342 | ab7518d62aeacb5de2b66384240a365c21129d5891cbb83df60fc933586843f0 |
| [r1-actual-offline-terminal.png](evidence/spring-recontact/r1-actual-offline-terminal.png) | 162758 | 15109012665bd0f4fa90e1683c873a9af1c9aacdbbe87be5fb3ce20ea8c559c4 |
| [r1-curves-controls-story-print-file-report.json](evidence/spring-recontact/r1-curves-controls-story-print-file-report.json) | 280777 | ee33cd337f69a81107f2e7d78a8c1aa1c09c7a8324bb10854d23e45152d8c5c2 |
| [r2-actual-contact-worksheet.svg](evidence/spring-recontact/r2-actual-contact-worksheet.svg) | 8171 | d94d72e95e869c9694f0852bee940967db9e2dffa74172f5aa6e86818acceefe |
| [r2-actual-contact-worksheet-native.png](evidence/spring-recontact/r2-actual-contact-worksheet-native.png) | 28986 | 25ef2d6ce9c5ccc1755b1a46d4446421ebf66159befae62a45a001e1d39b14b5 |
| [r2-actual-terminal-worksheet.svg](evidence/spring-recontact/r2-actual-terminal-worksheet.svg) | 8381 | 2638704ee96c228f6ba0a652e018059629dcbb2653aef9958c7e2dbc8c1fbc44 |
| [r2-actual-terminal-worksheet-native.png](evidence/spring-recontact/r2-actual-terminal-worksheet-native.png) | 63035 | f830e5b53f56442c361c07af4670e1dd504b37cd836b0fcb842b3a25c451ac20 |
| [r2-actual-terminal-1280-folded-formula.png](evidence/spring-recontact/r2-actual-terminal-1280-folded-formula.png) | 440882 | 4b8a9344090792af5c62a462783065dd54f5043b616d2f5917c8502eaf64fb22 |
| [r2-actual-file-origin-initial-folded-formula.png](evidence/spring-recontact/r2-actual-file-origin-initial-folded-formula.png) | 144031 | 71cc217a78fbe703e09fbca7a22db2d501d1b644da28a9f6597f4a38ba379514 |
| [r2-native-formula-and-print-report.json](evidence/spring-recontact/r2-native-formula-and-print-report.json) | 117000 | 930bdad63406d4bcb20a287a1a93d7b83539944fe2085dff70dbd43e42d81cac |

**STOPPED：** R1/R2 本包结束，交根线处理共享实红、模型合成及台账决定；无 main 合并、发布、用户电脑或下一包。
