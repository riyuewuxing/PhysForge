# PhysForge V6 第十二轮验收与下一批施工单

2026-12-22 · 反重力执行 · 写手候选 `writer-r11-final-20261222-2034` · 独立复验 `codex-r12-20261222-2117`

**接收本批可用增量，S4/S5 继续推进。** 先修 A 的两个教学读数，B 的独立模型立即推进。C 随对应功能一起做。无需为每个小问题单独交批。S6 尚未到冻结终验阶段。

## 已接收的范围

- [C09 48 组逐步守恒](../../artifacts/v6/codex-r12-20261222-2117/gravity-sweep.json)及[独立 RK4 对照](../../artifacts/v6/codex-r12-20261222-2117/gravity-reference.json)通过。等质量近遇 0.04 能量相对误差峰值 4.010×10⁻⁶，最差组合 7.846×10⁻⁶。关闭上轮近遇能量阻断。保留现有守恒、事件括区和收敛回归。
- [五静态默认入口 60 行、力合成常规四预设 24 行、O01 数值小屏 22 行](../../artifacts/v6/codex-r12-20261222-2117/r11-targeted.json)及[数值大屏 44 行](../../artifacts/v6/codex-r12-20261222-2117/numeric-large.json)均过。O01 另有[符号 66 行](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/preflight/report.json)。力合成静态禁播及原 F₂ 遮挡整改接收。
- 离线从 16 增至 24 件，20 个实验共用 18 个模型均可离线进入对应预设。总控在独立断网环境逐个切换、调参、复位，14 项运行、6 项静态锁定。见[原始操作](../../artifacts/v6/codex-r12-20261222-2117/lessons.json)与[C07 另一宿主补测、J10、C09、C10](../../artifacts/v6/codex-r12-20261222-2117/followup.json)。这项接收限于入口与基础操作，逐实验教学、手柄与跨端数据继续做。

## A · 先消除教学误导，随同两模型补齐展示

1. **三体时间。** `comp-three-body-gravity` → `close-encounter-event`，三质量均 1，碰撞半径 0.04，外步 1/240。1–3 接触时 t* = 0.874667980677，按[规格](../../simulations/comp-three-body-gravity/PHYSICS_SPEC.md) T₀ = 5.02264289×10⁶ s，约 50.8466 天。[网页](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/edges/c09-halt.png)写 0.87 s，[单文件](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/followup/C09halt.png)写 0.875 s，横轴也标秒。沿用唯一物理时间轴，从模型尺度声明派生显示单位，核对顶栏、坐标轴、游标、事件、演说、数据导出与回放。明确 t* 和换算值，不改积分步长，不引入第二计时器。实测暂停、再次单步、复位及质量改变。区分轨道全局误差、事件括区误差、显示舍入。
2. **三体布局。** 同上改质量为 3、3、2，约 t* = 0.78903700214 首碰 2–3。[工作台](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/cm-check/c09-halt.png)的 m₂ 与质心文字相交 37.81×8.82 CSS px，[演说](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/cm-check/c09-speech.png)相交 42.54×9.98。等质量时质点还会盖标签。按实际变换统一放置文字和引线，避开质点、轨迹、十字和其他读数。保留 m₃=0 和非零对照。
3. **零合力。** `tb-b1-force-composition` → `parallelogram-60`，两分力 10 N，拖到 180°。[网页](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/bounds/force-180.png)、[离线](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/cm-check/force-offline.png)显示合力为 0 N、偏角 0°。零向量没有确定方向。规格、测试先行，保留有限数值，提供明确的方向有效性，所有消费方显示无定义或不适用。固定钉 A 与 O 相交 8×4.27 px，演说 9×5.25 px。合并重合锚点标识或引线分开。测 0°、90°、175°、180°，180° 另测两力不相等的正反方向，实际拖动两支测力计再复位。
4. 两模型演说在 1280×720 公式可视宽 198 px，角动量式 276 px、[合力数值式](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/bounds/force-speech.png) 297 px，需横向滚动。按数学语义分行或自适应卡宽。两主题三视口看完整公式、图内文字和数据，用最终字体实测。证据见[三体](../../artifacts/v6/codex-r12-20261222-2117/cm-check.json)与[力合成](../../artifacts/v6/codex-r12-20261222-2117/bounds.json)。

总控实拖复现可直接使用[这一组输入](../../artifacts/v6/codex-r12-20261222-2117/drag.json)。1280×720 下，先将蓝色箭头从 (556,378) 拖至 (588,378)，再将绿色箭头从 (501,284) 拖至 (447,248)。[结果图](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/drag/green.png)合力 17.69 N 正确，θ=90° 文字压在合力箭杆上。保留手柄反算，统一处理角标与箭杆的避让。

## B · 推进下一组 7 个模型，离线 24 → 31

[交付差集](../../artifacts/v6/codex-r12-20261222-2117/control-delta.json)的 missing 列出尚缺的 69 个规范 ID，nextPresets 列出本组 45 个预设。总控已完成[网页小屏初筛](../../artifacts/v6/codex-r12-20261222-2117/next-scope.json)。按[规程 §6–7](ACCEPTANCE_AND_HANDOFF.md)逐件单目标构建，检查实际模块图和字节，冷开 file://，拦截并记录所有 HTTP(S)，逐预设与网页同参比较时钟、手柄、公式、图表、关键量与复位。新批独立保留原件和哈希。

| 规范 ID | 预设数 | 重点操作与判据 |
|---|---:|---|
| builder-circuit-mna | 9 | 静态混联分流、电表与灯泡，再切 RC 充放电，比较支路守恒和时间常数 |
| em-transformer-grid | 7 | 改匝比和负载，核对功率收支、开路、零功率与不可达工况 |
| modern-photoelectric-compton | 9 | 截止频率两侧、同频变强度、反压截止与 0°/180° 波长变化 |
| modern-nuclear-recoil-decay | 4 | 反冲动量、衰变计数、确定性复现。半衰期能运行，静态比较不空走 |
| exp-electrical-error-lab | 4 | 实际切电表与接法，核对读数、偏差方向和量具分度 |
| builder-optics-ray | 6 | 临界角两侧、全反射与扫描、薄透镜焦点，区分静态、扫描和计时 |
| em-induction-double-rod | 6 | 双杆动量、焦耳热和机械功，核对方向、速度和单杆电容极限 |

混联预设 `series-parallel-branches` 可直接复现。[实图](../../artifacts/ui-audit/v6/codex-r12-20261222-2117/mna/series-parallel-branches.png)写静态、禁止播放，却打开空示波器提示运行，1280×720 可见 83.486%，[五种进入顺序](../../artifacts/v6/codex-r12-20261222-2117/mna.json)一致。12 V、内阻 2 Ω，4 Ω 串联 6 Ω 和 3 Ω 的并联组合，干路 1.5 A，支路 0.5 和 1.0 A。按稳态比较处理，检查 `useClassroomStore.ts` 的 series-parallel-dynamic、插件声明和切预设逻辑。调阻后即时更新，静态默认收起示波器且 ≥85%，保护 RC 暂态。脚本不得依据 scopeOpenSvg 下调门槛。

## C · 验证与交回

- `verify-r11-new-slices-offline.mjs` 仅找单一 select，[8 项结果](../../artifacts/v6/codex-r12-20261222-2117/new-slices-offline.json)的 presetChecks 全空，C09 只读到 1.429 s。用正式实验映射及实际按钮 data-preset-id、C07 的 preset-select。C02/C04/C05 对应 chaos-double-pendulum、coupled-normal-modes-beat、coriolis-rotating-disk。逐项验证宿主 ID、预设、模式和参数快照、真实变化、数值和复位。故意删控件或换错 ID、漏模式、空检查、碰撞不停都要被拒绝。保留 [R11 D](R11_WRITER_EXECUTION.md) 未完的负例与候选绑定。
- 总控已修正 `scripts/v6-matrix-728.mjs` 读取 layouts、opticsExtraLayouts、ok 与 presetCoverage 下的公式结果。[修前漏掉 4 项](../../artifacts/v6/codex-r12-20261222-2117-red-negative/matrix-93x8.json)，[修后全部识别](../../artifacts/v6/codex-r12-20261222-2117-green-negative/matrix-93x8.json)。保留修正。将该负例接入真实汇总路径，加普通入口通过、扩展失败和异批隔离。专项报告、几何和人工判定须按同一候选关联，保留原始自动结果，缺证据列 NOT_RUN。
- 按 [R5 F 表](R5_WRITER_EXECUTION.md)补 C02/C09 在网页和离线的定量操作、手柄、图表与导出。可复用[双摆独立参考](../../artifacts/v6/codex-r12-20261222-2117/chaos-reference.json)。同步逐项处理 98 个待核参考，列本批处理 ID 和余项。
- 遵守 AGENTS §8。先定向回归，再按依赖影响域与 [R9 自测](R9_WRITER_SELFTEST.md) 跑新批，复用同源不受影响证据。禁止覆盖旧件、改冻结 index.css、放宽阈值或压缩文字掩盖问题。更新写手日志及进度账本，分开写新增能力、实测结果、未跑和受阻项。遇阻保留证据继续其他组。未经授权不提交、不推送、不合并、不部署，不自行封板。
