# PF-V4-NIGHT-CL4-20261205 · E01/E02 夜间证据增量

状态：STOPPED（E01/E02 机械证据、实际红和定点剩余交接已持久化；并非终验和全绿）。
只写独立分支 `assist/v4-dot-overnight-cl4-electrostatic`。任务源：`d7a31672cf275be81e3bcaa4b8e917daf24c25c2:docs/ui-reference-replica/DOT_OVERNIGHT_LUNA_QUEUE_20261205.md`。顺序 E01 → E02。公共仓 `riyuewuxing/PhysForge` 实查 public；标准 runner，严禁用户设备、私库和交互授权。N03/S02、共享宿主/SDK/样式、物理/引擎、集成、签收/发布均不在此线。

## 施工身份与复用边界

- 产品候选（未签收）`453365a4279b215a0aac2802737f8b9ba1d49522`，tree `c2bab72df4534813d8b895f149c7de039f3c5151`。相对 Sol 的 `ffe5306a81e191f675165b313a7c6b5c41eb90fd` 仅 CL1 四模型 11 个路径，不触及本线或共享代码。
- CL1 精确共享构建 [47538721018 / 15940551496](https://github.com/riyuewuxing/PhysForge/actions/runs/47538721018/artifacts/15940551496)，名 `cl1-integrated-exact-dist`，ZIP SHA256 `75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24`；651 路径清单 SHA256 `d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee`，index `ba7e63025936c24260b669d82b0cc0bf9bb6dba7e367523c123bf0f1ad59d2a9`，base `/PhysForge/`。承接任务只下载、验证并复用，不重复 Web build。目标单文件切片不是 Web dist，必要时只生成各自适用切片。
- 两型号的 `engine.ts`、`presets.ts`、`packages/physics-core` 的树与历史定向生产 `d3573e91b523fcac879ba897853921c83ea6e1bc` 完全相同；engine 对 sim-sdk 为 type-only 导入。旧独立求解/定向事件可作为物理复用依据，不代替本候选现画、读数与界面同期。完整 L3、正式发布和实物环境一律未覆盖。共同 host Stage、公式组件、单文件 shell 均与历史签收有不同 blob。
- E01 `engine` `d2d4a74c2aae2d62db132d4ce000d5378991703a`、`presets` `1f142e2e78a46e6769d6f19e447fe8cd5901b0d7`、`plugin` `60c72c1270478ab3283c8f99670112c89f15bf67`。E02 `engine` `e63c92964486337598e83ed083efc9873b60b58a`、`presets` `c81b4acb19f6079abab95e881b2b390191ae1575`、`plugin` `4ee5b43c890225f52074627423da9ae3a967f42f`、`layout` `1b8b37a3c2da2ef0b9bed3f503dd96fe65b45e89`。
- [E01 历史方向 47110087901 / 15719404652](https://github.com/riyuewuxing/PhysForge/actions/runs/47110087901/artifacts/15719404652)、[E02 历史方向 47111637501 / 15722795746](https://github.com/riyuewuxing/PhysForge/actions/runs/47111637501/artifacts/15722795746) 已由 GitHub API 独立核对运行成功、未过期、包 SHA 与两份 repo exact-evidence 一致。仅继承原范围、非候选当前视觉签收。
- [同号静电 native profile 47489419726 / 15920380045](https://github.com/riyuewuxing/PhysForge/actions/runs/47489419726/artifacts/15920380045)（源 `90e2741a810f2e72f686615f20fa4a57a1cf513a`，相同 E01 plugin）已经独立确认有成功产物。覆盖旧宿主 5 档 workbench/direct、单同号 native playback、SVG/layer、CJK/DPR2 和旧 shell file；新检查补其紧凑 1024×571、手机、双主题 Story 及实际 host/formula/file 闭包差异，不重做同号软化模型积分证明。
- [E02 旧集成 47507329785 / 15927009564](https://github.com/riyuewuxing/PhysForge/actions/runs/47507329785/artifacts/15927009564)（源 `3a43d80d65e641fc8bef6766ec08a8a3e07d2173`），曾真实跑过八个预设的画布/部分运输；切分当前缺 Story、真实 layer/chart、SVG/file 与变化的 host 几何。旧 E02 oil 分支读回仅 `ac20dbd1f04432c4b886b6af73a0096d32d081e3`，无本夜新证据，未写该分支。
- 签收仅历史参考：E01 反号偶极 `a038daeb0b440c63c5ebd1a750109eeaecd5d97c` 后本模型 plugin、Stage/formula/file shell 变更，重点核对非同号影响边界（紧凑 Story、由实际 ink 观测到的正负号/inset、紧凑公式）。E02 断开/闭合均已有原图与原始精确复核，历史产品 `464c3a1b1eedf03cbe5a84a3a2be312690dd2e0b` / `76497330e788b515f2c3eb54191882bccc47c42f`；layout/host 变更需实际 Story 仪表与可达性复验，不重做原有 Q/U 守恒或正式签收。

## A–G 缺口与适用性

A（实际 stock/模式/交互）、B（多视口原图与可读性）、C（独立物理/教学真值）、D（实际时序或真实静态/边界）、E（原图语义/适用 SVG）、F（同步控制/轴/层/真离线）、G（范围/证据完整性）。下表为验收前线索与待补项，不是通过状态。共同的 G 始终保持两层：现候选产品与审计器各自精确 SHA；Sol 独立签收，未跑 L3、实体设备、系统字体零依赖、真 BYOK。

| 未签预设 | 可复用 C/D（限历史实验） | 主要 A/B/E/F 缺口及本候选观察边界 |
|---|---|---|
| E01 equal-same-sign-charges | 同号中心 E=0 不是 φ=0，实际剖面为点电荷连线中垂方向；历史 RK45 运动及坡度/常数 | 补当前宿主两主题 Story/紧凑公式尾部与真限位、反号邻居非回归；拍摄场线/等势线/粒子/剖面，确认正号；出图与 file 以现依赖差异判断，不复算旧全轨迹 |
| E01 uniform-three-point-trisection | 三点 φ=(0,4,12)，中值等势线与 E 垂直 | 真三点标记/构造线 × 模式与方程可滚；修改一个电势的同步反证，轴单位与实际下载 SVG/切片 |
| E01 uniform-reordered-potential | φ=(4,12,0)，中值顶点 A，不套用 B | 比较相同 4V 等势点，但实际标号和排序不同；Story 切至对应编号、现层、SVG/file |
| E01 uniform-equal-potential | φ=(4,4,4)，E=0、无唯一等势线；试探粒子可匀速 | 画布真实零场文字与无伪造构造、关闭空层是无效/适用性观察；不是禁用整个时轴 |
| E01 deflection-capacitor-tube | 进板→出板；y_exit 有向 +0.25 m，出板后 E=0 的理想模型 | 当前实际图/公式/时间/轴同步，多视口极板与粒子，检查相邻终止路径与下载/file |
| E01 deflection-plate-contact | 首次触板 ≈0.45355339 s，终止冻结；无 y_exit | 终止实录，暂停/单步/重置负控，不能再显“出射位移”；现相位公式标签可见 |
| E01 deflection-negative-charge | 同一极板场方向不变，q<0 反向，y_exit≈−0.25 m | 分离场箭头/力/运动符号，实际轨道与轴，不用镜像伪造 |
| E01 deflection-neutral | 零荷质比，初始和后续位置不动，历史观测时钟可前进；不声称退出 | 不同于零场；不伪造成实际轨道/触板，报告启用/禁用和实测时钟两者 |
| E02 millikan-oil-drop-balance | 示教质量给出重力与有向电场力相消，无恢复力；已有高低偏置解析 | 本候选 stock 真冻结位置非“动画不运行”；可用控件轻微正/负变动恢复；真实油滴高度/速度和正负、终止、层、公式尾部与 SVG/file |
| E02 top-plate-grounded-potential | 只改变绝对势参考；同 U / E / Q，φ上=0 | 现接地标记、探针和两板同时可见；切换接地前后同图和 DOM，根/子路径等复核本范围 |
| E02 millikan-free-fall | U=0、β=0；触下板、保留向下接触前速度 | UI 核对零压时无虚构电场箭头，同时确有重力运动；保留真实终止前后帧与时间/公式 |
| E02 millikan-rise-contact | 负滴在此向上、首次触上板、保留触板前上行速度 | 现接触符号/方向证据，与 free-fall 相反，不能借用其截图 |
| E02 capacitor-reversed-polarity | 上板负势、外场方向向上，正对介质区域边界 | 有向箭头和板极性、零压正控与非油滴层。静态比较不能称电路瞬态 |
| E02 capacitor-reference-double-gap | 保持参考 Q 与 E，板距加倍 U 加倍，仅同面积/介质 | 真实板距参数与当前 U、Q 和示意仪表同步；看显著阈值截断与遮挡；非油滴，无接触事件 |

所有原始 PNG/动态样本、SVG 与 HTML 仅存公共 Actions artifact，不提交大产物。几何告警先记录再区分模型局部/共享/探针噪声，未实看原图不可自动超越为视觉通过。此处只讨论教学仿真。

## E01 发车配置

仅本线 push 路径触发两个标准 `ubuntu-latest` 分片 (field/motion)，零重复 Web 构建。前置 code/lockfile diff 白名单，精确校验 651 个 dist 文件、index 与生产源。在 6 视口 × 2 主题 × 3 模式捕获适用未签 Stock；三个历史已签只验证当下 host 差异的紧凑/手机 direct + generated Story。含每图 PNG/IHDR 尺寸和散列、实际 Canvas `fillText` 度量、视图交叉覆盖、真实 KaTeX/滚动、控制像素开关、坐标轴/时钟、SVG 点击下载和目标单文件隔离上下文；仅相关事件留 native WebM。若实物、视觉或某个红项未独立核对，不能标通过。两分片有界超时（浏览器步骤 19 分钟，job 最长 26 分钟），失败保留并只修验证器错误或确证模型局部缺陷。

## E01 分片第一次可移交结果（Motion）

- [run 47539484521 / artifact 15940199342](https://github.com/riyuewuxing/PhysForge/actions/runs/47539484521/artifacts/15940199342)，job `145734291846`；审计 `8890c4c331759db4ced06dcf3b0ed55416f5efc8`、产品 `453365a4279b215a0aac2802737f8b9ba1d49522`、Chrome 158.0.8127.88、公开标准 Ubuntu。外 ZIP SHA256 `ec8c99de79c7fd186e5766c9db3cf20382f97082664ee2669c9a4e6d954f8a09`，分片 report SHA256 `531ec729456bd14427f2cefe59258431a851ef8375a13615dd0043d3429a24b4`，GitHub artifact API 和真实 job 日志回读，不声称已独立验每一图原始字节。
- 实际 56 rows、48 scoped pass、192 原 PNG、153 不同实绘时间状态、4 原生 SVG、4 真断网 file:// 实跑、3 浏览器原始 WebM。8 个手机版（四偏转预设 × 两主题）红项仅 `F/formula-scroll-unreachable`：实际尾部已在滚动极限（八个均 42/42 px），末式 ink 处于容器内，重复往下滚不能继续。保留原红；后续只验证已到尾情况下能以真实鼠标回顶部再到底，不把它归为产品失败或删除断言。其他图、符号、控制器、时序和导出保留。
- 追加老证据索引：[E01 旧 completion 47490382488 / 15919977974](https://github.com/riyuewuxing/PhysForge/actions/runs/47490382488/artifacts/15919977974)，`897fbcf05d11d67bc04526725e4ba69a3a0dc86b`、ZIP `547c004591f1dc3c7b5375f2ebd4e26675d9a8455d712b42deddac616caa3d90`，真实 log 可读回 22 分场、63 PNG、367 渲染样本、360 原 screencast 画帧、无 hold；旧宿主 7 预设方向/事件，不代替现行新 Story/公式/单文件依赖。较早 E02 旧集成实际 log 核对 40 rows（8预设×5视口）、零原检查问题，不含本次新 Story/当前分界。当前候选 A/B/E/F 仍独立记录。

## E01 Field 原图与定向诊断改正

- [run 47539484521 / artifact 15941241505](https://github.com/riyuewuxing/PhysForge/actions/runs/47539484521/artifacts/15941241505)，job `145734292116`，同审计件 `8890c4c331759db4ced06dcf3b0ed55416f5efc8`。外 ZIP `4795147395b11f9dcc2644bb65786fdcf06b78d30e5194801eaad5ad11623c29`，report `c9db23b88052380f55c82e91a7828345b3e9001e7159e7ee1515d9343d312f22`。实际 58 rows / 44 scoped pass / 196 原 PNG / 84 实绘时刻 / 4 下载 SVG / 4 真断网单文件。目标测试实际发现且通过：`engine.test.ts` 13、`oppositeDipolePresentation.test.ts` 6、`potentialProfile.test.ts` 3，共 22；不是以 workflow 绿色代替视觉。
- 14 Field holds + 8 Motion holds 都是同一观察器逻辑：从 direct 切 generated Story 沿用已经在底部的 scrollTop，仍要求轮子向下后值严格变大。22/22 尾行已可见。未改产品、未改任何显示或判定阈值；保留原始红包，仅让探针实滚向上验证起点再向下到尾（实际布局容器误差容许原来的 2 CSS px），并严格核对文字和 state。
- 唯一允许复跑 22 个实际失败组合：`dipole-opposite-charges-1024x571-chalkboard`、`dipole-opposite-charges-390x844-projector`、`equal-same-sign-charges-1024x571-chalkboard`、`equal-same-sign-charges-1024x571-projector`、`equal-same-sign-charges-390x844-chalkboard`、`equal-same-sign-charges-390x844-projector`、`uniform-three-point-trisection-1024x571-chalkboard`、`uniform-three-point-trisection-1024x571-projector`、`uniform-three-point-trisection-390x844-chalkboard`、`uniform-reordered-potential-1024x571-chalkboard`、`uniform-reordered-potential-1024x571-projector`、`uniform-reordered-potential-390x844-chalkboard`、`uniform-equal-potential-1024x571-chalkboard`、`uniform-equal-potential-1024x571-projector`、`deflection-capacitor-tube-390x844-chalkboard`、`deflection-capacitor-tube-390x844-projector`、`deflection-plate-contact-390x844-chalkboard`、`deflection-plate-contact-390x844-projector`、`deflection-negative-charge-390x844-chalkboard`、`deflection-negative-charge-390x844-projector`、`deflection-neutral-390x844-chalkboard`、`deflection-neutral-390x844-projector`。不重复已证的 92 rows、22 测试及 SVG/file/WebM。第一轮总产物日志：114 rows / 92 pass / 22 observer HOLD、388 原 PNG、237 实绘样本、8 SVG、8 真断网 file、3 原生 WebM。

## E01 分片收口：定点复跑 20/22；两处 Direct 公式仍 HOLD

- 审计 `bfd1219b6996021b6ed02b63fdc7eeec0874ea36`，同一 `453365a` 产品；[run 47540008522 Field/15940918185](https://github.com/riyuewuxing/PhysForge/actions/runs/47540008522/artifacts/15940918185)（ZIP sha256:f6fab20d95aa4140109a12c42259704064cb32a823cbf2a60647d561798cfa13，report `c7316af9dccbc84ec2a7c01f59dde5d76874c20f8886a2012042f21cd8473620`，12/14、54 PNG）；[Motion/15940603286](https://github.com/riyuewuxing/PhysForge/actions/runs/47540008522/artifacts/15940603286)（ZIP sha256:f60978b55e875ee6a82fdba53f8111ac48e49272b70624200c7ed80c4a9b146d，report `57566fc2fb5c8a5b7a397c3389031e597a3443b9cedce278094d89f034100f8c`，8/8、32 PNG）。与原 92 rows 不做重复合计，另有 20 个定点补证，最终本线 112/114 scope 机械检查有通过见证，非 strict。
- 两处 1024×571 黑板 direct 构图受真实滚动路径或异步指针观察影响：`uniform-three-point-trisection`：起始 0、向下后 0、可滚量 4，测到末式可见；`uniform-equal-potential`：0→0、可滚量 13，测到末式未完全可见。两处原始初轮的 Story 尾都可见（4/4、13/13），不能因为旧截图可见就给当前不一致签收，也不能凭一次失败把它断言为求解器或视觉回归。可复现入口是候选的 E01 对应 stock → 黑板主题 1024×571 → 直接全屏 → 实时数值末行滚动。交 Sol 排查共享公式/命中路径；本线不擅改 UI 或进行无界重试。
- 当前 E01 八未签预设均有实际 workbench/direct/Story 与真实控件、图层、SVG 和 file 见证。除上两处明示 hold，无其它机器检查红；物理/视觉严格审查与实体环境始终留给 Sol。进入 E02，已证 E01 部分不重复。

## E02 发车配置

复用同一产品 dist，目标静态/油滴两分片。除相同矩阵外，新增真实 Canvas 矢量画笔（只观察两点箭线、原始符号，不改变数据）与可见 signed DOM 读数；实际 SVG marker-end、极性、零场分别验证。公式/读数验证指针确实打在真实竖向滚动容器、给浏览器有限真实滚动时间，并保留 E01 原始红。仅生成适用 E02 单文件切片，不重建 Web；绝不涉及实体装置、电源、连线或实验操作说明。

## E02 原始证据与实际缺陷（同源，未签）

精确产品 `453365a4279b215a0aac2802737f8b9ba1d49522`，审计 `6d39c545080d4a281ad9b9f30023a1d790dcadc3`；公开标准 Ubuntu / Chrome 158.0.8127.88。两个工作均为失败结论，保持原红，附件可查：

| 分片 | Run / artifact（原 PNG / JSON / SVG / HTML / 适用 WebM） | ZIP SHA256 | report SHA256 | 实际结果 |
|---|---|---|---|---|
| Field | [47540248473 / 15941470824](https://github.com/riyuewuxing/PhysForge/actions/runs/47540248473/artifacts/15941470824)；job `145736673489` | `sha256:3a6a661bc72d614b7dc813f910c6fce8159e9cbd7feb33bd9d1c1fdd45630582` | `803e4e9b7c68133fe68378b343782764720ff5c857b9bb413d57cfe86dd6833d` | 11/46 scoped，35 HOLD；147 PNG、64实际采样、3 SVG、3 断网文件 |
| Motion | [47540248473 / 15941208060](https://github.com/riyuewuxing/PhysForge/actions/runs/47540248473/artifacts/15941208060)；job `145736673182` | `sha256:6221efaed1352fc7b7912a99b0c0b1c8384a390b430077670f24aa87eb4e3100` | `c5420b6d288c9979454bb106ee5b35253ec8803808e4a7d96284153cb713ac78` | 10/42 scoped，32 HOLD；133 PNG、33实际采样、3 SVG、3 断网文件、2 WebM |

总计 21/88 机械检查案例通过，67 HOLD；280 原 PNG、97实绘样本、6原生下载 SVG、6 真的断网 HTML 打开并进动/复位、2原生 WebM。6份 HTML 中 **5份完整已过机械检查，另1份真实逻辑可操作但原图有裁切**，不是断网失效。测试门禁另计实际发现 4 文件共17断言全通过（`closed-voltage-presentation.test.ts` 2、`distance-study-presentation.test.ts` 2、`engine.test.ts` 11、`parallel-luna-formulas.test.ts` 2）；无标准设备或 strict 推断。

| stock | 机械行通过 | hold | 1280真实控制 / SVG状态 | 断网文件综合 |
|---|---:|---:|---|---|
| `open-switch-distance-invariant` | 1/2 | 1 | 已签影响域限定 / 未重跑 | 不重跑 |
| `closed-switch-const-u` | 1/2 | 1 | 已签影响域限定 / 未重跑 | 不重跑 |
| `top-plate-grounded-potential` | 4/14 | 10 | SCOPED_PASS; 21样本 | SCOPED_PASS |
| `capacitor-reversed-polarity` | 2/14 | 12 | SCOPED_PASS; 21样本 | SCOPED_PASS |
| `capacitor-reference-double-gap` | 3/14 | 11 | SCOPED_PASS; 22样本 | HOLD |
| `millikan-oil-drop-balance` | 4/14 | 10 | SCOPED_PASS; 25样本 | SCOPED_PASS |
| `millikan-free-fall` | 3/14 | 11 | HOLD; 4样本 | SCOPED_PASS |
| `millikan-rise-contact` | 3/14 | 11 | HOLD; 4样本 | SCOPED_PASS |

### Sol 白天可直接复现的重点

1. E02 非已签的 generated Story 多次将仪表或原生字置于公式卡下/画布外。具体：反向极性 stock → 黑板 → 1280×720 → 全屏 → 第7镜，`-200 V` 画笔盒 x=1343.05…1385.17，画布宽1280，实际越界；平衡 stock → 同档第3镜，`静电计 · 指针示意` [940.05,357.14,1049.88,371.14] 对上公式卡 [1043.97,19,1259,485.55]。证据是同源原图和真实画笔/DOM，不用 CSS 比例猜出画。保留其他视口相关告警，DOM 标题空白区的盒相交未一律定性为可见文字重叠。查看 `SimulationStage.tsx` 中 `capDistanceStockStory` 与 `capacitorAutomatic`：前者仅两组已签距离 stock，后者在其他 generated story 中被排除；再核对 `App.tsx` E02 公式浮层尺寸与当前可用画布。不要直接扩大自动镜头条件到作者有意设置的 camera / 手动视图。
2. 已签闭合 stock 在 390×844/DPR2 投影 direct 读到 Q=+9.4075745511 nC，原生上板 `+` 标记 y=427.240、下板 `−` y=421.723，CSS 屏幕向下为正，符号实际行序翻转。多个 390 的油滴和 E02 静态场箭头被缩到太小而无足够可辨直箭线。物理符号和 SVG 有独立读数，区别为画布构图/像素标签边界问题。另两个已签 stock 的 1024×571 黑板定点机械检查通过；不改历史签收，仅记手机影响域。
3. `capacitor-reference-double-gap-file` 在真正断网 1024×571 单文件，实际画布 684×220，`正对 400 cm² · εr=1` 原生字盒 y=-13.9825…0.0175。真实 file:// 载入、断网读数、单步/复位与 SVG 均可独立复核。代码层可验证的排查线：standalone safe y=28..192（164px），用于完整“上方三行＋右表下两行”的 `capacitorContentBounds` 零缩放名义高度约165px，`fitCapacitorViewport` 可能返回 null 并留下无适配构图。勿动解算器/物理 d/文字阈值；建议另案查实际 safe/fit 与一次局部紧凑重排，同时验证上/下符号净空。本线不对未经独立视觉复核的共享闭包强塞补丁。
4. 两个油滴终止 stock 的原始 motion/终止独立断言已过，仅在额外阻尼切换处原探针错误地以带 panel 祖先限定的相对 `has` 查找折叠分组，出现控件确实存在而未展开。最后只重放这两个真实控件，同时对 E01 两个 Direct 本轮剩余案例做一次有边界的滚动命中/真实停稳二诊。结构性红不重复执行，不改产品，不替 Sol 仲裁。


## 最小剩余诊断与停工回执

- [最后四个原样复核 47540846250 / 15940709162](https://github.com/riyuewuxing/PhysForge/actions/runs/47540846250/artifacts/15940709162)，job `145738543048`，审计 `58ec8ddf525c849cddad41eadacec09f5a2c6af7`，同产品 `453365a4279b215a0aac2802737f8b9ba1d49522`，ZIP `sha256:ccdcc8e8283a7e8e54eee86ae5177b48a02e805e0866460c40ab91c4e596deb6`。E01 report `db5e05cd68c212994bda9e3e97ceb668f5e6c7f932f2d3c8e09500a232384bb0`（复查2：1 pass / 1 HOLD；8 PNG）；E02 report `f7c7b0f56d9002521cfc5bbc11815538e1c5d0ab70ebfd39485f6fbd9db35128`（两个真实控件全过；4 PNG）。工作流真实结论为失败，保留未清项，不能把该结论改绿。
- E01 `uniform-equal-potential` 紧凑黑板 Direct 再验通过。同条件 `uniform-three-point-trisection` 唯一最终机械 HOLD：原生 `elementFromPoint` 命中 `stage-formula-values`（x=982.015625, y=259.00625），实滚后等待至 750ms，start=0、end=0、声明范围4 CSS px；最后一式 y367.296875..398.296875 在当前可见区内。证据仅支持“有 4px 名义滚动、未观察到真正位移，末式实际上可见”，不能定性为 formula ink 丢失，仍请 Sol 视觉/共享滚动仲裁。E01 八未签全部有实际图、模式、axis/control、SVG 与断网文件；114 个原 scope 以同源反证合并后 113 有 scoped PASS，1 HOLD。
- E02 两个阻尼控件已独立恢复：真实展开参数组、`β=0→4`、停住时终速字段出现、实际单步 1/60 s 有符号速度分别向下/向上、还未触板、可见读数同步，重选实际复位。不重复已有真实接触时间线、文件或 SVG；88 个 scope 合并为 23 pass / 65 HOLD。仍须解决共享构图、手机符号逆序与一个单文件视觉裁切；不能把所有布局红写成探针误报。
- 夜间只增量提交 4 个独立路径：`scripts/v4-dot-overnight-cl4-electrostatic.mjs`、`.github/workflows/v4-dot-overnight-cl4-electrostatic.yml`、本报告、`LUNA_CL4_RUN_STATE.json`。两模型 product paths/solver/global CSS/shared host/ledger 零修改，N03/S02/旧 E02 lane 不写，未发布/部署/合并/访问用户设备。派生 branch 确证保有同一产品、未因多个证据 job 重建 web。报告记录 GitHub artifact metadata 及原始 job log SHA；未宣称已独立目阅每张原图、物理屏幕测试或 BYOK。
- 下一动作：优先以 E02 原红复现受遮仪表，再判断生成 Story 是否可沿用自动 fit，保持手动和作者镜头优先；分开处置容量太小的手机与 684×220 断网画布。新产品必须独立复核影响域并保留旧红；只复查实际变化与 65 已知视觉缺项。勿将当前线验收计入 155/258 严格签收台账。
