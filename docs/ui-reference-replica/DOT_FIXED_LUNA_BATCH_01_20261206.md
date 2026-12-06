# PhysForge · Sol 固定单次 Luna 任务批次 01（2026-12-06）

## 授权与执行模式
此次是用户明确指定的单次内部 Luna 子代理施工模式。旧 DOT_OVERNIGHT_LUNA_QUEUE_20261205.md 及更早 Dot 全接管任务书仅作历史，**不再执行自主连续领取、追加任务或总控决策**。Dot 不自行施工、不重新规划、不变更模型/任务、不额外创建外部 Work/Chat/Codex 会话。按下面 5 个明确任务创建 5 个真实独立 GPT-6 Luna 内部子代理，每人只完成一个固定包，可在本次会话内等待其实际结果并收集。若产品只支持较少内部子代理，报告真实成功创建数量与未启动的任务ID；不假装已启动、不替换模型、不以计划代替调用、不改为自动化。用户决定下一批，当前批结束后停止。无后台执行承诺，不套普通Chat Turn/固定时长。若可选，使用 Luna Max 常规思考、不启用1.5倍加速。
 
## 进度实查、旧证据与基线
文档基线 d7a31672cf275be81e3bcaa4b8e917daf24c25c2。统一严格台账仍155/258（103待签，1历史排除），定向历史255/258。原三线及夜间扩展六线均有正式 STOPPED 记录（CL2扩展的独立状态文件也核实）。不能把昨夜的定向交付自报当严格通过。
- 原CL1 a5f9b211f42a3aea17f0ad629d0dd1290865f037；集成采证 af62f99e49fb56052a4f64cc272ef59ca4c7bb9e STOPPED，CL1 13文件103断言与X02/T02四文件47断言为报告记载；一次共同候选构建已核实 run47538721018 success、dist15940551496 未过期。
- 原CL2 edef92b442749b62e03188489fdea426e4db6692 STOPPED，产品49b0824c789e96749bf39bea81fb8df27061104a；run47544355115 success，art15943365521未过期，14个模型目录源/测试变动仍待Sol集成，不能整树覆盖。
- 原CL3 5e76ae9e659f79960bb1b36ab66a7bb3a4d73979 STOPPED，产品1ddc616a215f3b5f314ef287dcfd47fc51049946；run47545152757 13/13 success，14份artifact（含dist）可见未过期，9个模型目录源/测试变动待Sol集成。
- 扩展CL2 56b53fb9a3b59b48436d03ecd807df61336d2695 STOPPED，E05/E06 run47546119569、47546570149 各2/2成功，15预设定向采证完成，不重做。扩展CL3 c452be06004da18b7b1b7afb96bf07481cda853c STOPPED/false，C01 run47552768463 3/3成功，碰撞隔离未证实保留HOLD，不在本批接触。CL4 f7d9e25de0570094e674b6ae2f20bcf3928c075e STOPPED/false，E01 113/114 scoped，E02 23/88 scoped、65 HOLD（原run47540248473两job failure）。CL5 fc11e6f55c31e185e5b28865eefe15c5b6fa8e69 STOPPED，B1/E10已有原图与宿主问题，run47540608405通过限定复验。CL6 c1e4e3dff630b9a329028181c02d6c3e782158da STOPPED，C02模型单文件局部修复产品59c9d9998e105e7621def3bde67bd69e7a48de6c / run47540902935成功，待Sol独立集成，其余问题保留。
- 本批 5 线共同精确生产基线 **453365a4279b215a0aac2802737f8b9ba1d49522**（cloud/v4-c010-t04-cl1-integration），树c2bab72df4534813d8b895f149c7de039f3c5151；此前共同基线已实际构建。共享原始dist run47538721018/art15940551496，ZIP75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24，manifest d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee，index ba7e63025936c24260b669d82b0cc0bf9bb6dba7e367523c123bf0f1ad59d2a9。用于旧红复现或现存对照；改源码后必须重新建立精确产品，不使用旧dist声称新代码通过。
- 所有本批任务与CL2/3/C02待集成的生产目录互斥。不得直接使用文档分支作运行时源码、整体合并其他候选或重新跑上夜任务矩阵。N03/S02、共享宿主、框架、3D公共层、物理引擎、严格仲裁及最终集成仍是Sol独占；任何历史排除项保持原样。

## 共通施工边界（每个子代理必须直接读取本文件）
读AGENTS.md §8–11、docs/V4_DOT_MODEL_VISUAL_CONTRACTS.md、docs/V4_AGENT_EXECUTION_STATUS_PROTOCOL.md、下方指定旧证据。只允许公有 riyuewuxing/PhysForge 标准公开 runner。核实visibility、准确SHA、workflow触发器；禁止私库构建/用户设备/本地MCP/凭据授权/外部发布/部署/main merge/tag。每人只写指定模型目录中的渲染/布局代码及直接相关测试；engine.ts、presets.ts、共享SDK/宿主/全局CSS、其他模型不写。独立测试脚本、分支限定workflow和报告/状态文件名使用任务ID，禁止冲突、覆盖及盲目merge。每人从基线创建本任务新分支，先核实同名分支不存在或属于该任务可恢复状态，不强推。共同物理和测量阈值不可改；不通过隐藏教学内容、缩小字、硬裁剪、变更物理参数或降低测试阈值解决问题。字体保留完整LaTeX/KaTeX和语义。只处理非操作性教科书教学图。

完成标准：先从旧报告定位实际红项及原图；实施针对性产品修复（仅当能在指定所有权内确证）；新增至少一个直接防回归断言，实际发现并运行受影响模型测试、web typecheck、必要一次精确构建，真实浏览器复验旧红项和相邻影响域，保存实际前后PNG/测量JSON/必要SVG和真正file://，若修改动态绘制保留实际运行/暂停状态及独立读数。按适用风险补1280×720、1920×1080、2560×1440、3840×2160、1024×571、390×844 DPR2、投影主题，非机械全笛卡尔积。先修后验，不允许只生成新截图或汇报已有截图来冒充完成。测试发现不能只看总数，原失败保留，直接核查原图和实际Canvas字形/DOM包络。若确认唯一根因在共享宿主，提交精确复现、具体代码定位、建议最小补丁和回归方案，标HOLD；不可未经授权修改共享域或以无意义重复采证填充时长。真实独立局部工作仍可做时继续同一个固定包，不领取别的包。

输出每个任务唯一状态文件 `docs/ui-reference-replica/fixed-luna-20261206/<ID>-state.json` 与报告 `<ID>-handoff.md`，符合原状态协议，记录base/product/audit SHA、实际改动文件、已验证/失败/HOLD、run/artifact ID、ZIP与成员SHA256、原始图像和真实浏览器可获取位置、回归结果。原始产物留公共Actions artifacts，不大批上传Git。没有可获取产物就不称验证完成。结束写STOPPED及真实all_assigned_tasks_done，不把范围内仍有红项标true，不签strict。Dot返回5条任务真实子代理标识（工具可见时）、各自状态/提交/证据/遗留；缺创建能力就明确NOT_STARTED。Sol不授权本批修改主总账严格列。

## 任务 P01-E02（Luna 1）
分支 assist/v4-fixed-20261206-p01-e02；只写 simulations/em-capacitor-millikan/ 内渲染/布局（layout.ts、plugin.ts）与直接测试。旧证据：ref f7d9e25de0570094e674b6ae2f20bcf3928c075e 的 docs/V4_DOT_NIGHT_CL4_ELECTROSTATIC_20261205.md，run47540248473/art15941470824、15941208060，run47540846250/art15940709162。
- 首要 **真实断网小画布裁切**：capacitor-reference-double-gap 1024×571 file:// 画布684×220，文字“正对 400 cm² · εr=1” y=-13.9825..0.0175；核对 standalone fit、内容包络与局部紧凑重排。在不改变物理d/读数/单位的前提下让全部相关文字、仪表、极板可读且不越界，实际断网、单步/复位/图层及导出复验，1024和1280对照。
- 次要 **手机极板符号顺序**：closed-switch-const-u 390×844/DPR2 projector direct 的正负号 y=427.240/421.723（正电上板却显示在负标记下）。检查真实图元锚点、字形与上下极板对应，保留原物理电荷符号；必要时在模型局部改变标签排布，非简单互换物理极性。真实油滴/静态分支相邻影响域复验。
- 原65个HOLD中的generated Story共享镜头/公式卡位置问题由Sol保留，不要求本线修65项，不动 SimulationStage.tsx、App.tsx。提交可运行局部补丁及真实证据。

## 任务 P02-C03（Luna 2）
分支 assist/v4-fixed-20261206-p02-c03；只写 simulations/comp-relativity-quantum-tunneling/{geometry.ts,plugin.ts,直接测试}。旧证据 ref c1e4e3dff630b9a329028181c02d6c3e782158da 的 docs/v4-night-cl6-c03-geometry.json、docs/v4-night-cl6-c03-primary.json、docs/v4-night-cl6-teaching-final.md；run47539473835/art15941101589，47539878192/art15940308990。
- 修390×844 TDSE两预设左侧概率刻度、长字幕外溢及闵氏图长说明外溢，先从原图和报告提取实际字符串/坐标。用模型局部可用区域、换行/分栏和标签锚点处理，所有坐标刻度、量纲及理论含义完整，不能删刻度或将有限盒概率称远场透反系数。
- 三stock手机黑板/投影、直接演说/工作台/适用Story实际字形在界内、不互压、不压主体；桌面及UHD相邻影响域保持图元、时序和物理读数，静态闵氏图不伪播放；两动态教学图真实播放暂停并确认改前后物理态等价。宿主标题截断不在本线。

## 任务 P03-N01（Luna 3）
分支 assist/v4-fixed-20261206-p03-n01；只写 simulations/modern-photoelectric-compton/{plugin.ts,sceneBounds.ts,sceneGeometry.ts,直接测试}。旧证据 ref af62f99e49fb56052a4f64cc272ef59ca4c7bb9e 的 docs/ui-reference-replica/LUNA_CLOUD_1_N01_INTEGRATED_EVIDENCE_20261205.json、LUNA_CLOUD_1_CL1_RECHECK_20261205.json（同目录）；原档15940284432、15941251152、15941291065。
- 核实UHD光电管/伏安曲线/散射教学图的小标记及字体现状，针对模型实际可用画布（CSS像素而非DPR或外窗）增大教学字形、标记与箭头可读性；保持物理图元、轴单位、散射角、真实数值。利用已有N03响应式教学标记作为设计参考，不复制共享代码或修改N03。
- 先实测高能遏止、康普顿后向及同频强度代表原图的字号和净空，建立适用的大屏响应式门禁，保留compact/phone既有字体与无越界边界；9 stock实际工作台/直接演说相关影响域复验，对大屏/手机密集场景人工原图检查。不得改求解器或强制改变默认物理参数。

## 任务 P04-X02（Luna 4）
分支 assist/v4-fixed-20261206-p04-x02；只写 simulations/exp-electrical-error-lab/{geometry.ts,plugin.ts,直接测试}。旧证据 ref af62f99e49fb56052a4f64cc272ef59ca4c7bb9e 的 docs/ui-reference-replica/LUNA_CLOUD_1_X02_SCOPED_EVIDENCE_20261205.json、LUNA_CLOUD_1_OVERNIGHT_HANDOFF_20261205.md（同目录），run47540707920及47540958581/art15940664440。
- 修手机仪器主体、量程和刻度文字太小的问题，尤其 caliper-micrometer-drill。利用真实画布宽度在模型局部安排两仪表，保留测量几何比例、刻度/单位/分度、零误差与真实量化；不通过放大读数假装放大仪表。
- 390×844 DPR2实测字形、仪表和指针/把手命中/读数与实际输入相符；精确复验两仪表真实拖动、校准值恢复与stock恢复区分，不重新引入旧错误“校准值即stock”。四stock相邻视觉/接线/量测真值、层、镜头及实际打印和file://必要复验。共享标题省略由Sol处理。

## 任务 P05-C01（Luna 5）
分支 assist/v4-fixed-20261206-p05-c01；只写 simulations/comp-rigid-rolling-slip/{geometry.ts,plugin.ts,直接测试}。旧证据 ref c452be06004da18b7b1b7afb96bf07481cda853c 的 docs/ui-reference-replica/DOT_OVERNIGHT_CL3_ROLLING_20261205.md，run47552768463/art15946152233、15946607077、15945109669。
- 针对四刚体斜面竞赛原图在桌面和UHD主体偏小、手机四轨标签拥挤，进行模型局部教学构图和标记字号改善；完整保留四轨同一物理比例、角速度/平移/接触语义，不单独拉伸几何、变更求解状态或伪造排名。实际比较原生包络和字形，确保动态运动全段不越界。若调整必须动宿主相机则留HOLD并提出明确建议。
- 三stock真实工作台/直演：solid-sphere-slip-to-roll、bowling-backspin-return、four-rigid-bodies-incline-race。复用旧运动oracle，核实相同参数下真实运动、暂停/单步/复位、轨迹/读数和实际适用离线导出；旧已证滚动转变、反向和回归不破坏。不得访问或执行混合碰撞/武器模型路径，不新增相关范围。共享手机标题问题保留Sol。

## Dot 启动/结束
本文件的唯一授权是上述5个单次固定包。实际创建5个内部Luna并将各自 ID、文件链接、base 和所有权交给它们。可读取当前Git状态确定是否有已存在同ID的任务（禁止重复启动）。本次只核对实质交付和真实状态，按固定清单汇总，不自主追加、重新分派或开展下一批。平台不支持指定5个时如实报告实际创建数量、ID及未启动者；严禁虚构，用户另行决定。真实困难不隐瞒；交付结束返回Sol。
