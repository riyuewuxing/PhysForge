# R29｜离线试用、精确恢复和回退

这是工程候选，**未采纳、未上线**。课堂许可仅 42 个模型的 225 个入口，其中 194 完整、26 限定、5 仅首帧。不能当原 43 套正式验收。已采纳的独立课堂预览仍是 R18。见 [状态](FINAL_STATUS.json) · [结果](FINAL_REPORT.md) · [裁定清单](REVIEW.md)。

## 1. 下载并核对

- [唯一 R29 分发下载](https://github.com/riyuewuxing/PhysForge/actions/runs/49282859739/artifacts/16749577038)（可能需 GitHub 登录）。[生成](https://github.com/riyuewuxing/PhysForge/actions/runs/49282859739)、[另机拉回与恢复](https://github.com/riyuewuxing/PhysForge/actions/runs/49283995491)、[运输凭据](kit/RECEIPT_R29.json)。GitHub 标示过期时间为 **2027-03-14 20:09:31 北京**，不依赖它长期存续。
- 运输 ZIP：22,407,714 B，SHA-256 `de39119000d096ec7b503badb0a404c58b3231982e6bd021fca8a20f8e5916c8`。只应有 **PhysForge-V4-independent-22d4fe86e2fc.tar.xz**，22,407,512 B，SHA-256 `c2b67961cc8c443fd4bbcc612409932f9ab2883877457bf367988d36e2377b09`。内包每次精确重建必须一致；新 GitHub 外包的 ID、外包摘要和截止日需读该次记录。不要下载整仓 ZIP。
- 仅从本目录取 [TARGET_R29.json](kit/TARGET_R29.json)、[verify.py](kit/verify.py)、[restore_selected.py](kit/restore_selected.py) 的 Raw 文本和已核的内包，放进干净的新目录。可用系统 SHA-256 工具或 PowerShell 的 Get-FileHash 核对。以下命令只用 Python 3.11+ 标准库（含 lzma）。校验失败、存储不足或权限不明时停止，不使用部分输出。每种恢复都写入**此前不存在**的目标目录。

```sh
python3 verify.py --lock TARGET_R29.json PhysForge-V4-independent-22d4fe86e2fc.tar.xz
python3 restore_selected.py PhysForge-V4-independent-22d4fe86e2fc.tar.xz --list
python3 restore_selected.py PhysForge-V4-independent-22d4fe86e2fc.tar.xz one --course thermo-cycles-kinetic-md/md-400-pollen
```

核验器报告 1,551 件、550,097,458 B、225 课。`accepted: false` 是未采纳的候选身份，不是验算报错。示例仅写入 2,118,229 B，直接断网打开 one/md-400-pollen.html；保留同目录声明。不要编辑原 ZIP 或借其它预设键扩大许可。

## 2. 使用方式

- 全量离线：在新目录 **classroom** 下用支持 tar.xz 的工具无覆盖展开。核对清单自身 SHA-256 `d74f041f6ac9df0586de6988619db11d1580a05bdc4154c60c75e56a21734842`；除清单另有 1,550 个成员。运行 `python3 verify.py --lock TARGET_R29.json classroom`，核验后打开 **START.html**。不要用 file: 打开 Web 的 index.html 代替原生单课。
- 只要浏览器版：分别按需恢复根站或子路径。实测含说明及许可 34,039,277 / 34,040,077 B。进入空闲环回端口，使用单独临时浏览器配置，在当前目录运行所需命令。完整包使用时，下面两个服务路径中的 roots 或 sub 换作 classroom 即可。不绑定公网，Ctrl+C 退出。

```sh
python3 restore_selected.py PhysForge-V4-independent-22d4fe86e2fc.tar.xz roots --site root
python3 -m http.server 8741 --bind 127.0.0.1 --directory roots/root-dist
```

打开 http://127.0.0.1:8741/ 。或以下面方式启动独立子路径，打开 http://127.0.0.1:8742/PhysForge/ 。

```sh
python3 restore_selected.py PhysForge-V4-independent-22d4fe86e2fc.tar.xz sub --site pages
python3 -m http.server 8742 --bind 127.0.0.1 --directory sub/pages
```

- 若 Ctrl+K 出现“仅本页内存”，**关闭或刷新前先导出本页 ZIP**；它不包含未连接的本地资料库。浏览器权限恢复不会强制切换当前页的存储，也不会静默合并。保留原备份，在可持久化的新隔离配置里导入并重开核对后再退出临时页。若已经连接过资料库却暂时失联，请先恢复权限再重试，不要误把空档案覆盖原目录。未连接时目录同步受阻是有意保护。
- 授权内复核：`python3 restore_selected.py PhysForge-V4-independent-22d4fe86e2fc.tar.xz bound --site qa` 只恢复两站及校验依据（68,231,651 B）。在临时环境按 [下载复验工作流](https://github.com/riyuewuxing/PhysForge/blob/bda0bb1609ada28c65a7b70ae8c940c89acc2f98/.github/workflows/v4-a07-r29-recover.yml) 的限制挂载；PF_UI_PRODUCT 与 PF_ART_SOURCE 都是 R29 产品 SHA。QA 事件另记真实 SHA，不冒充当次旧记录。原浏览器工件只是临时取证，不是永久依赖。证据摘要和索引在本目录。

## 3. 工件到期后，只从 GitHub 恢复

[产品源](https://github.com/riyuewuxing/PhysForge/commit/22d4fe86e2fc77743ea318e8f4ac005b49fc6ad7) 与 [恢复配方](https://github.com/riyuewuxing/PhysForge/blob/b4c55aa8f5d11173fa044607a555f4d6d686de75/.github/workflows/v4-a07-r29-source.yml) 分离；前置版本 A06 `7e9b16758a278f86af892ce5f0dd3ccb12d6530d` 只提供冻结的合规机制及元数据，R22 的 225 份原生输出按原哈希校验，不下载先前的工程包。依赖 pnpm-lock 摘要、Web 树和总锁均由工作流固定。Node 22.23.5、pnpm 10.34.10、XZ / liblzma 5.8.3、zlib 1.3.1。需要公共依赖与获准托管工具链可用。

1. 仅在获准需要新取件时，核实仓库 `riyuewuxing/PhysForge` **仍为 public**、分支 `cloud/v4-astra-cloud-completion-a07-20261214`、事件和权限未变、标准公开 ubuntu-26.04 runner、无新增付费。核对上面固定配方和锁，保证只命中这条工作流。禁止全量混合检出，禁止私库/内部构建、跨项目工作区或扩大许可。
2. 在该分支仅新增或更新 `docs/final-parallel/astra-cloud-completion-a07-20261214/delivery/a07/REBUILD_R29`，内容为一次唯一非个人标识；普通非强推，提交消息单行严格为 **A07: recover the pinned R29 distribution**。只有这条消息加成功的完整核验才上传 90 天分发，普通配方验证不会再上传。不得从 main 派发。确认实际新 run、源和清单、两站、原生、离线与拒错结果后，按该次运输包摘要重新取件。启动失败先查授权和工具链，禁止改锁迎合漂移。
3. 最新配方对干净临时树仅屏蔽原生编译器临时输出目录，避免并行样式扫描漂移，保留哈希不一致的两次隔离重编与严格拒绝。详见 [恢复取证](RESTORE.json)。必要时复看工作流的受限上限和预检；证据留存 30 天，临时双站夹具仅 7 天。无需工作盘旧目录或 Space。
4. 如需回到 R18 预览，仅用 [A06 独立恢复手册第三节](../../../astra-final-closure-a06-20261214/delivery/a06/HANDOFF.md) 指定的 **A06 分支** 与 REBUILD_R18。R18 已从 Git [实际复建](https://github.com/riyuewuxing/PhysForge/actions/runs/49214821300)，其规范 ZIP 为 306,817,617 B、SHA-256 `104d965d5707ee977f21da99f1f9281ec297af5e3c34ea506f9019c7500364e2`；不可用 R29 的专用选择器、清单或产品 SHA 校验它。

## 4. 不自动切换、发布或修改旧数据

已验证的是 R18 与 R29 之间的**合成**双向迁移。使用正式备份时须有独立权限，先只读保全并在隔离副本中验证，发生差异立即停写、保留版本和错误、回到已验可恢复副本；不得直接清除用户站点数据或覆盖旧库。曾在旧 main `30a8787454967049c373d80c4e18064dbbe1978e` [只读核查](https://github.com/riyuewuxing/PhysForge/actions/runs/49220137354) 未确认合法可回退生产包，不以旧成功记录代替原件。仅在未来具备权威原包、旧版指纹、授权档案复原、正式门签署、硬件及具体上线与回退窗口后，方可另行申请生产变更。现在不合并 main、不部署 Pages、不发布 Release、不改标签。
