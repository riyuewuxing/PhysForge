# C 包最终交接：七个模型产品补丁，正式台账 +0

固定起点：c0114fb4bf07b06d05a5c2ea554562c2d7d53ddf。独立施工分支：cloud/v4-direct-astra-final-c。以 [机器白名单、逐项证据、全部 run 与归档 SHA-256](./FINAL_C_STATUS.json) 为准。该文件包含所有 13 个模型和真正未过的原始条件。**不可合并整分支。**

## 可单独采用的代码

- **六项，不含 C01：**从 `7dcb44cdfb870c04350a7316e40aa1bcdb1ccdf3` 仅提取下表除 C01 外的六个 runtime blob。该提交携带的 C01 不能代替最终 C01。
- **七项，含最终 C01：**从 `1ce8b9e3bdb6dfd8800d85d30afe34582ba196f2` 仅提取下表七个 runtime blob。相同七个产品文件对应终版科学测试 `48312918041` 及最后 C01 浏览器/B4 构建 `48312842172`。
- **独立测试三项：**可从 `6248016ab58894f7265571306a190e00b40a25bc` 仅取下面三项 test。所有 scripts、.github/workflows、诊断初稿/中间失败文件和本目录交接文件均不属于产品白名单。C 未写目标、共享宿主、SDK、主分支或正式台账。
- 整合对照：目标 `b967c00748ff5d50ee9fe7f7327e4a253940eadf`，A/B staging `7533669f52f4d2811d2e2a620264ee0c50355d2f`。逐个核对 C 目录现存文件与受影响共享文件；二者当时均未改动 C 产品基础或相关宿主。**这不是已跑过的 A+B+C 组合构建。**

| 允许路径 | 精确 Git blob |
|---|---|
| `simulations/comp-chaos-normal-coriolis/plugin.ts` | `8e1ba4fb48601bdfe3211f6daff86a584236672d` |
| `simulations/comp-rigid-rolling-slip/plugin.ts` | `92abdd99e7c8c62eb538d04d302d1b489350f490` |
| `simulations/exp-mechanics-error-lab/plugin.ts` | `7f9c46bf7454e8403c6308d12c74efb912e4ad62` |
| `simulations/mech-conical-turntable/plugin.ts` | `8c7eebec4f109470b0977f050831f1657a9ed6e0` |
| `simulations/mech-constrained-velocity/plugin.ts` | `4ab9ab43442be81e56abbcad7517db7e61565283` |
| `simulations/mech-kinematics-chase/plugin.ts` | `5bb20820e900b386bd106073c977c98573de5b20` |
| `simulations/thermo-piston-gas-laws/plugin.ts` | `e7ed46c667375f96ccb06f213eea6e8622d52697` |

测试路径（不是运行时产品）：
- `simulations/comp-chaos-normal-coriolis/normalModesClassroomShelf.test.ts` · `5052a9b0b370fc7de30496759634bdbcddda72b6`
- `simulations/comp-rigid-rolling-slip/engine.test.ts` · `f45ec69be77110832e4d288a8ef55aa50a0d25f2`
- `simulations/exp-mechanics-error-lab/tinyTapeHandle.test.ts` · `1f4f7066d79c0f234155112b4054045e40042e7a`

## 本次实际修复及物理验证

| 模型 | 原生行为与定量结果 | 实际边界 |
|---|---|---|
| M01 追及 | 390×640 的 A/B 初控不挡初始距离；x/m 离实际末刻度字符均 9.271px。双宿主真实运行：首遇 t=4+4√2，x=93.254834m；1280 双宿主对照也通过。[48309776074](https://github.com/riyuewuxing/PhysForge/actions/runs/48309776074) | 文件初态最小净距 3.836px；只签已测构图。 |
| M03 绳约束 | 390×640/844 Web，1024×768 Web/离线的本地比值字段不再挡真实投影；0.6→0.8 后左绳仍 1.5、右绳 0.9→1.2m/s。[48307852544](https://github.com/riyuewuxing/PhysForge/actions/runs/48307852544)、[48310291726](https://github.com/riyuewuxing/PhysForge/actions/runs/48310291726) | 390 离线菜单/短画布仍 HOLD；Web 展开的右栏只验证触发器，不冒充整张表单通过。 |
| M07 圆锥摆 | 390 两个 Web 尺寸、390×844 离线、1024×768 双宿主。原生质量 1→1.5kg 后 T=19.44→29.16N，θ=59.727°、R=1.29545m 不变；表单不盖力矢量、公式、标题或底栏。[48311131484](https://github.com/riyuewuxing/PhysForge/actions/runs/48311131484)、[48311620186](https://github.com/riyuewuxing/PhysForge/actions/runs/48311620186) | 390×640 离线仍 HOLD；未移动真实力学坐标或装置。 |
| T01 活塞 | 390×640/844 Web、1440×900 双宿主。初温260→280K，V=5L、p=108.088→116.402kPa，与 pV=nRT 一致；可滚至最后一个原生字段。[48310291726](https://github.com/riyuewuxing/PhysForge/actions/runs/48310291726) | 未改 P–V 轴；紧凑离线和短屏图轴/示波器整体验收仍 HOLD。 |
| C02 理想双振子 | 390×844 Web、1024×768 与 1280×720 双宿主。原生切换正/反相，x₂=±x₁，未激发模能量为 0；ω₁=5、ω₂=√45。[48308335057](https://github.com/riyuewuxing/PhysForge/actions/runs/48308335057)、[48310291726](https://github.com/riyuewuxing/PhysForge/actions/runs/48310291726) | 390×640 Web 和两种 390 离线仍 HOLD；仅此理想双振子 stock，未运行其他模块。 |
| C01 滑滚 | 390×640 离线七项定量标签由 11 组相碰降为 0 且至少 11px；390×844 Web 与 1024×768 双宿主有真正完整的可用表单。取消不改状态；μ=0.3→0.4 得 f=−7.84N、接触相对速度仍 18.4m/s、预测 t_c=1.34111s。[48307852544](https://github.com/riyuewuxing/PhysForge/actions/runs/48307852544)、[48311499244](https://github.com/riyuewuxing/PhysForge/actions/runs/48311499244)、[48312842172](https://github.com/riyuewuxing/PhysForge/actions/runs/48312842172) | 390×640 Web 默认展开示波器，以及这两个 390 离线编辑器，均不签无遮挡；短离线轮子直径仅 10.9944px（不是半径，物理 R=0.12m）。 |
| X01 纸带 | 初始和真实拖尺后 7/7 真实测点都能在合成截图对应像素找到；x₀ 不再被橙线盖住。0→5.5cm 不改 6 个力点、五组二阶差分或拟合；理论零点0.06N未采样，不等于 OLS 外推0.0472573N。[48305940250](https://github.com/riyuewuxing/PhysForge/actions/runs/48305940250) | 390×640 普通 Web 默认示波器挡 31 个科学文字框中的 11 个；真点“收起示波器”后变为 0，OLS/理论不变。全屏模型文字净空；公式卡自身需滚动 37px 并实测能到底。[48312408866](https://github.com/riyuewuxing/PhysForge/actions/runs/48312408866)。不把绕法算默认通过。 |

## 未改代码的六项与正式口径

mech-block-conveyor（4/4）、builder-mechanics-lab（6/6）、mech-dynamic-equilibrium（6/6）、mech-projectile-coupling（2/4，仅已有课堂范围）、mech-spring-separation（6/6，基础教学）、mech-collision-recoil（6/9；不扩展旧范围）。各项原始证据路径见 JSON。正式仍为 **31/42、225/256**；C 历史范围 61/66，5 个原始 HOLD 未变。此前已具成对测量的行不重复增加。本任务没有重签其他 C02 模式，没有实机 iPad/GPU/投影、BYOK、主分支、发布或部署。

## 验证、反例与整合门

- [48312918041](https://github.com/riyuewuxing/PhysForge/actions/runs/48312918041)：最终七个产品文件，7 个允许模型的 28 套、194/194 科学与交互测试，原包 `16288932591`。C02 套件只显式调用双振子。之前旧测试遗忘原有半径手柄，曾 193/194；现要求三柄精确集合、真半径、无效输入不改值，未删除组件逃测。
- [48312842172](https://github.com/riyuewuxing/PhysForge/actions/runs/48312842172)：最终产品真实 B4 两份 HTML 为 2,499,728 / 2,499,729 字节；未改硬线 2,500,000，仅余 272 / 271 字节。源 `b6871639b4309b72d5fc1227fca8715792aae7b2`，原包 `16291327057`。**组合源仍需重新生成这两份，不能根据源近似或单测代替。**
- 混合 run 红即红。48307852544 当时失败来自 M01 初态；48310291726 拦下 M07 无效放置；48311131484 拦下 M07 离线闭合触发器盖字；48311499244 拦下 C01 Web 覆盖速度文字；48312408866 拦下过短 C01 最末字段标题。各缺陷后续分别有新的独立往返证据。48306642787 的 C01 把表单挪到宿主示波器上，已撤回，不据此签收。
- 只在公开标准 GitHub runner 执行。所有 checkout 明确稀疏排除整个封存目录，构建前临时剔除 registry/catalog 条目；未读取或运行封存目录。没有动另两条在途云端会话。
