# PhysForge V4 · M07 圆盘 A 静摩擦反向 · 原生单文件收据

**STOPPED，隔离证据步骤。** 仅 `mech-conical-turntable / turntable-friction-flip` 内置课例。产品前提是 canonical `47f7bc84ee5fa8bc3e1dd69ca8cfe7a878854977`。无模型、Stage、共享图表、求解器、其他课例、主线/台账/发布改动。两条已签 `conical-pendulum-steady`、`conical-pendulum-rest` 均未再运行，也不更新它们的判定。本行**不签 strict**：物理/文件/数据实测已闭，但有一个可点到的混合通道视觉悬项。

## 新增真实 file: 证据

- [47406060308 / 15878838100](https://github.com/riyuewuxing/PhysForge/actions/runs/47406060308/artifacts/15878838100)，proof `e8d466a9587b929caeec33f5b2e27c5f9de413df`。ZIP 439,730 B、CRC 无错，SHA-256 `5b703c919dc2cae4e2f5bd241e2d75c6c2a04077adf9390ceb554f69106e4dd2`，报告 `6c14fb18eb017199cd16f64fdb51f50db9a88380fbbeaaaccbb3416476637335`。R1 [47405856186](https://github.com/riyuewuxing/PhysForge/actions/runs/47405856186) 只有未加引号冒号的工作流解析错误、无 runner 工作，R2 只纠正 YAML 标题，无探针/产品变化。
- **没有重建。** 从 [47401334677 / 15877911333](https://github.com/riyuewuxing/PhysForge/actions/runs/47401334677/artifacts/15877911333) 读取确切 2,166,401 B 的六预设 HTML，SHA `d7f90d1d1e51594eed0f08496fa1fa90aaee66e159f3ed008eae0c4076cf5f57`；文件默认名是 cone-rest，不把该默认名误写为为此课例单独导出的包。真正通过页面输入切换到唯一本次要求的圆盘预设。原包源 `6ba76fd6a61e3221c1788d75b3cf65ec532df60f` 与 canonical 逐对象校对：模型 plugin/engine/diagram/presets、SingleFileApp、exporter、锁文件七项一致。测试只读这一 HTML，无其他 file:、无 HTTP、无页面错误；Chromium 158.0.8127.88、1280×800 DPR1、有 runner CJK。
- 3 次可信 mouse click（选中预设、单步、复位）和 6 次可信键盘 `change`。实际静摩擦、缆索和几何读数为 `f_A=-1.056 N`、`f_B=+5.880 N`、`T=2.790 N`、绳端距 `2.100 m`；真实单步 t=1/60 s、活动相位 `0.028333333333333332 rad`，两个实际投影点按独立坐标公式吻合。真实暂停读数、summary 与附着 uPlot 同一时钟。A/B 实际选择各自独立；N/N 单轴，N/J 两真实 y 标尺，全部保留两个历史样本。复位只留 t=0 第一采样，几何及 Canvas backing 和原 t=0 SHA 完全一样。
- 两原 PNG SHA：`friction-disk-file-step.png` `925a0d441024bbe50f642e3c3b3c59fcbb7ffb61bc8607f080cc2690b44f6c2f`；`friction-disk-file-mixed-units-and-signed-readouts.png` `b100e8363e41b05ac9d448a89d9f8c70451a711649c9a6360ec0b1bac2932111`。已打开原截图和 1:1 图表局部，真实默认 T/fA 两条分别蓝/绿的曲线和带正负号的侧读数可辨。

## 已证实的非默认视觉 HOLD：T 和地面系总动能 K

上述第二张 PNG 的 [1:1 无缩放裁图](evidence/m07-friction-file-mixed-scope-crop.png)，原图裁区 `[0,950) × [565,800)`、950×235，SHA `aa4d29e9468e96848b83ed7676bf495ea1d19e475cf0f7f031184f100114bb7f`。附着的实际 uPlot 有独立的左 `y`（2.79 N）与右 `y2`（7.0227 J）且两者数据行都真实存在；没有物理或单位错误。N/J 两根分别缩放的实际轴，经各自画面尺度后，两常值轨迹接近到屏幕上只见一条同色线。原 PNG x85–189 范围内找精确 cyan RGB(56,189,248)：混合组合只有 y660–661 各 105 像素；默认 T/fA 的 cyan 在 y625–626，绿 RGB(74,222,128) 在 y693–694，皆各 105 像素。不能把未分辨成两条的原图说成视觉通过。

- 模型 `diskChannels` 给 `tensionN` 与 `kineticEnergy` 都指定 `#38bdf8`，绘图允许 A 与 B 同时显示且两者 width=2，都无不同的笔型。顺序 `[x,A,B]` 在画布同像素绘制时，换两个颜色而不区分笔型仍不能保证两者同时可见，覆盖后只看到后画的墨迹。应把轨迹颜色/笔型/图例分辨与真实坐标读取分开，不能加假偏移或改数据。
- **没有可兼顾 projector 的局部颜色候选。** `TelemetryChannelSpec` 只有 key/label/unit/color。单文件 projector 四项显式：T blue `#38bdf8→#0369a1`，fA green `#4ade80→#166534`，fB pink `#f472b6→#9d174d`，Q amber `#fbbf24→#92400e`，其他全部 `#334155`，且 W 已用这个回退。新 hue 若不碰四个已有键就和 W 在 projector 产生相同回退，即没有相对色差。Web 有额外 `#fb7185→#be123c`，单文件没有，不能当通用修补。未更改任何元数据、已签 cone 模式或共同图表。
- 建议交共享所有者：只对圆盘 T/K split 配对增加一个真正的纸面专属已区别 hue，给 B 可识别的虚线笔型/图例色；保留真实时间、轴尺度与点，不对两条实际重合的曲线改坐标。实测 dark/projector、时间/数据负对照、与现行 W 色区别、旧 cone 完全不变。该建议未实现。默认 N/N 真实明晰与混合呈现 HOLD 应分开记录。

## 原任务门 A–G 证据闭包与队列

| 门 | 代表行 friction-flip |
|---|---|
| A | 已有普通 1280×720 工作台、初态/运动/一周期结束、全屏/退出，以及 [47386076762](https://github.com/riyuewuxing/PhysForge/actions/runs/47386076762) 与 [47386679849 / 15868676371](https://github.com/riyuewuxing/PhysForge/actions/runs/47386679849/artifacts/15868676371) 的真正生成 Story1。内置固定角速仍同盘，不错误宣称在 stock 运动中出现松绳或滑移。 |
| B | 先前 [47365360322 / 15855299767](https://github.com/riyuewuxing/PhysForge/actions/runs/47365360322/artifacts/15855299767) 16 格四尺寸/两主题/两模式、共 33 真 PNG，原根复核哈希；新高密度 M07 控件另有实际 UHD drag 产物 15861484334，保存在 [UHD 原件回读](../../docs/v4-m07-dot-uhd-handle-native-readback.json) 及真实紧凑回归；3840 Story actual dock：[15868676371](https://github.com/riyuewuxing/PhysForge/actions/runs/47386679849/artifacts/15868676371) 图右=2520.4529 CSS 先于公式。无全尺寸/全 DPR 笛卡儿或外接设备承诺。 |
| C | Ω=1.7 rad/s，rA=.6、rB=1.5 m，mA=1、mB=2 kg，μ=.3；手算 (Q_A=1.734)、(Q_B=8.670) N，(T∈[2.790,4.674]) N，最小张力选择与符号正确。临界 (omega_1=1.400,omega_2=1.565247584,omega_3=1.917028951) rad/s；旧定向实际逐参数低/高分支有 A 反号，本预设不是速度横扫。 |
| D | 专属 compact 原 ZIP `c1d1b0cce88654361db3a41126268e6927013c0262bc17ee35880228756e282e`，170 真解码 VP9 帧、228 实态 t=0→3.8125 s（物理 (2π/1.7≈3.695991) s）。另外 [47393445488 / 15872416219](https://github.com/riyuewuxing/PhysForge/actions/runs/47393445488/artifacts/15872416219) 中独立 friction 部分有 80 实态达 3.850 s/6.545 rad、最大物理档间 .05000000000000249 s、两实物像素映射误差 0、尾帧有可读完整图。该文件是 4K viewport 的 1280×720 录制，不伪称 4K 视频；合并运行 cone 另案失败，不把整运行改写为绿。 |
| E | 实际原图目视：4K 地面期末物体与静态图不进公式列；新 4K Story1 plot 和公式分开；已打开实际 friction SVG R1 原预览， `turntable-friction-flip-actual-export.svg` 下载 SHA `dd2e103bc6373c7606d3fa4d193550668db139684179bb82fe3f1f619d54daf8`，[47395886214 / 15871873819](https://github.com/riyuewuxing/PhysForge/actions/runs/47395886214/artifacts/15871873819) 报告本行字框无交；R2 [47396479263 / 15871174600](https://github.com/riyuewuxing/PhysForge/actions/runs/47396479263/artifacts/15871174600) 只重新实际录 breakout 拥挤 tick，不冒充 friction 新截图；已证本行 SVG 不触发 R2 门。**新实际可选 T/K 图的线可分辨性 HOLD**，不外推整备。 |
| F | 既有 compact 热键/把手/图层、缩放/平移/复位、真实 story、A 随动返回已存 [47337797534 / 15843235359](https://github.com/riyuewuxing/PhysForge/actions/runs/47337797534/artifacts/15843235359)、[47395381566 / 15873990038](https://github.com/riyuewuxing/PhysForge/actions/runs/47395381566/artifacts/15873990038)；本行真暂停 0→1/60→2/60，actual A/B 键及 Ground backing 原样回返；新增 exact file 两轴、真实单步/复位。无该模型 3D contract；不声称覆盖所有触屏行为、任意非默认通道对或无系统字体。 |
| G | 没有改变物性、固定步、向内定义、选支、FBD 或终止；未引入任何伪运动。履历/探针分支只有证明，严格准入留给总线。 |

**其他三圆盘行仍分开：** `turntable-breakout` 保留真实滑移到盘边约 1.03331745 s 的 64 采样、修后专属 SVG R2；尚无本批 exact file 终边和相关状态备份。 `turntable-a-dominant` 保留 195 实态/周期及实际 .02 rad/s 精调与 stock Story4；本批未执行该行文件或独立新 A–G 收据。 `turntable-balanced` 保留 101 实态/周期、D=0 无有限反向/失稳阈值以及已修复 Stock Story5/打印；本批未执行该行文件或独立新 A–G 收据。均没有因证据数量或 cone 已签而被提升。

**最终状态：STOPPED，待独立审定，未开下一行。**
