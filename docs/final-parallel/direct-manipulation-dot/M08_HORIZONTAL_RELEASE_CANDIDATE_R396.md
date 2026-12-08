# M08 水平原长分离：直接操控定向候选（R396）

## 范围与选择

- 任务仅限安全课堂模型 `mech-spring-separation` 的 `horizontal-natural-length-sep` 单一作者预设；该预设为理想、水平、无外力的轻弹簧与两物块，不涉及现实器材操作。
- 选它是因为 R395 的直接操控台账中本预设 Web 与断网 file 两栏仍为 `NOT_RUN`；已闭环的 `incline-spring-sep` 继续复用 run 48018541624，不重跑。
- 旧的 M08 物理/教学证据仍按原收据作用域保留，不能代替当前版本的此项 direct-input Web/file 候选，亦不在此签完整模型或 L3。
- 本候选只增加审计脚本和本说明；不改 M08 产品、公共 UI、Stage、物理引擎、正式 ledger、Actions 或主分支，也未触发公开构建/Actions。

## 独立物理判据

固定的作者初态为 (m_1=1,mathrm{kg}, m_2=2,mathrm{kg}, k=30,mathrm{N/m}, 	heta=0, x_0=1.0,mathrm m, F=0)。可信画布手柄需真实将压缩量改为 1.2 m，再还原到 1.0 m，最后再次调为 1.2 m 供物理演示；每次检查原生参数读回、t=0 几何、接触力、加速度、能量和无关输入不变。

在最后的 1.2 m 输入后，独立解为 (M=3,mathrm{kg})、(omega=sqrt{k/M}=sqrt{10},mathrm{rad/s})、首次原长释放 (t_s=pi/(2sqrt{10})approx0.4967294,mathrm s)、(s_1=s_2=0)、(v_1=v_2=1.2sqrt{10},mathrm{m/s})、(N=0)。初始弹簧能量 (21.6,mathrm J)，该水平无外功案例的总机械能保持 21.6 J。释放后，小块自由角频率 (sqrt{30},mathrm{rad/s})，(s_1=(1.2/sqrt3)sin(sqrt{30}	au))，大块匀速 (s_2=1.2sqrt{10}	au)，间隙须非负并在实际演示中打开。采样的前释放段、自由段、事件字段与独立解分别核对，残差门槛写在脚本内。

## 候选执行契约

`scripts/audit-dot-direct-m08-horizontal-release.mjs` 将：
1. 核验本文件所列模型/宿主/坐标映射源码 blob SHA，且确认从 R395 基线衍生。
2. 使用标准本地 Chromium Playwright + 已生成 Web dist，对真实画布进行信任来源的原生鼠标拖动；使用同源 viewport→Canvas 坐标映射、真实光标命中、PointerEvent 可信标记及 gotPointerCapture；对象初始压缩量执行 1.0→1.2→1.0→1.2 m。
3. 通过既有单文件导出器从这个确切模型/预设生成 HTML、写明 SHA，再在 `file:` 来源浏览；对外部 HTTP(S) 请求采取阻断并记录，确保 file case 不依赖外网。
4. 对 Web 与断网文件分别读取原生滑块值、`springRendered` 状态、真实轨迹、事件字段和 PNG SHA-256；在 1.2m 工作点实际播放、暂停。
5. 产出 `artifacts/dot-direct-m08-horizontal-release/report.json` 和失败点截图。任何一个宿主未跑、直接拖动无响应、轨迹/事件不符、或依赖外网均为 HOLD；其余 M08 预设不受其替代。

### 固定输入源码快照（R395 / `a98484001eb988c4442e4bc24ff03aa6e9bdf93a`）
- plugin `dce6a200693178573f154d325f4333cd995d2066`; engine `fde1fa39b9b0813e693f34c1a458f575975b87ae`; diagram `ce32a3fcd70cf1c3603e84e13fe31d4156969889`; presets `f2f14ccf9fcbf4974bf932be92dbef5db16cfdfd`.
- Workbench Stage `ba809390414e80796bebd14a65d1dc8b1c7fc5e1`; parameter panel `efac3d0d7d139e90e03513148dd24e8ec9439a62`.
- SingleFile host `7c2d8e9e69e54054f3a95994920d801c05187f3f`; exporter `95ebdc93b3b0e132f4d81fb29feed30c2842331a`; shared coordinate mapper `fd2964fd757e77b2473f167a4df79a81a3540832`.

## 执行者状态

本会话只读源码、账本及历史收据，并在隔离分支编写候选；没有浏览器、导出、测试、截图或公开 runner 实测。**Web/file 运行、artifact、CI/Actions 均由根控股线待执行，当前状态 NOT_RUN。** 这只是单预设 scoped audit harness，不是 M08 完整验收。
