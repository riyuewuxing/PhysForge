# PF-V4-NIGHT-CL2-INDUCTION-20261205 · E05/E06 独立增量
状态：STOPPED（E05/E06 授权机械证据范围完成；不是严格签收）。产品候选 `453365a4279b215a0aac2802737f8b9ba1d49522`（未签收），tree `c2bab72df4534813d8b895f149c7de039f3c5151`，分支 `assist/v4-dot-overnight-cl2-induction`。旧 CL2 `edef92b442749b62e03188489fdea426e4db6692` 的原始状态为 STOPPED、all_assigned_tasks_done=true；旧任务 W01/W02/E07/E08 和 CL4 完全不写。执行任务来自 `d7a31672cf275be81e3bcaa4b8e917daf24c25c2` 的 overnight 队列，遵守 AGENTS §8–11 与状态协议。只在实时核实公开的 riyuewuxing/PhysForge 标准 Ubuntu Actions 执行，禁止用户电脑、私人 runner、认证、额外发布或部署。

## 复用证据与当前缺口
- CL1 [原始封存 dist 47538721018 / 15940551496](https://github.com/riyuewuxing/PhysForge/actions/runs/47538721018/artifacts/15940551496)，公开且未过期（2026-12-19 15:53:15 UTC）；ZIP SHA256 `75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24`，内部 651 项 manifest `d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee`，index `ba7e63025936c24260b669d82b0cc0bf9bb6dba7e367523c123bf0f1ad59d2a9`，base /PhysForge/；共享候选不重复 Web build。需单文件只产对应独立教学切片。
- 历史定向 dist 源 `74bdf79f4e2f7b708755ed7852303e8910afaf05` 与 `77286f1314f3e56afa823539c6e4cb2a78be9182` 的两模型 engine/presets 各自 blob及 physics-core tree 均与当前相等；engine 对 sim-sdk 仅类型。历史解析与样本可复用，不重跑旧全量积分；但两模型 plugin、App/Stage、CSS、SDK、SVG 与单文件 shell 均变，当前 A/B/E/F/有限 D 必须通过实际互动独立观测。C 以公开旧真值为科学锚，不把早期图标成新候选。
- E05 旧双区/梯度 [47054226381 / 15694173710](https://github.com/riyuewuxing/PhysForge/actions/runs/47054226381/artifacts/15694173710)，ZIP `d178187393731f3525aea742acdc46ce0214eb54a87b74c2d443bf5b19a85824`，相位点不是连续迹证据；其余六案 [47114666674 / 15724178005](https://github.com/riyuewuxing/PhysForge/actions/runs/47114666674/artifacts/15724178005)，ZIP `00307c2f5fc082fd0f7d12e98da2a3f87fa7ba69e85ccf1986779f78e297cc9b`，已证旧边界括号/角位移/功热，不充当当前视觉。严格台账仍八案未签。
- E06 旧外侧/中性 [47050986787 / 15692592048](https://github.com/riyuewuxing/PhysForge/actions/runs/47050986787/artifacts/15692592048)，ZIP `71cdc4655f39ecd8a2b536d75eb21e32efb4719c696eec6271ee37e0ae53307a`；旧中性使用调过的 β=1，**不能替代原版 β=0**。其余五案 [47117824707 / 15724818478](https://github.com/riyuewuxing/PhysForge/actions/runs/47117824707/artifacts/15724818478)，ZIP `759cd8a27f934c540f159be0f4f8d13ed5910b16143e15f33baea549c1b26675`；旧五全轨中无穿边事件，不虚报。严格台账仍七案未签。

| 预设 | C/D 已有物理边界（只讨论教学） | A/B/E/F 当前机械补证重点 |
|---|---|---|
| dual-opposite-field-2x-emf | 同速度时磁通梯度幅值倍增；实际速度随 (F_y) 变，不宣称任意时刻双倍 | 真实六边界、画笔电流/区域符号、翻相/离场、示波同步 |
| triangle-loop-linear-emf | 三角形有效宽度、磁通原函数与四实际阶段 | 非矩形轮廓、坐标/单位与跟随、参数幅值 |
| rotating-rod-cutting | 转杆扫过磁通不是盘面磁通；无净平动力声称 | 真转动原像、力矩/符号、SVG不伪盘、图层 |
| faraday-copper-disk | 盘面真实磁通恒定，与运动电动势不同 | 杆/盘的同屏读数和各轴，真实时轴和导出 |
| wireframe-offgrid-flux | 连续部分覆盖面积，恒依阻和无重力缓近 | 初段真边沿与风格，不把缓近说成完全出区 |
| disk-driven-power | 轴心/外缘有向电动势，外部功等于热 | 数值、圆盘/杆原生轨道与负控制 |
| disk-reverse-drive | 电动势/电流/力矩反号而功不变 | 反向控制后源数据、墨色与 SVG 同期 |
| circle-gradient-flux | 圆弓面积及一阶矩；四相位，不以网格近似 | 真原生圆与梯度标记、事件前后、出区构图 |
| betatron-vortex-acceleration | 正示教荷质比，单位质量功—能；不是实际电子装置 | 环、粒子/场箭头，真实数字同步/层 |
| eddy-solid-vs-slotted-pendulum | 相同初态，等效阻尼、不同热；不宣称 Maxwell 解算 | 真实双摆、整/槽几何、轨迹、公式/轴层 |
| outer-region-1overr-decay | 区域外 B局部=0 可仍有 E，1/r | 区边与粒子留白、真实域外箭头，不改物理 |
| vortex-negative-charge | η负，电功和磁力方向都按有向关系 | 录真实方向和 0→负/正负控；无真实电子外推 |
| vortex-neutral-crossing | stock η=0、β=0，匀速实际约1.73205 s出界 | 原版真实过边，独立于旧β改案；统一控件/导出 |
| vortex-zero-ramp | E=0 但B可非零，磁力功为0 | 无虚假感生箭头，实际时序、轴、可切参数 |
| eddy-zero-damping | 各自能量守恒、重合物理角度、热0 | 两个分开展示的摆模型，不能冒充不存在的耗散 |

G 为精确产品+审计 SHA+run/artifact/hash/expiry，公开原图、适用 WebM、SVG 与真实断网 HTML 留存。计划 1024×571、1280×720、1920×1080、2560×1440、3840×2160、390×844 DPR2、两主题，工作台、直接全屏、实际 generated Story，真实控制、公式尾部、轴/单位、动画或有效的静态边界、不把 CI GREEN 当独立视觉。只从可复现具体模型局部低风险缺陷评估补丁；共享部件/引擎不改，Sol 科学/严格签收/L3与实体设备由其负责。

## E05 第一轮发车

两公共标准 Ubuntu jobs 各审四 stock，只消费同源封存 Web 产物。精确路径白名单和来源树、完整650+1文件封签、lockfile/入口哈希在运行中校验。六尺寸两主题实切 workbench/direct/generated Story；公式尾如果在所有裁切祖先下实测已经可见，记录该事实而不虚报滚动；否则验证真实命中与实际滚动。两层真实 Canvas 像素变更与恢复；有向箭头/实际杆角抽验；真实播放、停止、单步、复位、坐标单位、绘制和 DOM 同时读数、下载 SVG 与断网单文件。旧科学证据不重算全轨；双区/圆梯度重点补真实穿边序列，手动的摄像与参数通过现有真实用户控件。无跨域运行。

## E05 同源已结束的机械取证包（定向通过，未签）

生产 `453365a4279b215a0aac2802737f8b9ba1d49522`，探针 `517cd191859b2a8cfb464832d8d4db6b8acb4dab`，公开标准 Ubuntu runner，实际 Chrome 158.0.8127.88。两 job 均真实 success，非最终视觉判决。

| 分片/Job | Run/Artifact | ZIP SHA256 | report SHA256 | 实际证据 | 到期（UTC） |
|---|---|---|---|---|---|
| b / `145755010347` | [47546119569 / 15943697239](https://github.com/riyuewuxing/PhysForge/actions/runs/47546119569/artifacts/15943697239) | `sha256:5676ac0aa7cf3e41569fbdf4a25f819f2e6170cc6d6c17c2bbfb6c862d2ffdb7` | `b4e13df785c5216179f6ed24fcbd101b0f35a91b109bb2fe7b2c67185f9fece8` | 56/56; 180 PNG, 153样本, 4 SVG, 4 HTML, 1 WebM | 2026-12-19T17:12:03Z |
| a / `145755010771` | [47546119569 / 15943289610](https://github.com/riyuewuxing/PhysForge/actions/runs/47546119569/artifacts/15943289610) | `sha256:2477386b43483f9db4a4b9d3153f36deb92e4cea442b804c097039c264991807` | `5083bd29579a24d3a7481dd70c1468139e634e9af4f06c1fa9fbdd2f28d3c71c` | 56/56; 176 PNG, 202样本, 4 SVG, 4 HTML, 3 WebM | 2026-12-19T17:12:04Z |

- 8 stock × 12 viewport/theme × workbench/direct/actual generated Story 均真实取证；另 8 组 online 控件及 8 组真断网 file://。112/112 scoped cases，356原PNG、355实际不同绘制时刻、8直接下载 SVG、8真实 file mount + 单步/复位、4原生WebM；与历史材料不重复计同一 proof。目标 `engine.test.ts` 已实际发现10条并全过。
- 实际双区 98 画面状态走到 t≈1.61250；六个事件各有前后括号，末事件 `1.4958333333–1.5125000000 s`，之后真实 `ℰ=0`。圆形梯度 52 画面状态走到 t≈0.845833；四个事件末括号 `0.6958333333–0.7125000000 s`。这些是实际浏览器帧取样区间，并非重新测得数学事件时刻。三角形只采本次前三次事件（更后边沿由旧已证完整范围提供）；离网单区一事件 `0.2458333333–0.2625000000 s`，不伪报完全出区。实际正/反圆盘在相同 stock 幅值下 `ℰ=+3 / −3 V`；实际画笔杆角和径向电流箭头方向与 tick 同步。两前进 case 只记录本轮现源相位，不重做同闭包的历史整周科学审计。
- 当前各案层栈真实像素开/关恢复和时钟保持，控件确认实际磁场归零或角速度反向，工程读数、示波通道单位/时刻、异/同单位轴绑定、真实下载与离线可用均有可复跑证据。机器几何并不是独立逐原图目审；实体设备和无系统 CJK 完全独立的运行仍未测，8个历史未签不在本线提升为严格通过。

下一：保持当前 E05 材料，切 E06；旧 E05 标记不重新跑。

## E06 独立发车

共享源 dist 和 branch-specific 公开 runner 原则不变，一次分片采全七 stock。两个真实动态跨度重点：外部折向和原 stock 的 β=0、η=0 精确出界；其余对照不重复历史长周期物理积分。原生示波秒轴墨迹与实际通道绑定附 JSON；外场 case 单独做原生半径把手与实际随动参考系进退，不把相机变化误判为 B、E 状态变化。两摆只讨论等效课堂模型。

## E06 同源已结束的机械取证包（定向通过，未签）

生产 `453365a4279b215a0aac2802737f8b9ba1d49522`，探针 `8b17fe4a394abce8ca35fdc9f802dc70fabae120`，公开标准 Ubuntu runner，实际 Chrome 158.0.8127.88。两 job 均真实 success，零独立机器检查 HOLD；此范围证据不等于整体终验。

| 分片/Job | Run / artifact | ZIP SHA256 | report SHA256 | 实际证据 | 到期（UTC） |
|---|---|---|---|---|---|
| b / `145756403329` | [47546570149 / 15943139980](https://github.com/riyuewuxing/PhysForge/actions/runs/47546570149/artifacts/15943139980) | `sha256:61afc532956b3d2f2b6fc18681695e29461120ca8df8d072ada9d6abe0d4ba8a` | `f4e5ddb2896751db3580d18a104d6c7640ceaed5fe78c02c894378268ebcdab3` | 42/42; 131 PNG、136样本、3 SVG、3 HTML、1 WebM | 2026-12-19T17:16:21Z |
| a / `145756403584` | [47546570149 / 15944255839](https://github.com/riyuewuxing/PhysForge/actions/runs/47546570149/artifacts/15944255839) | `sha256:88fccace12d12a2107e416267e1b7885b645b859b4bc0fd71cd818e04ac3df6c` | `2cca36543d77029780ce3718cf5027b3a0f1d4a558e072e7363c7e4ed02c7c92` | 56/56; 176 PNG、253样本、4 SVG、4 HTML、2 WebM | 2026-12-19T17:16:01Z |

- 98/98 scoped cases：七 stock × 12 尺寸/主题的工作台、真实直接全屏和 generated Story，再加七套互动和真断网文件。307原PNG、389实际绘制时刻、7次真实SVG下载、7份断网HTML真实启动/单步/复位、3原生WebM；目标 `engine.test.ts` 确认实际发现10断言且全通过。
- 补齐原始 stock 中性而非旧调整 β：真实 η=0、β=0，114 个绘制时刻，读到 eventCount=1 和 t=1.732050807569792 s；前后真实帧括号 1.7291666666666619..1.7458333333333285 s，独立几何值 1.7320508075688776 s，速度仍（0, −0.6）m/s，电功不冒充有值。域外案真实到 t≈0.816667，实际观测点 B=0 而 E 仍有量；通过老师手柄 R=0.8→1.0 的真实按下/拖动，以及随动/地面参考系可见变化且物理 state 不变。纯磁场 case 无假感生箭头；整/槽及零阻尼保留实际机制和两组图形，没有设备性能推断。
- 通过实际两相邻示波通道转换、停住时三个数据面实际同刻、uPlot Canvas 数字秒轴墨迹、纵轴单位归属、实际公式末行由滚动触达或由真实 DOM 度量确认原已全可见、真实图层像素开/关恢复。方向与能量对照仅限库存教学状态，旧源已锁定依赖的更长物理时序未机械重做。

## STOPPED 与 Sol 接手边界

- 15个分配 stock 均有当前产品的实际证据。210/210独立 scoped cases、20真正发现且通过的目标断言、663原PNG、744实际不同绘制状态、15真实SVG、15真断网HTML、7原生WebM。PNG与 sample 并非一一对应，也不把绘制样本当编码帧数。以上报告 ID、SHA、expiry 由 GitHub 索引/作业日志回读；未宣称另验全 ZIP 每字节或逐图目测。
- 全线仅写四个独立路径：`scripts/v4-dot-overnight-cl2-induction.mjs`、`.github/workflows/v4-dot-overnight-cl2-induction.yml`、`LUNA_CL2_NIGHT_RUN_STATE.json` 和本报告。仅同一 CL1 封存 dist，零重复 Web build，目标文件切片按需构建，无生产代码、引擎、共享件、strict ledger、旧 CL2、CL4 或其它 lane 改动；无用户设备、私库、部署、main 或发布。未发现确证的本线低风险产品障碍，无必要为消耗额度重复有效证据。
- 正式严格台账保留原来 15 个未签；独立原图目审、科学终仲、无系统 CJK 环境、真实设备、BYOK 及 L3 不在本线。Sol 可直接按原 artifact 清单与最新产品差异审核，无需重跑已有效的机械检查。
