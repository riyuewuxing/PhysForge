# PhysForge V4 最终联合发布候选：授权施工完成，正式封板未通过

冻结产品 [`8361aed95767a994fab2b07c71b775249c97bbe8`](https://github.com/riyuewuxing/PhysForge/commit/8361aed95767a994fab2b07c71b775249c97bbe8) · [独占分支](https://github.com/riyuewuxing/PhysForge/tree/cloud/v4-sol-closure-p03-20261210)。**没有合并 main、部署、打标签、发布或新增正式签收。** P01、P02、P03 可执行的已确认工作都已纳入或据实结清；对不获准/缺少设备的项目没有改门禁。

## 实际交付

|范围|经过核实的结果|
|---|---|
|模型与操作|按原清单对账 42 套、256 预设，P01 20/150、P02 22/106，无重复遗漏。精确接纳 P01 23、P02 9 个对应所有权文件。实测清除 E01 18 px 双端触控分歧、E02 390×844 手动相机按钮拦截和编辑遮挡、T02 交叉温区错误跳值、M10/N03 画面说明压图。B3 真折射/TIR、E10 原生初始数值及 E09 精确谐振没有为对齐滑块被舍入。W02 双缝相接拒绝实际播放，重新分开后连续波场、屏幕采样、暂停/复位在真 Web/断网端均有原件。|
|共享工程|Vault 文件读取竞争和跨标签锁定、Web 原生摘要键盘、E04/E10 2D→3D 冷渲染跳过动画已修。两根真实中间 WebGL PNG 共8张，证明不是只读 DOM 进度。两路径 PWA 各9/9、教师双窗各8/8，PNG、WebM、SVG、TikZ、白板 PNG 均是实际产物。[互动与构建](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119457) · [PWA/副屏/E04原件](https://github.com/riyuewuxing/PhysForge/actions/runs/48539919753)|
|静态/内容|实际发现 206/206 文件、1,209/1,209 条断言；获准的类型、7 场景、5 教研包/16 题、42 模型隔离 Vault 和 7 真 ZIP 通过核查；S02 原 canonical 仍有 3 条混合夹具 TS2322 红灯，有单独原件，不用定向绿代替。[正式授权下的静态原件](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119545)|
|包体与真断网|最新根和 Pages 产物各648个文件，逐文件 SHA 在原包独立重算；主入口 gzip `349550` / `349563` B <350,000，B4 `2,499,920` / `2,499,921` B <2,500,000。42 个许可代表 HTML 每个真断网打开并重载，84 原图核验，单文件 2,171,959–2,499,920 B。[根产物](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119457/artifacts/16401862794) · [Pages 产物](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119457/artifacts/16401298527) · [断网产物](https://github.com/riyuewuxing/PhysForge/actions/runs/48538994766)|
|视觉|原授权 296/344 四尺度格有真实图，另 41 个受影响预设在两个视口、两个主题、两种表面复验 328 图，汇总去重 1,224 格，153 页联系表；最后源码 E04 增量 24 图、E10 4K 相机五状态另有精确原件。四旗舰 4/4 实对照，逐像素正式 **0/4**。[联系表](https://github.com/riyuewuxing/PhysForge/actions/runs/48538736087/artifacts/16403247184) · [最后四旗舰 11 原图](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119457/artifacts/16401802985)|

E04 仍保留真实轨道、电流、安培力及实波形；B2 保留实际电路拓扑与工作点；B3 原图画线与标签角度冲突，现画实际约 34.82°/59.53° 而非照抄图形；E10 留下实际线圈、磁力线及可访问图例。关键界面沿用已认可尺寸；不能为了表面一致隐藏科学读数或降低模型画质。

## 正式封板边界

- **正式仍 176/258，新增 0；** 32/42 整模直接操作候选、225/256 历史双端，均是专项历史，不是 V4 总百分比。受限/未签均逐账保留：P01 15、P02 16 当期不运行范围（部分历史有证据），S03 另外两键只留计数，从未检出、构建或运行。未授权混合 S02 夹具未改；Hall/Flow 合法窄范围独立完成。
- **未实测实体项目**：实际 GPU、iPad、投影、真实 BYOK/CORS。E10 软件渲染未达 60 Hz，试验虽 12/12 逐像素相同，却没有实质帧率改善，因此未采纳。不能以软件或导出监测冒充设备通过。
- **发布授权**：四旗舰最后签收和实际发布由有权人决定。现有普通 main PR 会启动未隔离 CI，因此没有新开该 PR；只交受保护的候选分支、构建、原件和审阅入口。

[最终门禁 TSV](FINAL_GATE_MATRIX.tsv) · [JSON](FINAL_GATE_MATRIX.json) · [逐预设对账](STOCK_RECONCILIATION.tsv) · [原件与依赖清单](FINAL_SOURCE_AND_ARTIFACT_INDEX.json) · [最终交接](FINAL_HANDOFF.md)
