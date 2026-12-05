# E09 无损精确谐振课堂工件

**SAVE + STOPPED**。仅 `em-lc-rlc-oscillation / lc-lossless-resonance`，无损理想低能课堂。隔离分支 `cloud/v4-dot-luna-b-e09-lossless-resonance`；未改已签兄弟项、共享宿主、总账或发布。真实采样、解析判据、视觉复读、GitHub CI 状态互不替代。

## 源与实际证据

- 初始正式基线 `e6941302b01a627511206e4d223c90ad9b8a40fc`。作者候选 `32c100b4fc74d7026540cd505b854ab28b5d6e2e` 只三文件：`plugin.ts` `7ff2f9e92fd423e012d0f76459c0ec62ab68e5ed`；`losslessResonanceClassroom.ts` `72595a3e48ebe584efd1750eeefc844da926c1df`；专用测试 `232a4ab34deea91af59120508cf23a15f7652aa1`。引擎 `a8f99131f3406ce4553772c87db94c72e5d14386`、预设 `569c2fdee8f9cb03ce15b6c9f376a499a18ee0c9`、RK4 `4a757f50ff702a9ac848de6d7c960b6388e71890` 逐 blob 不变。
- 复用的长定向浏览器样本 [47109686651/art15721521100](https://github.com/riyuewuxing/PhysForge/actions/runs/47109686651/artifacts/15721521100)，实际 dist 基线 `d3573e91b523fcac879ba897853921c83ea6e1bc`，相关引擎依赖逐 blob 相同；27/27 CRC、ZIP `cc06fa1f6c50085bedd1568b37849d2f456256af6e62295657ed3b8ddced3cb4`。三张原图及证据索引 [prior-physics-index](evidence/v4-e09-lossless-resonance/prior-physics-index.json)。189 个不同的实测 t 至 3.129167s；三个自然窗口的采样 |i| 峰 19.423982、39.380824、59.557393 A。测得向上过零时间间隔 0.993459s，不等于逐周期重复的增长波形。无峰值查表、无热、无虚拟无穷量。旧档无原生录像，不冒称有。
- 原 R1 fixture `a9dab49286ecc19df74ec9dd616f795029dedded`：[Web](https://github.com/riyuewuxing/PhysForge/actions/runs/47472268455/artifacts/15911244744) 在现有产品重复状态/易误读个别字/UHD 主量 11px，且 1024 真实生成第7镜标题、公式及右图碰撞；活动 Canvas 与读数/曲线有真实旧延迟，原状态 ACTUAL_PRODUCT_HOLDS 保留。原始 dist index SHA-256 `4b2521abba6c0e8c407d77276db233660e0e0a70d3b44e98891f8b621c48735f`。完整原 Web 18 个文件 [r1-web](evidence/v4-e09-lossless-resonance/r1-web/)；ZIP `3944494cd9f35301d8c7868569307478a163792e6267adbdcbea852abc86d9e0`、CRC 18/18。原 [file](https://github.com/riyuewuxing/PhysForge/actions/runs/47472268455/artifacts/15912261749) 7/7 CRC，ZIP `e60e9f21160952b3f5e453e581f1c232fe2ffdcb455cb7d01ea60d330ccb1fe1`；原四个可信单步、真实 file scheme、0 HTTP、四步 t=.066667、5 个图样本、同钟、精准 Reset，旧文案仍记红。原 HTML 留 Actions；其余原件已镜像 [r1-file](evidence/v4-e09-lossless-resonance/r1-file/)。
- R2 局部 fixture `eda9eb65ec58316e2fb887c7bb4064eb98133bae`，实际 [Web](https://github.com/riyuewuxing/PhysForge/actions/runs/47473002934/artifacts/15912801670) 与 [file](https://github.com/riyuewuxing/PhysForge/actions/runs/47473002934/artifacts/15912203108)；dist index SHA-256 `b08514bed473d14441e96f912a61a05e5218c77ee62f2539819eafefd705f69d`。CRC 16/16、7/7，ZIP 分别 `0cd05adb40068e8ae00e203b98b917b809eed5df66f97f4656568f9a01c6f125` / `21b29d01dcacc3db1f7fd98ba5b3e4701bebac62c13491fbbfc6c455181611a3`。全部 16 Web 原件、6 个 file 非 HTML 的原件及 [逐项 SHA-256/Git blob 清册](evidence/v4-e09-lossless-resonance/r2-artifact-index.json) 持久化。R2 Web CI 红不删改；3 个测试文件共 25/25 单测及 simulations TypeScript 真过，不能替代视觉判定。
- 根独立共享组合：`7d3b845042f25f4b2a412c3a99a3ea28c66152e6`，原 [47473255113/art15911609764](https://github.com/riyuewuxing/PhysForge/actions/runs/47473255113/artifacts/15911609764)，ZIP `b8344b54acf9ff0acf23fcf7e65302fe379b414a961327623ae11509de24eef6`；在其 commit 已独立核对作者 plugin/helper 两 blob 完全相同，Stage 是根版 `d94435d3f3af6b9fa2d46e0d2fcb01b0e1d66b91`。根实际确认 1024/1920 和 UHD 第7镜、46 活样本全同钟、真实可增长 A/V 轴；根拥有组合视觉、host/axis、Canonical 的最终签收，本支没有重跑或宣称这些是局部 R2 Web 真绿。

## A–G 逐项与界限

| 项 | 证据与边界 |
| --- | --- |
| A 课堂对象/科学边界 | 真回路 (C=.1,F, L=.25,H, R=0, U_m=10,V)，余弦驱动 (omega=omega_0simeq6.3245553,mathrm{rad/s})，(q(0)=i(0)=0)。真实电容双板、源、线圈、储能与功—热界面；两个相反电抗抵消实际 (|Z|=0)，未伪造吸引稳态、相位或电流幅值。 |
| B 真实时间/数值 | 旧 189 点及新 R1 实际帧交叉验证 (q=Q_{env}sin(omega_0 t)), (i=dq/dt)，(Q_{env}=U_m t/(2Lomega_0)) 只是解析电荷包络，不是瞬时电荷，不承诺瞬时电流单调。实测能量独立与有符号源功相等、无耗散；驱动设定既不是用显示四舍五入选频，也不展示无穷值。 |
| C 原图排版 | R2 真实 1024 普通及直全屏主量 11px；真实 3840 普通（Canvas 3744×2044）、直全屏主量 20px，均已原图目检。两个候选字在 1024 普通距真实电抗箭头端 9.00/8.84 CSS px（以实际渲染变换和同构向量轴端计，非矢量线宽或光晕最外缘），包络字到能量条 18.79 CSS px。实 1024 直全屏印象和公式均可读；1280 正常右栏 216px 公式块原图核对正负、C/Ω单位，左右最小空白 52.48px。1024 普通右栏初始折叠视口只露理论式，数值栏位在可滚右栏下方，未声称默认首屏读全。 |
| D 动态/界面共时 | 旧长程没有录像；真 R1 原生 VP9（1280×720 155 帧、6.20s，独立 ffprobe 最大 PTS 差 .040s）实际含大约 .5594s 用户触发段（28 个不同物理渲染值至 .4625s，暂停 .533333s）、换向与控件持有段；保留原视频与状态落盘，不合成。源在 [.229167,.25]s 换向，电流在 [.3125,.329167]s 后换向，真实金色箭移左/右。Activity 和 7/9 的旧硬缺口，按上一节独立根组合证据，不归功本局部原图。 |
| E 参考/实际、原生曲线 | .05s 真 Web 原件和真离线原图分别可见 (Q_{env}=.158\,C)，但实际 (q=.049\,C, i=1.934\,A.) 完整真 file 与 R1 held 旧工作台均实读 3 clocks 同 t；R2 Web 的 held 分支没越过假设断言，故不宣称该分支自身通过了 held 同钟。旧 R1 A/V/J 实轨被保留，新三钟及 A/V 真刻度由根独立验证。 |
| F 控件/视图 | R1 可信 10→8→10 V 实参数、两步 i 比 .8、两层 circuit/phasor off/on 确认、状态和 Canvas 原缓冲完全恢复、Pause/Step/Reset/直接全屏。只有生成 Story7（非手写），由根确验。产品无适用 3D/跟随，并非缺失真实 3D。已有零激发原出发状态作独立负控，此包未重跑，且单测验证其它预设不启用该 guard。 |
| G SVG、离线 | R2 真更新 SVG 8759 B，真实下载 [原 SVG](evidence/v4-e09-lossless-resonance/r2-web/actual-lossless-finite-reference-worksheet.svg)，标题指有限时刻，81/41 实点两线与 3 方向箭头，同旧拓扑；数值为新的有限时刻，不冒称不同 t 的 SVG 几何字节相同。新 file HTML 2,162,680 B，`0caffca0f2ae851b7dd7c3d78a3f117e6bbddf64bad5132f1ff8b48161f55104`；断网 `file:`、0 HTTP/页错误、3 步到 .05s，Canvas/界面/图三钟一致，4 个真实样本，无实测过零间隔或参考 (I_m)。HTML 只在原构建神器，不发布。 |

## R2 原红 vs 原图

- 普通 Web 1024/1280/3840 用紧凑 KatexFormulaCard，已有设计不画公式文字标题；探针在普通界面误要求它存在。原式、代入、模型 Canvas 标题“解析响应参考（非时域实测）”及新包络注释确实在真渲染。文件版确有新文字标题。该差异在原 report `formula.*.ink.elLabel` 按处记录，没有修改原结果。
- 1024 直全屏一枚两行 KaTeX `.katex-html` 内联框实际高 14px，触发 `>15` 探针阈值；它不是 glyph 真实最低字号或裁切判据。实际 PNG 新公式的两行和单位均存在，数值行在水平 clip 祖先的内容区最小余 100.58px，人工读到 `Q_env=0.000 C` 和 `|Z|=0.000 Ω`。原红仍保留，不重跑已有效的原件，不降产品门槛。
- 短片的 155 帧含静待、播放、变更/保持，不是 155 个不同物理时刻；前版 28 个真实物理状态与根侧 46 个活动同步时间点亦不相加充当单一连续影片。仅自动化云 Chromium、可复载 Web/HTML/SVG；不宣称外接 GPU、投影/iPad、真电路或其他 scope 已验。
