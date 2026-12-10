# PhysForge V4 · Sol 联合发布候选

**实测固定产品 [`16a3bbb1e474`](https://github.com/riyuewuxing/PhysForge/commit/16a3bbb1e474e58b43083af2e784880eebf88597)** · [公开验证 48499142300，5/5](https://github.com/riyuewuxing/PhysForge/actions/runs/48499142300)。候选分支 `cloud/v4-final-astra-p03-20261209`。**未进入 main、未部署、未打标签、未正式发布。**

|本次真实完成|实测范围|
|---|---|
|**E10 有限螺线管**|同一标准 runner、同一课堂、各181个真实 RAF，保留每一场线、线圈、材质和分辨率。720p **9.30→14.86 Hz**（p95 133.4→83.4 ms），1080p **4.47→5.73 Hz**（p95 233.4→216.7 ms）。同一状态局部与全幅重画 **12/12 原 PNG 字节一致**。另通过原生相机、4K复位和双向3D/2D（33条场线、10个线圈不变），六种尺寸×双主题 **12/12**。这些专项原件实测在 [`3ae971703566`](https://github.com/riyuewuxing/PhysForge/commit/3ae9717035661c0cf8c98b252b940b951d8abac8)，最终仅另外接纳 W02 局部，无 E10 或共享运行时代码差异。[帧率/无损原件](https://github.com/riyuewuxing/PhysForge/actions/runs/48497209134) · [相机/尺寸原件](https://github.com/riyuewuxing/PhysForge/actions/runs/48498232480)。**仅 SwiftShader 软件，未达 60 Hz，不能外推到实体 GPU。**|
|**W02 双缝边界**|终于把 `a=d` 画成「两缝相接」，没有假称开口重叠或推进求解。Web 与真正断网 HTML 在 1024×571、390×640 实测 **4/4**；公式与真实画布一致，最窄已测间距约 **6 CSS px**，恢复到 `d=22` 后可用局部波源入口重新出现。该 [原 HTML 与实图](https://github.com/riyuewuxing/PhysForge/actions/runs/48499142300/artifacts/16378992297) 2,196,265 B。只集成 P01 的四个模型内文件，不动 FDTD 引擎；未接纳无实测收益的栅格优化实验。|
|**构建、回归、离线**|根路径和 `/PhysForge/` 各 **648 文件**，独立重算 ZIP、CRC 和全部清单。入口 gzip **349,325 / 349,341 B**，低于 350,000 B；七包构建、Web 类型检查、三份测试实际发现 **13/13**。PWA 真实关网重载、Vault 新记录和 ZIP 导入导出 **9/9 × 2**。[B4 两份原始 HTML](https://github.com/riyuewuxing/PhysForge/actions/runs/48499142300/artifacts/16380790937) **2,499,900 / 2,499,901 B**，离 2,500,000 B 还余100／99 B，前后内容哈希不变。|
|**原金图**|[四组同 SHA 对照](review/SOL_JOINT_GOLD.md) 全部亲看，11 张浏览器原图核 SHA。**4/4 已比较，0/4 逐像素签收。** B3 比较可量化：参考画出的入射／折射角约 **57.8° / 39.6°**，其标签却写 35.0° / 59.4°；实际画出的约 **34.8° / 59.5°**，吻合真实光路。E04 保留安培力方向和真实曲线，B2 保留 MNA 接线及量值，E10 保留真实场线、线圈与必要图例，不能为像素复刻替换数据。|
|**其他专项补验**|固定旧联合产品另外补到 **11 个安全测试文件 32/32 条断言**与实际双窗教师副屏 **8/8 × 2**，主屏关掉后副屏旧控件失效。[实测](https://github.com/riyuewuxing/PhysForge/actions/runs/48497709842)。P02 在同一旧产品的 T02/N03/Bohr/C03 **20/20 定向**，[独立原件](https://github.com/riyuewuxing/PhysForge/blob/7721b90734390ca33e1faaefc1efff2edc44b527/docs/final-parallel/final-astra-p02/SOL_CONTINUATION.md)；无运行时变更、无历史入账。这些不是在新 SHA 又运行的证据。|

**正式门禁未签。** 原未授权 S02 混合夹具保持原状，旧 canonical 红灯没有被此定向绿灯覆盖；S03 从未读取、检出、构建或运行。此前标准尺寸矩阵是 296/344：另有40格受限场景第二表面未跑、8格 S03 隔离。iPad、投影仪、真实 GPU、真实 BYOK/CORS 仍 NOT_RUN；已通过的模拟 BYOK 不等于上线门禁。专项历史仍为 **32/42 整模候选、225/256 历史双端、176/258 正式冻结**，本次没有新增整模、认证或发布，不将这些数字当项目总完成率。

[机器回执及文件指纹](SOL_INTEGRATION_PROGRESS.json) · [此前联合候选记录](RELEASE_CANDIDATE.md) · [恢复入口](SOL_HANDOFF.md)。
