# P03 阶段进度与恢复点

状态：**运行中，非最终候选**；隔离分支 `cloud/v4-sol-closure-p03-20261210`。集成源码检查点 `939c4a3f1ca3bc4e6f11daefde19f43e581ff8f6`（包含 E10 候选试验，尚未采纳）；原候选 `16a3bbb1e474e58b43083af2e784880eebf88597` 保留。不合 main、不部署、未改正式准入。

|工作单元|状态和可恢复证据|
|---|---|
|42 套可识别模型、256 个库存预设|[P03 三线逐键对账](STOCK_RECONCILIATION.tsv)；P01 20/150、P02 22/106，交叉 0、遗漏 0；S03 另外 2 个只保留计数，不读取或执行。行级旧状态不迁移到新源码。|
|Vault 跨标签忘记与历史读取竞争|[两路径真实修复](VAULT_NATIVE_RECEIPT.md)，公开跑次 48530655739，原失效及两处修复均有真实浏览器证据。|
|Web 键盘原生展开|产品 `3ddebbd45854f01c65d52eb2bbccdaa310472377`；[48531497762](https://github.com/riyuewuxing/PhysForge/actions/runs/48531497762)，B4/E10 三个 disclosure Space 真实绿；页面及播放专用热键不回归。|
|E02 联版|[手动相机双端清障](E02_MANUAL_NATIVE_RECEIPT.md)，最新真实集成 [48534898408](https://github.com/riyuewuxing/PhysForge/actions/runs/48534898408)；真滚轮、平移、独立 εr/U₀ 点击、应用、Escape、物理值。|
|已知模型源 intake|[P01 B3/E10](P01_INTAKE_01.md)；[P02 M10/N03/T02/M08](P02_INTAKE_01.md)。联合回归必须再按最后源码核验。|
|包体|联版 Web 临近基准 [48533848731](https://github.com/riyuewuxing/PhysForge/actions/runs/48533848731) 根/子路径各 648 文件、gzip 349,454/349,463 B；精简后的同源测试 [48534898408](https://github.com/riyuewuxing/PhysForge/actions/runs/48534898408/artifacts/16400612895) B4 两件 2,499,920/2,499,921 B；实际原件 SHA 已验。|
|授权 L3 门禁|首次 202 文件发现 202、1187 通过、7 红，均定位模型负责；当前集成 206 个授权文件复验正在执行。S02 原 canonical 三个混合夹具 TS 红灯保持，合法独立作用域不替代原红。7/10 授权 SceneDSL、5/6 包/16 题、隔离 Vault 42/7 + 原 43 拒绝真实读回。|
|UI+性能|四旗舰真实同尺寸先验对照 4/4、正式 **0/4**。共享 E10 几何裁剪实验 [48534464087](https://github.com/riyuewuxing/PhysForge/actions/runs/48534464087)：两尺寸真全幅重画与局部六状态 PNG 字节一致，ABBA/BAAB 正在量实际帧率与绘制负载。SwiftShader 不代表真 GPU。|

历史冻结 `176/258`，双端 `225/256`，整模候选 `32/42`，历史尺寸屏 `296/344`，均**非 V4 总进度**。实体 GPU/iPad/投影、真 BYOK/CORS、S03 和受限 S02 不冒签。继续处理 P01/P02 新增真实交付、候选优化仲裁、最新同 SHA 的浏览器矩阵/导出/PWA/副屏/BYOK 模拟并出最终联合回执；本文件更新不停止施工。
