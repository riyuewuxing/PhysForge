# 本地接手 · 独立候选，未部署／未签收

本说明针对产品 `dced19b9e5da29dda8fda5b8b4cf30eb2d828784`，不是文档 HEAD。构建输入／脚本查看 [ab5ffe4d](https://github.com/riyuewuxing/PhysForge/commit/ab5ffe4dc0e3265323c84117b2a833563e3239c0)，公开运行 [49101350843](https://github.com/riyuewuxing/PhysForge/actions/runs/49101350843)。最终 Web 是以上修订；[同源工程与 15 件重建](https://github.com/riyuewuxing/PhysForge/actions/runs/49100776641)、[全部 225 件原生](https://github.com/riyuewuxing/PhysForge/actions/runs/49099240395) 与 [目录核对](https://github.com/riyuewuxing/PhysForge/actions/runs/49099964300) 分组件留痕。未签收。云端只使用授权公开标准 runner。以下本地指令仅供用户另行授权的接手人；不申请、收集或操作任何真实密钥、PIN、Hello、WebAuthn、账户设置或个人浏览资料。

## 一、先查身份，再启动

- 推荐从最终独立包读取 START.txt、INDEX.json、SHA256SUMS；整包摘要必须与交接记录一致，解压到新目录。严禁将未验证页面覆盖到现有站点、个人浏览器配置或正在授课的机器。解压后双击 START.html，输入“单杆 反电动势”并打开；返回可换课。若所在宿主禁用脚本，使用目录中现成列表或 LESSONS.md。保留旧版本和原始导出，使用全新临时源、合成课件。
- 42 模型目录不代表完整 43 模型。只允许 qa/shards.json 中明确的身份，194 个完整族预设，另 26 个限于原已许可课堂状态；5 个只有被动首帧，**不运行、不单步、不改参、不导出、不得触发后续事件**。31 个不在此单的条目与另 2 个计数项不打开，不以仅换 URL 或自定义导入绕过。受限族不作全族抽查，不把隐藏功能当作授权。原 43 门并未由子集取代；三条旧混合夹具诊断未修，只有另获独立合规分离后的材料和授权才可另议，不能还原混合夹具。
- 使用 Python 3.10+、当前桌面浏览器、临时空目录。Windows 可用 py -3 代替 python3；以下为 Linux / WSL 示例。只在环回地址。两个入口须分端口，不把子路径挂成根。Ctrl+C 停止服务。
```sh
sha256sum -c SHA256SUMS
python3 -m http.server 8741 --bind 127.0.0.1 --directory root-dist
# 另一终端
python3 -m http.server 8742 --bind 127.0.0.1 --directory pages
```
浏览器分别访问 http://127.0.0.1:8741/ 和 http://127.0.0.1:8742/PhysForge/ ，末尾加 `?model=em-induction-double-rod&preset=single-rod-battery-drive`。独立页则在断网状态打开 `native/em-induction-double-rod/single-rod-battery-drive.html`，不加载同目录的其它文件。普通目录浏览器不能把 Web index.html 当成 file: 离线页。iPad 若无法从文件直接执行 HTML，应记录为主机限制，不以从网络加载成功冒充 file:。

### Windows 上先查整包

在下载目录开 PowerShell 运行下列只读命令，必须看到 True。否则不解压、不启动。在新目录解压后再按上节操作。SHA256SUMS 校验的是解压件，不含清单自身。

```powershell
(Get-FileHash -Algorithm SHA256 -LiteralPath '.\PhysForge-V4-dced19b9-Web-225.zip').Hash -eq '79b49993c22d1b80ba5bda80d80a9c1985b64c107e10321cb397fa94efbb94c8'
```

## 二、以原物复核，必要时才重建

从交接证据包仅取 PACKAGE_RECIPE.json 中的 8 个 ZIP 到新空目录，文件名为“工件 ID.zip”。包括当次最终 Web，c9d3aa50 的六个单课分片，及在该组件上测试的中文目录原件。核对每个 ZIP 字节和 sha256，不需要网络密钥。`qa/package.py` 按配方核八包、路径、许可数量、每件摘要、入口和 B4 尺寸，再把原件重排为可用目录。文件内容一致不代表归档时间戳一致。脚本只读输入、输出拒绝覆盖。
```sh
python3 qa/package.py PACKAGE_RECIPE.json /absolute/public-zip-folder ../isolated-repack.zip
# 证据复核：另加入原 c9d3aa50 Web #16670430492，比对真实编译图
python3 qa/compiled_graph.py /absolute/public-zip-folder
```

确需从源码核对时，仅在获准的新隔离环境用 Git 非 cone 检出，Node 22、pnpm 10、冻结依赖。**不要**下载全仓快照、默认检出、运行全仓 dev/build/test、私库 CI 或非隔离混合验证。下列命令只建立受限工作树；不改任何远端分支。若任一项不符即停止。
```sh
set -euo pipefail
git clone --filter=blob:none --no-checkout --single-branch --branch cloud/v4-astra-autonomous-a01-20261213 https://github.com/riyuewuxing/PhysForge.git fresh-review
cd fresh-review
git sparse-checkout set --no-cone '/*' '!/simulations/stse-em-launch-regen-brake/' '!/simulations/stse-em-devices-suite/*.test.ts'
git checkout --detach ab5ffe4dc0e3265323c84117b2a833563e3239c0
test ! -e simulations/stse-em-launch-regen-brake
test ! -e simulations/stse-em-devices-suite/p06-controls.test.ts
test "$(git config core.sparseCheckoutCone)" = false
git sparse-checkout list
git diff --quiet dced19b9e5da29dda8fda5b8b4cf30eb2d828784 HEAD -- apps packages simulations content scripts pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json vitest.config.ts docs/ui-benchmark
```
按该固定构建 SHA 的 .github/workflows/v4-evo-a01-gates.yml 原文，在一次性副本先运行“稀疏清单断言、移除两个目录/注册清单中原排除项、仅两个文件差异、git diff --check”块，再进行安装和任何测试。不能仅凭目录不存在就跳过注册断言；不要手写替代注册。其中 **最终** 构建只选择 web；前一次完整工程引用 qa/shards.json 和原正清单。原工作流需要 GitHub 环境变量，本地不得伪造 runner 身份或写入其正式日志。保留本地日志的设备、Git、包体与 local-only 标识。原动作命令（每门都从同一干净隔离副本开始）：
```sh
pnpm install --frozen-lockfile
pnpm -r --filter '!@physforge/simulations' --if-present typecheck
pnpm exec tsc -p scripts/tsconfig.json --noEmit
pnpm exec tsc -p simulations/tsconfig.json --noEmit
VITE_BASE_PATH=/ pnpm --filter @physforge/web build
node apps/singlefile-exporter/export.mjs --model em-induction-double-rod --preset single-rod-battery-drive --out ../rod-demo.html
```
第二入口在另一个同样隔离副本运行 `VITE_BASE_PATH=/PhysForge/ pnpm -r --filter '!@physforge/singlefile-exporter' --if-present build`；不得跑原生整库导出。参考精确 [工程](https://github.com/riyuewuxing/PhysForge/blob/2577ab8d8476e9d2e28c17c63f34cfa71434c1a4/.github/workflows/v4-evo-a01-gates.yml)、[220×2 教师导出](https://github.com/riyuewuxing/PhysForge/blob/8c084c7b21344dc1188b03bda648f056a4c43579/.github/workflows/v4-evo-a01-classroom.yml)、[三宿主](https://github.com/riyuewuxing/PhysForge/blob/35cdc47b2d5c1339fec5e6d405c409a007c27a84/.github/workflows/v4-evo-a01-classroom.yml)、[双窗与合成验证](https://github.com/riyuewuxing/PhysForge/blob/1eedbb687dce9532b56627c92a5834db47152809/.github/workflows/v4-evo-a01-classroom.yml)，均以各自产品和原包为输入；新本地复测不能冒填已归档的云端结果。

## 三、真实设备、投影与账号边界

逐项保存候选 SHA、原件摘要、设备／系统／浏览器、硬件加速后端、DPR、主题、视口和缩放、实际输入及前后数值、失败证据。**未在云端验证真实 GPU、iPad、多屏投影、真实 BYOK 或用户数据迁移。**

1. 离线与目录：新临时配置中首次载入 Web，等待服务工作线程控制，断网重载；首次打开目录，切投影/黑板，检索后切课，重新打开保留筛选。核对焦点、字体、公式、选中/未选中与禁用态；抽查 1024×571、1729×863、1920×1080、3840×2160 和 iPad 两方向，移动端放大字、软键盘与触控。检查工具面板能收起，紧凑页纵滚不遮示波器、标签、手柄；不把内容可滚动说成首屏全见。
2. E04 电源单杆：初态 6 V、1.5 T、2 Ω，手动单步 8 次。两点测量得 Δt=8/60 s、末速约 0.131136 m/s，平均变化率用两端值；切原点与历史，检查无采样重排。试 1/4、1、2 倍，标签不把 0.25× 写成 0.3×。85 个物理显示步时 t≈1.42 s，电流约 2.11 A、磁力约 3.16 N，电源功约等于动能增量与焦耳热之和。播放中切后台、恢复和暂停不得制造空白物理时段或复制量子。
3. 光学全反射、分压灯泡、交流：B3 35°，n₁=1.5, n₂=1，应为折射 59.4°；直接拖入射线越过约 41.8°，核全反射。关扫描保持静态，开后可推进，撤销重做同样有效。B2 12 V、内阻 1.5 Ω、下段 10.6 Ω（53%）应见灯压约 3.108 V、灯流约 0.523 A。E07 锯齿波就地拖 R 在 2–30 Ω 之间取偶数刻度，电压有效值不变，单周期平均功率与负载成反比；这不是发电机手势。
4. B4 四球：新的临时浏览器冷启、WASM 就绪不主动开跑，首步绑定。分别到 1、3 s 后现开导出，固守初始重力。3 s 末球已落离轨端，x≈8.43 m、vᵧ≈−11.07 m/s，实际四球都在 SVG 纸面可见，标签与即时画面同号；不能补墙、截轨、抹掉负势能。导出 SVG、6 倍 PNG、TikZ、JSON，再录实际动态 WebM 与频闪；用独立播放器和 ffmpeg -v error -i movie.webm -f null - 解码。保留静止与动态差别。
5. E10 有限螺线管：三维 Web 调整相机，区分前匝遮挡虚环与真正出画，确认一次手动定位不改时刻、轨迹与初值，恢复线圈特写／全域。原生侧投影以粒子初值编辑器为准。硬件加速端分别以 1280×720、1920×1080 原 DPR，冷、热各采样，同设置看 60/120/144 Hz；把 GPU 后端、有效物理时刻、GL 实交、粒子可见与时钟达速分开。记录真实帧数、p50/p95 与长帧、墙钟/仿真时比、隐藏期间和轨迹出画；不能把空 rAF、重复帧或降级 SwiftShader 充作硬件 60 Hz。未达目标保留红灯。
   后续判断：本次实测的 SwiftShader 1920×1080 长窗只有约 8.14 和 9.56 个带真实物理推进及 GL 提交的间隔每秒。在相同机位和时间窗下另测实机，独立计数留在画内的时刻。一次手动找回之后不能继续强制追随。把 p95、暂停、真实速度、粒子是否出画和分辨率同时交回；未达目标不将软件数据取整为实机结果。
6. 用户手势进入全屏，正常退出、系统 Esc 与明确拒绝路径各测，核恢复参数、缩放及仪表；投影机接入后按最后一排人眼读数另验，不能把投影主题颜色测量冒充实机。原四张参考图对照看边栏、标题、公式区、下方浮窗与科学标注，正式审批由用户决定。
7. 七个合成资料做保存、合并、导出、恢复和检索，核键、数目、内容与撤销。任何真实 BYOK/用户既有库操作不在本授权内，只有用户另行显式授权后自行在可信本机处理，不能收集或转交密钥。仅允许无敏感数据的成功/失败、错误类型和无凭据网络去向记录。未授权维持 NOT_RUN。

8. 演示态复核：水平屏幕至少 1000×500，1024、1733、2560、3840 四档，O01 课堂编辑器不能盖副标题，平行玻璃砖出射线结论不能被下方控制台盖住；大屏 3840×2160 玻尔可见光课只看核准首帧刻度，不更改探针。对每次退出复核原参数、可见交互和焦点。实际双窗用 E04 完成主屏/副屏分镜、黑屏、取消与断连回退。

回退：停止本机服务、关闭临时浏览配置、保留失败原件、重新打开旧独立包或原站点。不要清旧站点数据、借用旧服务工作线程、回写用户正式课件、变动服务器或签署发布。

### 历史固定件与审批

**两件 B4 旧固定版不等于本次单页。** [旧门实跑](https://github.com/riyuewuxing/PhysForge/actions/runs/49091560304) #16666491857 exit 1，保留适配器与导出器原指纹。最终 [六件独立单页对照](https://github.com/riyuewuxing/PhysForge/blob/664bdcd303059446a220bb8a6db1bb65b26b81ad/docs/final-parallel/astra-autonomous-evolution-20261213/delivery/a02/gate-c9d3aa50.json) 逐件均小于 2,500,000 B；等质量弹性与非弹性两件现在分别为 2,402,041 / 2,402,042 B，比各自旧件都少 97,879 B，SHA256 也不同。实测字节、冷启、刚体接管、时间推进与越端图纸均不能抹掉旧身份不匹配。能否另行批准新基线应由原验收方决定，不能改旧 pin 造绿。

其余未授权项只记录边界，不能因本地接手绕过限制。[四旗舰独立对照](https://github.com/riyuewuxing/PhysForge/blob/50939e236f7cb16a8bce0f5088989b0bca7364f6/docs/final-parallel/astra-autonomous-evolution-20261213/delivery/a02/FOUR_GOLD_REVIEW.md) 要复检字体与真实机位。尤其 1024×571 的 B2 下沿功率标签有一次实测只余 0.86 CSS px，换字体、滚动条与字重可能截断，务必保留原图。E10 初态前匝会遮住粒子，旋转视角可验；不能让图层强制把真实空间物体贴到最前。参考图要看标注与真实公式是否一致，同时保存实机原图；正式批准仍须用户裁定。

## 四、原运行过期后仍可复核的部分

[RECEIPT_JOIN.json](RECEIPT_JOIN.json) 与 [对账脚本](qa/reconcile.mjs) 固定 A01 `33baa98ace5e99eb5256100f0bc9dbde410cb27a` 和 A02 `bc465432cba6c33570007d1ecffbfb6f4bae7040`。校验两边 16 个 Git JSON 原件，并逐一比较 225 个身份、固定首帧的零命令、440 条录制路径中工件号／分片／状态／浏览器呈帧／完整解码／频闪曝光六字段、两套 Web 精确清单、平台来源、归档去重与 15 个重建文件。原 62 件 ZIP 的内容仍用原归档及各自索引核验，不能从本次对账推导图像、科学或正式通过。

在上文新建、未挂接个人数据的稀疏仓库中，确认 origin 为 `https://github.com/riyuewuxing/PhysForge.git`。从交付 SHA 另存本页旁的 qa/reconcile.mjs 到本地复核目录，不要切到另一条线。按权限获取缺失对象时只能从原公开仓读取下列两条分支的 Git 元数据与脚本所列 JSON，不下载全仓包，不启动任何工作流。Node 22 和支持部分克隆的 Git：

```sh
git remote get-url origin
# 未拥有只读的两个交接提交时才执行，不 checkout、不合并
git fetch --no-tags --filter=blob:none origin cloud/v4-astra-autonomous-a01-20261213 cloud/v4-astra-autonomous-a02-20261213
node /absolute/path/to/qa/reconcile.mjs
```

预期与 RECEIPT_JOIN.json 的 result、rejected 相同；脚本内 11 个只修改内存副本的反例均应被拒绝。原字节不匹配时直接停止，不改摘要、不换样本。若当前环境无法读取两份公开提交，记为无法重放，不用别的 HEAD 代替。

另核 [双路径像素差](HOST_PIXELS.json) 时，用已保全 A02 增量包的六个原 ZIP（文件名为工件 ID.zip），Python 3.10+、Pillow、NumPy，运行 `python3 qa/host_pixels.py /absolute/path/to/authorized-archives`。只读指定六件。先验 GitHub SHA256 与 CRC，再看 160 对里的真实差异数和坐标。预期 141 对同字节，19 对不是；1,504 个像素差全部位于实测面板矩形，矩形外 0。不能把数据过滤成 160 对像素全同。
