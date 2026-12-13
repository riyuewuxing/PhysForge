# 独立线终交接

**CLOUD_DELIVERED_WITH_BLOCKERS**。集成者 A01，独立裁定 A02；产品 `dced19b9e5da29dda8fda5b8b4cf30eb2d828784`。A02 的最后程序性审核版本 [2e54cfff5b0b49a1d5ec9817474ee238cffc8cc6](https://github.com/riyuewuxing/PhysForge/commit/2e54cfff5b0b49a1d5ec9817474ee238cffc8cc6)，之后为交接说明。审核先在隔离证据副本运行，再从上述远端提交精确提取 39 个本线路径复跑，输出和 AUDIT.json 一致；不运行他人输入、产品或总仓。A01 依此版复核后另在 f0d5dabf 记录其集成结论。

- 取产品：[最终 Web 49101350843](https://github.com/riyuewuxing/PhysForge/actions/runs/49101350843) #16670852346，双入口；[原单页 49099240395](https://github.com/riyuewuxing/PhysForge/actions/runs/49099240395) 六原件按 [门禁指纹](pins-c9d3aa50.json) 的 native-0…3、native-limit、native-fixed。引用 A01 的 [成品套件配方](https://github.com/riyuewuxing/PhysForge/blob/33baa98ace5e99eb5256100f0bc9dbde410cb27a/docs/final-parallel/astra-autonomous-evolution-20261213/delivery/a01/PACKAGE_RECIPE.json)。仅在先校验、明确操作授权和全新隔离环境下使用。物料依赖与重算均见 [最终报告](FINAL_REPORT.md)。
- 取证据：[原 5+21](source.json)、[A02 及 A01 归档身份](EVIDENCE_INDEX.json)，同名私有包先核 SHA，按编号索引追指定的 ZIP、构建、runner、脚本、参数与产物。原件已保全，过期网页不是唯一恢复点。
- 看裁定：[每课](FINAL_CLOSURE_LEDGER.json) 以 model/preset 键索引，`AG` 展开至 profiles，所有行同时受 [全局门和子限制](FINAL_GATE_MATRIX.json) 约束。原旧 220 中无待定的最终宿主和待复核状态，绝非新增 220 个正式准入。可复核 `python3 audit-final.py . --challenge`。原签字、总数、门禁、坏样本与红灯不接受替换。
- 下一责任：[设备/实投/BYOK/正式审批及回退](BLOCKERS_AND_LOCAL_ACCEPTANCE.md)。原混合类型门、Vault 43、B4 原 pin、软件 60 Hz 不由授权子集代签。未授权不恢复受限内容、不触发通用流水线、不合并、不发布。若产品再变，更改触及的域须重新实测；本次裁定的 subject 不能改指向新 HEAD。A02 没有其余已知仍可合法执行的工程或验收任务。
