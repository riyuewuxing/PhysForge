# M02 光滑斜面与水平拉力 · similar-triangle-support

**SAVE+STOPPED：本预设独占工作包已结。** 两处真实课堂读图缺口已修并以原生原图验过，真静态手柄、角域、图层、真实导出和文件已做。本分支不提升严格台账、不改共享 Stage/App/单文件宿主、不改引擎、不触其他五个原厂预设，不开新范围。根线另做集成放行。

## 理想模型和来源

- canonical 预映像 `52f99bc2f76c06c403a05988872ea02ccca094b0`，独立分支 `cloud/v4-dot-luna-a-m02-similar-triangle`。原账本物理已有定向，非 strict。
- 历史 mode `hemisphere-similar` 对应原厂“3. 光滑斜面与水平拉力”，不是另一个顶部悬绳半球，也不是承载施工示意。点状物体课堂静平衡，粗体箭是同点同一物体的受力；右边只是头尾首尾连接的力空间副本，不是另一实体。2 kg，g=9.8，mg=19.6 N；`PHYSICS_SPEC` 的角度为支持力法向相对竖直（不是绳角）。取世界右/上为正，外拉 (F,0)，N 向量 (−N sinθ,N cosθ)，重力 (0,−mg)，所以 N=mg/cosθ、F=mg tanθ；斜面切向 (cosθ,sinθ) 与 N 正交，三个真实矢量闭合。没有摩擦力，不冒称真实运动、材料强度或结构承重。
- 可选 θ=[10°,75°] 内都有限、正值；F 单增，原厂可达最小 F(10°)=3.45600882 N。θ→0 的 F→0 是角域外连续极限（0 是原分析遥测的理论下界，不是可选最小）；θ→90° 无有限支持平衡，但界面在 75° 前限位，未伪造奇异构型或“无解”帧。手动动作超界输入到实际角限位，不改变力律。
- engine `1920d32059de8bbe4dbce4937f3d4d0d81aed3a2`、presets `05a9a0d399732fc47b7b915aee114b8ca2be4c40`、analysis `40d22f291ad09a6cee421737689c2feeb83452` 不因本包变。最新候选所用 Stage `b19644c33854eefbac52a96d76d4d4052efe33f6`，SingleFileApp `c5adcf7fd59d4e3c41905aa5dc571b56127fae00`。
- [旧独立物理 47064386987 / 15699516118](https://github.com/riyuewuxing/PhysForge/actions/runs/47064386987/artifacts/15699516118)：ZIP `14ff719438b2854777d2e0d80356e66145b37ac71195f1812b61d45d55549ebd`，23 条 CRC；实测 m=3.5kg 的 10°/42°/75° 两力和切入讲台后的同值；这是 t=0 对照，不是时序。同一 engine/presets/analysis blob。旧实际最大报告闭合残差 2.8422×10⁻¹⁴ N。
- [最后旧集成矩阵 47347270427 / 15847759603](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847759603)：源 `ac561dc73e919799202f09ce24c25214ee0a8433`，ZIP `08c69e115bd118b5b7f54c6c9dba98b7f4d6889b531dafb3521ea8d09c7654f6`，140 条 CRC；本行 1280、1920、2560、3840，两主题，工作台/讲台各真实。模型构图、手柄、参数域、旧公式相关区段对 R1 一致；4K projector 30° 原图甚至与新 R1 逐字节同 SHA `97dd8f290cdb6750b12ed69830eb53338af5defc886c8f22979b421e6eb8c350`。不是扩大到所有当前组合。
- [同源旧共享控件 47347270427 / 15847193879](https://github.com/riyuewuxing/PhysForge/actions/runs/47347270427/artifacts/15847193879)：ZIP `e9fc1d2e55ae1a0d552010214bbf93251f5f81f1c6355c097b1e26abaa3e1fa3`，47 CRC。本行有真实两次 Step（各 1/60 演示秒），示波 1→2→3，0.5/1×演示采样率比 .5070，Ground/支点原点 (0,0)、尺 2.000m、角尺 45.0°、复位回30°，本批不重做。

## 三个真实证据批次

1. **R1：保留真红，不拿自动化失败替代产品判断。** `d02f5e8130a762a36c4eb7e1191f1debfe84a7f6`，[47454111207 / 15903023046](https://github.com/riyuewuxing/PhysForge/actions/runs/47454111207/artifacts/15903023046)，12 CRC，ZIP SHA-256 `c68dcb4cd38f040c751838c994911c6c136814c60d3ada51103e0e5c4b5cdf4d`，dist `cf92410e44bdd753d8e0e58f64d037d5fb954f6378b96c1631b1df7b654b5f33`。真实 1024 直接讲台的三角右侧 `mg=19.6 N` 整体字界 x626.818–690.574/y274.488–289.488，右公式 x680–1000/y24–309.453，画面真遮掉末尾 N，入面板 10.574px。旧无条件式 `F₂,min=0.00 N` 在线/4K/离线原图可见。原异常计数 72/90/30 实为探针把宿主多次 fillRect 的画布帧累计，不是绘出重复物理箭。4K、真实 SVG/scene 下载、真文件起始原件仍有独立效力。
2. **R2：实按・实拖・实限位；保留探针余红。** `ce5eff42a4d6e301a8b902050a8e3db16cd246d4`，[47454423958 / 15903782204](https://github.com/riyuewuxing/PhysForge/actions/runs/47454423958/artifacts/15903782204)，8 CRC，ZIP `fd30671eb22160f7f0ac10b125442557b99addb174deb7617794795cf041cbd2`。646 文件 dist 和 index 与 R1 全字节相同；单 paint 探针修正后，实际默认三矢量及另三矢量、斜面正交和头尾闭合均证。三个可见真指针命中唯一角手柄；实拖到42、向1°越下限到10、向89°越上限到75；所有最终 t=0，停留检查不变，真实侧栏在显示舍入内一致。实际使用旧封存 file 键盘 Home/End 后读10/75、再点受信预设及复位，回30。真实 1024 生成第3镜为 433px 高 Canvas，旧字本身清楚、独立原件经读；公式/HUD 与模型主字/三矢量零交叠，进/出没有推进时间。R2 唯一余红是脚本未展开“更多参数与图层”，没有实际勾到隐藏项；R3 正常展开，非产品失灵。
3. **R3：实际局部修复、现公式和剩余层。** `a8f4f6e90fd6d11795893e64242b4e014e81e8c5`，[47454830260 / 15904383886](https://github.com/riyuewuxing/PhysForge/actions/runs/47454830260/artifacts/15904383886)，job 145465536253 全绿，7 CRC；ZIP `76e243486e6f5cd50c3140a33a93419a87ae33e83bae1da8b50a8aa05e38ef25`，646 文件 dist `bd2b2018ffa9c02924f0375b21e893e9cc895faaeb08d7af4d0e46a39175d099`、index `7311928bd5e8470bc0dc73bb0f01bf8e0ad9eebd59588c0dbb4b3c383149ce8a`，Chrome 158.0.8127.88、经检验 runner CJK。
   - 唯一产品文件 `plugin.ts`：旧 blob `07e94e00c56d3da80d1996209b74ba3af042279c`，新 `3f9eb469bc6705dcf831f17f462fcbf4188e6ea3`。真实窄自由演说（≤1060、显式演说宿主、非 Story，且唯一此模式）只把三角形 `tri-mg` 移到真实箭头下面；实际力、三角、画布尺寸、摄像、其它字、DiagramIR/导出和事件都不改。1024 原字完整新框 x578.740–642.496；净公式边 37.504px、净箭头下 13.938px，六条箭头端点与旧对照逐项相等，原像素已看清。生成第3镜旧字槽与六矢量位置负控完全相同；4K 全 Canvas 关键字框/六矢量坐标保持，真 1024、Story3、4K/文件原式中 3.46 N 下界与“角域外”两行完整目视，R3 四相均无外链或页面异常。
   - 仅该 mode 的 `eq-bound` 把 [10°,75°] 的可达最小与 θ→0 角域外连续极限明确分列。原理论遥测0、现正常 N/F 和全部参数仍真实，不能把理论极限当可达终点。两项定位单测与其它五个原厂公式精确负控实际通过。生成 Story3 原三角/框与公式间在当前真实形态无新遮挡，不需要共享取景补丁。
   - 实际展开隐藏图层面板，结构/受力与力三角各自真实关/开（六箭分别归三，状态不动），每次 backing PNG data URL 的 SHA 复原为 `8887f8d204a5ebe5362e6036a48f280af7c451f09c4573a2500904d0564fa36a`；真实角域函数图有 N/F 区分与力–角轴、非时钟，恢复一致。没有替该模式强行展示专为死结/动杆的辅助圆。

## A–G 交接

| 门 | 实际证据与未夸张边界 |
| --- | --- |
| A · 预设实际浏览器 | 仅此原厂配置实际 1280 工作台、1024 在讲台/生成分镜、3840 讲台。真拖动并保持三个边界/中态、实际文件路径。未拿默认替另五模式。 |
| B · 尺寸/主题 | 新源真 1024/3840 projector、1280 chalkboard 交互和真 file 1280×800。旧同物理四宽两主题见矩阵。未重新穷举新式所有分辨率/手工缩放/设备组合。 |
| C · 独立物理 | 实测 2 kg 时 θ=10°/30°/42°/75° 的 (N,F)≈(19.902,3.456)、(22.632,11.316)、(26.374,17.648)、(75.729,73.148) N。独立检验真力方向、实际斜面法线、F 水平、mg 竖向，以及同一比例的第二三边闭合；没有把受力名称误译为绳张力。 |
| D · 时间/连续性 | 这是准静态构型模型，不积分物体的真实运动；真实每个拖动保持态 t=0 且暂停检查无漂移，不造周期/随时间的动力图。原厂可以 autoSweep，是演示参数时钟，旧独立控制两步及两速度可复用；未采新的自动扫描每帧同步/实体帧率，不能称全模式连续同帧。 |
| E · 视觉/印刷 | 直接 1024 缺口已修并目视实际原图；生成3、4K 与断网保留真实轮廓与新可达下界。R1 真浏览器下载原 900×860 SVG，原片内六箭闭合，法向末 N 和旁边真虚线在 1:1 有清楚空隙，不改已有真实 SVG。不是实体打印/TeX 编译验收。 |
| F · 真用户操作 | 真键盘选预设、唯一手柄真命中和 42→10→75 限位、t0 冻结、真实图层/独立力角图与恢复、真实讲台/生成3进退出、真实断网 Home/End/重选复位。在同依赖力学范围继承旧测量/支点、单步与倍速。直接目视已验局部，没有重复原旧全部选项。 |
| G · 修复纪律 | 只有证实的文字误导与一个标签位置；原 `equilibriumGeometry`、`getParamFields`、`getControlHandles` 和整段 `exportDiagramIR` 比对逐字节相同。数据/求解不变、不靠放宽阈值或造运动过关，不更新台账。 |

### 原生文件和严格边界

R1 真 UI 下载原场景 429 B `d8548ea52af45822b7baa1b8e2d6640cefe7d979aa3be99e805c790a537593b2`；真 `file:` 封存 2,158,709 B `2d5fc0655f5e06513f304103adf0a590709df82cf534e575f025a195e42e90a7`，R2 以**同一字节 HTML**无网运行并完成可信控件，而不是人工把参数注入状态。R3 同一原 scene 产新真 `file:` HTML 2,159,356 B `a0083045e56e852e1e49e89d7fc83f2d4a4262eeaca636ac90cb24af39a9e68a`，打开并真滚动公式行，t=0、显示和几何匹配旧物理。SVG 原件 18,363 B `f1b8e953ab511eb1b3691b3c04db49d7c52c2e95e8129ef737e3be2034b582ca`。云 runner 有安装验证过的 CJK，不冒称无字体系统、实体 iPad/GPU/投影、整站 L3 或实际发布授权；本证据按具体应用范围交根线。

### Git 保存的真实证据

完整 PNG、报告与封存文件还在各次固定 raw ZIP。这里保存真实未合成的关键红、原 scene/SVG、图层/拖动数据与真实原图。

| 路径 | 字节 | SHA-256 | Git blob |
| --- | ---: | --- | --- |
| [r1-actual-1024-right-gravity-label-red.png](evidence/similar-triangle-support/r1-actual-1024-right-gravity-label-red.png) | 68334 | `1e769a7384b1b27e1c439ae21bc0bbfbbf15bc71e155dfb1b2df8e106c1f8d44` | `27ec6377b9d0c81b9712be3a892072286f47c1b8` |
| [r1-actual-stock-worksheet.svg](evidence/similar-triangle-support/r1-actual-stock-worksheet.svg) | 18363 | `f1b8e953ab511eb1b3691b3c04db49d7c52c2e95e8129ef737e3be2034b582ca` | `6704be252984d474599a8e42308253cabd6c41ea` |
| [r1-actual-stock-scene.json](evidence/similar-triangle-support/r1-actual-stock-scene.json) | 429 | `d8548ea52af45822b7baa1b8e2d6640cefe7d979aa3be99e805c790a537593b2` | `6c3c3e672756017c64e76c0fd86dc415c92d1c9a` |
| [r2-actual-1024-generated-story3-before.png](evidence/similar-triangle-support/r2-actual-1024-generated-story3-before.png) | 71798 | `61c8c970ffc89ce75d7470101ed83b7a5e92d1b29a37fde77f1d6d01defdd161` | `a73cd2f09deed3c20b70686e3cf354ab3abf6b16` |
| [r2-actual-native-held-and-file-report.json](evidence/similar-triangle-support/r2-actual-native-held-and-file-report.json) | 180318 | `1a55c7df651b8be285869138e7d3b5ea1f5cadf88eea2a2b524ab9fb7a16edbb` | `902d87af8ef7df04526475d69ad1674cb016eefd` |
| [r3-actual-1024-fully-visible-triangle-mg.png](evidence/similar-triangle-support/r3-actual-1024-fully-visible-triangle-mg.png) | 72264 | `7743309ea99d1b31e1b40530a03cf1162fa9bbf9723cbb3529be26ccd44860e6` | `d42e923c19c430a9a46fcd70b5fe54b8df25debe` |
| [r3-actual-4k-domain-annotation.png](evidence/similar-triangle-support/r3-actual-4k-domain-annotation.png) | 231600 | `9f1e06e22a8baf7706fca8cb44e29d17c700c549be4d312af40b12058683ad8c` | `83ceb1918fac9b155bb914c32c7cbebd5f838f5f` |
| [r3-actual-file-origin-domain-annotation.png](evidence/similar-triangle-support/r3-actual-file-origin-domain-annotation.png) | 118904 | `cdc35b55207a6c5feeaf1f42ab8b853d2a65abfdb21af0aee70088dd7bc43ea2` | `717ee5a3468bb012dce42158d6ea56aa225b1710` |
| [r3-actual-native-caption-and-layers-report.json](evidence/similar-triangle-support/r3-actual-native-caption-and-layers-report.json) | 207185 | `2ef96ece19e09c79fa9c152412c75fa0883105decf73366a3d9d546824b686b5` | `5878d9b22128fa842f655b2a50852112a26e4def` |
