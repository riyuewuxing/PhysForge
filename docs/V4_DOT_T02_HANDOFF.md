# PhysForge V4 · T02 Dot 施工交接

**状态：已交付待 Sol 独立二审。公共 UI 自动化通过不等于 43 个模型的教学视觉终审，不计作 V4 发布。**

## 基线、分支和边界

- 冻结功能基线：`dedad9454d23edf5e39d0a027a8818a8d517a121`。
- T01 台账：`6d7a6c4087ec9a170e9de51c79009abccce06eb0`；开工基线：`fac590aaa49b14e589db7ac603e07ca900158429`（仅在 T01 上新增任务文件）。
- 独立分支 `cloud/v4-visual-requalification-t02-dot`，目标仍为 T01 分支的 [草稿 PR #237](https://github.com/riyuewuxing/PhysForge/pull/237)。
- 产品候选：`19a51cc1d36f9ea7d21418c50d8429cd0c813e3b`。其后 `35ace4814080e32b4a0d10806d316f690f05aa46` 仅增离线/导出验证 workflow；其后的分片补采 workflow 和交接提交也不改产品依赖；交接仅增文档及覆盖数据，不改产品依赖。
- 未合并、未部署、未改 main/标签/T01 文件；未改 43 个物理引擎、世界单位、固定物理步长和事件检测。未使用用户机器、本地 Luna、MCP、Work/Codex 施工。
- 额度：没有创建或调用 Work/Codex 任务。Dot 底层计费、余额与其是否计入订阅共享池 **UNKNOWN**，本任务不把执行路径当计费证明。

## 实现

- `apps/web/src/index.css` 集中管理 CSS 视口尺寸。1600×850 起启用大屏密度，保留紧凑/金图基准的 48px 顶栏和目录、272px 参数栏；大屏按有界尺度独立调整控件、字号、滑条、参数栏、工具菜单、公式和课堂控制条。
- `App.tsx` 用现有公式安全区约束标题宽度，而不是固定 620px 大屏上限；溢出时换行。保留参数、分镜、黑屏、演示退出和 2D/3D 状态路径。
- `SimulationStage.tsx` 按实际图表容器更新示波器尺寸，与物理数据、回放及 Canvas 世界坐标解耦；大屏初次装载时增大坐标刻度。3D 只改共享 HTML 读数/图例层及其占位；没有统一改写 2D Canvas 物理标签或自动镜头。
- 保留产品系统字体回退，不打包新字体、不请求 CDN。Actions 安装本机 Noto CJK，记录安装前后；利用 Chromium 的实际字体匹配和 DOM/Canvas 图样验证。没有中文系统字体的设备仍依赖系统字体覆盖，未承诺自带完整 CJK 字体。
- 独立 CI 一次构建、六个分片共享 SHA 和完整 dist 哈希。浏览器检查真实 DOM 尺寸、控件中心命中、卡片交叠、标题文本截断、Canvas 面积、必要滚动、代表性拖动/公式切换和真实全屏出入。DOM 通过不是 Canvas 内重叠、构图或硬件性能证明。

## 回归和证据

- 首轮 [46923904826](https://github.com/riyuewuxing/PhysForge/actions/runs/46923904826) 的候选 `13611db` 已采全 70 组视口组合，142 张场景 PNG；11 组全屏长标题截断，四个布局分片失败。抽查原图定位到固定标题宽度。旧 PR 事件另有 [46923924723](https://github.com/riyuewuxing/PhysForge/actions/runs/46923924723)，源头为更早的 `06c348a`，不用于最终验收。
- 最终布局 [46924408548](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548)；产物、实测数字和逐模型结果如下。构建任务 `143614978868`，M05 逐文件发现 23 项回归，包括共速、有限边缘停止和无限支撑显示；入口 JS gzip 331023 字节，低于 350 KiB。
- 同一个 dist 的 [离线/导出 46924838873](https://github.com/riyuewuxing/PhysForge/actions/runs/46924838873) 通过，任务 `143616553495`，产物 `15630603808`，实际 PNG、WebM、白板导出、子路径、3D 切换，以及 M05 断网后由 Service Worker 刷新。未改独立单文件教学壳；不扩大为 43 份离线切片复验。
- `index.html` SHA-256：`0666447611deed89cc17512fc01904601f1712577e29ba852bf4e6f5924f84ad`；dist 内容清单 SHA-256：`6668396b1f79f527febb686360c797d017848289c0c5e13dfa6ae95b36fa3777`。仓库样式只依赖本地资源；验证脚本拒绝非预期外部请求。
- 看门狗已设，复核了排队、构建、首轮失败、修复、终态和产物。T0 为 2026-12-02 16:00:10 UTC（接手回执），T1 为 16:19:28 UTC（标题修复版开跑），T2 为 16:27:44 UTC（汇总已收回的证据）；不把等待时间填为有效施工时长，按 Dot 专项任务书实绩交付。

## 视觉读图与独立二审

- 打开 T01 E10 原始截图，看到了方框；同源新截图中汉字可辨。字体实际匹配记录及样图在布局分片 0。最终候选也逐一打开了四旗舰对照以及部分同 SHA 缺陷原图。实际产品截图上检查了 M05 Canvas 中文、S04 标签、E10 图例；没有把字体加载事件当目视结论。
- 在首轮对 43 个默认场景的工作台/全屏配对联系表做目视筛查，对四旗舰实际截图与仓库金图并排查看。金图 1024×571，实测 1024×576。E04 实际为双杆而参考为单杆，发光保留但舞台/读数尺度不同；B3 光路和冷暖层次清楚，主图布局与参考仍有差异；B2 拓扑/读数和参考状态并非完全相同；E10 实际为 Helmholtz 双环而参考多匝线圈，空间材质有效但不是同物理状态的严格金图通过。
- M05 1920 运行后期看到了共速和持续支撑，保留 T01 的无限支撑行为；有限边界测试通过。S04 1920 的约化时间确已推进；4K 能看见探测器和行星，轨迹仍弱，且 B5 的默认姿态也有主体偏小的视觉风险。B3/E04/B2/E10 严格视觉金图签字及模型内标签遮挡、自动镜头/P0 S04 另行处理。
- **NOT_RUN / NOT_REVIEWED**：259 个预设的逐个动态认证；真实 iPad/GPU/投影；无 CJK 系统字体环境下产品离线字体义务；所有主题及全组合；逐原图的 43 模型严格独立二审。未跑 AI/CSV/教研内容和发布 L3，因为相关代码未变且本轮不发布。
- Sol 二审顺序：复核源码 diff；按下表产物取原图，对同页同预设优先复查四旗舰、M05、S04；核对 Canvas 标签是否有物理遮挡、是否仍需整体镜头或模型内字体整改；确认后再计 T02，不提前开 T03。

## 终态和量化

- **7/7 Actions 任务通过**（构建一项、布局六项）；**43/43 默认模型**，另有 27 个代表性视口行，总计 70/70 行。解压、解码并逐帧核对了 **142 张场景 PNG** 的 SHA-256 和图像尺寸，另验一张 CJK 图；11 处标题截断复验为零。实际报告与截图不替代 Sol 签字。
- 大屏尺寸实测：1280×720 保留参数栏 272px、顶栏 48px；1920×1080 全部 43 模型参数栏 336px、顶栏约 61px；2560×1440 参数栏 448px、顶栏约 82px；3840×2160 参数栏 480px、顶栏 88px、课堂主要操作最小高度 56px。1280×720 仍为紧凑布局，非 44px 远距门禁。
- Chromium 158.0.8127.36；Linux 内核 7.0.0-1020-azure；Chinese DOM probe 命中 Noto Sans CJK SC 的 13 个字形；实际 DOM/Canvas 共用探针原图哈希 `ae3320e97a28358810f92db2e4d180023946484f2ffb65ff3c7c87668463a923`。示波器字号在创建时选取；跨断点的热切换重新排版不等于重建字体，Sol 可专项抽查。
- 初次复验时分片 0 的 apt 镜像慢；没有重建候选，为该分片单开 [同一 dist 补采 46925462202](https://github.com/riyuewuxing/PhysForge/actions/runs/46925462202)（任务 `143618814587`，success）。原分片随后也完成，本表以原六分片为准；补采不重复计数。
- 完整 [覆盖 TSV](v4-dot-t02-coverage.tsv) 和 [逐截图哈希](v4-dot-t02-screenshot-sha256.tsv)。每个归档含 `<分片>/report.json`、初始工作台/全屏原图或适用的运行后期图，Actions 设置保留 14 天。
- `mech-block-conveyor-1920-1080-1-late.png` 和 `stse-gravity-assist-rendezvous-1920-1080-1-late.png` 是本轮两项关键后期场景；图像状态由对应 JSON 记录。

| 分片 | 作业 ID | 完成行 | 原图/报告归档 | report.json SHA-256 |
|---|---:|---:|---|---|
| 0 | 143615593494 | 13 | [15629658336](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548/artifacts/15629658336) | `b16572857cab2738ded56de06c859bab7966fae3c06557278fad60b24c15aa99` |
| 1 | 143615593795 | 12 | [15629802068](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548/artifacts/15629802068) | `64ad1ad6cbebef839fda2c85895936620c51d0a07730880366d14be5c9213621` |
| 2 | 143615593416 | 12 | [15629762124](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548/artifacts/15629762124) | `891f47c408c6cf00c1498b25543841f562c7aec132f28b9805eecbe0ff59e837` |
| 3 | 143615593547 | 12 | [15630757073](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548/artifacts/15630757073) | `f78030d3bdba0b0dcb8802516946d5e46fe183180e0dd254cf8f3e542d21a35f` |
| 4 | 143615593611 | 10 | [15630288459](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548/artifacts/15630288459) | `90c98ca165fce950f391062f6126d8305acb5bc8a55a685d8f2ac4456b3fd6ee` |
| 5 | 143615593706 | 11 | [15630412176](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548/artifacts/15630412176) | `53d2dc498bfccd17c85cf6542b64e8f6e7d643ef7b92f6e9cca509613c2243d6` |

其他归档：[单一共享 dist](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548/artifacts/15631226889)，[构建与 M05 测试](https://github.com/riyuewuxing/PhysForge/actions/runs/46924408548/artifacts/15629953345)；[离线/导出 JSON](https://github.com/riyuewuxing/PhysForge/actions/runs/46924838873/artifacts/15630603808)。
