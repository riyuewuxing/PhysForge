# P03 Sol 完整交接

- 最后可审候选产品 `16a3bbb1e474e58b43083af2e784880eebf88597`；证据执行源 `9e089e77fa97281ea237600ae8ed3b269cff6114`；标准公开 runner [48499142300](https://github.com/riyuewuxing/PhysForge/actions/runs/48499142300)。本交接提交仅文档和四张 JPEG 对照。
- 先读 [候选决策与范围](SOL_RELEASE_CANDIDATE.md)、[机器原件清单](SOL_INTEGRATION_PROGRESS.json)、[实际金图](review/SOL_JOINT_GOLD.md)。早期工作区和 exact product `2839844` 保留 [原回执](RELEASE_CANDIDATE.md)。
- W02 只集成确认的四个原始 blob；任何复验先看 engine 原始 SHA 不变，再区分无效相接和有效恢复。E10 实测同机软件的帧率加速不能赢得 60 Hz 或物理设备资格；再改共享 3D 后重跑原始视图和真实相机。
- 正式冻结量和隔离完全保持。原 mixed S02 夹具未触碰，S03 不得读取、检出、运行或借改配置“变绿”。后续正式签收必须区分像素设计争议、真实设备和凭证/部署权限；当前无授权发版。
