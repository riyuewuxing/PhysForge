# 拦截项、设备验收和回退

**试用候选，不是正式准入。** 产品 `dced19b9e5da29dda8fda5b8b4cf30eb2d828784`，A01 构建 [49101350843](https://github.com/riyuewuxing/PhysForge/actions/runs/49101350843) 的 Web，单课按 [包说明](https://github.com/riyuewuxing/PhysForge/blob/33baa98ace5e99eb5256100f0bc9dbde410cb27a/docs/final-parallel/astra-autonomous-evolution-20261213/delivery/a01/PACKAGE_RECIPE.json) 用 c9d3aa50 原件，依据见 [依赖封闭](https://github.com/riyuewuxing/PhysForge/blob/33baa98ace5e99eb5256100f0bc9dbde410cb27a/docs/final-parallel/astra-autonomous-evolution-20261213/delivery/a01/NATIVE_CLOSURE.json)。先读 [逐门状态](FINAL_GATE_MATRIX.json) 和 [原件](EVIDENCE_INDEX.json)；首次授权不包括真实设备、账户、付费、部署或发布。以下只供另行获准的当地责任人操作。

## 仍不能通过的原门

- **SCOPE / VAULT**。31 个精确键禁止运行；2 个只计数，零内容；另 26 许可子域和 5 首帧不得扩大，按 [正清单](rc-routes.json) 逐项限制。40 个禁止切换的代表演示面和 8 个仅计数面未测。限定 5/6 包、7/10 场景、7 项档案往返均已依法核验，不能抵销原 43 验证器。原命令在隔离目录实际 `exit 1`：catalog=42、registry=42。最小解除：有权方另立合法的原库存核对与安全审查；不得为补数字读取被隔离内容、注入空条目、修改 43 或以 42 胜任原门。没有许可就维持红灯。
- **MIXED**。旧 [48539119545](https://github.com/riyuewuxing/PhysForge/actions/runs/48539119545) #16403257740 仅 canonical.log，退出 1，31:25、34:23、88:62 三项 TS2322，宽类型 ParamValue 未缩窄为 number。当前原混合体禁止访问，**没有重跑**。只在独立 SDK [49093527854](https://github.com/riyuewuxing/PhysForge/actions/runs/49093527854) 还原负例和 [严格守卫](sensor-scalar.ts)，不得去掉坏输入拒绝或把所有参数改成数字。由范围持有人合法拆出独立契约后核原三处和所有旧断言。无此条件就不解除。
- **B4_PIN**。未改的 `scripts/audit-v4-p03-b4-cap.mjs`（2f373a5f…）在 69dc 退出 1；再次直接核 dced 的 SingleFileApp 适配器 d6606ea7…、export.mjs 4bd56f00… 与固定 84bea635…、59420cf3… 均不同。不是声称在 dced 再跑了命令。旧两件对新两件分别少 97879 B 而非同源同字节；新六件均 <2500000，见 [B4](gate-c9d3aa50.json)。只有有权方审老样本与精确版本差异，才可单列新基线，不改老 pin、不抹 exit 1。
- **SOFT60 / DEVICE**。软件成像的已测红灯是真实不足，不能外推真实 GPU。量化细节、ABBA 原件与否决理由见 [E10](PERFORMANCE_E10.md)。iPad、实际 GPU、投影、真实浏览器配置、实际密钥、联网 CORS 均未实测。条件不足标 NOT_RUN/UNKNOWN，不凭质量降级补齐。
- **GOLD / DECISION / RELEASE**。历史 176/258，82 未签、四旗舰正式 0/4。仅批准方审原图与 [逐项科学和风格取舍](FOUR_GOLD_REVIEW.md)、每个稳定键的真实证据和未覆盖处；不同意应按差异反馈，不让技术分子替代。云端没有合并、上线、发布、标签、密钥或正式审批。

## 隔离试用

1. 新目录、新浏览器临时配置，关闭同步，不连接个人库。拿 A01 的原套件，校验外包与文件清单；损坏即停。Windows 可用 `py -3` 代替 `python3`。首次离线缓存需正常完整打开，不能把 Web 的 index.html 当作单页。仅绑定本机回环，不对外分享。两个服务分别在包根开终端：
 
```sh
sha256sum -c SHA256SUMS
python3 -m http.server 8741 --bind 127.0.0.1 --directory root-dist
python3 -m http.server 8742 --bind 127.0.0.1 --directory pages
```

   根为 `http://127.0.0.1:8741/`，子为 `http://127.0.0.1:8742/PhysForge/`；查询 `?model=em-induction-double-rod&preset=single-rod-battery-drive`。文件对照为 `native/em-induction-double-rod/single-rod-battery-drive.html`，也可离线从 START.html 检索。iPad 走预先获准的隔离安全测试源或本地单课副本，不把电脑的 127.0.0.1 当成平板地址，不开用来绕过安全上下文的开关。
2. **E04 真实课堂**：冷开、暂停后 85 次真步进，t=85/60，v≈1.19297、I≈2.10527、x≈1.89479，能量读数 3.202+18.271≈21.473 J；回看第三个样本，双点量具的 Δt、Δy、斜率、梯形面积一致。1×/2×、按键、重置、切回课程，不遗留旧参数、事件和虚假时间。试授予/拒绝全屏，退出键、按钮、系统退出均恢复；拒绝时只能显示窗口演说。触控在图上做真实改参，取消操作不脏写。B2 用 12 V、53%、1.5 Ω 检 10.776 / 3.108 / .523 / 1.624 与底行；B3 真拖入射、临界角两侧；玻璃砖 1.50→1.51，尾注不被演示条挡，按 [实测](geometry-1540.json) 复核。
3. **投影与触控**：两个基址、断网 HTML；1024×571、1729×863、1733×864、1280/1920/2560/3840 的 16:9 及设备原生 DPR 和实际缩放，双主题。横竖/分屏、100% 和系统放大、焦点返回、手写笔与手指、误触、虚拟键盘收起，机上真测，不把 emulation 代替。后排实际确认标题、刻度、相位/单位、辅助线、底行数值、工作台/全屏、浮层及滚动触达。无裁断、误抢、舞台被挤没、遮数据、向量方向错置；记录设备、距离、亮度、解决/否决意见。
4. **性能方案**：在同设备同驱动同刷新、电源和热状态，优先 60 Hz 原显示及 120/144 Hz 高刷；固定 DPR 1 的 1280×720 / 1920×1080 与原生 DPR、工作台和真实全屏分层。E10 `em-3d-magnetic-fields/finite-solenoid-3d` 默认相机，E04 单杆对照，不改十匝、33 条、材质、质量、时间步。冷开单列；预热 5 秒，在前台记录连续 30 秒，1×、2×，至少三个样本，若有获准基线做 ABBA/BAAB 同物理时间窗。离屏另记，用户主动单次定位，物理态和历史不变；再拖动、复位、暂停及拾取，确认暂停无空转、无高刷超发。单课 E10 只验侧视投影，不能替代三维。
 
   最小记录：`product,manifest,host,key,OS,browser,GPU,driver,Hz,DPR,viewport,buffer,theme,camera,speed,power,thermal,wallMs,tSim,pose,drawCount,submittedVertices,insideView,presented,frameMs,scriptMs,uploadBytes,gpuMs?,heap?,gc?,reactCommit?`。采菜单/性能轨迹只选隔离测试页，不抓账户、凭据、真实课件或密钥。以物理姿态确变、绘制递增、实际呈现的交集计每秒新画面，另列可见数和墙钟倍率，给 p50/p95/最大帧时、丢帧、达速、后台恢复，无数据写 UNKNOWN。60 Hz 目标以实际显示支持下的持续节拍和每刷新真实呈现核对（名义帧预算约16.67 ms；不据此另设更松容差），未达到、跟不上或仅提交未见呈现均不得给通过。物理值同时须守原容差与事件序，不得降画质追数。
5. **持久与双窗**：只用人造小课；首次载入后断网重开并切换懒载课堂、导入导出 ZIP，在另一个空沙箱恢复、重载并逐字段比对；故意中断和坏文件必须拒绝且不破坏前一份。副屏仅展示，同步时刻、黑屏、上一步及关闭；主窗退出副屏不得继续操控。原生断网首开且重载、无远端请求；被动五键一律只看 t=0 初帧，禁互动、播放、导出；两暂停键不推进。B4 首步才绑定，检查末球 3 秒离轨和负势能说明，K+U 漂移界 0.07 J，不截停轨迹。
6. **真实 BYOK**：本轮只零外发合成。若日后获准且可零新增付费，仅由本人在独立配置私下输入允许的临时凭据，无凭据时保留 NOT_RUN。只用无私人材料的极短课堂问句，确认目的域、CORS、401/断网/超时拒绝、刷新仍锁、主动解锁、遗忘、旧请求结果不得回写，本地备份无明文。任何不确定传输或费用立即停止；不得把凭据、授权头或解锁材料放进聊天、截图、日志、档案、脚本、环境文件或仓库，不动系统认证设置。

## 构建、回归与回退

- [确切命令源](EVIDENCE_INDEX.json) 下每条 `runs[编号].commandSource` 含完整非 cone 清单与前置拒绝条件；只在另行批准且核实 public 的同库标准 Ubuntu 隔离 runner 中按冻结脚本复跑。Node 22、pnpm 10、冻结锁、Chrome 158.0.8127.88 及校验字体为原环境资料。增量只对相应范围。**不要**脱离正清单执行安装、全仓测试或任何普通 push/PR。
- 构建 49099240395 / 49100776641 / 49101350843：前置隔离后 `VITE_BASE_PATH=/ pnpm --filter @physforge/web build`，另 `VITE_BASE_PATH=/PhysForge/ pnpm -r --filter '!@physforge/singlefile-exporter' --if-present build`，真实原生用工作流中指定的 `node "$PF_QA/product.mjs" native` 六分片。原测试 `node "$PF_OLD/joint_units_cf3a.mjs"`、新测 `node "$PF_QA/units.mjs"`、原始内容 `node "$PF_OLD/joint_content.mjs"`。类型和目录先验见 `types` 任务；不得放大混测。
- 49099333703 直接量子和观测律；49099646906 挂原件 `rc-pair/rc-limited/rc-spatial`；49099496137、49100502153、49100969274、49101568715 保留每次红灯，正向补测；49101517506 真路由与离线，49099451843 和 49100974476 实物导出。档案离线复核命令见 [报告](FINAL_REPORT.md)。新提交如改变共同依赖需扩大复核，不能据本包跳过。
- 回退只需关隔离页面、Ctrl+C 停本机服务，返回原封未覆盖的包、端口和配置。不要用候选覆盖原站或清用户站点数据。受控数据如需迁移须先获单独授权、只试可逆副本、留原版应用与已验证回读的备份，不用候选回写唯一存档。产品原点 a4ba13aa0e565b46b6ed5fdc942627d85a3de003 仅供合法隔离对照；旧代理最后工作区未持久化状态未知。若批准方日后决定合并，先审精确增量、保留原许可与记录、检查所有 CI 触发和回退策略，未审不执行。
