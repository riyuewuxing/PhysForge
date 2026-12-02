# PhysForge V4 · Dot 连续施工台账

独立草稿 PR [#237](https://github.com/riyuewuxing/PhysForge/pull/237)。接手基线
`f9b9721d9c9ef48802b7e81384d2b838941a5acd` 相对 T02 交接仅新增总任务书。继续在原 Dot 分支，保留 T01/T02 原证据；未合并、未发布、未改标签。

| 工作包 | 当前状态 | 下一步 |
|---|---|---|
| T02-R | 已实现；Dot 云电脑定向浏览器通过，同 SHA Actions 待核实 | 回收构建与 43 模型默认共享布局复查、热缩放、原图 |
| T03 | 施工准备 | 先改 S04 轨迹/标注，复验三个实际预设，再处理共享镜头及四旗舰 |
| T04–T07 | NOT_RUN | 不把默认场景算作 259 个预设的动态通过 |
| T08 | NOT_RUN | 稳定生产 SHA 后执行适用发布门禁，等 Sol 独立验收 |

## T02-R 恢复点

- UHD 必须是大 CSS 视口，而不是高 DPR 的小屏；保留 1280×720 和旧金图基准。3840×2160 的参数栏约 640 CSS px、顶栏约 115 CSS px。
- uPlot 同页跨密度断点时按实际字体调整排版；仅几何改变继续使用原实例。重新绑定图表时从同一物理采样缓冲恢复，未重置模拟时间、预设、频道或暂停状态。
- Dot 云电脑：项目锁文件安装、Web TypeScript、子路径构建、Chromium 158 定向浏览器检查已通过。DPR 1/2 各六次视口变换，暂停样本/频道保留，全屏往返；E04 单杆磁场 1.5→1.6 T 时显示读数、KaTeX 和画布安培力一致（解析值 4.80 N）。以 GitHub Actions 同 SHA 归档作正式证据；云电脑检查不等于真实 iPad、投影或 GPU。
- 复验命令：`VITE_BASE_PATH=/PhysForge/ pnpm --filter @physforge/web build` 后 `node scripts/requalification-resize.mjs`。配套工作流 `.github/workflows/v4-visual-requalification-t02.yml`，一次构建共享给六个布局分片及 resize。
- CJK：沿用 runner Noto CJK；产品仍使用合规的系统字体回退，没有新增运行时外链。无系统中文字体的产品环境尚未独立验证。
- 没有创建 Work、Codex 或其他施工会话；使用 Dot 云电脑和公开 GitHub，底层计费 UNKNOWN。
