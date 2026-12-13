# A02 · 遗留整改 / 独立验收入口

**执行中。** 276e115444ce233d9ab921a6291164bb2697935c 建分支，完整祖先 3,243 提交；上游检查点 7200d1c485b5b904775f983cb1b97acecabf2072 比旧产品 a4ba13aa0e565b46b6ed5fdc942627d85a3de003 多 7 个证据/工作流提交，任务书另 1 个提交。非 cone、blob:none、路径正向检出。1048 份旧 workflow 的事件扫描：1025 push，16 dispatch，16 PR，无此分支 push/create。仅公开 riyuewuxing/PhysForge，禁止全仓或混合夹具。未观测旧代理暂存区；不能据此证明清洁。正式历史 176/258，旗舰 0/4；225 可核之外 31 限制，加 2 计数。6abab68e 的 40/225 不能自动转签。

## G27K/G29 · 5 个 run 的原件取证

21/21 ZIP、247,368,992 B、2,011 成员。下载自原运行，逐件校验 GitHub digest、head、repo、状态、ZIP CRC 及文件身份。**没有把 ZIP 上传至 Git 库**。单个长期保全包名 `PhysForge-A02-G27K-G29-originals-20261213.zip`，所有者私有 Library，247,503,664 B，SHA256 `abf57e3cb07807d1fb2060503261fbc9e0f74c13ee7e50ddc38122876f885ae4`。包含全部 21 份原件（原 ZIP 的字节未改变）、完整 file→SHA256/bytes 清单、源索引、复核程序；不含访问凭据。封装后以外层归档重新读取并重建两级清单，字节一致。持久原件若需取回由所有者按包名提供，不公开私有访问链接。

- [source.json](source.json)：每次运行路径、git blob、命令文件固定链接、声明 Ubuntu 标准 runner、子 job 及结论、原件下载 URL、时间和过期时间。最早失效 2026-12-26 18:35:11 UTC（不影响本归档）。
- [receipts.json](receipts.json)：实收 ZIP、逐件成员数和清单指纹、核实结果、场景、宿主。每个 ZIP 的 run_id 可回到 source.json。总清单 SHA256 `f716f2b77571b7dbc50613414f06b68e92251f5b635cbd8e77855bdc6e6b82a8`。
- [preserve.py](preserve.py)：`python3 preserve.py /path/to/PhysForge-A02-G27K-G29-originals-20261213.zip out`；或从原运行按 source.json 下载到独立目录命名为 `<artifact id>.zip`，传目录代替外层文件。要求 Python 3.10+，无网络，无解压执行。重建 `out/files.json`、`out/receipts.json` 后比对上列指纹和本目录。复现旧采集见相应 workflow 完整命令和静态正向边界，仅在另获准的隔离 runner 上运行，不触发旧分支。浏览器、字体、操作时间、录像编码和 runner 负载可影响再采集结果，重采不能声称为原件。

|run|历史结论（非新候选）|
|---|---|
|[49010877345](https://github.com/riyuewuxing/PhysForge/actions/runs/49010877345) 12 件|6 课 × 双宿主 × 6 宽 × 2 主题，144 次舞台放大，含表单、冷开、恢复与窄域交互的 518 张 PNG 对上原件。**0/144** 报告 document.fullscreenElement；演示布局不等于系统全屏。首次复核断言对此报红，现单列原值，未给原生全屏 PASS。逐图视觉和全科学另裁。|
|[49010886053](https://github.com/riyuewuxing/PhysForge/actions/runs/49010886053) 4 件|根 / 子路径 3 课 × 6 格式 = 36 件，录像重解 296 帧；实播时跨度最短 0.733 s。Hall/Flow 是静止对照，不把编解码差异当物理帧；合成半衰期单列。|
|[49011012069](https://github.com/riyuewuxing/PhysForge/actions/runs/49011012069) 1 件|两套各 607 URL，296 个带 MD5 引用，295 个唯一（icon.svg 重复）；词法绑定不替代行为验证。|
|[49010696883](https://github.com/riyuewuxing/PhysForge/actions/runs/49010696883) 2 件|仅 E10 提案 4 文件 15 断言、两套 648 实件逐一对齐，主入口 gzip 349937/349961 B。产品未吸收该补丁。|
|[49010964590](https://github.com/riyuewuxing/PhysForge/actions/runs/49010964590) 2 件|两尺寸、各 9 个时刻全帧 SHA 相同，33 场线/10 导体，8 组各 180 个物理时刻变化且 GL 提交增加。1280×720 ABBA：9.145/11.564/11.588/11.192 Hz，1920×1080：11.514/12.736/13.417/13.367 Hz。原始均值提升 13.84%/5.11% 小于同版首末漂移 22.38%/16.09%；相对末次基准仅 +3.43%/−2.17%。不能证明稳定提速，暂不采纳。60 Hz 未达，不外推真 GPU。|

A02 负责独立裁定，不代签。新 A01 尚无固定终验候选。下一项：静态拓扑可逆精确裁剪试验、授权逐键映射和验证复用；仍需同源终验、四金图、工程及平台回归，外部设备/凭据未跑，禁止发布。

## 上游补保及 E10 可移植整改

- [supplement.json](supplement.json)：另取 G27K 双基包、32 件 HTML、G28 剖面和四张历史金图对照，以及**更早 12/19 过期**的字体，共六件，1,457 个成员，所有者私有库 `PhysForge-A02-G27K-bases-G28-profile-and-fonts-20261213.zip`，SHA256 `55ea7733e2a4959fc24a6444c6b7676ab4ef4ea12b9f10882a772c415407f3f7`，117,425,070 B。不是本轮产品验收。历史图像中 B2 的原参照电流和灯压与基尔霍夫分支求解不合、B3 入射角按法线而非切线、E04 电机驱动时磁力向前、E10 匝数相符优先于参考像素；不恢复参考物理错误。
- 可移植补丁 [6720126f](https://github.com/riyuewuxing/PhysForge/commit/6720126f3a861af2096587f5875c56da4659de06) 的三件工作台文件和 git blob 见 [e10-proof.json](e10-proof.json)。仅在原 E10 磁场静态管线局部重绘启用。正齐次投影下各三角形的透视投影在三顶点凸包内，使用屏空间外扩矩形与原序连续 32 三角形包围框排除不交前后缀。保留中间段、网格、顺序、透明度、轨迹、抗锯齿、分辨率、上传及原 scissor。变换/索引/顶点变化失效，近裁面、病态投影、已有 drawRange、不适用材质均全量回退，异常后恢复选取和几何。已通知 A01。若有误裁，整组撤回这三件，勿更改原物理或分辨率。
- [首次 49013858764](https://github.com/riyuewuxing/PhysForge/actions/runs/49013858764) 定向 17 断言，但 web tsc 真实报红：allowlist 将 4 个稳定 ID 当作目录名；修复稀疏映射并保持固定权限，未改产品。 [重测 49013961900](https://github.com/riyuewuxing/PhysForge/actions/runs/49013961900) 4 文件 17 测 + tsc + 根、子路径各 648 文件，入口 gzip 349945/349959 B。与 a4ba13aa 同尺寸、同软件栅格器 ABBA + BAAB，每臂 180 间隔，全部物理时刻及 GL 调用数递增。重算全部八臂而非沿用四臂旧 judge。1280×720 均值 10.301→12.466 Hz (+21.0%)、1920×1080 10.825→13.111 (+21.1%)；p95 降 14.3%/15.5%、三角形降 43.7%/44.9%、上传字节不变；同尺寸最慢新臂快于最快旧臂。两尺寸各九个时刻**对照端强制全帧**与候选局部重绘 PNG 字节和物理状态相同。见 [e10-proof.py](e10-proof.py)，按 JSON 的 archives 下载 ZIP 命名为 id.zip，`python3 e10-proof.py 目录` 重算。不是所有姿态、所有相机或硬件等价证明；**SwiftShader 60 Hz 未达**。A01 新版本需要独立测。
- 独立时序首轮 [49014374058](https://github.com/riyuewuxing/PhysForge/actions/runs/49014374058) 测 A01 中间候选 a562799f，直接 129,243 个物理量子与不规则批进，比对事件、样本、瞬时读数和历史。193/194 对齐，M03 末步同刻替换令验证器按序哈希报红，修正校验须同时锁定发出序列与同刻终态，不得只放宽恒等。另发现 21 个静态键在绕过上层时会出现显示时间与状态时间不一致，已交 A01 处理。尚无全模型科学结论或联合签收。

## A02 · 5787487e 中间版本（不是最终同源验收）

1. [历史输入重建](historical-map.py) 与 [256 键映射](historical-map.json)：只读取固定 SHA 上列明的三份对账源。对照原冻结账的 Git blob 元数据，不读混合账正文；签署按旧账转录 originalFrozenVisual，P03 的 previousFormalEvidence 有 150 处文本不同，不能代替原冻结列。225 许可层含 169 已签、56 未签；31 保留限制，不动；2 项仅计数。原 220 旧状态、82 未签，交 54，并 248，正式 176/258 和 0/4 不变。旧 G26c 的 40/225 及 18 类全局未闭仅供定位。工具在仅含三份源的稀疏目录运行 `python3 historical-map.py 仓库根 > historical-map.json`，**不是运行授权清单**。
2. 校实 A01 按相同 blob 接收 E10 6720126f、B4 [92189d99](https://github.com/riyuewuxing/PhysForge/commit/92189d99af8329928c3d3af1cb42c3abe98e4765)。B4 的 3 s 动能大升不是碰撞增能：有限导轨右端 x=5 m，末球先越过球心，再整球通过。保留原 Rapier 自由落体，增加竖直速度、几何净空和势能零面说明，不伪造接触事件。3 s：vₓ=3，vᵧ≈−11.0657 m/s；K≈65.7249 J，U≈−51.8770 J，K+U≈13.8479 J（初始 13.908 J；有限步误差约 0.43%，不外推为无误差）。[49015666530](https://github.com/riyuewuxing/PhysForge/actions/runs/49015666530) 10 文件/46 测、隔离 tsc，含 g=0/9.8 和 3 s 越端量化。
3. [194 键逐项](measurement-5787487e.json) 为 30 个整族授权模型的独立观测律和时钟检查，**不是 A–G、真机或独立专家签收**。中间产品 5787487e507b4d90eee69584da9e314785fd68c2。[49016078287](https://github.com/riyuewuxing/PhysForge/actions/runs/49016078287) 对比直接求解、批进、事件序列、存档回看、同刻末态覆盖及显示尾。166 个可推进、28 个静态契约（另在原始 SDK 绕行作负对照）。168,903 个原始量子、38,534 次发出、38,533 个存档时刻；M03 同刻终态正确覆盖 1 次。5 个有效 FDTD 各 18.5 s、88,800 格点时刻重算、150 行屏均方值核对，1 个非法缝隙未推进。30 s 双摆、20 s 振子、E10 独立环积分和有向相位，B2 节点二分、B3 菲涅耳、E04 功能量等见 `observation-laws.py`。
4. 首轮实际数值条件 194 键通过，但单通道篡改仅拦 191/194：2 个晚期碰后墙反射和 1 个斜面转折后速度不在早期约束窗内。**没有换掉末态负例**。[49016302913](https://github.com/riyuewuxing/PhysForge/actions/runs/49016302913) 只增采 B4 六键构件状态，逐字段保持前次完整轨迹，加入质心动量、转动和平动能及晚期速度重算，原 194 个错值均拒绝。抽样 2,894 个状态，19,094 次物理条件比较。取 16634352946.zip 的 `joined.json`，以 d6dad10a 版 `python3 observation-laws.py joined.json laws.json` 复查。更晚 SDK（含 settleFrame）和其他 31 个许可子域仍须按真实边界取证。
5. [新增 11 件原件](intermediate-archives.json) 共 1,445 成员。所有者私有库 `PhysForge-A02-E10-B4-observations-r2-20261213.zip`，94,628,571 B，SHA256 `2f95a21a7d743f40f5f950892ffc0f06a9f0d7d8fcd5fd16cb1a845ba0c93a94`。恢复时重新核验外包、11 份 ZIP、194 键数据及检查程序绑定；未重跑已验工作。R2 金图并排原件 16633843434：E04 速度叠 ×、B2 非同参、B3 长行贴值、E10 图例及标题干扰已交 A01，不能提前批准。

## 增量入口 · 独立证据不是联合批准

- 转 [本线进展及复核命令](FINAL_REPORT.md)、[统一状态](FINAL_STATUS.json)。A01 是产品集成唯一责任方。未对旧候选兜底过户，最终产品 SHA 尚未固定；原正式与保护边界不变。其后若有新提交，以同源差分与相称复验为准。
- [20 份追加原件](controls-archives.json) 收纳带失败的早期真浏览器、原 B4 pin 失败、修复后双端轨迹、独立长时钟、真实 GL 提交与像素对照。所有者私有包 `PhysForge-A02-controls-and-physical-witnesses-20261213.zip`，243514653 B，SHA-256 `81ad5763504c36c50e850df4733cdedbbb0fc9cc302f88c8458b777d89c6d97a`。20 份 ZIP 内 1,113 成员，外包另有 MANIFEST 和一份仅诊断日志；未复制受限混合夹具。与 A01 已归档的 69dc843c 225 页 / 双入口产品不重复。
- A02 交 A01：E10 `6720126f` + `e10ae695`，B4 `92189d99` + `186e2f5e`，实图避让 `27be5d8e` + `07198b2b`。Web 原生按组装差异做精确增量，不用整个组件跨线覆盖；首版原生误带课名表在 A01 已改为编译期裁剪。严禁用此前测试数量认定最终状态。

## 联合底样与新增差分

- [底样 8adfde5f 及其否决项](FINAL_REPORT.md)，[25 件追加归档索引](joint-archives.json)。E10 离线侧投影 eacd3af0 → b2ca0ffe；字形与直接操作 78bfaa0e → 45b73004；E10 离屏定位、锯齿兼容 82ceb938 → adba8941。目前准入结论见 [状态](FINAL_STATUS.json)，没有签收。后续先核 [影响组](https://github.com/riyuewuxing/PhysForge/actions/runs/49098410742) 与 [定位](https://github.com/riyuewuxing/PhysForge/actions/runs/49098498218)，不能把 45b7 误报作旧单测全绿。

## 12-13 RC · 先看最新裁定，早表不覆盖新表

补充权威入口：[状态](FINAL_STATUS.json)、[证据与复演](FINAL_REPORT.md)、[增量关键原件](rc-archives.json)。主体 c9d3aa50，首轮投影差分 9fc0228d；额外的大尺寸玻璃砖反例不在旧四档代表内，已由本线补出，待同源复验。严禁据原 176 / 258 或流程绿灯推导联合结论。
