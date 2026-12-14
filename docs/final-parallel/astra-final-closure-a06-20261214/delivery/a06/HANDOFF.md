# A06 交接｜先选用途，不要覆盖旧版本

**只用于隔离复核。** 已采纳的是 R18 独立课堂预览，不上线。此处的 R28 是工程候选，不代替 R18、旧站或正式验收。它不是 43 套全量产品。[验收与未决](FINAL_REPORT.md) · [状态](FINAL_STATUS.json) · [逐门台账](GATE_MATRIX.json) · [225 个许可身份](SCOPE.json) · [执行索引](RUN_INDEX.json)。

## 一、获取实际候选

- 产品源 [80cece2224deafba2aeb2c10df3757ddfe8b5f67](https://github.com/riyuewuxing/PhysForge/commit/80cece2224deafba2aeb2c10df3757ddfe8b5f67)，专属分支 `cloud/v4-astra-final-closure-a06-20261214`。不要把配方、取证或交付提交当成产品提交。
- [R28 唯一当前主分发包，GitHub Actions 临时下载](https://github.com/riyuewuxing/PhysForge/actions/runs/49226004829/artifacts/16723267747) · [生成](https://github.com/riyuewuxing/PhysForge/actions/runs/49226004829) · [实际下载复核](https://github.com/riyuewuxing/PhysForge/actions/runs/49274696010)。GitHub 可能要求登录；取证时标示北京时间 **2027-03-14 14:18:54** 到期，不保证永久有效。没有发布线上站点。前轮 R26 包已经被替代，不转交。
- 外层 ZIP 22,407,958 B，SHA-256 `9d06870809402bc76c0f4a13945fc6dead7db37938b10f936923b17daeade173`。只含 `PhysForge-V4-independent-80cece2224de.tar.xz`，22,407,756 B，SHA-256 `be44d34261ec4c42260190707bce299fc31d2cebd439aac5b5b09a8e86a62c41`。新任务再生后，外层 ID/哈希和过期日可能变化；须按该次任务元数据核外层。内件和清单应当仍逐字节相同，失败即停。
- [独立锁](kit/TARGET_R28.json)、[核验器](kit/verify.py)、[选择性还原](kit/restore_selected.py)。只取三个文本文件的 Raw 内容，放在待解包目录外的同一个干净目录。不要下载仓库全量 ZIP。可选脚本仅用 Python 3.11+ 标准库（含 lzma），不获取网络或用户数据。内包 SHA 可用 `sha256sum` 或 PowerShell `Get-FileHash -Algorithm SHA256` 核对。

## 二、打开课程

最简单：在新目录用支持 .tar.xz 的工具逐层展开。完整输出 1,551 个文件，逻辑 550,095,104 B；勿在旧工作树、既有档案或站点源目录上覆盖。先核对清单自身 SHA-256 `fc4302b00afa166a04ca6f35ac79835e87f66b638d184d2d944a1b19b69536a5`。清单不包括自身；应另有 1,550 文件。核验器可在展开前和展开后分别运行，下面假定解包根名为 classroom：

```sh
python3 verify.py --lock TARGET_R28.json PhysForge-V4-independent-80cece2224de.tar.xz
python3 verify.py --lock TARGET_R28.json classroom
```

输出中 `accepted: false` 是候选身份，不是验算失败。任何非零退出、范围或指纹差异都不要继续打开。离线课件双击 **START.html**，从目录进入，也可直接打开每一份 native 原生 HTML。194 个整族入口、26 个限定演示、5 个仅首帧，许可不随拷贝扩张。保留 LICENSE 和两份说明。Web 不是离线 HTML，不能拿 file: 打开 Web 的 index.html 代替本地服务。

若只取一节课，不必先展开完整树。[实测](R28_SELECT.json)：每次先核验全内包 1,551 件；下例只输出一份原生断网课和三份声明，合计 2,118,229 B。参数中课堂键来自 `--list`，不用猜。目标目录必须不存在；若磁盘或外部进程中断写入，不使用残留的半成品。

```sh
python3 restore_selected.py PhysForge-V4-independent-80cece2224de.tar.xz --list
python3 restore_selected.py PhysForge-V4-independent-80cece2224de.tar.xz one --course thermo-cycles-kinetic-md/md-400-pollen
```

只要 Web 时，把上条命令中 `one --course ...` 换成 `site --site root` 或 `site --site pages`，选一种输出。进入完整输出的 classroom 或单站输出的 site，使用新的临时浏览器配置、专用未占用端口；每条指令在单独终端，按需启动。不要绑定公网。

```sh
python3 -m http.server 8741 --bind 127.0.0.1 --directory root-dist
python3 -m http.server 8742 --bind 127.0.0.1 --directory pages
```

打开 http://127.0.0.1:8741/ 或 http://127.0.0.1:8742/PhysForge/ 。退出 Ctrl+C。若已有真实用户资料，不导入、不改写、更不为清缓存清空已有环境。

## 三、临时工件过期后

恢复链只依赖本仓合法精确 Git 源和元数据、冻结依赖及可用公开工具链，不需要任何历史 artifact ID、Dot 工作目录或 Space。以下是**需要时**的恢复入口，不是要求教师搭建工程，更不是发布授权。

1. 先核实是公开的 `riyuewuxing/PhysForge`、分支精确、无冲突，工作流仍为 GitHub 托管标准 Ubuntu，无私库间接资源、付费 runner 或其他触发。按 AGENTS 做实时预检；条件不满足即停止。不要检出整个混合树。沿用工作流内非 cone 正负清单、固定许可集、冷装锁和作用域断言。没有理由放开隔离、改题录或重用其他目录。
2. **R28**：以 [179e36a3 的配方](https://github.com/riyuewuxing/PhysForge/blob/179e36a37fbc2c200be572a4411a86d5b286bb1f/.github/workflows/v4-a06-r28-distribution.yml) 为准。经授权在该施工分支**只改**本交付目录下的 `REBUILD_R28`（不存在则新增，写本次唯一请求标识，不写个人数据，提交消息不能跳过 CI）。用普通非强推，确认 push 仅命中这一恢复入口。不要用默认分支 dispatch。配方提交 `ce0ed5e6213606f6ebdf5b400731a954c7e88443` 与产品源分别钉死，Node 22.23.5、pnpm 10.34.10、依赖锁 SHA-256 见独立锁；Git 推送事件本身不是任一产品输入。启动后核 public、源、清单和两个 Web 根、225 个单件、冷开、解包与拒错证据；内包相同才交付。实测 liblzma 5.8.3、zlib 1.3.1。若公共镜像/依赖不可得或封套字节发生变化，保留失败，先核验原工具链与文件哈希；不能自动改锁、降低画质或称精确恢复成功。
3. **R18 已采纳的预览**：仅按相同规则用 `REBUILD_R18`，不要和 R28 同时触发。[按需工作流](https://github.com/riyuewuxing/PhysForge/blob/c485785022e494b10354f1cf57fdbd10f16351c3/.github/workflows/v4-a06-restore-preview.yml) 使用 `465538eb9fafb229af0cedaf04566d06e9a52065` 与 `c94b7ca504ddb50cbf7a5bd435d3d8412a15d108`。原规范 ZIP 306,817,617 B，SHA-256 `104d965d5707ee977f21da99f1f9281ec297af5e3c34ea506f9019c7500364e2`，与 GitHub 的运输外包分开看。[已有实际冷重建](https://github.com/riyuewuxing/PhysForge/actions/runs/49214821300) · [实测](R18_RESTORE.json)。本次没有额外触发大 ZIP 的按需上传，仅当有请求时短留 7 天。该旧内容不使用 R28 专用选择器或 R28 锁。
4. **需要重新取证时**：历史 R28 浏览器流程中部分固定的 Web 临时挂载仅是当次交付输入，不是永久入口。从已独立重建、字节一致的 R28 内包运行 `python3 restore_selected.py PhysForge-V4-independent-80cece2224de.tar.xz bound --site qa`。它恢复两个精确站点、两组 proof 和许可声明，无需查找旧 Web 包。工作流在相同授权隔离范围内改用新的 bound，`PF_UI_PRODUCT` 与 `PF_ART_SOURCE` 都设为 R28 **产品**完整 SHA，因为归档内的 proof 指向不可变源；`PF_HOST` 为 root 或 pages，分别运行 `node kit/mount.mjs` 先核对。保留真正的新 QA 事件 SHA，不能把它写回旧作业。此路径已在 [49275722849](https://github.com/riyuewuxing/PhysForge/actions/runs/49275722849) 实测；旧时序、旧截图、旧 ZIP 外包不承诺逐字节重现。重测使用实际新日期和范围。

## 四、回退与上线边界

[真实合成数据可逆性](R28_RESTORE.json)：两个独立测试源分别完成 R18 存档及备份、同源向前、候选断网保存、缓存和库不清空向后、两种干净环境恢复、再次向前断网刷新。只说明**同一独立课堂系列**的合成数据。发生错误时停止写入，保留版本和报错，在隔离新环境先验证备份及恢复；不要让错误版本反向写入旧库。仅切回既有获准课堂预览，不能把 R28 静默替换为生产版本。

[只读核查](https://github.com/riyuewuxing/PhysForge/actions/runs/49220137354) 在当时旧 main `30a8787454967049c373d80c4e18064dbbe1978e` 的两条运行均未找到可用工件，未见该 SHA 对应发布资产、标签或可用 Pages 工件。看见一次成功部署不等于持有原包；未读旧站产品内容。未来若另行授权发布，必须先有合法可复用、独立确认的旧生产物和权威哈希、授权的隔离档案备份恢复证明、目标版本及来源审查、对应浏览器/硬件及全部正式签署，明确上线和回退窗口。先在隔离同源模拟部署及撤回，核对缓存版本、离线索引和只读导入，异常停止切换。当前条件不成立，禁止部署、合并 main、发布、改标签或以混合旧站填补缺证。

工程权威只有 GitHub；A06 退出后不需要保留其工作目录、缓存或任何 Space/Library 副本。
