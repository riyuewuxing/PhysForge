# M11 390×640 完整弹窗诊断与宿主边界

## 状态

无模型或共享产品修改；视觉 HOLD。该分支从 `f13fd5fc85ba3b05814017ebd4ea2b5b211477ef` 建立；此前两宿主红图见 [M11/X01 人工原图裁决](https://github.com/riyuewuxing/PhysForge/blob/b7871daa9708ada577cf1cdec6574d195e38a424/docs/final-parallel/direct-manipulation-dot/M11_X01_COMPACT_VISUAL_REVIEW.md)。本次只测既有 `forced-resonance-peak`、初态、390×640 CSS/DPR1，不测试实体触屏或改变物理输入。

## 真实完整弹窗与滚动

[公开 run 48299501623](https://github.com/riyuewuxing/PhysForge/actions/runs/48299501623)，执行源 `3ee7fedb09774020bfc025a49dcf3feb260de43b`，[artifact 16282586696](https://github.com/riyuewuxing/PhysForge/actions/runs/48299501623/artifacts/16282586696)；实际按 trigger 的 `aria-controls` 找完整 editor 容器，不再使用某个 form 代替。ZIP CRC 检查通过、SHA-256 `b589ce5536b158915369b2fa80ffacbd47c29128f1e4853e3ea84f4978a664c6`，报告 `4d8ed45f08e0cfe62d9a4448682459051ef6e7cc9636aee0880bc5afbc38d2c7`。已实际查看 Web 打开和 file 滚动后原图。任务绿灯仅表示诊断采集完成，不是视觉通过。

- Web 完整 popup x=168–386，y=214.39–399.39，218×185；同帧标题“理想刚性杆 · 受迫阻尼摆”实测被覆盖，重叠关系 gap=−23.14px；原图可见摆线与摆球也被大片 editor 遮住。旧报告 `popup` 只定位到 200×46 的 gravity form，所以“popupInk 为空”不能成立为全弹窗无遮挡。Web 原图 `m11-complete-popup-diagnostic/web-editor-open.png`，SHA `8e125e21ccc52482c0820d3f07a96f7da214bb8c9008d3675cd46ac62d49bd33`。
- file 完整 popup x=158–376、y=362.73–547.73，218×185；画布 x=11–381、y=260–480，popup 底部超出画布 67.73px。真实滚轮后 popup scrollTop 0→83 到其内容底端，但质量输入的 rect y=510.73–534.73，仍在画布外，中心命中失败；重力输入部分越界，中心命中成功。file 原图 `m11-complete-popup-diagnostic/file-editor-scrolled.png`，SHA `ff0891deb3d5947d8fe623bed1cb6f0c5d1c171c7e59e842e204636f156a1eed`。这说明**本次滚轮路径仍无法命中质量输入**，不等于所有可能的键盘、触摸或页面滚动路径都已穷尽。
- Web 同次滚轮后 scrollTop 仍 0，最后两项中心未命中；这次并未证明所有其他滚动路径不可用。两端打开 editor 前后完整渲染物理状态相同，初始能量按 `mgL(1−cos2°)` 独立核对。没有提交数值或跑动画。
- 理论幅频图：本次不修改。Web 微字 3–6px 与先前原图实际目检一致；file 同帧文字列表只包含摆图标题，不能把 absence 当成已有可读图。图层/模式切换和其他 viewport 没有额外检查。

## 为什么不做猜测性的模型内修补

当前 M11 `getDirectScalarGroups(params, viewport)` 只给基于摆长的世界锚点及画布边界退避；模型没有 popup 真实尺寸、宿主裁切边界、示波器/面板矩形或正在打开的编辑器状态。现有通用定位器选择 trigger 后提供 218×185 滚动容器，file 的实际 stage 仅 370×220，截图中主摆位于中央。把锚点盲挪到画布内不能证明完整 popup 同时避开摆、标题、曲线及边界；减小字体/裁掉字段或隐藏唯一入口也不合格。不能以更换锚点、假定可滚动或隐藏科学内容冒充修复。

**最小宿主/UI 合同交接：**将实际 canvas 裁切区域、当前 popup 的完整自然外框/可用滚动区及其他可见宿主覆盖矩形，以同一 canvas-local CSS 坐标提供给 owner 布局；或在画布外提供明确可访问的宿主编辑区。正确显示完整可操作字段、Apply 与焦点，不依赖 200×46 子 form；在打开/关闭及滚动、键盘、触屏、调整视口时保持标题、摆球/杆、必要曲线图与单位清晰。空间确实不足时保留可访问的等价入口及操作提示，不隐藏唯一入口、不用不可读缩放。具体共享 UI 修改由对应工程线实施，不在本分支越界。

联合候选需 Web/file 在 390×640、390×844 和正常尺寸，实际打开完整编辑器、滚轮/触摸/Tab 至五个字段及所有 Apply、Escape 与焦点恢复；测完整容器同帧与科学标题/摆图/可用 HUD 的交叉，检查真实裁切、所有内容的可见且可命中。完整对照原图和初态、相机及能量；Web 正常、file 自然布局与已有大屏回归分开列结果。不要用本诊断绿灯或既有子表单框提升整模型/正式验收。
