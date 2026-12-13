# R18 交付、恢复与正式站边界

**当前不得发布。** 未合并、未部署、未创建 Release 或标签，未使用账户、真实档案、真实密钥或用户设备。独立课堂范围、B4 新指纹、R14 视觉取舍三项授权都没有批准采纳这一产品，预览采纳的询问另列。即使同意预览，也不能更新正式站。

## 可以直接使用哪一套

| 内容 | 身份与动作 |
|---|---|
| 程序 | [465538eb9fafb229af0cedaf04566d06e9a52065](https://github.com/riyuewuxing/PhysForge/commit/465538eb9fafb229af0cedaf04566d06e9a52065)；独占分支 `cloud/v4-astra-final-closure-a04-20261213`。后续的证据、自动化和包装提交不是新程序。 |
| 冻结 | [49138301632](https://github.com/riyuewuxing/PhysForge/actions/runs/49138301632)，工作流 `169841aae402cfc269276a394e0bd9d734af0c31`，输入检查点 `1aab19eb7c65c74c3aa37e16c504dd79ec5b7d72`。11 项任务；两种基址各 653 文件，六分片 225 单课。 |
| 同源核查 | [49138550685](https://github.com/riyuewuxing/PhysForge/actions/runs/49138550685)、[49138550529](https://github.com/riyuewuxing/PhysForge/actions/runs/49138550529)、[49138550604](https://github.com/riyuewuxing/PhysForge/actions/runs/49138550604)、[49138550549](https://github.com/riyuewuxing/PhysForge/actions/runs/49138550549)，核验工作流 `f12fd9d97657a59270ac2dc1ff21c77b1e2a4f69`。另有实测或逐影响域比对，见 [REUSE](REUSE.md)。 |
| 组包 | [49139071123](https://github.com/riyuewuxing/PhysForge/actions/runs/49139071123)，脚本输入 `fa2f0056d77c4108b8961a2c807153ce5725785b` → 工作流 `1da72803ed08e70b57b28369e4793e59f6234dba`。目录源、产品源独立标记；触摸与键盘共四个会话，检索、进入、返回均成功。 |
| 第二套恢复 | [49140088454](https://github.com/riyuewuxing/PhysForge/actions/runs/49140088454)，输入 `8ccdd9175b55f0919f1dc3092f288ccb8d64d9cf` → 工作流 `cac3470a437fca902ae2c979f264d0db4aabf52d`。不是冒充另一次 R18 编译。 |
| 使用地址 | [下载与开课](HANDOFF.md)。真正测试的是隔离 HTTP `/`、`/PhysForge/` 和断网 `file:`。临时端口随 runner 关闭。没有永久预览站；下文生产网址不是 R18。 |

### 下载物校验

三层校验不可混用。完整下载是 Actions 自行压缩的 [外层 ZIP](https://github.com/riyuewuxing/PhysForge/actions/runs/49139071123/artifacts/16687090886)，305,517,118 B，SHA-256 `6720fba6e1353ce2dc6e7823407c22abf90f47475c20776617e7b43fcbb8a1c0`。恢复演练生成的规范 ZIP 为 306,817,617 B，`104d965d5707ee977f21da99f1f9281ec297af5e3c34ea506f9019c7500364e2`。两者对应**相同的 1,551 个文件**。唯一清单 `SHA256SUMS` 自身为 201,992 B，`35902a7ea9033397921b2cf1e2f589f0048b5242bff0dc27698cdf3ed60999a6`，其他 1,550 件均按其逐件复算。校验值证明字节一致，不是数字签名或用户签收。

- [逐包记录](DELIVERY_HASHES.json) 给七份传输包的哈希、字节与保留时限；已下载并核实外层 SHA-256、CRC，另核完整包内部每一件。按顺序拼接 [00](recovery/00-core.sha256)、[01](recovery/01-pages.sha256)、[02](recovery/02-proof.sha256)、[03](recovery/03-root.sha256) 的原始字节，与包内清单相同；不转换换行或重排。
- 可直接取 [第二份压缩镜像](https://github.com/riyuewuxing/PhysForge/actions/runs/49140088454/artifacts/16686852206)，外 ZIP 内的 `PhysForge-V4-465538eb-classroom.tar.xz` 为 42,661,640 B，`8ecc20bbc85637d37b09de851e7b3c220adfc6b984067fe3e60507b894ab072b`。它和首次装配的同名镜像一致。每个包都解压到新目录，任何文件新增、缺失或不匹配都不能用于部署。
- 两份交付之外，[恢复脚本](recovery/reconstruct.py) 已通过 [独立恢复](https://github.com/riyuewuxing/PhysForge/actions/runs/49140088454/artifacts/16687420771)。使用 [锁](recovery/RECONSTRUCT.json) 指定的 R17 Web 与 R15 六分片、保存的目录和文本，在 zlib 1.3.1 下没有取 R18 首次编译、原包或原目录附件；逐件复算、回读规范 ZIP。恢复输入的来历与原档案身份分别记录。该演练不是旧生产站回退。
- 期限过后若原件和可用输入都消失，仅凭摘要不能复原。要从同一源码和同一正负清单重新干净构建，独立核对真实运行 ID、来源、实际传输 SHA 和全部 653×2+225 件；仅可在审核过的独立恢复副本中重新绑定新输入，禁止放宽原清单。无法逐件重现则是新候选，不得套用旧哈希或旧验收。

## 已走过的回退，而不是假定回退

[七阶段双基址实证](CLASSROOM_CHECKS.json) 的 `rollback/report.json` 来自 [49138550604](https://github.com/riyuewuxing/PhysForge/actions/runs/49138550604)。旧端是 [49135523008](https://github.com/riyuewuxing/PhysForge/actions/runs/49135523008) 受控重建的 **R11 课堂基线**（原允许 7 场景 / 5 套教研），不是生产 V3。各自同一浏览器原点、同一数据库，不清库。线上真实用户档案没有读取、转存或修改。

1. 用 R11 界面写一份合成档案并独立下载 ZIP。切 R18，新版本保持该记录摘要不变，额外一条无害模拟过期内置项不显示但保留。已知内置可见 10，含模拟过期项的原始库 11，不能据此称有 11 节课。
2. 新版断网保存第二份档案、检索新课程、导出 ZIP。回到 R11，个人记录两份摘要不变；分别用新浏览器上下文向 R11 导入新版复制档、向 R18 导入旧版复制档。最后再向前切换并断网重载，两份记录仍在。两路径七阶段共 14 次记录，验证内容不只是数目。回到旧版并不会使旧软件获得新的可见性规则。
3. 例如子路径 `index-B9vyqwC8.js → index-C4-ceRxQ.js → index-B9vyqwC8.js → index-C4-ceRxQ.js`，SW 作用域恒为 `/PhysForge/`，缓存 611 项，用户档案从 1 到 2 后 SHA `dfe18234698c566bbb7545e1a370d4d597eeb5546a9b2faa8b4fc10ff2cdb922` 一致。IDB、断网切课、授权范围文件导入另验。前次 [49135009007](https://github.com/riyuewuxing/PhysForge/actions/runs/49135009007) 的两个失败保留；修复按当前清单选择内置项，不扫描陌生正文，不以清空数据“恢复”。

## 正式站为什么仍不能推

[现网](https://riyuewuxing.github.io/PhysForge/) 2026-12-13 17:02 UTC 只读查看外壳，V3，711 B，SHA-256 `ac37302ffe9d00bc0570959db14e13ee78a2eabb2d88863f5bb21dace671ad24`。未利用线上旧混合包进入隔离内容。main 复核为 `30a8787454967049c373d80c4e18064dbbe1978e`；[历史部署 45420910020](https://github.com/riyuewuxing/PhysForge/actions/runs/45420910020) 现可取部署产物为 0。旧外壳、源码号和历史成功都不是可原样切回的 653 件新包，也不构成旧版备份。不能重建或逆向受保护的混合站来填这个缺。缺少可合法使用且不可变的生产旧版回退物或由站点所有者验证的独立回退机制。

**正式发布前置条件（均未宣称满足）**

- 授权方明确目标仓、站点、分支或部署方式、程序 SHA、范围及时间。仅预览同意没有生产权限。历史全量与独立版分别处置，保留隔离；软件性能、原面积门和真实设备等未满足条件不可默认转绿。实际用户数据或服务需另有专项授权。
- 在不破坏隔离的前提下由有权方固定生产回滚版本、来源和清单，先演练按原路径切回、SW 生效及允许的合成档案恢复。若只能取得受保护内容，仍由其合法保管方处理，不能为了部署扩大授权。若原点、部署、缓存策略有变，先重做相应差异测试。
- 限 GitHub Pages 目标时只把已核实的 `pages/PhysForge/` **内层 653 件**作为该项目站发布根。绝不把 `pages`、双端总包、`root-dist`、源树或证据发到该路径，不把根版 Worker 安装到该项目域。已安装站应等待正常更新，保留旧文件可取窗口和用户数据，禁止自动删库。
- 上线后先在独立上下文核冷启、热启、旧 SW 正常转移、离线再开、查询直达、深链接资源与 MIME；[01-pages](recovery/01-pages.sha256) 是逐件 URL 清单。按响应解码后的字节对照：`index.html` = `03f85511a451edb2436c08bbdffa21f036a40ea804a2bd1af845f7ddd86a0b38`，`sw.js` = `8215e28269eddccb6370e288fd422960837d3cc81cf0c998ebc5e54f72ae585d`，`manifest.webmanifest` = `d84033000ca3b99f4a8e5e67e3ec98b33498b5b634d8c62c34c8f51bed0898d2`。构建文件清单摘要 `b6b8249fecca4bdfc597719207b0a76f44878ffcafe9c4bb969c0757409c0a92` 不是浏览器 manifest 文件。再用合成记录复查单杆图上编辑与能量、LC 导学与导出、E10 画面/速度、双窗口、保存回读、备份恢复。不得使用真实密钥或真实档案代替合成验证。
- 若哈希混版、非预期请求、旧 SW 半更新、课件打不开、数据不兼容、越界或物理回归，立即停止扩大流量，按批准的旧版本不可变部署切回。核原路径、旧摘要、SW 恢复和合成记录完整；保留失败证据和用户资料，不清整站存储、不用强推、不要把 R11 课堂版误作原生产站。若预先不能安全回滚，根本不开始。
