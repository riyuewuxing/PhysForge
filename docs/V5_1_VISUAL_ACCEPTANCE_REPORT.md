# PhysForge V5.1 真机多分辨率双主题视觉验收与整改报告

- **验收与整改分支**：`feat/v5-1-visual-audit-fix`（基于 `local/v4-a07-final-acceptance` = `d489469cb`）
- **代码修复提交**：`3f1791ac3`
- **权威工作树**：`D:\project code\44-PhysForge\scratch\wt-local-v4-a07-final`
- **截图留存目录（本地保留，未入库）**：`artifacts/v5-1-visual-audit/before/`（86 张）与 `artifacts/v5-1-visual-audit/after/`（51 张），合计 **137 张 PNG**
- **验收脚本**：`scripts/capture-v5-1-visual-audit.mjs`（本地 `/PhysForge/` 预览服务 + 真实 Chromium/Edge）
- **红线校验**：`git hash-object apps/web/src/index.css` = **`26790f989ced6018e1541347b59ad3a13c541674`**（一字节未改）；首屏主入口 JS `index-5RrCLtZ8.js` gzip = **`277.73 kB`**（`< 350 KiB`）

---

## 1. 真机截屏矩阵统计

| 验收域 | 覆盖范围 | 分辨率 / 主题 | `before/` 张数 | `after/` 复核张数 |
|---|---|---|---:|---:|
| **域 A** | 5 台 V5 声明式 SVG 旗舰（含预设切换、剪断前后 `t=0⁻/0⁺`、传送带 `t=2.5s`、弹簧最大压缩帧 `t=0.38s`） | `1280×720`、`1440×900`、`1920×1080`；黑板深蓝 + 投影白底 | 31 | 25 |
| **域 B** | V5 新外壳 UI 组件（左侧多维目录抽屉、`ModelGuideDrawer` 4 Tab、外部顶栏 + 中英对照浮窗 + 外部详细介绍弹窗、本地导入弹窗、Excalidraw 白板叠画） | `1280×720`、`1440×900`；黑板深蓝 + 投影白底 | 34 | 20 |
| **域 C** | 4 大开源源 `iframe` 实测真实加载（PhET 中文 2 台、Ray Optics 中文 2 台、Falstad 3 台、MyPhysicsLab 2 台） | `1440×900`；黑板深蓝 | 9 | 3 |
| **域 D** | 12 台高频原生独家模型（Canvas 2D / WebGL 3D，播放态 `t≈1.5s`） | `1440×900`；黑板深蓝 | 12 | 3 |
| **合计** | **4 大域全覆盖** | **0 `pageerror` / 0 `console.error`** | **86** | **51** |

---

## 2. 缺陷统计总览

| 等级 | 发现数 | 修复闭环数 | 状态 |
|---|---:|---:|---|
| **P0（阻塞级）** | **5** | **5** | 全部修复并重拍多模态看图确认 |
| **P1（明显瑕疵）** | **6** | **6** | 全部修复并重拍多模态看图确认 |
| **P2（第三方边界 / 锦上添花）** | **4** | 记录在案 | 客观说明，不做越权魔改 |

---

## 3. 完整缺陷总账与 Before → After 整改闭环表

| 缺陷 ID | 等级 | 所属模型 / 组件 | 真实看图发现的问题 | 修改文件与修复措施 | Before 截图 | After 截图 | 复核结论 |
|---|---|---|---|---|---|---|---|
| **V5-VA-01** | **P0** | `ExternalSimStage.tsx`（投影白底顶栏 & 详细介绍弹窗） | 投影白底模式下，`var(--pf-topbar-bg)` 和 `.pf-sec-modal-shell` 为白色，而顶栏标题 `LC 电磁振荡与 RLC 串联谐振实验`、`Falstad JS` 徽标、全部操作按钮以及外部「详细介绍」弹窗正文/中英对照表仍使用暗色模式 `text-slate-100/200/300`、`text-violet-200`，导致**白底浅字几乎完全不可读**。 | `App.tsx`、`ExternalSimStage.tsx`：透传 `theme` 属性，为顶栏、徽标、按钮、自定义本地导入顶栏、中英对照浮窗、超时横幅与外部详细介绍弹窗补齐完整 `projector` 高对比深色文字与浅色衬底。 | `before/B_ext_topbar_1280_proj.png`、`before/B_ext_guide_1440_proj.png` | `after/B_ext_topbar_1280_proj.png`、`after/B_ext_guide_1440_proj.png` | **PASS**（文字锐利清晰，与 `ModelGuideDrawer` 风格完全一致） |
| **V5-VA-02** | **P0** | `CatalogPage.tsx`（投影白底目录抽屉） | 投影白底模式下，激活的 `全部 197` 学段标签呈白字浅底几乎隐身；其余学段按钮、卡片、快捷筛选按钮与底部复选框因硬编码 `bg-slate-950/35 text-slate-300` 在白底面板上发灰发污。 | `LeftCatalogSidebar.tsx`、`CatalogPage.tsx`：透传 `theme` 属性，全面区分 `chalkboard` / `projector` 色彩层级，卡片白底深字细灰边框，激活标签高对比天蓝描边深蓝字。 | `before/B_catalog_1280_proj.png`、`before/B_catalog_1440_proj.png` | `after/B_catalog_1280_proj.png`、`after/B_catalog_1440_proj.png` | **PASS**（投影白底目录通透锐利） |
| **V5-VA-03** | **P0** | `BlockConveyorScene.tsx`（无限长木板模式穿帮） | `plank-smooth-ground-momentum` 预设（`carrierLengthM` 未限长）在 `t=2.05s` 时，物块 `m₁` 滑至 `x=8.19m`，而视觉木板固定止步于 `x≈5.5m`，导致**物块与划痕带悬空漂浮**。 | `apps/web/src/v5-scene/scenes/BlockConveyorScene.tsx`：非有限长木板模式下动态扩展 `plankLeft` / `plankRight`，始终完整承托 `m₁` 与相对划痕带 `scratchStartS..scratchEndS`。 | `before/A_conveyor_plank_t2.0.png` | `after/A_conveyor_plank_t2.0.png` | **PASS**（木板完整延展至 `x>9.5m`，物块稳居板面） |
| **V5-VA-04** | **P0** | `CollisionSpringEnergyScene.tsx`（能量柱被右侧面板裁切） | 右侧实时能量柱 `Ek1 / Ek2 / Ep` 置于世界坐标右上角，在 `1280/1440/1920` 下均被宽 `272px` 右侧控制面板遮挡，`Ep` 柱乃至部分 `Ek2` 被裁切。 | `apps/web/src/v5-scene/scenes/CollisionSpringEnergyScene.tsx`：将能量柱锚定至当前视口左上安全区（`viewBox.minX + viewBox.width * 0.035, viewBox.minY + viewBox.height * 0.11`），彻底免疫右栏与动态变焦。 | `before/A_col-spring_epmax_t1.1.png`、`before/A_col-spring_1920_t1.0.png` | `after/A_col-spring_epmax_t0.38.png`、`after/A_col-spring_1920_t1.0.png` | **PASS**（三柱完整居左，零遮挡；`t=0.41s` 最大压缩帧清晰展示 `Ep` 峰值） |
| **V5-VA-05** | **P0** | `tb-b2-work-power-vehicle`（两处严重压字重叠） | ① 右侧仪表盘橙色拖拽柄 `rated-power-handle`（原 `y=1.1`）压死 `瞬时功率 P: 62.8 / 80 kW` 读数；② 车尾红色阻力胶囊 `f=2.00kN` 与 `起跑 0m` 标注重叠。 | `simulations/tb-b2-work-power-vehicle/plugin.ts`：先下调功率柄后复核精准校准至 `y=0.96` 居中对齐黄色功率条；将阻力箭头与拖拽柄上移至 `ROAD_Y + 0.44`、`labelOffset=-20`，与 `起跑 0m` 彻底分离。 | `before/D_tb-b2-work-power-vehicle.png` | `after/D_tb-b2-work-power-vehicle.png` | **PASS**（橙色柄精准落在功率条上，读数与 `起跑 0m` 均零重叠） |
| **V5-VA-06** | **P1** | `BlockConveyorScene.tsx`（摩擦力箭头压块 & 状态卡字小） | `f₁=4.90 N (滑)` 箭头从物块中心起画，黑色标签覆盖物块 `m₁` / `2.0 kg` 字样（水平 `t=0`、倾斜 37°、白底、1280px 均出现）；左上角热功状态卡字号偏小。 | `apps/web/src/v5-scene/scenes/BlockConveyorScene.tsx`：`f₁` 箭头改从物块前缘外侧起画，标签外移脱离物块包围盒；放大状态卡字号并加宽边距。 | `before/A_conveyor_h_t0.png`、`before/A_conveyor_inc37_t2.5.png`、`before/A_conveyor_proj_t1.5.png` | `after/A_conveyor_h_t0.png`、`after/A_conveyor_inc37_t2.5.png`、`after/A_conveyor_proj_t1.5.png` | **PASS**（脚本重叠检测 `1 -> 0`，`m₁` 与 `f₁` 清晰分明） |
| **V5-VA-07** | **P1** | `CatalogPage.tsx`（筛选区严重挤压列表高度） | `1280×720` 下列表高度仅 **168px（23.3%）**，只露出 1.1 张卡片；`1440×900` 下仅 **288px（32.0%）**，仅 2 张卡片。 | `CatalogPage.tsx`：将「教材分册 / 核心素养 / 教学难度」收进可折叠「筛选 ▾」行，学段标签改单行紧凑胶囊，压缩顶部与底部冗余内边距。同时同步更新 `scripts/verify-v5-external-sims.mjs` 先展开筛选区。 | `before/B_catalog_1280_dark.png`、`before/B_catalog_1440_dark.png` | `after/B_catalog_1280_dark.png`、`after/B_catalog_1440_dark.png` | **PASS**（`1280px` 升至 **317px / 44.0% / 3 张完整卡**；`1440px` 升至 **449px / 49.9% / 4 张完整卡**） |
| **V5-VA-08** | **P1** | `useClassroomStore.ts` + `MagneticBoundaryDynamicCircleScene.tsx` + `InstantCutAccelerationScene.tsx` | 虽两台 SVG 场景均声明 `showOscilloscopeByDefault: false`，但 `NON_TIME_SERIES_MODEL_IDS` 未收录它们，导致底部示波器默认展开遮挡旋转圆底部与剪断后自由落体物块 B；剪断按钮居中挡住 B 下落轨迹；`F弹` 标签贴近对比卡边框。 | `useClassroomStore.ts`、`MagneticBoundaryDynamicCircleScene.tsx`、`InstantCutAccelerationScene.tsx`：加入非时序集合使示波器默认折叠为底栏胶囊；对比卡右移至 `x=1.95`；「一键剪断/恢复」移至对比卡正下方（`x=3.5, y=-1.32`）；提升投影白底对比度与磁场左上状态卡字号。 | `before/A_mag-boundary_rotate_t1.5.png`、`before/A_instant-cut_after_cut_0p.png`、`before/A_instant-cut_after_cut_t0.8.png` | `after/A_mag-boundary_rotate_t1.5.png`、`after/A_instant-cut_after_cut_0p.png`、`after/A_instant-cut_after_cut_t0.8.png` | **PASS**（动态圆全貌通透展示，剪断按钮完全让开下落通道） |
| **V5-VA-09** | **P1** | `ExternalSimStage.tsx`（PhET 加载超时条残存 & Falstad 黑底吃字） | `C_phet_faraday` 已加载出主体，但 12s 超时提示条仍悬浮覆盖标题；`C_falstad_rlc` 右侧滑块文字黑字压在宿主 `bg-slate-950` 上不可读；`C_falstad_interference` 下方英文说明因透明背景同样被暗底吞掉。 | `ExternalSimStage.tsx`：超时阈值放宽至 20s 并增加关闭 `×` 按钮；对 `falstad` 与 `myphysicslab` 的 `iframe` 衬底改为 `bg-white`。 | `before/C_phet_faraday.png`、`before/C_falstad_rlc.png`、`before/C_falstad_interference.png` | `after/C_phet_faraday.png`、`after/C_falstad_rlc.png`、`after/C_falstad_interference.png` | **PASS**（PhET 无残余提示；Falstad RLC 右栏与干涉下方文字全清晰可读） |
| **V5-VA-10** | **P1** | `CustomSimImportModal.tsx`（投影白底主题割裂） | 投影白底模式下，导入弹窗仍保持深色底板浮在浅色毛玻璃背景上方，且 `ExternalSimStage` 中英对照浮窗亦未随主题切换。 | `CustomSimImportModal.tsx`、`ExternalSimStage.tsx`：为导入弹窗与中英对照浮窗补齐 `projector` 浅色风格。 | `before/B_import_modal_1440_proj.png`、`before/B_ext_glossary_1440_proj.png` | `after/B_import_modal_1440_proj.png`、`after/B_ext_glossary_1440_proj.png` | **PASS**（双主题质感统一） |
| **V5-VA-11** | **P1** | `tb-b1-apparent-weight`（箭头贯穿 `m=60kg` 质量屏） | 电梯轿厢内向上 `N=738N` 与向下 `mg=588N` 箭头竖直贯穿蓝色质量块中央的 `m=60kg` 读数文字。 | `simulations/tb-b1-apparent-weight/plugin.ts`：`mg` 移至质量块左侧外沿（`bodyX - bodyW * 0.5 - 0.08`）向下，`N` 移至质量块上缘起画向上，避开水瓶并完全让出 `m=60kg`。 | `before/D_tb-b1-apparent-weight.png` | `after/D_tb-b1-apparent-weight.png` | **PASS**（`m=60kg` 与矢量标签均零遮挡） |

---

## 4. 逐域真实视觉观察记录

### 域 A：5 台 V5 声明式 SVG 旗舰
- **`mech-block-conveyor`**：水平/倾斜履带金属质感、旋转滚轮与两端渐隐自然；`0 m` 标桩与米尺刻度清晰；修复后水平/37° 下倾/白底的 `f₁` 均离开物块边缘零遮挡；无限长木板模式修复后木板持续承托物块无漂浮。
- **`gk-em-particle-magnetic-boundary`**：`×` 磁场点阵疏密舒适，发光弧线、临界虚线圆、圆心 `O` 与 `R` 标注层次分明；示波器默认折叠后整张动态圆画布通透开阔，零遮挡。
- **`gk-mech-instant-cut-acceleration`**：弹簧/轻绳剪断视觉符号（红叉 + 虚线断口 + 黄/蓝加速度箭头对比）极其直观；右侧 `t=0⁻ vs t=0⁺` 对比卡在黑板深蓝与投影白底均清晰；剪断按钮移至对比卡正下方后不再遮挡 B 下落线。
- **`gk-em-three-stage-combo-field`**：①加速 / ②偏转 / ③磁场三段区域色温区分明确，极板、`O`、`B_min≈2.90T`、拖拽手柄 `W_B` 与底部示波器零压线零越界，双主题均达到出版级清晰度（`before` 已达标）。
- **`gk-mech-collision-spring-energy`**：弹簧压缩形变自然无穿模，动态变焦比例舒适；能量柱迁至左上安全区后，在 `1280/1440/1920` 与靠墙反弹预设下均完全可见且不遮挡滑块。

### 域 B：V5 新外壳 UI 组件
- **左侧多维目录抽屉**：修复后 `1280×720` 显示 3 张完整卡片（列表占比 23.3% → **44.0%**），`1440×900` 显示 4 张完整卡片（32.0% → **49.9%**），折叠式「筛选 ▾」保持 6 册教材/素养/难度能力零丢失；投影白底彻底告别灰糊不可读。
- **原生顶栏「模型详解」+ `ModelGuideDrawer` 4 Tab**：左上「模型详解」与标题/播放胶囊零重叠；全部详解 / 核心公式与变量 / 原理推导 / 课堂演示与预设 4 个 Tab 的 KaTeX 公式、步骤卡片与对比度在双主题下均表现优异。
- **外部顶栏 + 中英对照 + 外部详细介绍**：`1280×720` 窄屏下外部顶栏 48px 单行排列无折行无裁切（标题宽度 203px 清晰可读）；投影白底修复后标题、徽标、中英对照与弹窗均达到高对比可读水准。
- **本地导入弹窗 + Excalidraw 白板叠画**：白板批注工具条叠加在外部 `iframe` 上方无错位无透点；导入弹窗双主题视觉统一。

### 域 C：4 大开源源 `iframe` 实测渲染（均零外层双滚动条）
- **PhET 中文（2 台）**：`faradays-electromagnetic-lab`、`forces-and-motion-basics` 均完整加载简体中文交互界面，画面充满舞台无多余滚动条；PhET Faraday 在超时阈值调整后不再残余超时条。
- **Ray Optics 中文（2 台）**：`sandbox` 中文欢迎界面与工具栏清晰；`internal-reflection` 全反射演示自动居中对焦、量角器与黄光线锐利无滚动条。
- **Falstad（3 台）**：`circuit-rlc` 自动呈现中文菜单与三路示波器，`bg-white` 修复后右栏滑块标签清晰可读；`ripple` 全屏 WebGL 水波纹细腻流畅；`interference` 下方说明段落修复后清晰可读。
- **MyPhysicsLab（2 台）**：`pendulum-double-pendulum`、`springs-single-spring` 画面准确无外层双滚动条。

### 域 D：12 台高频原生独家模型
- `em-induction-double-rod`、`builder-composite-em-field`、`wave-vibration-coupling`、`em-3d-magnetic-fields`、`mech-kinematics-chase`、`mech-dynamic-equilibrium`、`mech-vertical-circular`、`mech-spring-separation`、`thermo-piston-gas-laws`、`tb-b1-kinematics-graphs` 共 10 台首轮截图即达高水准无重叠，尤其 3D 亥姆霍兹线圈螺旋轨迹与复合场磁聚焦视觉出彩。
- `tb-b1-apparent-weight` 与 `tb-b2-work-power-vehicle` 发现的压字重叠均已当场修复并经 `after/` 复核闭环。

---

## 5. P2 第三方固有边界与后续可选优化记录

1. **Falstad 声波干涉 (`interference`)**：属 SwingJS 旧版嵌入页，自带左侧绿黑画布与底部英文长文段落；在 `bg-white` 下已完整可读，不做越权改写。
2. **MyPhysicsLab（`double-pendulum` / `single-spring`）**：原站自带浅色背景、英文标题与顶部导航条；`single-spring` 原生页面高度超过 852px 时需在 `iframe` 内部滚动查看下部控件（宿主外层零双滚动条）。
3. **Falstad RLC (`circuit-rlc`)**：「功率的亮度」标签因 Falstad 内部禁用灰字色在白底上对比度略浅，属第三方自身配色状态。
4. **`gk-mech-instant-cut-acceleration` (`t=0.87s`)**：自由落体 0.87s 后物块 B 接近底边（符合 `y=½gt²` 下落物理规律），不影响剪断前 `t=0⁻` 与剪断瞬间 `t=0⁺` 核心对比教学演示；如需更长自由落体观察窗口，后续可按需增加动态纵向跟拍。

---

## 6. 整改后全量回归门禁实测结果（全部实测绿灯）

| 门禁项 | 实测结果 | 状态 |
|---|---|---|
| `git hash-object apps/web/src/index.css` | `26790f989ced6018e1541347b59ad3a13c541674` | **PASS** |
| `pnpm typecheck` | 10/10 workspace 包 + `scripts/tsconfig.json` 0 报错 | **PASS** |
| `pnpm test` | **376/376 文件、2711/2711 用例通过**（19.85s） | **PASS** |
| `pnpm verify:packs` | **48/48 教研包（147 道物理核验题）通过** | **PASS** |
| `VITE_BASE_PATH=/PhysForge/ pnpm --filter @physforge/web build` | 成功（40.68s），主入口 `index-5RrCLtZ8.js` gzip **`277.73 kB`**（`< 350 KiB`） | **PASS** |
| `node scripts/audit-shell-delivery-parity.mjs` | **18/18 PASS**（`1024×571` 至 `3840×2160` 4K） | **PASS** |
| `node scripts/verify-retained-native-48.mjs` | **conveyor=4/4 + models=51/51 PASS, pageErrors=0** | **PASS** |
| `node scripts/verify-v5-external-sims.mjs` | **36/36 PASS, pageErrors=0, consoleErrors=0** | **PASS** |
| `node scripts/verify-v5-singlefile-export.mjs` | **2/2 PASS**（`instant-cut` 1104.4 KB / `conveyor` 1044.3 KB） | **PASS** |

- 其他临时目录（`shell-delivery-parity`、`retained-native-audit`、`v5-verify`、`v5-singlefile-verify`）已清理；`artifacts/v5-1-visual-audit/` 完整保留在本地供人工随时抽查。
- 本分支仅在本地提交，**未执行 `git push` 或合并 `main`**，交由总控终审。
