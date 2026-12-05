# PF-V4-H-M10-S3-03 — M10 最后一组共享边界问题
2026-12-04，Sol 会话簇002 Turn1；前任务 PF-V4-H-M10-02 已由状态文件明确 STOPPED 且交付完整。此任务待用户发送/确认启动；不宣称 RUNNING。复用同一个 Hydrogen 会话，非创建新 Agent。
- 起点产品 SHA `1d30bfa22e8dad8ebbee0a786d1d765b862e7213`（Sol 已集成 M10 模型及 S1/S2，共享回归 47321510461 / 47321510465 正在核查）；新独立分支 `cloud/v4-chat-hydrogen-m10-s3` 从此 SHA 创建，不修改 Sol 当前分支、此前 Hydrogen 分支、Luna、Dot、main。
- 原始交接 `docs/V4_CHAT_HYDROGEN_M10_HANDOFF.md`，只处理 S3；S1 归一化直尺/圆规/参考系和 S2 双星3D提示已由Sol实现，不重复。
1. **有限闭合高偏心率开普勒取景**。实测 v0=1.30 的远日点仅距左边缘6.12px。依据现有 orbitAnalyticalGuide 的真实有限闭合轨道，适配全屏安全区域、标题/公式/控制条、手柄标签，覆盖 v0=.7/1/1.2/1.30/1.31 及当前 closed cutoff 附近；不误把解析裁切椭圆当闭合完整轨道。保留开放轨道实时跟随、工作台、Hohmann、binary、用户手动、Story、回放、参考系、3D 等行为。不要重写物理求解器。用真实 browser viewport bounding proof、截图、同状态不改物理和手柄可达性验收。
2. **时间口径**。核查 engine.tSim/tNorm/tPhysicalS 与 shell telemetry.t 的真实对应；若显示的是演示计时（dt累计），必须标为演示时间，而非冒充物理秒或 tNorm。确认 M10 2D/3D、顶栏及相关读数一致，必要时显示实际物理时间作为独立读数，不改变数值积分。
3. **单文件导出诊断**。复现 M10 与 em-bounded-magnetic-field 的旧有 builder-mechanics-lab 泄漏检查失败，找出确切入口/共享引用/产物证据。优先报告根因与最小修复建议，暂不改全局 exporter 或其他模型；若确需广泛变更，由 Sol 审查后另行集成。
- 独占边界：仅 M10 scoped `apps/web/src/components/SimulationStage.tsx` / `apps/web/src/App.tsx` / `apps/web/src/stage/presentationCamera.ts` 及相关定向测试/脚本/专用 workflow，必要的 M10 局部辅助函数；不改 M03/M05/M06/M07 或 Luna 四模型、全局台账。共享文件非 M10 路径不得改变。Sol 在此任务期间避开这些具体路径的 M10 修改；如出现必要公共冲突，先保存并提出补丁，勿自行覆盖。
- 遵循 AGENTS.md 和状态协议，更新新分支 HYDROGEN_RUN_STATE.json（RUNNING/STOPPED/阻塞及已完成）。仅公开 GitHub Actions 作为正式验收资源；复用已验证基线，批量 build，定向边界和现有影响域回归，不重新跑已完成的全部旧任务。保留源码 SHA、真实 run/job、artifact、失败日志及交接。禁止发布、合并 main、启动 Dot 或更改其他 Agent 状态。不要把截图/CI成功当全局 strict 签收。
- 完成/可靠阻塞时写正式交付 `docs/V4_CHAT_HYDROGEN_M10_S3_HANDOFF.md` 和 STOPPED 状态。无需等待 Sol；不能观测的状态如实标注。
