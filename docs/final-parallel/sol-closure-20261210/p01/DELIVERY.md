# PhysForge V4 · P01 固定任务交付

**P01 模型内可执行项已完成；这不是 V4 的最终签收或发布。** 行为、物理、画面原件与限制逐项记录。P03 在其独占联版上进行统一回归、全局门禁和最终交付。

- [150 原键台账](CLOSURE_ROWS.tsv)：20 套模型，150/150 个原始键有独占归属、授权状态和证据口径。135 个已获准课堂入口、132 历史双端直接记录、15/20 整模直接候选、106/150 冻结正式签收是四种不同口径，**本轮新增正式签收 0**。B1 四键、N01 五键、S01 两键、S02 四键原封不动保留限制；E03 三个 CRT 只有 t=0 静态，不晋升。
- [机器收据与文件清单](FINAL_OWNER_HANDOFF.json)：P03 联合提交 [`ead903d66afa0b943949b015ad1926ae67e99ed8`](https://github.com/riyuewuxing/PhysForge/commit/ead903d66afa0b943949b015ad1926ae67e99ed8) 中，预期 23 个 P01 模型文件逐 Git blob 对齐 23/23。在 P03 最新 cold camera 候选 `01cd7b5699750cc77a4df476de16a73c95c0b817` 中仍无这些文件的变化。模型进样六个浏览器 lane 均通过（[48537591035](https://github.com/riyuewuxing/PhysForge/actions/runs/48537591035)）；同一工作流旧导出仍因为共享 E10 冷启动没有真实中间帧而红，没把其中可复用 model lane 称联合通过。共享摄像机复验由 P03 保留。
- [B3/E10 直接交互](B3_E10_NATIVE_BROWSER_RECEIPT.md)：B3 V2 canonical 所有断言及真实两宿主的入射、全反射、焦平面操作，E10 真粒子 ray hit 初始 q/m 往返与真实推进，均留图和原始读数。E10 低收益试验缓存已经撤回，不以 SwiftShader 假充实际 GPU。
- [E01/E04/E05/E06/O01/E09 源与证据](STOCK_GRID_NATIVE_RECEIPT.md)：原 16 个活动控件偏离库存问题均关闭，原 669 字段分母不变；两宿主 26 个实际有理步进动作与 6 个精确解析谐振动作全部通过，45 canonical 文件 279 断言与两个明确 fixture 16 断言。E02 依 P03 最新公共布局实际双宿主通过；E01 18 CSS px 局部触控差异经 P03 原注入真实证实和修正。
- **S02** 只在两个许可能力运行：紧凑 Hall 的 d 与极性，紧凑 Flow 的 D、U、Q 在真实断网编辑中按各自方程变化并还原。[Hall](https://github.com/riyuewuxing/PhysForge/actions/runs/48536136440/artifacts/16401650266)；[Flow](https://github.com/riyuewuxing/PhysForge/actions/runs/48536602080/artifacts/16401450847)。旧混合 canonical 明确保留原限制，不改或运行非许可模式。
- **W02** 两个真实宿主中实际点击运行后，相接几何仍拒绝求解；恢复物理隔开后完整运行（581/195 真实绘制场帧，5 个同阶全屏读数逐值相同，屏先因果地静止，达到平均门槛后非零，随后确定性停止清空）。[实际录屏、PNG 和原场采样](https://github.com/riyuewuxing/PhysForge/actions/runs/48537654289/artifacts/16403210800)。此处不以物理场帧数冒签 60Hz 硬件性能。
- **保持原限制**：P03 的联合 A–G/L3、四旗舰正式签收、真实 GPU／设备／投影／BYOK、S03 排除、外部发布权限都不由这一支自动满足。没有合并 main、部署、打标签或正式发布。

如联合源码发现新的模型内回归，以 `f5e3feca1f19d2fadf20b11c6354d48b2ed5d40b` 为可恢复证据检查点，按原目录所有权定向修复，不重新生产已证实的图/录屏或把阻塞项刷成绿灯。
