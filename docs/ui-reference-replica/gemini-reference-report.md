# PhysForge V4 原始概念图精确像素测量与二级界面复刻设计规范

- **维护角色**：Gemini 本地独立辅助施工线（分支 `assist/v4-reference-secondary-gemini`）
- **基线检查点**：`73491985bce46e2b95a0df8036db63ca16f70c76`
- **机器可读测量总表**：[gemini-reference-measurements.json](gemini-reference-measurements.json)
- **边界框采样核验图**：[crops/overlay_01_workbench_em.png](crops/overlay_01_workbench_em.png)、[crops/overlay_02_optics_clean.png](crops/overlay_02_optics_clean.png)、[crops/overlay_03_circuit_mna.png](crops/overlay_03_circuit_mna.png)、[crops/overlay_04_fullscreen_3d.png](crops/overlay_04_fullscreen_3d.png)

---

## 一、原始概念图档案与无损像素校验

通过无损 PNG `IHDR`/`IDAT` 字节级解码器对 `docs/ui-benchmark/` 下全部四张原始概念图进行逐像素分析与 SHA-256 哈希核验：

| 文件名 | SHA-256 | 实际像素尺寸 | 宽高比 | 色彩空间与位深 | 场景类型 |
|---|---|---|---|---|---|
| `01_workbench_em.png` | `83765311be3176b4b781ee10fb7d80b4f461245d42b46663979490ec55bece0f` | `1024 × 571` | `1.79335` | 8-bit RGB (`sRGB` / ICC) | 标准工作台（含底部示波器） |
| `02_optics_clean.png` | `c8396600fa20be68bc4f9f19c97a9486f5f94a59d346b9a54eb617d2bf3c4789` | `1024 × 571` | `1.79335` | 8-bit RGB (`sRGB` / ICC) | 纯净舞台工作台（无示波器） |
| `03_circuit_mna.png` | `462de199bb6898e9643ba6f467fa9d9444643f8e48b136cc081f536552f8b0f7` | `1024 × 571` | `1.79335` | 8-bit RGB (`sRGB` / ICC) | 电路拓扑工作台（含底部仪表） |
| `04_fullscreen_3d.png` | `5738e05166039cd53d95f76e920a21467e19c67517f01a85bb119f58f5fe478e` | `1024 × 571` | `1.79335` | 8-bit RGB (`sRGB` / ICC) | 全屏演说 3D 舞台 |

---

## 二、实测几何占比与中位数色彩采样

### 1. 区域归一化几何占比（基准 `1024 × 571`）

| 界面区域 | 像素坐标 `(x, y, w, h)` | 归一化坐标 `(x/W, y/H, w/W, h/H)` | 视觉功能角色 |
|---|---|---|---|
| **左侧模型图标轨** | `(0, 0, 51, 571)` | `(0.0000, 0.0000, 0.04980, 1.0000)` | 极窄深色导航轨道，右边界 `1px` 微弱分隔线 |
| **顶部中央播控胶囊** | `(413, 12, 174, 44)` | `(0.40332, 0.02102, 0.16992, 0.07706)` | 悬浮圆角胶囊时间轴控制栏 |
| **右侧悬浮参数面板** | `(807, 71, 200, 397)` | `(0.78809, 0.12434, 0.19531, 0.69527)` | 悬浮半透明暗色毛玻璃参数卡，距右缘 `17px`（`1.66%`） |
| **底部示波器停靠坞** | `(279, 431, 369, 128)` | `(0.27246, 0.75482, 0.36035, 0.22417)` | 时序波形监控浮层 |
| **全屏右上公式图例卡** | `(835, 16, 172, 195)` | `(0.81543, 0.02802, 0.16797, 0.34151)` | 全屏演说公式与图例卡片 |

### 2. 平坦区域中位数色彩采样（排除抗锯齿字形与动态粒子）

- **主仿真舞台基底色**：`#0d0d0f`（`RGB(13, 13, 15)`，中性深黑炭灰，而非偏蓝基底）
- **左侧图标轨填充与右描边**：填充中位数 `#1e1d23`（`RGB(30, 29, 35)`），右描边 `#1d1c21`
- **顶部播控胶囊填充与主按钮**：填充中位数 `#27282d`（`RGB(39, 40, 45)`），播放主按钮强调蓝 `#4a99fb`（`RGB(74, 153, 251)`）
- **右侧参数面板合成填充**：
  - `01_workbench_em.png`：`#2d3037`（`RGB(45, 48, 55)`）
  - `02_optics_clean.png`：`#2c2f36`（`RGB(44, 47, 54)`）
  - `03_circuit_mna.png`：`#2c2f34`（`RGB(44, 47, 52)`）
  - `04_fullscreen_3d.png` 公式浮卡：`#373b43`（`RGB(55, 59, 67)`）
- **滑块激活填充与物理语义色**：
  - 滑块进度条青绿：`#54b8c6`（`RGB(84, 184, 198)`）
  - 琥珀金矢量/提示色：`#f1bb4e`（`RGB(241, 187, 78)`）
  - 珊瑚红矢量/警示色：`#db685e`（`RGB(219, 104, 94)`）

---

## 三、字体考证与不确定项声明

1. **字体家族不确定性声明**：原始概念图为扁平化光栅位图（`8-bit RGB`），无法从像素唯一反推商业或开源字体名称。实测中文标题笔画高度约 `16px–18px`、控件标签约 `12px–13px`、数值读数采用等宽对齐。本工程严格遵守离线红线，不请求任何外部字体 CDN，在 `apps/web/src/secondary-reference.css` 中配置跨平台无衬线字体栈（`Inter / SF Pro Display / PingFang SC / Microsoft YaHei UI / Noto Sans CJK SC`）与等宽数字字体栈（`JetBrains Mono / SF Mono / Cascadia Code / Consolas` + `font-variant-numeric: tabular-nums`）。
2. **玻璃材质 alpha 推断声明**：原图未提供分层 PSD/Figma 源文件，面板背景 `#2d3037` / `#373b43` 为半透明深灰玻璃叠加 `#0d0d0f` 舞台后的合成色。二级界面据此推导 `rgba(45, 48, 55, 0.86)` 配合 `backdrop-filter: blur(18px) saturate(135%)` 及 `1px solid rgba(226, 232, 240, 0.14)` 极细内高光描边。
3. **二级界面外推声明**：四张原始概念图仅展示主工作台与全屏演说舞台，未直接绘制二级抽屉与弹窗。二级界面（`AnalysisLabDrawer`、`ExportStudioDrawer`、`AiCopilotDrawer`、`TeachingPackDrawer`、`CommandPalette` 及子面板）严格延用同一套中性深灰毛玻璃材质、圆角阶梯（外壳 `14px`、内卡片 `10px`、控件 `8px`）、色彩语义与排版层级进行规范外推，同时完整保留 `[data-theme="projector"]` 白底投影主题与 `@media print` 打印样式。
