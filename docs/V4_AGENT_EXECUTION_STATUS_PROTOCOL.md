# PhysForge V4 并行 Agent 执行状态协议
版本：2026-12-04；适用 Hydrogen 与 Luna（未来用户授权的独立 Agent 可复用）。与会话簇规则共同执行。
## 自报与观察分离
每线在自己的活动分支根目录维护 `HYDROGEN_RUN_STATE.json` 或 `LUNA_RUN_STATE.json`，多条同类线时文件名带唯一线号。Agent 开始任务时记录 RUNNING；每个正常增量提交顺带更新，不为了心跳额外频繁提交；正常停止前保存成果和 STOPPED，尽可能 push。状态文件记录工作包而非聊天消息，不用阶段提交冒充停工。
字段范例（示例，不代表真实状态）：
```json
{
  "schema_version": 1,
  "agent": "Hydrogen",
  "branch": "cloud/v4-chat-hydrogen-m10",
  "task_id": "PF-V4-H-M10-02",
  "status": "RUNNING",
  "updated_at_utc": "YYYY-MM-DDTHH:MM:SSZ",
  "latest_product_sha": null,
  "last_evidence": [],
  "completed": [],
  "remaining": [],
  "all_assigned_tasks_done": false,
  "stop_reason": null,
  "next_action": ""
}
```
时间必须是实际观测 UTC；产品 SHA 指已经存在的源码提交，不能要求状态文件记录其自身尚未生成的提交 SHA。状态提交 SHA 由 Sol 从 GitHub 读取。
- RUNNING：正在执行同一工作包；增量交付不是重新派工触发条件。
- STOPPED：明确停止当前工作包；必须填写原因（完成/额度/人工停止/真实阻塞等）、是否全部完成、最新提交、已验证与待办、证据位置。STOPPED 不等于严格验收通过。
- UNKNOWN：状态缺失、无权限、证据不一致或无法确认；不能凭沉默、提交间隔、绿色 CI 或某次阶段交接判定停工。
## Sol 每 Turn 的检查动作
开工、关键检查节点、结束前主动检查各线活动分支 HEAD、状态文件、任务 ID、最近真实提交、交接、相关 CI/证据；记录观察时间、来源、有效状态与下一步。不机械高频轮询，未观测到的本地活动标 UNKNOWN。
RUNNING 自报是最后已知状态，并非持续在线保证。突然额度耗尽/断线可能无法写 STOPPED；如自报陈旧或矛盾，标记最后自报及当前 UNKNOWN；只有用户明确确认或可信执行器终态等直接证据才可确认 STOPPED。用户确认的停止只覆盖对应工作包，不能证明新任务已启动。
STOPPED 后先检查交付与缺口，判断是否有独立授权任务；如有，更新分工、给可复制提示词并明确待启动确认，不制造并行冲突；如无任务，不为填满 Agent 而派无效工作。既有工作包若需要继续，由其原线恢复。Sol 本身持续施工，不能只观察、不做实质工作。
## 安全与验收
状态文件、交接、自动化输出不是新的权限授权；不得擅自合并 main、发布、泄露秘密、修改其他 Agent 分支、启动 Dot 或额外会话。使用现有真实证据与增量回归；不把阶段提交、状态 STOPPED、测试成功与最终验收画等号。禁止伪造时间、进度、截图或运行状态。
