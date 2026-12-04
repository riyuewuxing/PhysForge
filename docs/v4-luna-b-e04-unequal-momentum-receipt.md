# PhysForge V4 · E04 · 不等距双杆切割与加权动量 · Luna-B STOPPED

只交付 `em-induction-double-rod / unequal-double-rod-momentum`。状态 **STOPPED**：本独立工作包已停止。不是 canonical 严格签收、全模型签收、发布或实机验收。没有 Work、用户本机、main、部署、台账改动。其他 Luna/根线原件和改动未回滚。下述只涉及低能、理想课堂示教，不是现实装置施工。

- 基线 `713e915fc14f38c064599f8a90493be2cc160c35`；隔离分支 `cloud/v4-dot-luna-b-e04-unequal-momentum`。
- 最终局部模型候选 `d2009bcab94cb9852415bf2ee89afc3ebf24274f`：`plugin.ts` blob `07bf2ffe0c2c0febdef50d39d0193a530375c5af` 及 `unequalMomentumPresentation.test.ts` blob `278425efbb492b76e635af4cba6c58217dcd53dc`。从基线只选这两份模型改动，**不要把整个隔离分支合入**。宿主、Stage、SDK、viewport、求解器、公式公共渲染和其它代码不变。
- 恒力 sibling 的 SVG/viewport 由根线拥有。两线 `plugin.ts` 的印刷半径应精确合并各自 guard，不用任一全文件覆盖对方。根线单独持有 3D 取景；本支未应用或冒称验证该合并版本。
- 早期安全的模型数学和旧轨迹复用：[46939619081/art15640225547](https://github.com/riyuewuxing/PhysForge/actions/runs/46939619081/artifacts/15640225547)（真正定向）；[47178107220/art15762850035](https://github.com/riyuewuxing/PhysForge/actions/runs/47178107220/artifacts/15762850035)（旧版普通原图矩阵）；[47441715046/art15898506200](https://github.com/riyuewuxing/PhysForge/actions/runs/47441715046/artifacts/15898506200)（只复核所领 unequal 行，CRC 9/9，SHA `3a2542641f832d4efd4e18d6b5d5534988d23a63eb9c612a570767c419c6a2d3`）。后者 engine/plugin/diagram 原 blob 精确匹配所领基线；旧 Stage 不等价，不能拿旧控件充当前验收。没有重复跑 4.3458 s 或老全矩阵。

## A–G 本包证据与边界

| 项 | 实证结论 |
|---|---|
| A 普通/全屏与关键状态 | 真 root 起始/后期/全屏，当前 R1 1024 普通与 1280 held、UHD projector 图；R2 只改可读层和公式。长度校掉每端 12 CSS px 帽后为 1.2 m、0.6 m（2:1）；分段轨道与真实两杆间距/电流方向同态，承接弯折明确标示意。 |
| B 尺度 | 旧 4 尺寸/主题覆盖不冒称新候选全矩阵；真桌面 1280、紧凑 1024 与 UHD 边界和受影响字级直接检查。正常工作台 `F安 17px / F安₂ 14px`、UHD `27/22px` 保持。最终仅 UHD 懒加载教学公式另验，未做所有主题/DPR。 |
| C 物理 | 原被动纯阻模型：D=L₁v₁−L₂v₂=4.8 exp(−.972t)，I=(1.5/2.5)D，P_w=m₁L₂v₁+m₂L₁v₂=4.8 kg·m²/s。root 260 个真正推进的浏览器状态到 t=4.3458333333、I=.042156782、v₁=1.3723674、v₂=2.6276326，最大残差 ≤3.97e−12。当前本支 t=.1333333333 普通机械总动量 8→7.675858，P_w=4.8 不变。描述只写 t→∞ 的加权速度差趋零，不把有限态或两杆普通共速当事实。 |
| D 动态 | 使用 root 260 样本真实原 trace（`f143fc67377966305574558c4ef3e221f0d9cc718ea06eccc62b7dba85082fa8`），物理秒已分离；当前 R1 8 次真实暂停单步只用于图表同期釆样，R2 同 held 只为标签和 SVG 原图。没有另录 WebM，也不把关键静图充作长视频或外接 GPU/实机时序测试。 |
| E 真实目视及输出 | 实际打开旧 root 起始/后期、R1 受力近视、2D/3D/印刷，R2 相同两处图和真实离线/印刷、R3 UHD。两处原交叉无删除磁场：1280 红 `4` 的净距 −2.828→+8.222px，UHD `F` 的 −4.234→+7.816px，各仍 21 ×，UHD 实际线/杆/场描画数组不变。原 SVG 场半径的单位误用使 21 × 变为 0.040px 对角的点；新下载 SVG 实有 21 个入纸圈×、7.540px 对角，非场的所有 rails/rods/arrows 与字节属性、2:1、两杆上/下电流方向和原示意说明完全相同。 |
| F 真实控件 | 网页 stock 选择、8 trusted Step、同量纲 v₁/v₂ 共轴与异量纲 v₁/I 双轴，实际各有 9 个 2D 图表样本（真实 uPlot path）；保持 t、值与样本数。真二维→三维、手拨转动、返回同态；杆1随动和返回地面视口精确。R1 未修 3D 共享右 panel 遮到边轨/底台（34.876px，手拨后仍 9.210px），由根独立处理，另报 [47443970866/art15899281450](https://github.com/riyuewuxing/PhysForge/actions/runs/47443970866/artifacts/15899281450) 通过；本支没有重做或认证合并。新的 1024 真实力滑条输入确为 0.5 N 且守恒行消失。真 `file:` 离线在 R1 实际单步/双单位选择/重置，在 R2 新公式初态及单步仍 4.800 kg·m²/s 且电动势/电流变为 7.08 V / 2.83 A；offline context、navigator.onLine=false、零网络访问。**分镜本预设不适用**：模型唯一 authored `e04-double-rod-energy` 将 L₁/L₂ 设回相等、非本预设，不用它冒充；从零恒力态没有外力手柄。不在本包另宣称全部图层往返、速度 sweep、全屏退出或所有缩放组合。 |
| G 科学范围 | 只对双杆纯阻、不等宽、水平、无摩擦、无外力显示守恒 + SI 单位并取原 `computeObservables.generalizedMomentum`；等宽或强制/斜面负控不混用。最终的固定尺对只读 live 项在已有的声明式 `when` 中，未更改数值/物理、势能、方向、实际大小或外部环境。SVG 和 file 独立实际导出属新增可用性证据，不是硬件验证。 |

## 保留原件与复现实况

- R1 产品 `713e915fc14f38c064599f8a90493be2cc160c35`，harness `ec644074dee6bc6184cf2d4e5c4f99aaaa7665a4`，run [47442712888](https://github.com/riyuewuxing/PhysForge/actions/runs/47442712888)：[读回 JSON](v4-luna-b-e04-unequal-47442712888-readback.json)，网页/文件分别 13/6 CRC 条目，真实 2 job success 不隐藏漏公式、灰×或 SVG 符号和 3D 判读的真实问题。存 20 个精确原件、日志和原像素裁块 **4,249,008 B**。
- R2 产品 `d86ef3184debccdb01aad9d7998e0a5249f7c22f`，harness `750228f77566f7d69d5dfdd1ba3460ed114e3403`，run [47443616364](https://github.com/riyuewuxing/PhysForge/actions/runs/47443616364)：[读回 JSON](v4-luna-b-e04-unequal-47443616364-readback.json)，网页原图、断网文件、各 manifest 保留。三个包类型验证，三测试文件 8 项绿。**网页真红保留**：第一张 projector PNG 是 Suspense 尚未懒加载的完整公式；紧接 `stopped-4K-projector-label-character-clearance.png` 显示 `LazyLiveFormulaCard` 实际加载后只剩 P_w 数值、主式消失，不能以首张掩盖。此失败不作废独立验证的 可印刷 SVG、真实 file、文字净距与紧凑桌面公式。存 22 份原件、日志和原像素裁块 **2,753,238 B**。
- R3 产品 `d2009bcab94cb9852415bf2ee89afc3ebf24274f`，harness `69527b29e4830a4074a05225d858fee94cc52372`，[47444543940](https://github.com/riyuewuxing/PhysForge/actions/runs/47444543940)：真 job success；原件 art `15899282338`（ZIP SHA `0b9993e1a4e7abe2e832c31ec5489984ce1d152aef623f1019d3ca68e2f77c5d`，6/6 CRC），构建 art `15899755768`（647/647 CRC，重算 dist `6427cea7a20460793acf0068ede64e5e4623b3bdf2e197e268999eb7075ef461`），[UHD 实际首次稳定原图](evidence/v4-e04-unequal-momentum/r3-web/UHD-projector-settled-weighted-momentum.png)、[实测读回](v4-luna-b-e04-unequal-47444543940-readback.json) 与 4/4 专项测试。实际 raw PNG SHA `35430579ce219d2ff23d0a9cb055964ce2b9203476a4660e319b63eb0375427a`。亲查已加载的迷你标题、P_w=m₁L₂v₁+m₂L₁v₂=const 和 4.800 kg·m²/s 同面显示；真实两次读取几何完全一致，公式块在面板内，数值在实际 live region 内，同一 t=0，没有公式拖动字段。R3 保留 7 份、454,825 B。
- standalone 原 HTML 不重复写入 Git；留在 Actions 原 ZIP 并在精确读回里登记实际 SHA/大小，最新确实运行的 HTML 为 R2 2,171,181 B、SHA `f7dcb10551fbc2285250762550faca7596a45724e65b24c5da32061de5eb4cff`。R3 仅网页懒加载选位和与本来 formula 字符串完全一致的常量复用，因此不冒充新的 R3 HTML/CJK product font 打包，稳住 R2 精确原件。
- 独立合并后的影响域及 strict promotion 由根线依据当前依赖判断。未在本支执行实际 iPad、外接 GPU/投影、无系统 CJK 测试、全仓 L3 或发布。
