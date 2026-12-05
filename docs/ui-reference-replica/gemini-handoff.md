# PhysForge V4 原始概念图一比一复刻 · Gemini 辅助施工线交接单

- **当前状态**：`STOPPED`（任务 A 与任务 B 全部目标已完成，类型检查、生产构建、单元测试及全分辨率无头浏览器审计均已通过并推送至独立分支）
- **维护角色**：Gemini 本地辅助施工线（Session Cluster `001` · Turn `1–6`）
- **目标仓库**：`riyuewuxing/PhysForge`
- **独立施工分支**：`assist/v4-reference-secondary-gemini`
- **起始检查点**：`73491985bce46e2b95a0df8036db63ca16f70c76`
- **产品交付提交 SHA**：`861ec3fab6c44851e8d618bf4bbb2b54a29e9a98`
- **隔离施工工作树**：`D:\project code\44-PhysForge\scratch\wt-gemini-v4-ref`

---

## 一、核心交付物清单

### 1. 任务 A：原始四张概念图无损像素测量与设计系统规范
- **测量脚本**：[scripts/ui-reference-secondary-gemini-measure.mjs](../../scripts/ui-reference-secondary-gemini-measure.mjs)
  - 使用无损 `IHDR`/`IDAT` 字节级 PNG 解码器，对 `docs/ui-benchmark/` 下全部四张概念图执行 SHA-256 校验、RGB 边缘梯度扫描、平坦区域中位数采样（剔除抗锯齿文字与动态粒子干扰）及叠加核验图生成。
- **机器可读测量总表**：[docs/ui-reference-replica/gemini-reference-measurements.json](gemini-reference-measurements.json)
- **边界框采样核验图**：
  - [crops/overlay_01_workbench_em.png](crops/overlay_01_workbench_em.png)
  - [crops/overlay_02_optics_clean.png](crops/overlay_02_optics_clean.png)
  - [crops/overlay_03_circuit_mna.png](crops/overlay_03_circuit_mna.png)
  - [crops/overlay_04_fullscreen_3d.png](crops/overlay_04_fullscreen_3d.png)
- **图文测量分析报告**：[docs/ui-reference-replica/gemini-reference-report.md](gemini-reference-report.md)
- **实测基准色板与比例摘要（基准 `1024 × 571`）**：
  - 主仿真舞台基底色：`#0d0d0f`（中性深黑灰）
  - 左侧图标轨：`#1e1d23`（宽 `51px`，占屏 `4.98%`），右边界描边 `#1d1c21`
  - 顶部播控胶囊：`#27282d`（高 `44px`，占屏 `7.71%`），主播放按钮强调蓝 `#4a99fb`
  - 右侧参数卡片：`#2d3037` / `#2c2f36` / `#2c2f34`（宽 `200px`，占屏 `19.53%`）；全屏公式卡片：`#373b43`
  - 滑块激活青绿：`#54b8c6`；琥珀金矢量色：`#f1bb4e`；珊瑚红矢量色：`#db685e`

### 2. 任务 B：二级界面一比一设计语言复刻
- **共享二级样式系统**：[apps/web/src/secondary-reference.css](../../apps/web/src/secondary-reference.css)
  - 封装中性深灰毛玻璃浮层（`rgba(45, 48, 55, 0.86)` + `blur(18px) saturate(135%)` + 极细高光描边）、等宽数字对齐（`tabular-nums`）、原图语义控件色、响应式缩放（覆盖 `1024×571` 至 `3840×2160` 4K 及窄屏竖屏）与 `[data-theme="projector"]` 白底投影主题。
- **已重构的 11 个独立二级组件**（全部保留既有 `data-testid`、ARIA 标签与业务逻辑）：
  1. `apps/web/src/components/AnalysisLabDrawer.tsx`（数据分析实验室弹窗、五枚胶囊选项卡、CSV/FFT/扫参表单与数据表）
  2. `apps/web/src/components/FitResidualPanel.tsx`（拟合残差诊断卡片与分页数据表）
  3. `apps/web/src/components/ExportStudioDrawer.tsx`（试卷配图与多模态导出工坊弹窗）
  4. `apps/web/src/components/AiCopilotDrawer.tsx`（AI 逆向建模与物理防幻觉审计抽屉）
  5. `apps/web/src/components/AiVaultPanel.tsx`（离线密钥保险库面板）
  6. `apps/web/src/components/ControlledIntentPanel.tsx`（受控物理条件提取与独立校验卡片）
  7. `apps/web/src/components/TeachingPackDrawer.tsx`（循证教研包与课堂导学案抽屉，保留 `@media print` 打印布局）
  8. `apps/web/src/components/CommandPalette.tsx`（`Ctrl+K` 全局检索与 Vault 弹窗）
  9. `apps/web/src/lessons/LessonEditorPanel.tsx`（课件分段与分镜编辑器）
  10. `apps/web/src/lessons/BeatAdvancedFields.tsx`（分镜高级参数表单）
  11. `apps/web/src/components/ExcalidrawOverlay.tsx`（透明课堂板书批注层顶部控制条）

---

## 二、文件边界与公共组件协同说明

- **严格零越界修改**：未修改 `App.tsx`、`index.css`、`main.tsx`、`SimulationStage.tsx`、`LeftCatalogSidebar.tsx`、`RightControlPanel.tsx`、公共相机系统及任何物理求解器文件。
- **给 Sol 公共外壳线的协同建议（仅供参考，无需阻塞）**：
  - 当前 `secondary-reference.css` 已将实测中性暗玻璃基色（`#1e1d23` / `#27282d` / `#2d3037` / `#373b43`）与控件强调色（`#54b8c6` / `#4a99fb`）封装为独立 `--pf-ref-*` 令牌；后续 Sol 在 `index.css` 中更新全局 `--pf-bg` / `--pf-surface` / `--pf-accent` 时，可直接对齐此实测色板，实现主工作台与二级浮层的像素级视觉无缝统一。

---

## 三、独立验证与实机截图证据

1. **Workspace 包构建与前端严格类型检查**：
   - 7 个 workspace 包（`sim-sdk`、`physics-core`、`pedagogy-schema`、`analysis-lab`、`export-studio`、`workspace-vault`、`ai-copilot`）全量构建通过。
   - `tsc -p apps/web/tsconfig.json --noEmit` 退出码 **`0`**（零类型错误）。
2. **前端生产构建（GitHub Pages 子路径兼容）**：
   - `VITE_BASE_PATH=/PhysForge/ vite build` 退出码 **`0`**；主包 `dist/assets/index-dfnaT0lb.js` 为 `994.21 kB`（**`gzip: 302.90 kB < 350 KB` 红线**），全部二级组件维持独立懒加载 chunk。
3. **关联单元测试（Vitest）**：
   - `vitest run` 覆盖 `apps/web/src/lessons`、`apps/web/src/security`、`apps/web/src/workers`、`packages/analysis-lab`、`packages/export-studio`、`packages/ai-copilot`，**`21` 个测试文件 / `130` 个测试用例全部通过**（`exit_code=0`）。
4. **真实无头浏览器多分辨率与白底投影审计**：
   - 审计脚本：[scripts/ui-reference-secondary-gemini-audit.mjs](../../scripts/ui-reference-secondary-gemini-audit.mjs)
   - 审计结果报告：[docs/ui-reference-replica/gemini-secondary-browser-audit.json](gemini-secondary-browser-audit.json)（**`result: "PASS"`，`pageErrors: []`**）
   - 覆盖视口与主题：`1024×571`（原图基准）、`1280×720`、`1920×1080`、`2560×1440`、`3840×2160`（4K UHD）、`390×844`（窄屏竖屏）及 `1920×1080` 白底投影模式（`data-theme="projector"`）。
   - 实机运行截图目录（本地已留存并经多模态逐张核验，按 `.gitignore` 规则不提交大体积二进制截图至 Git）：`artifacts/ui-reference-secondary-gemini/*.png`（共 25 张实机运行截图）。
