# X01/X02 浏览器直接操作与独立物理判据

- 仓库：`riyuewuxing/PhysForge`
- 产品来源分支：`cloud/v4-direct-manipulation-dot`
- 本次脚本基准：`58817202eab36bbab12dfad736345d2f81c09995`
- 本次只新增独立审计脚本与本说明，不改模型、共享 Stage、验收台账或工作流。
- 这是一项定向浏览器交互检查，不是正式 A–G 签收。

## 运行方式

脚本对在线 Web 与独立 HTML 运行相同的真实 Playwright 鼠标 / PointerEvent 拖动，并对逐宿主结果作物理核验；默认检查全部宿主：

```sh
node scripts/audit-dot-direct-labs.mjs both
```

也可单独运行 `web` 或 `offline`。在线审计使用构建好的 `apps/web/dist` 和 `visual-audit.mjs` 的静态服务器；脚本本身不构建应用、不调用 GitHub Actions。

在同一候选提交下准备独立 HTML（不要复用不同产品 SHA 的旧导出）：

```sh
pnpm --filter @physforge/singlefile-exporter run export --model=exp-mechanics-error-lab --preset=af-under-compensated-f-intercept --out "$PWD/artifacts/direct-offline-html/x01-under-compensated.html"
pnpm --filter @physforge/singlefile-exporter run export --model=exp-electrical-error-lab --preset=bulb-divider-vs-limit --out "$PWD/artifacts/direct-offline-html/x02-bulb-divider-vs-limit.html"
```

默认文件名分别为上面两条命令的输出位置；可用环境变量 `PF_X01_OFFLINE_HTML`、`PF_X02_OFFLINE_HTML` 覆盖。离线 X02 使用内嵌的 `bulb-divider-vs-limit` 起始预设，脚本通过离线参数控件分别切换分压、限流接法，再以真实鼠标拖动改变滑片。运行前应确保在线 bundle 与离线 HTML 均来自同一候选 SHA，并由调用方保留构建命令和产物清单。

## 覆盖及独立判据

每个目标宿主各运行 X01 一次、X02 分压一次、X02 限流一次，合计六个场景：

1. **X01 力学纸带**：从实际画布零点手柄拖动刻度尺零点 $0\to1.2\,\mathrm{cm}$。脚本由该预设渲染的 $M,m,\theta,f$ 独立计算
   $$
   a_{\rm true}=\frac{mg+Mg\sin\theta-f}{M+m},
   $$
   再由七个未偏移的原始纸带点独立重算六段逐差值。拖动后必须保持七个物理打点、a–F 实测曲线、真加速度与逐差值不变；仅读数减少 1.2 cm，物理点横坐标不动。当前固定预设 $M=0.40\,\mathrm{kg}, m=0.04\,\mathrm{kg}, \theta=0, f=0.06\,\mathrm N, g=9.8\,\mathrm{m/s^2}$，故解析真值约 $0.75454545\,\mathrm{m/s^2}$。此处的纸带是模型生成的零噪声模拟样本，不是现实实验观测。

2. **X02 小灯泡分压**：在真实可见滑片上将 $f:0.50\to0.75$，核实当前灯泡工作点，而非只核对扫测曲线。对 $E=4.5\,\mathrm V, R=20\,\Omega$，独立实现 PHYSICS_SPEC 所述灯丝关系 $I(U)=0.14(|U|+10^{-6})^{-0.38}U$，用二分法解
   $$
   \frac{E-U}{(1-f)R}-\frac{U}{fR}-I(U)=0.
   $$
   $f=0.75$ 时须区分上、下电阻段分别为 $5\,\Omega,15\,\Omega$。

3. **X02 小灯泡限流**：同样拖动实际滑片 $0.50\to0.75$，独立解
   $$
   \frac{E-U}{(1-f)R}-I(U)=0.
   $$
   此时有效串联段为 $(1-f)R=5\,\Omega$，不虚构分压下支路。两种接法的电压、电流均与引擎输出在 $2\times10^{-4}$ 内一致，且拖动后灯泡电压确有变化。

所有屏幕坐标都从模型当前绘制的数据反推，随后由浏览器实际指针按下、移动、抬起。脚本不直接调用模型回调来冒充用户输入。在线/离线比较 X01 偏移和物理测量值，以及两种 X02 接法的滑片、电压、电流。

## 可恢复证据

脚本在 `artifacts/dot-direct-labs/` 写入 `report.json` 和六张宿主/模型/接法命名的 PNG，并对每个图片记录 SHA-256；报告还记录来源 SHA、逐场景实际值、独立预期值及离线 HTML 字节数和 SHA-256。若任一真实拖动、数值核验、页面错误或网络隔离检查失败，退出为失败并在报告中写入 HOLD 记录。调用方应将此目录作为审计运行证据归档，不能把脚本提交 SHA 当作浏览器执行证据。

## 验收边界

本分支仅对脚本做了 Node 语法解析（`node --input-type=module --check`）。尚未运行在线浏览器或离线文件的六场景，也未生成本脚本的 PNG/JSON 运行证据；不得据此宣称测试通过。浏览器鼠标事件不等于真实触屏硬件，本审计不覆盖物理触屏、多分辨率、截图人工视觉复核、全模型 A–G 或正式验收签收。
