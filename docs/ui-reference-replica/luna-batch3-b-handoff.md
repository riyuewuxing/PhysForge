# Luna V4 第三批工作包 B 临时交接

## 状态

- 状态：`STOPPED`（用户要求停止并推送当前成果）；全部任务完成：否。
- 分支：`assist/v4-reference-batch3-luna-b`
- 产品源码 SHA：`75eaaedf99d332a9c2bd5f5a1fe02bb7aadc362e`
- 产品提交：`03f8620586d7f2424fc2312404d1a3285844e0a0`，`75eaaedf99d332a9c2bd5f5a1fe02bb7aadc362e`

此次停止发生在完整六模型验收前。分支包含已完成的施工增量、独立 B 包截图及审计报告，并保留未完成事项；不得把当前状态解释为 Sol 最终验收通过。

## GitHub 推送状态

第一次禁交互推送遇到缺失的用户级 `git-credential-manager.exe`，没有成功确认；按认证规则停止，未打开登录/凭据界面。用户明确要求继续后，确认系统 `manager` 有已缓存的非交互授权（只检查存在性，不输出凭据），并仅用该 helper 重试。推送成功，GitHub 创建了 `origin/assist/v4-reference-batch3-luna-b`。整个过程没有使用 Edge、Windows Hello、通行密钥或 Actions/runner。此成功推送包含产品、交接及 241 个 B 包证据文件；后续若本交接再有更新，也会同步推送。

## 施工范围

- N01：光电/康普顿场景的移动端图表取景与纵向间距；加入响应式标签间距回归。
- N02：玻尔模型取景和标注避让；回归覆盖手机、常规和宽屏几何以及控件障碍物。
- S01：托卡马克安全取景、响应式线宽/HUD，以及自动取景与手动相机控制归属。
- W02：无效重叠双缝保留真实请求边界、精确墙线/坐标映射，不运行无效物理求解；修复窄屏无效状态标签碰撞。
- O01、W01：没有修改模型源码；原 Gemini 全预设结果可按代码未变复用，尚未并入独立 B 最终报告。
- 没有修改公共宿主、全局 CSS、其他模型或 Luna 2 文件。未使用私库 Actions/runner、MCP、Edge 登录、凭据弹窗或非交互授权以外的连接。

## 验证结果

- 六模型定向回归：8 个测试文件、109 项通过（W02 最后一次窄屏布局调整之前）。
- W02 最后一次调整后：`engine.test.ts` 与 `diagram.test.ts` 共 21 项通过。
- 最后一次源码编辑后，`VITE_BASE_PATH=/PhysForge/` 的 Vite 生产构建通过；主入口 gzip 为 328.99 KiB。
- 更早的直接 workspace TypeScript 检查通过 apps/web 与 9 个 workspace 包。仓库级 `pnpm typecheck` 未启动：Corepack 访问 npm registry 时 DNS 返回 `ENOTFOUND`。脚本项目检查另有两个既有报错，均在未修改的 `scripts` 测试文件。
- N01/W02 `pkgB-final-n01-w02/report.json`：75 行、自动 issue 0，报告源码 SHA 是 `03f8620586d7f2424fc2312404d1a3285844e0a0`。看图后发现 W02 无效提示在手机截图内落入水池框；该缺陷已在产品 SHA `75eaaedf` 修正，但用户要求停止前没有捕获修正后的截图。因此这个矩阵只作为 N01 及 W02 修正前的审计记录，不能用作当前 SHA 的视觉验收。
- N02 与 S01 各有 15 行、自动 issue 0。报告写入时 Git HEAD 仍是 `14eb2437`，但当时工作树内容后来进入 `03f86205`，提交前两者之间没有再改这两个模型。S01 的相机交互/自动取景结果见其报告；需要在完整包汇总中明确该报告的提交时点。
- `pkgB-dynamic-interaction-check2/report.json`：19 行、自动 issue 0。W01 振幅 `0.60→0.65→0.60`，渲染数据响应 `0.65`；W01 `t=0→0.9208 s`。W02 波长格数 `10→11→10`，有效几何从 `t=0` 推进至 `0.95 s`/228 步；无效重叠几何保持 `t=0`/0 步。该报告运行时工作树内审计脚本已改、之后随 `03f86205` 提交，报告自身记录的 HEAD 是 `14eb2437`。
- 原 Gemini `pkgB-final` 有 225 行、356 帧；O01/W01 可复用部分未复制到此分支的最终汇总，S01 原报告缺帧问题由本地 S01 审计部分补充。六模型 225 行独立 `pkgB-final` 汇总尚未生成。

## 已保存的 B 包证据

下列 PNG 和 JSON 报告位于 `artifacts/ui-reference-luna-batch3-audit/`；各报告包含全部帧的 SHA-256。示例路径及报告哈希如下：

| 模型/场景 | 截图路径 | SHA-256 | 说明 |
|---|---|---|---|
| N01 手机光电 | `pkgB-final-n01-w02/N01_photoelectric-sodium-violet_390x844__studio.png` | `c927cbdd607182c561e7f100e279190891a0c95f7182fc02463fa66a2f6d79ac` | N01 最终矩阵的一帧 |
| W02 手机无效双缝 | `pkgB-final-n01-w02/W02_fdtd-overlap-invalid_390x844__studio.png` | `c403b7b1147bb3165ecc481f31a476897c9f7e383b3e67d6bfc8e2b2e770b6b2` | 修正前；显示已发现的提示位置问题 |
| N02 手机金箔散射 | `pkgB-n02-final/N02_rutherford-gold-foil-scatter_390x844__studio.png` | `3ba04a4333bbf1d9d42f1a453cf091c0badee38c5a3aabe97269977cb5da9724` | 独立 N02 矩阵 |
| S01 手机镜场俘获 | `pkgB-s01-final/S01_mirror-trapped-bounce_390x844__studio.png` | `88b33405abfe28acdc05291ad0cae790217ef56007a71740eeca76c5775df376` | 独立 S01 相机/演示检查 |
| W01 工作台波形 | `pkgB-dynamic-interaction-check2/W01_transverse-slope-rule_1920x1080__studio.png` | `2ca27cf33ae4f1320e895765d76d60fb7d4bbc36a57a489ca5c3f5bd1bb1c56b` | 同目录报告含动态与滑块证据 |
| W02 工作台双缝 | `pkgB-dynamic-interaction-check2/W02_fdtd-double-slit-interference_1920x1080__studio.png` | `2c4d0e88aa66ec933cca076f1b12ad2140b84794c7ffa60b8bebbde92a3eae4a` | 同目录报告含动态与滑块证据 |

## 未完成事项

1. 对 SHA `75eaaedf` 重跑并逐张查看 W02 无效预设的竖屏、桌面、投影截图；再补跑 N01/N02/S01 最终 SHA 证据矩阵。
2. 将 O01/W01 可复用的完整预设报告与帧纳入独立 B 包；重验所有复制帧哈希。
3. 组装六模型 225 行 `pkgB-final` 报告，标注每项证据的真实源码 SHA/等价依据、未运行项目与残留问题。
4. 完成 Sol 集成验收。

继续本工作包时从当前分支 HEAD `75eaaedf99d332a9c2bd5f5a1fe02bb7aadc362e` 开始；先完成 W02 修正后的实际浏览器截图核验。状态及待办见 [LUNA_RUN_STATE.json](../../LUNA_RUN_STATE.json)。
