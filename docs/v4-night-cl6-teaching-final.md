# PF-V4-NIGHT-CL6-20261205 · 夜班教学证据交接

## 状态边界

本线四模型、12 个明示预设。最初共同候选 `453365a4279b215a0aac2802737f8b9ba1d49522`，复用 CL1 [同源 dist 47538721018/15940551496](https://github.com/riyuewuxing/PhysForge/actions/runs/47538721018/artifacts/15940551496)；ZIP SHA256 `75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24`，651 项文件哈希清单 `d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee`。这不是 Sol 最终签收，不升严格总账，不合并、不发布。所有审计使用公开 PhysForge 仓的标准 Ubuntu runner；无私库运行、本机、MCP、凭据交互。

## 可独立取证

| 模型 | 主要原档：真实动态/交互/SVG/适用的离线和分镜 | 补充原档：工作台、直接演说、实际 Canvas/公式 | 状态 |
|---|---|---|---|
| B5 ODE · 4 | [47539473835/15940827818](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835/artifacts/15940827818) | [47539878192/15941147108](https://github.com/riyuewuxing/PhysForge/actions/runs/47539878192/artifacts/15941147108)，[录像补证 47540278545/15941167714](https://github.com/riyuewuxing/PhysForge/actions/runs/47540278545/artifacts/15941167714) | 16 行同源、4 分镜、4 个真实 SVG、Duffing 代表 `file://` 零 HTTP。原先简谐录像只有 22 帧，真实补录 146 帧；其余原档独立解码 57/40/52 帧。公式实测尾端可达；手机共享标题问题留 Sol。 |
| C02 双摆／简正／科里奥利 · 3 | [47539473835/15940827863](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835/artifacts/15940827863) | [47539878192/15940812268](https://github.com/riyuewuxing/PhysForge/actions/runs/47539878192/artifacts/15940812268)，[局部修复 47540902935/15940664442](https://github.com/riyuewuxing/PhysForge/actions/runs/47540902935/artifacts/15940664442) | 13 行，3 工作态录像，3 SVG、3 分镜、旋转盘代表 `file://` 零 HTTP。390 原生裁片确认原单行被切且压到 r 值；第一版虽折行仍重叠，明确留红。最终产品 `59c9d9998e105e7621def3bde67bd69e7a48de6c` 仅该模型的标签逻辑变化；390 初态/晚态两处各留 4.0 CSS px 的真实字形间距，晚态 t=5.3458 s；1080p/4K 图元、物理态、镜头和原绘制文字逐项不变。 |
| C03 量子波包／时空 · 3 | [47539473835/15941101589](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835/artifacts/15941101589) | [47539878192/15940308990](https://github.com/riyuewuxing/PhysForge/actions/runs/47539878192/artifacts/15940308990) | 14 行，3 SVG、3 分镜、双势垒代表 `file://` 零 HTTP；两段真实 VP8 181/160 帧，闵氏图保持静态。390px 的 TDSE 部分坐标刻度/长字幕及闵氏图长说明外溢，定量原图和边界见 C03 回执，交 Sol。 |
| CIV 民用再生制动 · 2 | [47539473835/15940388200](https://github.com/riyuewuxing/PhysForge/actions/runs/47539473835/artifacts/15940388200) | [47539878192/15941345648](https://github.com/riyuewuxing/PhysForge/actions/runs/47539878192/artifacts/15941345648) | 10 行，两个合法初速度控件及两个民用真实 SVG；VP8 81/153 帧。纯电磁案正速度渐近尾段；混合案实际采到正速度→0，末后约 1.29 秒仍无倒行、无功/能通道漂移。其他模式、混合分镜/混合可执行离线件未打开或生成。 |

- 原档精确 SHA、报告 SHA、工作流 job ID、各视口发现：每模型 [B5 初轮](v4-night-cl6-b5-primary.json) / [构图](v4-night-cl6-b5-geometry.json) / [录像补证](v4-night-cl6-b5-media.json)、[C02 初轮](v4-night-cl6-c02-primary.json) / [构图](v4-night-cl6-c02-geometry.json) / [首修留红](v4-night-cl6-c02-legend-first-attempt.json) / [最终局部回执](v4-night-cl6-c02-legend-final.json)、[C03 初轮](v4-night-cl6-c03-primary.json) / [构图](v4-night-cl6-c03-geometry.json)、[CIV 初轮](v4-night-cl6-civ-primary.json) / [构图](v4-night-cl6-civ-geometry.json)。
- 初轮 53 行、137 张原 PNG 及原始录像等已持久化，红色真实保留：画布观察器一开始用错帧边界，且标准 runner 未预装 ffprobe；不把该 run 当整轮通过。补轮独立下载 4 个 ZIP 实际验 SHA/CRC 核对原档成员，补 53 行其中 164 张原 PNG；浏览器探针零错误，初次补轮 B5 录像密度的红保留，再用针对性重采通过。整个矩阵不为 B5 补一条录像而重跑。
- 实测 11 条动态曲线以及 1 个静态场景。初轮各案合计 2866 条采样/末态复读证据，其中含民用停止后一条独立末态实测；不把浏览器显示时间当外部真机时间。量子结果是有限盒分区占据概率，既不冒充远场反射/透射系数，也不宣称双势垒预设已证明共振。混沌是有限期课堂对照，不报告 Lyapunov 指数。
- 这些是 A–G 的定向覆盖：A/B 53 条实际工作台与直接全屏，视口含 1024×571、1280×720、1920×1080、2560×1440、3840×2160、390×844 DPR2 和代表投影主题；C/D 11 个动态实录及独立数量检查；E 看过桌面/教室联系表，不声称全部原分辨率与完整录像逐张/逐段目测，原件供 Sol 审核；F 12 预设控制、12 SVG、10 常规 Story、3 代表离线，剩余组合非全覆盖；G 仅 C02 窄屏图例局部适配，非物理变化。
- 真实 iPad、显卡、教室投影、全主题笛卡尔积、完整 L3 和最终视觉 `NOT_RUN / NOT_SIGNED`。公共手机标题截字及 C03 窄屏绘图障碍交 Sol；不以小尺寸文字或好看的桌面图掩盖。

## 恢复顺序

1. 从状态文件读真正终止原因与当前 SHA，对照 C02 局部相机/原始字形证据。不同产品 SHA 的录像和 PNG 不能混标；旧版虽整体布局变化，C02 修订仅单文件渲染字幕，其他模型当前原档仍只标共同候选。
2. 对照 C03 窄屏原图判断宿主可用区域与模型多图字形的责任，保留各坐标量纲，别通过隐藏真实刻度修复。C02 材料/其他模型的自动构图不是严格签收。
3. 由 Sol 独立试讲式目视、统合依赖和 A–G 严格仲裁。本线没有推 main、没有部署、没有发布、没有修改严格台账。
