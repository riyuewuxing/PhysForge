# 紧凑直接操作：新增真实阻塞补充

这是 [原四例交接](./COMPACT_DIRECT_UI_ACTIONABLE_HANDOFF.md) 的补充，不替代各原始报告；没有新增运行、产品修改或计数。按共因组织，**不是一个通用补丁已证明可解决所有问题**。测试坐标均为 CSS px，除 O01 为 DPR2 其余所列为 DPR1；只涉及指定课堂模式。

## 1. 实时 clip / 宿主安全区随视图变化

- **E02 手动缩放后**：[run 48301038524 / artifact 16285085163](https://github.com/riyuewuxing/PhysForge/actions/runs/48301038524/artifacts/16285085163)，产品 `9a1889381a4c7ec50bb0865dc3697f1e576d0e4b`、诊断源 `b4350d74d2eb14e7da5971c1343133de6cd2b3e2`。390×844 真实 wheel 后，Web / file 的 εr 中心均被 U₀ 控件拦截；两个按钮分别相交 18.36×28.42 / 20.84×18.38，展开 U₀ 下方分别 5,365 / 4,790 强像素。真正裁剪后的画布分别 340×754 / 368×418；可测候选空位**未实际放置**。模型缺当前祖先 clip 与 HUD 盒；既有自动紧凑架修复有效，不要为手动问题回退。详见 [E02 回执](https://github.com/riyuewuxing/PhysForge/blob/b71744ff2d373fc3da64277e500436e589ec749f/docs/final-parallel/direct-manipulation-dot/E02_MANUAL_CAMERA_OWNER_INK_HOLD.md)。
- **O01 实际滚轮后丢 chrome**：[run 48297527977 / artifact 16280696933](https://github.com/riyuewuxing/PhysForge/actions/runs/48297527977/artifacts/16280696933)，源 `79b8fe48339f6a3fb1a24e4d6d9708b2290b1bdc`，1024×576/DPR2 Web，wheel −250 后标题底 y=59.5，两条科学标题墨迹 y≈36.81–50.81 与之重叠。候选排布在 y=63.5/81.5 只是同帧几何推算，未放置或验收。现有 host guard 在人工缩放后停止向模型传 chrome；建议仅在既有 O01 授权条件下继续传**实时同帧**标题/面板矩形，而非恢复旧相机或猜固定坐标。file 没有相同 Web fullscreen title，不能借用 Web 结论。[O01 回执](https://github.com/riyuewuxing/PhysForge/blob/49f35fc10b4a15ce27d58e7c97c0866b13e843d8/docs/final-parallel/direct-manipulation-dot/O01_INTERNAL_ZOOM_CHROME_OWNERSHIP.md)。

## 2. 完整打开的 popup 及裁剪

- **M11**：[run 48299501623 / artifact 16282586696](https://github.com/riyuewuxing/PhysForge/actions/runs/48299501623/artifacts/16282586696)，源 `3ee7fedb09774020bfc025a49dcf3feb260de43b`。390×640 Web 的**完整** `aria-controls` 框 218×185，x=168–386/y=214.39–399.39，科学标题实测被覆盖（gap −23.14px），真实摆图也被挡；旧 200×46 子表单不等于整个 popup。file 框底 y=547.73，而 canvas 底 y=480；滚轮到 scrollTop=83 后质量字段 y=510.73–534.73、中心仍不可命中。其他键盘/触摸路径未穷尽，不能笼统称不可访问。原图已看，见 [完整边界](https://github.com/riyuewuxing/PhysForge/blob/20d7631b3c4ab14393083d2e491868dc8755a1a3/docs/final-parallel/direct-manipulation-dot/M11_COMPLETE_POPUP_HOST_BOUNDARY.md)。
- **E09**：[run 48300918364 / artifact 16283975208](https://github.com/riyuewuxing/PhysForge/actions/runs/48300918364/artifacts/16283975208)，候选源 `26bfd39250d3a5e680093dd06a305a1061f8a155`。390×640 两端完整 editor 均 218×185，Web 零源/失谐底图分别 3,617/4,265 强像素，file 3,755/3,915（像素样本，不是语义文字数）；原图中覆盖电路/参考图。程序式 scrollIntoView 后 input/Apply **中心可命中**，不代表逐个实际点击、键盘/触屏或视觉无遮挡。已有 E09 **仅关闭时** owner 局部候选在两短屏避开 i/q/uC，1024 对照原图未变；该改进可独立审查保留，但不等于 popup 或完整短屏修复，也不应退回成此前压读数的状态。[E09 回执](https://github.com/riyuewuxing/PhysForge/blob/4589c2e463109bd239e1984242bd8e9055315c44/docs/final-parallel/direct-manipulation-dot/E09_EXPANDED_EDITOR_OCCLUSION_HOLD_NEXT.md)。

## 3. 图表局部紧凑策略与语义不能脱钩

- **T01**：[run 48300535105 / artifact 16282727434](https://github.com/riyuewuxing/PhysForge/actions/runs/48300535105/artifacts/16282727434)，源 `7c2a35e28b69577ceb0c378a4ca0b2f14bea6b85`。390×640 双端气缸/P–V 实图中轴数字与单位等挤叠；file 轴约 105×99（原图估读），Web 下部被示波器遮住；完整 218×185 editor 在两端覆盖图和字，独立于刻度问题。初始 260 K、5 L、0.25 mol、108.088 kPa 满足 pV=nRT，非动态守恒签收。只删中间 tick 的局部候选 [run 48301029497](https://github.com/riyuewuxing/PhysForge/actions/runs/48301029497) 24/24 单测绿但 200 标签易误读、版面仍乱，**已撤回**，不得复用作修复；保留必要单位、轴端点、真实曲线及刻度归属。不是额外声称已测试测量尺（ruler）。[T01 回执](https://github.com/riyuewuxing/PhysForge/blob/5c586f30d2eef9f4307bab61b43f8df7111462b5/docs/final-parallel/direct-manipulation-dot/T01_COMPACT_VISUAL_HOLD_AND_REVERT.md)。
- **M11 幅频卡**：同一已人工查看的 [run 48295902234 / artifact 16281105270](https://github.com/riyuewuxing/PhysForge/actions/runs/48295902234/artifacts/16281105270)，源 `a7677df217a3450beaa0051e93a5644b22bdd2f8`。Web 390×640 同帧标题字墨约 38.91×5.61px、峰值 30.66×4.49px、0.29 高约 2.99px，实际难读；file 原图未展示幅频卡，不能称两端等价。现有自然卡 238×184 是保留原布局的保守需求，非已证明的数学最小面积；不可通过压缩/隐藏端点、单位、峰值、曲线换取绿灯。模型局部未能证明有安全空位，未改产品。[M11 空间边界](https://github.com/riyuewuxing/PhysForge/blob/69a0d554def98c61aa13d87f7437dab2be5c95df/docs/final-parallel/direct-manipulation-dot/M11_COMPACT_RESONANCE_CARD_SPACE_BOUNDARY.md)。

## 共用一次联合实测清单

1. 同一联合源/构建，分别取 Web、真正断网 file 的**实时**画布裁切交集与 HUD/标题/抽屉/示波器、完整 popup 实框；记录 390×640、390×844、正常尺寸及 O01 的 1024×576/DPR2。视图原始、真实滚轮与平移、打开/关闭 editor、同宿主可访问的回退入口都要单列。
2. 同帧核对真实科学墨迹、轴刻线到文字的对应、单位/端点/峰值和物理图形；测完整 popup 而非子 form，实际命中并可操作各字段/Apply，原生键盘 Tab/Escape/焦点、浏览器触屏及滚动；不能将 telemetry、候选空位、中心命中或 CI 绿替代原图可读性。保存 source、原图、报告、哈希与红证据。
3. T01 实测 pV=nRT；M11 实测状态/能量；E02 电学读数不变；E09 零源无周期语义与失谐参考值区分；O01 光学数据/相机语义不变。回归已采用 E02 自动布局、E09 关闭态候选（仅其已验证范围）和正常尺寸。不能隐藏唯一输入、科学内容或假装 file 存在其未渲染的内容。真实设备、未列模式和正式验收仍 NOT_RUN。

本补充未接管共享 UI，也未直接联系其他人。
