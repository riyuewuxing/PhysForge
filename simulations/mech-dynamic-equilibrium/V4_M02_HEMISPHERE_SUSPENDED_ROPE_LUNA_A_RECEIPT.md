# V4 M02 悬绳半球原厂静力独立包 · Luna A

**SAVE+STOPPED · 局部公式与 SVG 已验、共享生成第 4 镜仍 HOLD 于本独立构建。** 本回执不变更严格台账。范围只有课堂点质量在理想光滑半球上、系于固定 S 的 **mech-dynamic-equilibrium / hemisphere-suspended-rope**；没有现实吊装、承重或选型结论。不将准静态参数扫角称为动力学积分、物体自由运动或物理周期。

## 1. 精确源码、构建及原档

- 施工主线前像 **271b710b4655acd21cfe0151ff9247923cd28cad**，树 d8f765009b4261619d25acb5a41a64d5b717db4a；隔离分支 **cloud/v4-dot-luna-a-m02-hemisphere-suspended-rope**。唯一生产 delta [9a4632bd4c6fdeabed3a67951eb8d71f47202c72](https://github.com/riyuewuxing/PhysForge/commit/9a4632bd4c6fdeabed3a67951eb8d71f47202c72)；plugin.ts 前像 **3f9eb469bc6705dcf831f17f462fcbf4188e6ea3** → **77eeb0ed99c3d8c9aa7632c6c544cf041d2f0c32**。合作者保留其他已签 hunk：模型生产 delta 仅半球公式和 exact stock 印刷；新增门禁 hemisphereClassroomRange.test.ts blob **8d93f5ab6b075b12d4d6c3e25df20f95ed3dcdc6**。
- R1 轮仅探针：[run 47456469831](https://github.com/riyuewuxing/PhysForge/actions/runs/47456469831)，job 145471071348，[artifact 15904748115](https://github.com/riyuewuxing/PhysForge/actions/runs/47456469831/artifacts/15904748115)，源 5df3c70a9ce3222068f4113aadadb0a52ca101f5 / 树 624f226ea730015190f67719d39a2a2cd618b4bb。已从实际 ZIP 校验 16 个 CRC，4,028,774 bytes，SHA-256 **e1f84f143315b04ce93deb27a4054194abb39d854a5450cd48b73875622082bb**；dist 646 文件 SHA **7f7302cd6ef8f94f73bb556b1f7b98c7a9b9ce1bd03ba66d0e9c9a47061ab2f6**，index **e227f0e62c26cf3c065ecbb1ef1b85886b83ace8bc3ef62cc2f84259d671f623**。原始作用点/箭头/控件、纸面红档和第 4 镜红档均保留，不以任务成功覆盖实图红。
- R2 首轮 [run 47456952385](https://github.com/riyuewuxing/PhysForge/actions/runs/47456952385) / job 145472698615：模型 5/5 通过，临时调用生产 SVG 的测试未解析工作区别名（ERR_MODULE_NOT_FOUND），发生在 Vite build 和浏览器之前；没有原件，记专用测试接线失败。仅把该临时导入改为相对路径，未改生产或减弱断言。
- R2b 实际候选 **defe3011bbecb434fdb44e36c0ee1e7e8e7eb312** / 树 **2f4138fc6ff940d960f594aa4519eaf1abfa0984**：[run 47457140226](https://github.com/riyuewuxing/PhysForge/actions/runs/47457140226) / job 145473347413，[artifact 15905158068](https://github.com/riyuewuxing/PhysForge/actions/runs/47457140226/artifacts/15905158068)。实际 ZIP 1,770,605 bytes / 8 CRC / SHA-256 **10993374af0f1020e345b2a8af81377a541a8d55d38dc23836a1402b5e4667d4**。dist 646 文件 **9c0b19c2bbf4b6aa0f1b1f800a3dec31c1dd4ca4d8579cf5444d608fdf360105**，index **8fdef8204db1380c4f95261162fc9a87f1a403055383ca3660dac0f644ee2cd9**。Fonted Linux Chromium 158.0.8127.88；校验并沿用 [runner CJK](https://github.com/riyuewuxing/PhysForge/actions/runs/47417328507)，不宣称产品内置 CJK。
- R1/R2b 引擎、题面预设、独立分析及宿主 blob 未动：engine.ts 1920d32059de8bbe4dbce4937f3d4d0d81aed3a2；presets.ts 05a9a0d399732fc47b7b915aee114b8ca2be4c40；analysis.ts 40d22f291ad09a6cee421737689c2feeb83452；SimulationStage.tsx fbcf833cff68b07d749b8af47aef913e7020bf26；SingleFileApp.tsx c5adcf7fd59d4e3c41905aa5dc571b56127fae00。隔离 job 仅在其专用 workflow 文件变化时触发；本回执与原件提交不触发重跑。没有修改共享、主线、台账、已签案例或发布目标。

## 2. 独立平衡与真界限

在 [半球课堂规格](PHYSICS_SPEC.md) 下，以 O=(0,0) 为中心、P=(-R sinθ,R cosθ) 为物块、S=(0,H) 为固定锚点，H=R+h，R,h>0。记 L=|PS|。从 OP+PS=OS 独立得到 N=mgR/H，T=mgL/H，合力与实际竖直向下的重力 (0,-mg) 闭合；N 沿 OP 且与球面真实切线正交，T 与 P→S 同向。图未用一段额外切线作示意。绳段从 P 向外的首部点乘为 P·PS=R(H cosθ-R)，不穿球条件为 (1+h/R)cosθ≥1。实际滑杆 R∈[0.5,1.5] m、h∈[0.2,1.2] m，故 h/R∈[2/15,12/5]。输入出的有效域下界为 1°，上界取 acos(1/(1+h/R)) 的向下整数度：首尾几何 28°/72°，原厂 51°；展示的扫角不是只能取整数。没有测 h=0，也不宣称 51° 是精确相切点。

原厂 m=2 kg、R=1.0 m、h=0.60 m、θ=35°：L=.9688722611 m、N=12.25 N、T=11.8686851981 N；三箭与矢量三角形六条实测 Canvas 轴各自沿独立真方向，圆弧实际 65 个顶点。T 对正角严格上升（导数 mgR sinθ/L），在可操作 [1°,51°] 的最小为 T(1°)=7.3549736088 N。7.3500 N 只是 θ→0⁺ 的有限连续极限 mgh/H：精确 0° 两支持力同线，唯一约束 N+T=mg，N、T 分配不唯一，且 0° 不可操作。保留原真值读数、受力方程、原量纲及连续极限 telemetry，不将 7.35 N 错当能摆出的最小值。

## 3. 原 A–G 按适用性闭合

| 门 | 实见 / 复用 / 当下余项 |
| --- | --- |
| A · 真桌面键盘/指针及静态边界 | R1 原厂 workbench→无遮挡 free projector，实际指针抓在 P 而非固定 S。目标 0°→真 1°、目标 72°→真 51°；T=7.3549736088/15.2322962228 N，N=12.25 N，51° 的 P·PS=.00691262568 m²。R 滑杆 End 到 1.5、h 滑杆 Home 到 .2，合法 cap 51→44→28，末态实际 θ=28°，N=17.294117647 N、T≈9.201650012 N、P·PS≈.00151636179 m²。保留内部请求及约束，没显示非法角。另有旧 1/20/28° 的独立原生/力学校准，不把这些采样当录像。 |
| B · 工作台、全屏、尺寸及 CJK | 复用实际四尺寸×两主题 workbench/direct 档，仅因 Canvas 和宿主不变而继承；旧原厂 4K 照片和修复前 R1 4K 整张字节相同。R2b 重看改动影响的真 1024×576 和 3840×2160 端点；1024 公式宽 286=scrollWidth，x697–983、y173.594–284.031；4K x2988.203–3799、y306–555.172，width=scrollWidth≈811，实际公式四行、中文和单位清晰，两主体/标签无新增重叠。其余尺度原有运动学/布局继承，不冒称新公式的全组合新验。 |
| C · 真实画面状态对独立物理 | R1 真 Canvas P→S、O→P、O→S，半球真弧、作用点、三力和矢量三角形，匹配上节解析；触边刻度向下取整，因而末端仍有小非负投影，不伪称绝对相切。N(θ) 真水平且图线使用 50 段；T(θ) 用相同真几何。没有接触后动力过程。R2b 原厂六箭及关键坐标不变，同时真 file 把 h .60→.50 后新读 (1+h/R) 条件、可操作 cap 48，Tmin=6.5393 N、极限=6.5333 N 对独立真值。 |
| D · 连续与静态适用 | 真 held 150ms 后 t=0 与状态/力图未变；物理 DOF 自由运动/终态/周期不适用。展示步进适用：实际 file 单 Step=1/60 **展示秒**、θ=35.3488315°，Reset 复位；既有两步、速度及图表样本回读保留。没有本包的新全段 RAF 或真正物理周期原件；示意 autoSweep 若作为整段质量项需要独立真实回放，不以离散点代替。 |
| E · 已目视 / 红档 | 实看 R1 1280/4K、实际 1024 free、真实 SVG 与 Story 的可疑原像素，也查看 R2b 1024/4K 公式、900×860 实导 SVG 和真 file 限值。旧未限定 F₂,min 声称与黑白印刷的 T/R、曲线辨识现已本地解决。**共享第 4 镜仍为真红**：见下。打印图真实 1:1 原图上 T/R 的字迹离开 OS，N 实/T 虚及黑白示例清楚；不作实体打印、字体缺失或综合全站结论。 |
| F · 真控件/打印/离线 | R1 两结构/力三角开关，各适用的六箭变化到三，恢复 Canvas 原字节 SHA 60a03dd3018607ff592c677090e78d585cda07529266c0267b2f21ec401fa7ec；模型真 preset/点位/滑杆/reset。复用同依赖的显示步进、示波样本 1→2→3、0.5×/1× 演示实测比 .49285526315790096，以及实际标尺 2 m/量角器 45°、参考支持原点。R1 真 file 用键盘 Home/End/h，cap 改到 33、重选原厂、单步及复位；R2b 仅重放受影响的 file 数学块与 h 变化。无 HTTP/浏览器报错，均在已验 runner CJK 下。真实生成 Story4 存在，不能作 N/A 或由 free projector 代替；该镜 title 待共享复验。没有声称对所有可选交互/主题/DPR 重新验收；本模型没有 3D、真实接触脱离过程。 |
| G · 局部改变、负控及隔离 | 生产格局只修格式化公式和 exact 原厂 SVG。五个模型局部测试（端点 h/R、极限、真实相切范围、保持力学项、曲线样本和图例）及单独的 baseline/candidate 真 SVG 序列器负控均绿；五个其他 stock 的整份 SVG 和公式逐字节相同。箭头、箭头端点、物理求解、UI 控件、Canvas 取景/描画、引擎和历史样本没有修改。 |

复用见 [旧半球方向/端点实证 47064386987/art15699516118](https://github.com/riyuewuxing/PhysForge/actions/runs/47064386987/artifacts/15699516118)，源 e9fdce528c1aebd1e801fb43bc7727d615cbed01，ZIP SHA 14ff719438b2854777d2e0d80356e66145b37ac71195f1812b61d45d55549ebd，23 CRC；[真多宽图 47347270427/art15847759603](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847759603) SHA 08c69e115bd118b5b7f54c6c9dba98b7f4d6889b531dafb3521ea8d09c7654f6（140 CRC），[同源真控件 art15847193879](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847193879) SHA e9fc1d2e55ae1a0d552010214bbf93251f5f81f1c6355c097b1e26abaa3e1fa3（47 CRC），源 ac561dc73e919799202f09ce24c25214ee0a8433。旧4K 复验共同截图 SHA ead07b3210c0bc6677c81b15bcac03c649627c545608282ae5b98a4b6ab0d7b0；不会把未变画布当改后每块 DOM 的证据。

## 4. 真印刷前后，file 与仍红的 Story4

- 真旧 SVG 中 OS 的竖虚线 x=378.533px 实际穿两处打印文字 ink：T 的字框 x366.038–420.326/y79.591–94.591，R 的字框 x359.359–399.131/y179.204–193.204；曲线在约 36.8699° 的真实交会附近均为黑实线，虽数据正确但不能可靠区分。新版 900×860 浏览器真实 SVG 重新打开后，T 字框 x292.689–346.729/y67.725–82.725，R x403.049–442.821/y179.204–193.204，到 OS 的最近值分别 **31.80445px、24.51632px**。直接目视两字没有压真实线/箭，实际 N 实线、T 虚线及两段相符图例可区分交点两侧。原厂仍保留完整 65 点几何、6 个同一真实箭头、OS/OP/PS 和两道各 51 真点（保持原 100 个线段的所有端点，使用连续 path 表示线样）；未调力线使图变好看。实际 SVG 导出，不冒称物理印刷机、PDF 或 TeX 现场验收。
- 真基础场景仍是 432 B / SHA **87303ddc8ce97c202e61a74ce74cbf3718b2c7bb6c43410d6e768aeee9587274**。原真实导出封存 HTML 2,159,359 B / SHA **546d134512ede7696069f548463c19d12b3c4adc3b39faf1f1e8b2e3085d5236** 在 R1 ZIP；候选用该一模一样场景，真 file: HTML 原件 **25-new-actual-sphere-sealed-file.html** 在 R2b ZIP，2,160,348 B / SHA **47dc2b1191aeacf0d2573c15752f916942c334a36530e4ad2db21e8330e33a80**。真实 1280×800 复测的 公式栏位读数与无 HTTP 记录见 report；未将 CJK runner 当产品字体嵌入。
- **共享 Story4 仍 HOLD 在这份隔离出品**：原图 **07-native-1024-generated-hemisphere4.png**，非普通 free projector，pt 1024×576，对应 Canvas 1024×433、.94/-143.36/0；实际 title [68,605.156]×[24,76]。目视 粉色 T 与 h/S 实字撞标题，T y30.123–42.123、h y28.447–40.447、S y43.281–55.281、L y62.280–74.280；真实绳 P(262.410,137.481)→S(318.440,61.204) 也落入同一上侧标题带。不是主体即满足便可跳过。共享 Stage 由根线独立修复/重验，未把此红案因 R2b 绿而改写；只需复验受影响镜头，不重复这批打印/物理/离线。
- 实体 iPad/GPU/投影/打印、无系统 CJK 与全组合、L3/发布均未测或不在本包。没有更改 canonical 或严格计数。

## 5. 入仓逐字节原件

下列各文件从已验实际 ZIP 无损抽取；未重编码，完整封存 HTML 保留在原 ZIP。

| 原件 | Bytes | SHA-256 |
| --- | ---: | --- |
| [r1-actual-1024-generated-story4-title-red.png](evidence/hemisphere-suspended-rope/r1-actual-1024-generated-story4-title-red.png) | 77262 | 841e73a4f071aeccca49f6c687a32e386fdadcd7083f15aadfaee4ddfa6b7fd9 |
| [r1-actual-1024-unqualified-lower-bound.png](evidence/hemisphere-suspended-rope/r1-actual-1024-unqualified-lower-bound.png) | 71764 | 33446b95f763f91b044a5a1723f49e7e26aac81264a66a49b4312c4eac0eb116 |
| [r1-actual-stock-svg-crossing-ink.svg](evidence/hemisphere-suspended-rope/r1-actual-stock-svg-crossing-ink.svg) | 17757 | b862ba8ed20cc285d6830134bf7905f6ac7a34dd49597a101ece9e0a6cc16b9a |
| [r1-actual-stock-svg-crossing-ink.png](evidence/hemisphere-suspended-rope/r1-actual-stock-svg-crossing-ink.png) | 37878 | 84bb4d57d77dee334ed71d70b5e9aaaf7eb014c8918081f9f2d491c57ee2926b |
| [r1-actual-exported-stock-scene.json](evidence/hemisphere-suspended-rope/r1-actual-exported-stock-scene.json) | 432 | 87303ddc8ce97c202e61a74ce74cbf3718b2c7bb6c43410d6e768aeee9587274 |
| [r1-actual-physical-and-interaction-report.json](evidence/hemisphere-suspended-rope/r1-actual-physical-and-interaction-report.json) | 566929 | d7a0f4a68d3ee2da13569df8dcba608809afd34bf93008e2b2ba77503e4406ba |
| [r2b-actual-1024-revised-domain.png](evidence/hemisphere-suspended-rope/r2b-actual-1024-revised-domain.png) | 81510 | 02817edf138cb76b79dabe200012cbc7ff7ac4336b128df4a1485e2b8c1edf8a |
| [r2b-actual-4k-revised-domain.png](evidence/hemisphere-suspended-rope/r2b-actual-4k-revised-domain.png) | 252977 | fa0e11688d57c34ccd07a25499d3182e4868e68bb55647a2d2f1d968dc463dd3 |
| [r2b-actual-stock-annotated.svg](evidence/hemisphere-suspended-rope/r2b-actual-stock-annotated.svg) | 9971 | c2db099d38365e997f05d230ebea4b5d4264ca165c4df8ee3546f1c155bd4fe7 |
| [r2b-actual-stock-annotated-native.png](evidence/hemisphere-suspended-rope/r2b-actual-stock-annotated-native.png) | 36527 | 4270ed5b470975b567a967e0458e06cd562d635acd4fc23ae0286392b749df61 |
| [r2b-actual-file-origin-ratio.png](evidence/hemisphere-suspended-rope/r2b-actual-file-origin-ratio.png) | 119125 | de12c3900d4312b7ed42d52d4594f1154189ac00c0e96f5d71b53c1c611b3733 |
| [r2b-actual-svg-file-and-range-report.json](evidence/hemisphere-suspended-rope/r2b-actual-svg-file-and-range-report.json) | 219475 | 422c2423b4ae5e1f8474e838cf2c45db12871a541e8074ee432ef2bfcbbd5c70 |

**STOPPED:** 此隔离分工结束，交根线独立读图、Stage4 合成与签收；未启动下一包。
