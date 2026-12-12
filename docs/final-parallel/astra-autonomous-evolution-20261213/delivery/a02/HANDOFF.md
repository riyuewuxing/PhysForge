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
