# PF-V4-NIGHT-CL2-INDUCTION-20261205 · E05/E06 独立增量
状态：RUNNING（已提交 E05 一次性分片采证，本线尚无新浏览器输出）。产品候选 `453365a4279b215a0aac2802737f8b9ba1d49522`（未签收），tree `c2bab72df4534813d8b895f149c7de039f3c5151`，分支 `assist/v4-dot-overnight-cl2-induction`。旧 CL2 `edef92b442749b62e03188489fdea426e4db6692` 的原始状态为 STOPPED、all_assigned_tasks_done=true；旧任务 W01/W02/E07/E08 和 CL4 完全不写。执行任务来自 `d7a31672cf275be81e3bcaa4b8e917daf24c25c2` 的 overnight 队列，遵守 AGENTS §8–11 与状态协议。只在实时核实公开的 riyuewuxing/PhysForge 标准 Ubuntu Actions 执行，禁止用户电脑、私人 runner、认证、额外发布或部署。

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
