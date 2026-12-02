# PhysForge V4 · Dot 连续施工台账

独立草稿 PR [#237](https://github.com/riyuewuxing/PhysForge/pull/237)。接手基线
`f9b9721d9c9ef48802b7e81384d2b838941a5acd` 相对 T02 交接仅新增总任务书。继续在原 Dot 分支，保留 T01/T02 原证据；未合并、未发布、未改标签。

| 工作包 | 当前状态 | 下一步 |
|---|---|---|
| T02-R | 自检通过：GitHub 8/8，待 Sol 独立签字 | 保留证据；E04 大屏轴短时间重复刻度在 T03 子包补修 |
| T03 | 施工中：S04 第一子包实现，真正浏览器已跑三预设 | 核对本 SHA 回归；四旗舰和通用镜头仍须核查 |
| T04–T07 | NOT_RUN | 不把默认场景算作 259 个预设的动态通过 |
| T08 | NOT_RUN | 稳定生产 SHA 后执行适用发布门禁，等 Sol 独立验收 |

## T02-R 恢复点

- UHD 必须是大 CSS 视口，而不是高 DPR 的小屏；保留 1280×720 和旧金图基准。3840×2160 的参数栏约 640 CSS px、顶栏约 115 CSS px。
- uPlot 同页跨密度断点时按实际字体调整排版；仅几何改变继续使用原实例。重新绑定图表时从同一物理采样缓冲恢复，未重置模拟时间、预设、频道或暂停状态。
- Dot 云电脑：项目锁文件安装、Web TypeScript、子路径构建、Chromium 158 定向浏览器检查已通过。DPR 1/2 各六次视口变换，暂停样本/频道保留，全屏往返；E04 单杆磁场 1.5→1.6 T 时显示读数、KaTeX 和画布安培力一致（解析值 4.80 N）。GitHub Actions 同 SHA 归档已核实；云电脑检查不等于真实 iPad、投影或 GPU。
- 复验命令：`VITE_BASE_PATH=/PhysForge/ pnpm --filter @physforge/web build` 后 `node scripts/requalification-resize.mjs`。配套工作流 `.github/workflows/v4-visual-requalification-t02.yml`，一次构建共享给六个布局分片及 resize。
- CJK：沿用 runner Noto CJK；产品仍使用合规的系统字体回退，没有新增运行时外链。无系统中文字体的产品环境尚未独立验证。
- 没有创建 Work、Codex 或其他施工会话；使用 Dot 云电脑和公开 GitHub，底层计费 UNKNOWN。

### T02-R 同 SHA 证据

- 源 `6bef7d12b5f19f9fb407f82c68463d5ddb3e02f9`，[Actions 46928473292](https://github.com/riyuewuxing/PhysForge/actions/runs/46928473292) 8/8；[热缩放原图和报告 15633151181](https://github.com/riyuewuxing/PhysForge/actions/runs/46928473292/artifacts/15633151181) 已下载验哈希和目视。dist SHA-256 `04df168371ed9365d6483697a0b243fc8fd1543432ea4b5906364c95852fa0df`。
- 实测 1280/1920/2560/3840 参数栏为 272/336/448/640.125 CSS px；显示字体在退出密度断点后复原。E04 全屏初始可见关键数值。轨迹和局部 Canvas 字体不视为在本工作包普遍达标。

### T03-S04 子包

- 原轨迹最后 241 个外层步长，在 240 Hz 时约一约化时间，确会丢掉早先接近/最近点。改成实测轨迹间隔约 0.04、容量 420，画到真实当前端点；没有改积分器或物理方程。用真实 Canvas 区域与标题/公式 DOM 计算安全区，镜头包含速度箭头但不接管用户手动视图。
- 真实浏览器覆盖后侧加速、前侧减速、圆轨切向加速相位比较，及 UHD 行星参考系。前三者完成初始、接近、适用的最近点邻域和离开、后期、全屏的不同帧（最近点帧是浏览器探测到回升后的邻域，不冒称精确最小事件）。动作和能量/相位的独立门禁见 S04 单测。
- 当前只对 S04 及共有读数安全区做定向改进；全部共同镜头、四旗舰严格视觉、T04–T07 的全预设仍未验收。混合用途模块只验民用再生制动，不改动或测试武器相关场景。
