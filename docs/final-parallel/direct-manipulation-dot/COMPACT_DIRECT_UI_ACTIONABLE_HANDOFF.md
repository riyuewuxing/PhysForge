# 紧凑屏直接操作：UI 集成边界与验收交接

本文件仅聚合独立原证据，不修改产品、台账、正式准入或已签收数量。共同产品基线 `7c15d83a0d898798d590fa0aa914c2d84d22672d`；精确测试源见各行。所有尺寸均为 CSS px，DPR 1；适用范围仅下列课堂场景。T02 由独立线持有，不在本交接中认领。

## 四类证据：不要当作同一种故障

| 具体情况 | 实际证据与表现 | 范围及未验证 |
|---|---|---|
| B1 场区 owner 在抽屉后仍可被键盘聚焦 | [run 48295370943 / artifact 16280435158](https://github.com/riyuewuxing/PhysForge/actions/runs/48295370943/artifacts/16280435158)，测试源 `dc7f49f10a0bfc884d7efa4680e24067e71215ba`；单一静态 `misconception-lorentz-work`。390×640，先较大窗口选定再缩小。file 按钮 rect x=102.97–166.98、y=254.95–284.95，Tab 令其 active，但中心的顶层 DOM 是预设抽屉按钮而非 scene owner。Web 端 16 次 Tab 可达、owner 顶层，Enter 打开/关闭，时间和相机不变。 | file 测试时抽屉确实打开，但初始/缩放何者导致打开未确证；不能声称默认状态必然遮挡。不是图中科学文字被 popup 盖住的证据。file 的默认关抽屉行为、图片视觉独立复核及实体触屏未验证。另见 [B1 检查点](https://github.com/riyuewuxing/PhysForge/blob/05e9f82d9e3ab4c34cad800161c583130c25016a/docs/final-parallel/direct-manipulation-dot/B1_COMPACT_KEYBOARD_HOLD_CHECKPOINT.md)。旧 [48294431352](https://github.com/riyuewuxing/PhysForge/actions/runs/48294431352) 中焦点停在按钮时 Escape 不关闭；组件只在 popup 内处理 Escape，不能把该观察当作既定承诺或用 Enter 路径抹去。 |
| M03 双绳比例 owner 被面板覆盖 | [run 48295818789 / artifact 16280086829](https://github.com/riyuewuxing/PhysForge/actions/runs/48295818789/artifacts/16280086829)，测试源 `5a0a9d9195a28ead0986bee2fd8ff820bb9b30ec`，`dual-rope-asymmetric` 390×640。Web owner (267.875,265.547,88.016,30) 中心实际命中右参数面板；file owner (241.953,272.672,88.016,30) 中心命中图层面板。owner 保留在 DOM，但指针目标被覆盖。 | 两端关闭对应面板后，[run 48296125004 / artifact 16281060420](https://github.com/riyuewuxing/PhysForge/actions/runs/48296125004/artifacts/16281060420)，源 `14609f189f8c92c424fc7982164bd8f17395d542`，草稿 0.6→0.8→Escape，重开 0.6，t、相机和实际有限几何/速度不变，独立投影 1.5/0.9 m/s。关面板通过**不清除**开面板 HOLD。未测实际科学墨迹全量边界、实体触屏或联合 UI 制品。详见 [M03 宿主交接](https://github.com/riyuewuxing/PhysForge/blob/402f2734e9d57afef6d31bde7650cf1f0b0f1bc9/docs/final-parallel/direct-manipulation-dot/M03_COMPACT_PANEL_OWNER_HOST_HANDOFF.md)。 |
| N02 短屏演示中 popup 遮真实科学内容 | [run 48294581014 / artifact 16277634138](https://github.com/riyuewuxing/PhysForge/actions/runs/48294581014/artifacts/16277634138)，测试源 `59bb128cc72542d39f77475e9523cf3f8286cfd8`，产品与共同基线相同。Web 390×640 static Bohr 演示，两预设，四个打开状态；弹出编辑器真实遮住不同能级/能量图例。两预设发射编辑器下分别 3657/2174 个强科学像素，探针编辑器下 1118/1196 个；标题结束 y=164，右公式约 x=217.81 到 y≈234.4，底部控件自 y=548，强科学内容 y=250–537。 | 按 DOM、同帧文字、原始像素及 6px 边距搜索，170×66 有几何候选，但 160×75、170×75 和自然编辑器尺寸无候选；**未真正放置/验证候选**。4/4 trigger 可点、6/6 field 中心可点并不等于科学图可读。该证据是 Web 演示，不替代 file 或普通 Web；file、联合 build 和实体设备 NOT_RUN。[N02 回执](https://github.com/riyuewuxing/PhysForge/blob/33485d2c3e2809277dabae141d6efe0439d02ec3/docs/final-parallel/direct-manipulation-dot/N02_SHORT_STAGE_OWNERSHIP_R21.md) 给出原图、像素阈值、6 张已人工查看图及哈希。 |
| S02 Hall/Flow 短屏科学标题/读数被 popup 盖 | [run 48275212239 / artifact 16269566386](https://github.com/riyuewuxing/PhysForge/actions/runs/48275212239/artifacts/16269566386)，执行源 `4f5f8a5a716efa9f19dfbea4ae26b6e9d1258e8e`，产品 `782bf2ead0d7735ffcd1dcdf57289a803ffa7097`。Web 390×640：Flow 编辑器 y=94–155.58、主图顶=164.59；Hall 编辑器 y=94–165、主图顶=182.69；图表均从 y=405 开始。原图实际遮到右侧 canvas 科学标题/副标题，即使 diagram/chart 矩形未相交。 | 原视觉检查见先前回执，该专项二次调查未重看图片；没有精确文本墨迹框，亦未判定现有模型布局回退分支的触发原因。不得凭 diagram-clear 判文字通过，也不能把 Web 图当 File 已验。此前 390×844 和离线证据要在联合版本保留；短屏 Web/file 都需新验证。[S02 回执](https://github.com/riyuewuxing/PhysForge/blob/862127ed687e49e2c64390259dc743aef5c55e5e/docs/final-parallel/direct-manipulation-dot/S02_640_LAYOUT_BOUNDARY_INTERNAL.md)。 |

## 共同合同与工程所有权

**共同问题是宿主覆盖区域、场景 owner、弹出编辑器和科学内容没有同一份实时、可测的布局合同，不是四个相同的模型物理错误。** B1/M03 是场景控件仍挂载但在别的 UI 之后；N02/S02 是编辑器本身盖住科学墨迹。N02 可点击性测试已通过但视觉未通过；S02 缺完整科学文字墨迹框。不要用一个固定锚点位移、隐藏文字、静态截图或猜测的全局边距冒充修复。

建议由 Chat UI 工程线与直接操作线共同实现并验证：
1. 对 Web 与 file 各自读取**实时可见**的面板、抽屉、标题、公式、工具栏等实际遮挡矩形，统一变换到当前画布的 CSS 坐标，并在开关、滚动、缩放、旋转、尺寸变化时更新；不要从设备宽度推断面板位置。owner 布局要使用相同来源的实测矩形；保留当前实际几何把手避让与自动/手动相机语义。
2. 从同一绘制帧衡量科学图形及动态文字墨迹、标签和单位，与可交互 owner、完整编辑器及 HUD 一起约束。保留可达、可读的标签、全部输入、Apply、键盘与触摸；必要时采用宿主真实独立区域或可滚动的可访问编辑容器。空间不足应明确可访问回退，不得单纯隐藏唯一入口、吞掉触摸、压缩至不可读或遮挡物理量。N02 单独验证自然两字段需求，不能把未经实测的 170×66 空块当成最终解。
3. 现状：Web 当前 owner placer 仅有经筛选的可选右边界与把手框；file 的 M03 不收到面板边界；N02 的画布标签障碍提示并未传给 owner 定位。现有 M03 `fitConstrainedViewport` 只处理相机几何，不是 popup 可用空间合同。跨 UI/SDK/宿主的更改属于该工程线；不要在模型内盲猜位置或覆盖另一个线的布局。

## 联合版本验收

- 固定同一联合源 SHA、构建与精确 Web/file 原制品。先用原触发流程复现每个 HOLD，保留原图；分别测面板/抽屉打开与关闭，并检查 owner 中心及边缘真实 `elementFromPoint`、按钮/输入完整可见、Tab 顺序、焦点指示、Space/Enter、Escape 返回焦点、屏幕阅读语义、浏览器原生触摸与滚动。不能以强制点击或 DOM 存在替代可命中性。
- 分别用同帧真实墨迹和文字框与完整弹窗/HUD 做交叉检查，包含 N02 两个授权 Bohr 静态预设、S02 Hall/Flow 的完整读数和标签；做视觉人工复核原图。M03 核对 t=0、实际有限比例/几何/速度、1.5/0.9 投影与相机不变；B1 不提交参数、不扩展其他模式。S02 保留 Flow 2 字段、Hall 4 字段、单位、符号和校准结果；N02 不改能级或教学读数。
- 至少 390×640 和 390×844，加附近宽高及横屏负控，Web 与真实断网 file 分别验证，复测各自既有桌面和已签收范围。N02 的 390×640 Web 演示与 S02 的 390×640 Web 开框分别单独结论，不借用另一宿主、场景或尺寸的绿灯。记录源码、各视口、原图/日志/哈希、实际失败及未测实体设备。测试和截图通过不自动提升正式台账或代表 iPad/触屏实机验收。

本次只整理既有观察；未触发新运行、未复核 B1/M03 原图，未修改产品或正式计数。
