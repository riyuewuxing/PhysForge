# PhysForge V4 — 三条 Codex Cloud Luna 迁移任务（2026-12-05）
## 授权和真实状态
用户明确停止本地 B/C，剩余11模型转移至三条独立 Codex Cloud Luna；Sol 继续其他施工、科学核查、公共宿主与最终集成。仅授权公开仓 riyuewuxing/PhysForge；执行 AGENTS.md §9–11 与 docs/V4_AGENT_EXECUTION_STATUS_PROTOCOL.md；不套用 Chat 固定 Turn/时长。不得调用用户本地 MCP、设备、交互凭据，不合并 main、不部署、不发布。使用 Codex Cloud 独立环境及允许仓标准公开 runner；仓库 visibility/触发条件先核实。禁止将全部截图或大体积生成目录提交 Git；用公开 CI artifacts 或可追溯的云端证据保存。
- 共同产品集成基线：e293743fb2869f61a14ada5e40f74e7d6767a572（运行时 e8cd7fcf1096a7bb34aca1d841ae5ec19a5770e2，分支 cloud/v4-c009-t02-s02-live-lane）；不要把仅文档的 cloud/v4-visual-requalification-t02-dot 当作最新运行时基线。开工核实更新的 Sol 候选；由 Sol 统一确认共同基线，三线不擅自互相合并。
- C 本地已STOPPED，远端 assist/v4-reference-batch3-luna-c HEAD b8f32333c002dad85f1138575b146d6319141db6，产品 dee1a0cab220f786abf4c81dba12774c330458d5，基线14eb24379b727679dd964c464440b7e4ba5f5a42。读取该分支 docs/ui-reference-replica/luna-batch3-c-handoff.md 与 LUNA_RUN_STATE.json。已有17文件129断言/构建通过；根typecheck历史B4脚本错误未解决；自动145 studio/29 direct/29 Story/5交互组不能替代人工看图。E07/E08移动碰撞未修，M03未改且未完成验收。1113忽略生成文件未上传，不能假设云端已有。
- B 本地已STOPPED（用户截图），本地最新HEAD短 f6bc5451、产品短75eaaedf；未确认远端，实查 branch assist/v4-reference-batch3-luna-b 不存在。原因截图为 Git Credential Manager 可执行文件缺失。B的W02修后21/21与Vite构建是本地自报；六模型最终截图矩阵尚未完成，241个审计文件不一定云端可得。用户可从正确本地仓单次补传已提交分支，不要求继续本地施工；Agent禁止触碰设备凭据。收到B远端后读其STOPPED交接与状态，核对真实完整SHA及差异。未收到前只做不依赖B的工作、现状审计/明确未有旧证据的缺口，不把B已有成果当作不存在或从零重复；若必须重建无法回收的B成果，先向Sol报告范围与阻塞并等待决策。勿等待B而阻断C相关工作。
## 分工（独占生产目录）
| 线 | 分支（新建） | 独占模型 | 继承与优先级 |
|---|---|---|---|
| CL1 | assist/v4-cloud-luna-1-nuclear-optics | N01 N02 O01 S01 | B；优先N01双光电图说明，核N02/S01及O01完整预设；收到B后仅迁移本线文件 |
| CL2 | assist/v4-cloud-luna-2-wave-em | W01 W02 E07 E08 | 先继承C的E07/E08并修390x844 DPR2真实标签/波形/网格/多抽头重叠；再接B W01/W02，修W02无效工况提示与水池边界，保留有效/无效物理停算及交互 |
| CL3 | assist/v4-cloud-luna-3-mechanics | M02 M03 M07 | C；迁移M02/M07局部生产改动与测试；M03从实际预设/原图判定，不能因无改动标NO_CHANGE |
模型code从实际插件注册表/ledger核对。先从共同基线创建自己的分支，用三方 diff (14eb243或实际B共同祖先→旧产品→共同基线) 按拥有模型迁移生产和相关测试。禁止整体merge旧分支覆盖其他线、复制陈旧公共UI、修改其他模型、共享宿主/全局CSS/公共SDK/共享CI。公共修改需求提交独立建议给Sol。每线独立脚本、工作流、证据目录、交接及根状态文件 LUNA_CLOUD_1_RUN_STATE.json / LUNA_CLOUD_2_RUN_STATE.json / LUNA_CLOUD_3_RUN_STATE.json；不改总账及严格ledger。独立workflow只触发自己的分支且public guard；不要因每次普通提交重复全矩阵构建。
## 验收与施工
1. 读 AGENTS.md、CHAT_SESSION_HANDOFF.md、docs/ui-reference-replica/sol-model-framing-queue.md、状态协议、旧B/C任务和实际参考四图/原图规范。逐模型从实际代码列全预设、适用Story、实际交互/物理量、已有证据与缺口。明确图源不全/字体未知就不称逐像素复刻。
2. 保持 LaTeX/KaTeX，物理量、单位、符号、坐标、时间、边界、初值和真实运动正确；真实取景与原图一致，标签/公式/控件不遮挡装置，主体充分使用画布，不能单纯缩小字/隐藏内容/改变物理条件绕过门禁。测试真正DOM与Canvas文字、物理包络以及异步布局后的遮挡，DPR坐标换算正确。W02无效配置明确提示并不推进物理；E08静态禁播放只在实际证实后标NOT_APPLICABLE。
3. 实际预设完整矩阵：1024×571、1920×1080、3840×2160 DPR1 chalkboard；390×844 DPR2 chalkboard；1920×1080 DPR1 projector。工作台、直接演说、适用Story、暂停/播放/晚态/返回及各真实交互；不支持标NOT_APPLICABLE并举证，未运行标NOT_RUN。必要的手动平移/缩放/拖动不能误改原预设物理参数。优先复用同一SHA和影响闭包可靠证据，定向修复后仅重验受影响项，最终独立产品完成全适用覆盖。测试/CI绿色与视觉PASS分离；实际查看图，记录人工发现的缺陷并修复，不因0 issues而签收。所有文件记录实际产品SHA、环境、run ID、报告/图哈希及失败；禁止伪造。依赖安装优先冻结锁，云端限制如实报告，不改权限/锁文件绕过。
4. 每个独立模型完成就提交，更新状态与交接、尽可能推送本线独立分支；产品提交后记录其真实SHA，不制造频繁心跳提交。仅本线工作包，勿擅自扩大到其他项目。能继续的先做，遇阻切换独立任务，不长时间空等，不因一次PASS停止。最终列逐模型完成/部分/阻塞，给Sol可复验的证据和剩余。云端额度/时限/认证阻断前尽可能保存，状态 STOPPED，all_assigned_tasks_done 据实。
## Sol 追踪与交接
新三线均为 ASSIGNED / NOT_OBSERVED，未代用户启动。开始、关键检查节点、结束前按真实 GitHub refs/状态/commit/diff/CI 查询；每条线状态文件记录 schema_version,agent,branch,task_id,status,updated_at_utc,latest_product_sha,last_evidence,completed,remaining,all_assigned_tasks_done,stop_reason,next_action。每完成独立模型增量更新。RUNNING仅最后自报，不把提交间隔视为停止；无远端或权限/证据不一致标UNKNOWN；仅有STOPPED或用户确认后评估交付与续派。若云端无法push，保留可应用patch/PR及产品SHA，明确未远端交付并通知用户；不能假定Sol能看到Codex云端内部工作区。Sol同步维护总账，复核实际产物后集成，独立施工不中断。严格155/258历史台账不因阶段完成提升。普通Chat不在消息结束后后台追踪。

## 最新调度补录（覆盖上方初始等待条件）
- B 已实际收到：HEAD cd0045963d66f92439571f983775176950c7732f，产品75eaaedf99d332a9c2bd5f5a1fe02bb7aadc362e，STOPPED，交接与状态可读；CL1/CL2 不再等待B。
- 用户明确确认三条云端会话已启动。Sol Turn3实查三个远端分支均存在；CL1 HEAD 3e65d608 自报RUNNING，CL2/CL3目前仅共同基线可见，尚无已核状态文件。三线11模型独占不变，不重复派工。实际后续状态以各线最新状态/提交为准。
