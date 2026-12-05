# M02 定杆：任意方向支承力与力矩 · fixed-rod-support-moment

**SAVE+STOPPED。本独立包完成真实静态/准静态课堂验证，不改产品、不提升严格台账。** 没有发现需改生产文件的真实读图缺陷；两阶段仅证据 workflow/剧本和原件。根线可使用经互证的结果，不需 cherry-pick 旧 `plugin.ts`，不影响已签死结、活滑轮、铰接杆或根线已有的斜面补丁。没有开下一包。

## 物理与作用点

依据本模型 `PHYSICS_SPEC.md`，这是理想无重刚性定杆、固定支座 O 和端点 P 的课堂静平衡，不是现场承重建议。原厂 m=2 kg、W=19.6 N、L=1.2 m、α=30°、β=60°、指定 T₀=8 N。P=(0,0)，O=(−1.039230485,−0.6)，从 O 到 P 的力臂 r=L(cosα,sinα)。约定 x 右/y 上、逆时针矩为正，β 从左水平向上计：

- **端点受力图：** 绳 T=T₀(−cosβ,sinβ)、重力 (0,−W)、杆对 P 的作用 Rₚ=(T₀cosβ,W−T₀sinβ) 都画在 P。右侧三角纯粹头尾相接的力空间副本，不是第二实体或杆内多出一支力量。
- **整体支座：** 对无重杆+端点载荷系统，支座在 **O** 的合力 Rₒ 数值等于 Rₚ，但不是同一物体上的同一作用点。支座同时提供独立自由力偶 Mₒ=r×Rₒ= L(W cosα−T₀ sin(α+β))。不能把 Rₚ 当成已画在 O 的力，再把 Mₒ当另一条力箭。实际曲箭在 O 旁单独绘制、虚线关联、单位 N·m。检查整体约 O 取矩 Mₒ+r×(T+G)=0。定杆反力可不沿杆轴，不套二力杆的条件。
- T₀=0 时模板线为虚线松弛提示，无有限张力箭，未模拟重绳弧垂；其余 R 与 mg 正确。此分支无“最小拉力”读数，正/负矩与两个 R 分量均按真实符号。
- 固定杆及 P 并未在模型中经历物理运动。旧原厂 `autoSweep:true` 扫描的是 β 的演示参数时钟；手动输入、现态核定及图层操作均为真 t=0。单步只针对离线演示时钟复位，绝不冒称周期或实杆运动。

| 实际使用者状态 | Rₓ (N) | Rᵧ (N) | Mₒ (N·m) | 真绘所示 |
| --- | ---: | ---: | ---: | --- |
| Web stock β60°, T₀=8 | +4.000000 | +12.671797 | +10.768917 | 反力非轴向；正逆时针标记 |
| Web 真指针 β110°, T₀=8 | −2.736161 | +12.082459 | +14.198156 | 左指 x，仍为正矩 |
| Web 真 End β110°, T₀=40 | −13.680806 | −17.987705 | −10.484888 | 两分量反向，实测绘制力偶方向翻转 |
| Web 真 Home β110°, T₀=0 | 0 | +19.600000 | +20.368917 | 松绳、无非零张力轴线，正力偶 |
| 断网原件 β60°, T₀=40 | +20.000000 | −15.041016 | −27.631083 | 文件本地第三款实际有符号情形，式／实际读数同态 |

对真 Canvas 的多条力箭起点、统一尺度方向、真实杆端 O/P、绳方向、双方程、33 实际曲箭中心和屏幕叉积方向均做独立检查；新最大实际矩或力残差为 3.553×10⁻¹⁵（对应单位 N·m 或 N）。图层与持停不引入状态漂移，未放宽原阈值。

## 精确来源与可继承证据

canonical 基线 `404c1d119e58e74a2550a3081855269b90756cad`；隔离 `cloud/v4-dot-luna-a-m02-fixed-rod-moment`。engine `1920d32059de8bbe4dbce4937f3d4d0d81aed3a2`、presets `05a9a0d399732fc47b7b915aee114b8ca2be4c40`、analysis `40d22f291ad09a6cee421737689c2feeb83452`、R1 plugin `07e94e00c56d3da80d1996209b74ba3af042279c`，Stage `fbcf833cff68b07d749b8af47aef913e7020bf26`，SingleFileApp `c5adcf7fd59d4e3c41905aa5dc571b56127fae00`。同旧集成 `ac561dc73e919799202f09ce24c25214ee0a8433` 的 `equilibriumGeometry`、`getParamFields`、`getControlHandles` 和 engine/presets/analysis 逐字相等；根相似三角形最新 `3f9eb469...` 的对应三段也相同（它的新增分支不匹配定杆）。本分支没做生产修改。

- [旧独立 Chromium 云证据 47064386987 / 15699516118](https://github.com/riyuewuxing/PhysForge/actions/runs/47064386987/artifacts/15699516118)。实际 Chrome 158，原证明页 dist source `e9fdce528c1aebd1e801fb43bc7727d615cbed01`，ZIP 23 CRC、`14ff719438b2854777d2e0d80356e66145b37ac71195f1812b61d45d55549ebd`；真持停/讲台 60° 时 16.5N/17.5N 的矩 +.568917/−.631083 N·m，再有 β110,T27 的反力和负矩。已复查独立 oracle，不重复旧输入。
- [旧最后 Sol 集成 47347270427 / 15847759603](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847759603)：源 `ac561dc73e919799202f09ce24c25214ee0a8433`，140 CRC，SHA `08c69e115bd118b5b7f54c6c9dba98b7f4d6889b531dafb3521ea8d09c7654f6`；该预设 1280/1920/2560/3840、黑板/投影、工作台/讲台原画；已回看实际 1280 及 4K。**R1 新 4K 讲台原图与旧图逐字节一致**，SHA `577e8ec1929beaa369aa4a897d2ec6e4ba4c66409f98ae0de84cfdb86b139a6e`，不是缩略图或他预设。
- [旧同源具体控件 47347270427 / 15847193879](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847193879)：47 CRC，ZIP `e9fc1d2e55ae1a0d552010214bbf93251f5f81f1c6355c097b1e26abaa3e1fa3`。本行旧真实演示单步 t=1/60、2/60，示波 1→2→3，倍速比 .5001866、Ground/支点 O 入口、2.000m 尺和45.0°角尺均有真实记录。保留原样，不扩大到未实测的新 UI 组合。

## 本包实做和真实红点

**R1** `3908b252c839d01c386ead466bd35821474db31d`，[47455608168 / 15905130294](https://github.com/riyuewuxing/PhysForge/actions/runs/47455608168/artifacts/15905130294)，job 145468161305；4,170,964B，17 CRC，ZIP `9c96fa6d5e7c6c7877946068b0253ef0b15461814a4b022d4478695d0af27216`，原始 report SHA `fa0efe60f3dcb93b2d88c377ec6abe22a717fa190e1f24187cbede3835d26174`。646 文件 dist `02c15e0f0704ba68a7e23d8731747ae8fab1f179227c789102567ccbba4e56d6`，index `2bba7b569dca0c7059aa6a3167bd05257ecd98c13f90cd37763d8b7a8aa8d60b`。Chrome 158.0.8127.88，验证安装的 runner CJK。

- Workbench 手柄真实 hover/指针命中，(313.110,143.926)→(493.997,128.100) px 到110°；真实 T 滑杆域 [0,40]、步长 .5N。实测 End 与 Home 两反例、实际等待持停、数值栏和力空间真矢量同一被绘状态。双图层实际分别关/开，六力箭机理上减到三；结构层关时力偶也随其消失，三角层关仍保留真实 O 力偶。恢复画布 PNG data URL SHA 两次都回到 `cfcb781e31df21732a5382b14dd9bd4f0ddb915319ca0cd82a74a5bf591f45d9`，另见实际力—角度图，独立保持曲线/结构意义。
- Native compact 1024×576：自由讲台唯一几何预警是 `R=13.3 N` 字框右缘 x680.6076 对公式左缘 x680，y322.033–334.033、公式底 y328.594。有 0.608px **矩形**交叠在圆角空区；独立看真实 1:1 裁片，N 未被实墨裁掉，保留这次边界测量，不称各窄组合均有富裕间距。生成第6镜实际 Canvas 1024×433，字幕/公式/主体与字真分离，进出 t0 与原力量不变；4K 真图及两条方程/真实 N·m 读数原像素保留。无共享取景改动。
- 当前用户通过 Export Studio 真下载 **41,858B SVG** `bedb2140663d6e35ad02fdbc2b69dd2c1aa271e18ddca7d0de2dce998d02ad40` 与 420B 原 scene `22cb633c2f03a47662b7b0fb251d285afd797ee51917c05623f4c8a52ecd7cb6`；真 SVG 900×860 raster `d69c48a99b740dc9f80331e156ffd3c2d8b5e7a5cd45891abecc4eb5cf6f760b`。P 同点三个实际 SVG marker 及另一端点闭合三边；原像素看 O、杆、P、独立作用矩和 N·m 可辨，没有改输出，也不是实体打印/TeX。
- 真 `file:` HTML 2,158,700B `4892d75a9fcfd0b4258ad8cfc5d0cc62467e92e99778237a247a32cd43ded9eb`；零 HTTP(s)、真键盘 End/Home 驱动 40/0，实际正、负和松绳状态真观测、式和侧栏一致。R1 红 **只** 在最后重选：脚本找完整描述，真实按钮只显示“6. 定杆”，未声称借 R1 已复位。

**R2** `9e7c8d45650fa48ee3b527dbbcacca4b1dfa0a8c`，[47455897640 / 15904632268](https://github.com/riyuewuxing/PhysForge/actions/runs/47455897640/artifacts/15904632268)，job 145469155543，真实绿，136,712B/2 CRC，ZIP `6158a6a740a3d4e4171278c2a6846a35291ecd3d219a01bd8997924614ae742b`。只消费旧**同字节**封存 HTML、无页面构建，实读取短名与完整 title，真 ArrowRight 8→8.5N 后点“6. 定杆”恢复8N，再真单步实际 t=1/60、β=61.349949°（独立相位方程），复位 t0/β60/原支承三读数完全相同。五真正状态、可信 UI 输入和原 PNG 已保存，零网络、零页面错误；这一步只演示重采静态构型，不积分杆转动。

## A–G · 本行边界

| 门 | 该原厂预设本包的确定证据 |
| --- | --- |
| A | 当前实时浏览器真实可操作，工作台、直接与第6镜讲台、4K、渲染边界/两反例和离线都提供实际路径。没有把默认或其他 mode 结果移来。 |
| B | 当前真 1024/1280/3840 和 file 1280×800；旧四宽两主题仍为已标来源的证据。1024 近圆角已单独核实际 glyph，未声称所有尺寸/主题/终端同源新矩阵。 |
| C | 理想点 P、支点 O 的实际线、三力、支承反力有符号分量、力矩独立取矩、屏幕真实曲箭正反、无非零松绳箭。标明 P 而非 O 是显示三力来源；将整体支承力与端点传力等值、不混作用点，矩不是第四力。 |
| D | 准静态，不造机械运动、机械周期或假动画；真 t0 保持及适用旧演示时钟/速度、本次精确文件一步/复位。没有新的连续自动扫描逐帧公式/示波同步或真实硬件帧率，旧短窗不能替这一门的扩展实测。 |
| E | 真 compact、Story6、4K 以及真正 SVG 当前原件目视，力矩弧和关联、公式、箭头清楚；圆角数值预警保留，不当成截字。实体打印/终端/全主题未验证。 |
| F | 真实按钮、唯一抓手、真实力值边界、双层与曲线、讲台切换、离线输入/重选/单步/复位。旧尺/参考原点/播放率仅在已证依赖范围继承；没有冒认所有 FBD 叠加、极端手工平移都看过。 |
| G | 模型几何、引擎、布局、导出与所有产品文件不改；根相似三角形 mode 保持。严格台账和发布归根线，无用户机、硬件、字体缺失系统或 L3 整站签收。 |

### Git 留存原件

| 本分支原件 | 字节 | SHA-256 | Git blob |
| --- | ---: | --- | --- |
| [r1-actual-1024-compact-complete-force-unit.png](evidence/fixed-rod-support-moment/r1-actual-1024-compact-complete-force-unit.png) | 76423 | `5a7528c520178a1714ca4611104bcb49916f4ad4bde8b70902336587aae54cf9` | `90ca037d8aa680faa435a984e9a32a318164d88c` |
| [r1-actual-generated-story6.png](evidence/fixed-rod-support-moment/r1-actual-generated-story6.png) | 81021 | `e64007042892e5c2b2a7ef38a13268d744fc7c9bef07d45524a4d3e371d0546f` | `075b136599e7b4657dd573d213a8da5465b69f78` |
| [r1-actual-4k-stock-projector.png](evidence/fixed-rod-support-moment/r1-actual-4k-stock-projector.png) | 246338 | `577e8ec1929beaa369aa4a897d2ec6e4ba4c66409f98ae0de84cfdb86b139a6e` | `21ae78c33bd35f953e97811e55717dc699d8ffa3` |
| [r1-actual-negative-couple-workbench.png](evidence/fixed-rod-support-moment/r1-actual-negative-couple-workbench.png) | 407619 | `21b75639d8296c7531ebbcb13c1b009fc7ac37be8afea109aa327f7b5c069978` | `81548c3a42b06977a823b150bdf8945dc7d8eed1` |
| [r1-actual-signed-couple-file-origin.png](evidence/fixed-rod-support-moment/r1-actual-signed-couple-file-origin.png) | 114493 | `36228d650bf6fd85eee46f733c9448874cdaf2d448128cde6d65bfa1e9387709` | `aad32f4129e6c7b0051a64fb00360776479088cc` |
| [r1-actual-stock-worksheet.svg](evidence/fixed-rod-support-moment/r1-actual-stock-worksheet.svg) | 41858 | `bedb2140663d6e35ad02fdbc2b69dd2c1aa271e18ddca7d0de2dce998d02ad40` | `87485fbe04fd79cd2f9e38ffc6d761977a5d9988` |
| [r1-actual-stock-scene.json](evidence/fixed-rod-support-moment/r1-actual-stock-scene.json) | 420 | `22cb633c2f03a47662b7b0fb251d285afd797ee51917c05623f4c8a52ecd7cb6` | `8849c58fe68bb0e94cf7a7615cc9d76882461849` |
| [r2-actual-same-file-stock-reset.png](evidence/fixed-rod-support-moment/r2-actual-same-file-stock-reset.png) | 139603 | `6d88e96458cead4a865a9f8f220f48c101c92a490abff73f8526350b7a4f698a` | `4082eba9b0858068c980a95889e929c0dfc24dc3` |
| [r2-actual-same-file-trusted-reselect-step-reset.json](evidence/fixed-rod-support-moment/r2-actual-same-file-trusted-reselect-step-reset.json) | 6871 | `84019850ddfa8cdbd35bd3c59c1cbc465bae65fe57350a138566d6d0b4bf4166` | `bfef6593c3b7aa3d2b5a52e0af584f3e58b01b0c` |
