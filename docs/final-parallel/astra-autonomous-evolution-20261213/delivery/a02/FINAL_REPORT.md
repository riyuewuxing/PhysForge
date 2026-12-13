# A02 独立验收记录 · 运行中

**没有联合通过，也没有正式签收。** 稳定键历史见 [historical-map.json](historical-map.json)；A01 独占产品集成。这里对各自绑定的输入陈述事实，不将不同候选拼成“全项通过”。历史 176/258，旗舰正式 0/4。只有 225 个原授权键能做对应范围，余 31 不扩大，另 2 只计数。42 模型目录不是完整 43 模型。

## 可复核的新增工程证据

1. [49091123660](https://github.com/riyuewuxing/PhysForge/actions/runs/49091123660) 产品 69dc843c，构建 e1a78022。复核 [9 份 ZIP 固定身份](pins-69dc843c.json) 与 [逐文件结果](gate-69dc843c.json)：双基址各 649 文件，Node 入口 gzip 349,297 / 349,311 B，Python 独立重压 346,856 / 346,876 B（压缩库不同，两套都保留，不能以后者替换门禁）；4 个整族分片 194 个离线 HTML 逐字节；209 文件 1,224 旧断言、7 文件 82 新断言。此处没有检查另 31 页的任意附加模式，真实 Web/原生只按第 3 节许可范围。
2. B4 这六页 2,398,187–2,398,194 B。原两件各比旧样本小 101,733 B，SHA-256 都不同。[49091560304](https://github.com/riyuewuxing/PhysForge/actions/runs/49091560304) 原门脚本 blob `2f373a5f7d41062c38dcf75fa902ebd877210812` 在 #16666491857 **exit 1**：适配器实际 `400e24565b44fce67f1bf88db4ca1430432ecf30`，旧固定 `84bea6359053ef0e4ecf8905c7230b3e5c7866ad`；导出器实际 `8e956345c1de20bb1390aa4445e20b1d83211b27`，旧固定 `59420cf3679a80f45b795fa1c4e65433c43fc6a4`。不是超体积，也不能把旧 pin 换为新 pin 抹红。6×严格字节与运行证据是另一门，旧签认要求另行裁定。
3. Vault #16666328678 原 43 验证器在非 cone 正向范围内读 42 / 42，**exit 1**；限定 5 包 / 7 场景 / 7 资产合并还原的 ZIP 完整性单列。没有伪造第 43 项，需具备完整独立授权的安全环境才可解除。
4. 旧 [48539119545](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119545) b04c5dc8 #16403257740 只取 canonical.log，SHA256 `1503c350d088404d1d56367411b2c60bf4a3494b82878ddf34e374dc2741b4ec`，混合测试原 31:25、34:23、88:62 三个 TS2322，`ParamValue` 不能当作 number。[49093527854](https://github.com/riyuewuxing/PhysForge/actions/runs/49093527854) 7ed4fd2c 只取 SDK，独立构造同型 3 处负控，严格编译准确失败，再由 [数值窄化](sensor-scalar.ts) 严格编译、真实执行并拒绝 7 个不合格样本，接受零；不读取、不修改、不触发混合测试本体，**原门仍红**。需原范围持有人只在合法位置验证自有属性、有限数值、明确缺失报错，保持所有原断言，重跑原门。

## 科学观测与跨端

- [49094490739](https://github.com/riyuewuxing/PhysForge/actions/runs/49094490739) 只有 solver 子任务作为本条准据，不能将整个 run 写绿。aa738bd8，#16667663754，直接推进、前台负荷、逐次存档和事件；194 个实键与 44 组压力时钟。151 个原样允许播放，43 个静态仅作 SDK 绕行负控。相对 [49090661195](https://github.com/riyuewuxing/PhysForge/actions/runs/49090661195) 74bd8dd9，新增 15 个稳态时钟门；全部 194 直接量子摘要、所有采样和事件均无差别。168,903 量子、38,534 次发出，M03 同刻末态覆盖一次。2,894 抽样状态 / 19,094 独立数值条件，194 错值负例全部被拒。见 [输入及逐键摘要](clock-aa738bd8.json)。该结论是抽样观测和原始量子等效，不是专家盖章。
- [49094105270](https://github.com/riyuewuxing/PhysForge/actions/runs/49094105270) 7ed4fd2c B4 双端 Web #16668001504 / 断网 HTML #16667916780，实际 12/12 课堂入口、重开、单步、播放、复位、直接输入。冷启时已就绪且未绑定，读数 active=0；预热参考为 1，两者需要真实状态字样支持，**首步后必须 1**。四球 180 次真实 Enter 单步至 3s，12 时刻各 15 通道与量子参考、双端均相同。末球 x=8.429598 m，vy=−11.065701 m/s；机械能 13.847906 J 相对 13.908 J 漂移 −0.060094 J，属所保留离散法的有限误差（0.07 J 预设界），不能宣称精确守恒，不能截停离轨。
- 69dc843c [49091365704](https://github.com/riyuewuxing/PhysForge/actions/runs/49091365704) 首轮 5 被动 Web 的 S01 3D 观测指向 2D，原件保留；[49093132181](https://github.com/riyuewuxing/PhysForge/actions/runs/49093132181) #16666829823 按 3D t=0 单独补读，原生 5 首帧 #16666537483。5 键都不做物理交互。另 26 限定路径 #16667207707 / #16667357616：Web S04 不是普通秒钟，原时钟匹配失败；#16668165288 按原始 t* 零时刻单独补读首帧/重载，M10 只比三个零时钟，二者均无动力操作。C03 只做既定静态事件；N01 仅可见光、N02 仅玻尔课堂、N03 单独半衰期，固定样本在 481 次读数上与独立计数重合；S02 只做允许的霍尔与流量。
- [14 个批准课堂键](permitted-69dc843c.json)：E03 6 个课堂波形/等效重力、M09 6 个弹球/人船、M04 两个固定水平课堂演示，两个真实宿主各 821 次步进、835 个记录全字段一致。改变外部档案末态已知读数 0.01 的 14 个负控各自被拒。10,695 条独立条件包括四个延时积分、单独小步长角方程、等效重力零场/负杆力、斜碰冲量、恰切不碰、人船质心及终止瞬间。首版把终止时间误差与能量误差合并，碰地能量差 3.23×10⁻⁸ J 触发 2×10⁻⁸；现分开验证到达时刻（两键最大 4.22×10⁻¹⁰ s，预设 <1 ns）与实到时刻的物理量（仍用 2×10⁻⁸，未放宽），保留终止后再单步不动的负控。

## 实际视觉与帧率

- [49092520961](https://github.com/riyuewuxing/PhysForge/actions/runs/49092520961) a4ba13aa→cff06538，SwiftShader，原始姿态逐次变化、GL 提交量递增，每臂 180/180，而 69dc843c 同法只有 159 / 156。两分辨率合计 18 张同物理时刻整帧 SHA 完全相同。真实 ABBA 720p 9.53 / 18.15 / 18.06 / 11.38 Hz，1080p 6.97 / 8.70 / 9.70 / 7.84 Hz，未达 60。1080p 候选 180 区间 P95 300ms，比旧 183/150ms 更差；未删。候选跑到约 16–18 秒而基线约 9 秒，长尾集中 10.8 秒以后。另列相同物理窗 0.5–8.5 秒，1080p P95 183 / 150 / 150 / 150 ms，真实频率 6.71 / 7.95 / 8.12 / 7.69 Hz，不能倒推因果或声称真实显卡通过。[逐臂重算](E10-analysis-cff06538.json)。
- 27be5d8e 首版在原批准实机尺寸的浏览器检查 Web 浮层与字形交叠 89→6，60 个输入焦点归还核验。07198b2b 增量覆盖真实换行高度与后画手柄，当前候选复核中，不能提前消账。
- 旧代码红灯、外部设备与最终候选剩余分别见 [机读状态](FINAL_STATUS.json)。真实 GPU/iPad/投影、在线 BYOK、正式视觉授权和发布均未运行。不能把上述任一局部试验或本次发现的新导出问题写成最终通过。

## 复核

从所有者私有包按原件编号解压为 `<id>.zip`，校验 controls-archives.json / pins-69dc843c.json；下列程序只读档案，不启动课堂代码。各阶段的公开 runner 用该运行 source 中路径固定的 workflow，不能把旧 YAML 拿去触发整仓。

```sh
python3 gate-products.py "$ARCHIVES" pins-69dc843c.json lesson-routes.json
python3 compare-traces.py "$ARCHIVES/16665244911.zip" "$ARCHIVES/16667663754.zip"
python3 permitted-laws.py "$ARCHIVES/16667207707.zip" "$ARCHIVES/16667357616.zip"
python3 E10-analysis.py "$ARCHIVES/16667540834.zip" "$ARCHIVES/16667252990.zip"
```

以上 20 件 A02 中间原件的归档不含更晚 #16667663754（下一份单独保全），也不重复存 A01 的产品包。不能从当前状态跳过实际同源双宿主复验或相应工程门。

## 8adfde5f 现场闭环与否决记录（持续更新）

- 以 8adfde5f487acb218f9c6805896faf5f2825148c 为底，直接核 [产品字节、原测试发现、入口、B4 六件和旧固定件](gate-8adfde5f.json)；双 Web 各 651 文件，Node gzip 348320 / 348325 B，B4 2402028–2402035 B，原锁定两件并不相同，绝不改 pin。新增 12 文件 160 断言与 209 / 1224 旧测试分列。受保护混合门及 Vault 原门不由此转绿。
- [时序及分析](clock-8adfde5f.json) 194 键，151 可动、43 课堂静帧；44 低帧率/压力时钟，2894 样本 19094 个独立比较。与 aa738bd8 逐键比直接步和分批步的采样、事件，不能将不动课当推进成功。[有限课堂](permitted-8adfde5f.json) 在限定模式的 14 键每宿主 835 帧、821 步，10695 个含单位、解析和观察量的独立比较。其余按许可单列，未做跨模式推断。
- [八组平面双端](https://github.com/riyuewuxing/PhysForge/actions/runs/49095951498)：185 键 × 2，起始、步后、运行、编辑、投影、退出和离线冷开。静止时不强行开钟。初次探针不能把 M02 半球与 E07 占空比的悬停目标当作不存在，已按真实空间 [点击拖动并比对平衡力和有效值](https://github.com/riyuewuxing/PhysForge/actions/runs/49097189165)。另 26 键 + 5 冷开 [初始授权范围](https://github.com/riyuewuxing/PhysForge/actions/runs/49095728042)。对应图像有真实遮挡，故各流程运行成功不计 A–G 全项。修复 78bfaa0e → 45b73004 后，原 E07 非标定 3 Hz 锯齿字号回归（原样 1223/1224，未改断言）；82ceb938 → adba8941 单独恢复标定域，复验中。
- E10 [九个原生侧投影](https://github.com/riyuewuxing/PhysForge/actions/runs/49096112809) 用 b2ca0ffe 的原件，不冒称离线三维。[两种 Web 基址](https://github.com/riyuewuxing/PhysForge/actions/runs/49096234869) 九键测真实 GL、相机、射线。有限直导线首次触点转动后落在移走的目标外，原失败不抹除；[真实触摸稳定性复验](https://github.com/riyuewuxing/PhysForge/actions/runs/49097097048) 拒绝 24.17 px 外点，稳定后 0.146 px 中心点接收，不扩大 13 px 命中域。有限螺线管长程中粒子离画，已发 82ceb938 一次性平移，保持原时刻和轨迹，不作黏性追踪。adba 独立实测未写入结果前不计闭合。
- [25 个源 ZIP，2716 内部成员](joint-archives.json)；所有者私库新增三个外包，合计 610866957 字节。含失败和补跑，另保留 CRC 与 SHA；不公开访问令牌或私有地址。取出原 ZIP、按索引核 SHA，再按各自 run/source 回看 workflow 的正向范围。对 8adf 可复核 `compare-traces.py <16667663754.zip> <16668675922.zip>` 和 `permitted-laws.py <16668208637.zip> <16668242970.zip>`。勿在本机全仓重跑。

## 目录、物理与实物 RC（不是签字）

底包 **c9d3aa500c6ac9c95e9a0b72168bef781cc1781b**，只读消费 [49099240395](https://github.com/riyuewuxing/PhysForge/actions/runs/49099240395) 11 件。见 [pins](pins-c9d3aa50.json)、[逐件指纹](gate-c9d3aa50.json)。双路 651+651 实物，入口 gzip 348996/348998 B。225 单页逐项核授权、字节、路径、SHA：481380863 B。B4 六件 2402041–2402048 B；非旧固定两件，历史标记仍红。原 209 文件 1224 断言按每一发现与实际结果判定；本轮定向另 13 / 163，E07 标定回归已闭合。5 packs、7 scenes；Vault 授权 7 件导入/恢复独立通过不冲销原 43 门实际 exit 1（catalog/registry 各 42）；旧保护混测原 exit 1 / 3 条保持，未运行，禁止用授权类型门替代。
 
- [真实时钟及科学见证](clock-c9d3aa50.json)：49099333703 → 16669509624，194 键、2,894 测点、19,094 数值比较、194 校验器负对照、44 时钟情形。151 动课，43 课堂不推进；直接步、批处理、历史样本、事件与 8adf 逐键未变。[补充受限数值](permitted-c9d3aa50.json) 严格 14 校内演示键，每宿主 835 条 821 步，10,695 独立检查；没有擅推至另外 12 件或五被动键。
- [边界与平台](platform-c9d3aa50.json)：重验 49099467010、49099458209 的 ZIP 内实物。两部署基址通过真实 worker 控制、隔离 IndexedDB、离线切换与导入后持久化九项，核五类真实导出头及字节、混合视角、路由与反基址拒绝；两窗、合成提供者与旧请求竞态仅限无真实密钥、无外发。未给真实服务背书。
- [独立产品浏览器](https://github.com/riyuewuxing/PhysForge/actions/runs/49099646906) 14/14 个分片，两个宿主 225 键各自范围及额外子路径九个三维键。14 job 完成不作 225 正式通过计数。[原展示扫描](https://github.com/riyuewuxing/PhysForge/actions/runs/49099496137) 先出 1,538 / 1,540 帧；M09 公式 T=2S/v 被文本探针误作 t=2s，三课堂没有普通秒读数。未改公式或旧失败，另 [限定四键读取绘制时钟](https://github.com/riyuewuxing/PhysForge/actions/runs/49100502153)，5/5 分片。实际 O01、B3、Bohr 4K 三组排版缺陷提交 [022656a2](presentation-close.json)；9fc0228d 首轮差分只在 Web 尾部增加 3 规则，双基址 12 键 × 1024 / 1733 × 两主题两模式通过。加测传统尺寸代表外的玻璃砖，2560 与 3840 发现尾注仍受演示浮条遮挡，否决此版本的排版闭合，漂移范围见 [b976e498](slab-clearance.json)。[原失败与定位重验收据](rc-archives.json) 包含 adba 的真实浏览器 49098410742、定位初次 49098498218 和改以演示播放后回工作台步进的 49098691210。新增 39 个原 ZIP、4598 原成员，外包 1207667044 字节，不含访问凭据。所有者私库按包名取回，内部文件名 <artifactId>.zip。A01 的构件不重复归档。
 
仅在已获准、单独存放的 ZIP 上读证据，不安装或运行 App：
 
```sh
python3 gate-rc.py "$ARCHIVES" pins-c9d3aa50.json rc-routes.json
python3 compare-traces.py "$ARCHIVES/16668675922.zip" "$ARCHIVES/16669509624.zip"
python3 permitted-laws.py "$ARCHIVES/16670646830.zip" "$ARCHIVES/16670114401.zip"
python3 platverify.py "$ARCHIVES" gate-c9d3aa50.json platform-pins.json
```
