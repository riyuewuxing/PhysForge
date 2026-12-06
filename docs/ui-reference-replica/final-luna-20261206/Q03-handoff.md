# Q03 交接：复合电磁场与三维磁场

状态：**STOPPED，未完成严格验收**。`all_assigned_tasks_done=false`。本记录只覆盖固定任务 PF-V4-FINAL-Q03-20261206；没有领取其他模型/任务。

## 固定范围与来源

- 产品基线：`5bcb02b5e8deba05eeeb9695e6283d8534f5cabc`；分支：`assist/v4-final-20261206-q03`。
- 固定任务书：`bd892637dd08478aad3342d5dda9a44a50481a45`；冻结参考文档：`848ab0c1949b7070136aa2d3128ef063e465d0c1`。
- 14 行 A–G 矩阵：`docs/ui-reference-replica/final-luna-20261206/Q03-ag-matrix.tsv`。
- 允许的源变更仅为 Q03 脚本、专属 workflow 与 Q03 交接/状态/矩阵文档。公开 runner 的 scope guard 已逐次通过，断言自固定产品 SHA 到 workflow SHA 的 `apps/web` 与 `simulations` 无差异；未改共享 3D 层、引擎、预设、严格总账、main，未合并/发布。
- 用 `ubuntu-latest` 公开 runner；4 个定向既有模型测试文件均被发现且通过（3+4+6+10=23 assertions），web typecheck、准确基线 build 与 provenance 通过。网页真实 WebGL2 实现由 Chromium ANGLE/SwiftShader software renderer 提供，不代表独立硬件/GPU验收。

## 最新实测

Run 47614405828（workflow source `bbda96f233dea3a03a2595c6124e731e0125bfdd`），最终 conclusion=failure，artifact 15972623295，ZIP SHA-256：
`1ba70615c1546af08dbb50bdc6391e3f9718441251bb65ef7b755442795ea072`

- B1 三个缺完整时间线的预设通过：halfspace-rotating-circles、circle-scaling-circles、misconception-lorentz-work。实测事件端点、持续渲染样本、时间间隙、磁区内速度/动能与出场后的直线运动 oracle；时间线与截图在 artifact 的 `artifacts/q03/b1-timeline/report.json` 及 PNG 成员。
- E10 九预设全部完成真实 WebGL2、3D 像素、独立场/轨迹 oracle、读数对帧、相机拖动/复位与全屏状态保持。各行 trace/error/原图 SHA 在 TSV；图像仅由自动脚本计量，尚未手动看原图。
- **真实 HOLD：finite-solenoid-3d**。Whole-domain 线场投影与 overlay/safe region 实际相交：初始 2、reset 3、fullscreen 2 点；body-mode 主体包络仍在 safe 区。当前只有模型共享 3D overlay/safe-area 边界可能承接，不在本 worker 授权内，未改共享层。
- E/G 只完成前置部分：两份模型 standalone HTML 均生成，大小各 2,115.9 KB；随后在 builder-composite-em-field/circle-magnetic-focusing 的 SVG 检查处中止。规则 `/https?:\\/\\//` 扫整个 SVG 文本；可能命中标准 SVG namespace，也可能是外部引用。本次没有记录失败文本，故不判定产品导出有错，也不声称测试误报已证实。**没有 SVG 下载，file:///零外联/播放暂停复位均未执行**。
- 这已是唯一授权的一次有界重试（此前静态 `<canvas>` 检查被最小修正为运行时 canvas 检查）。此后不再触发 Actions。

前一轮 run 47613819957，source `c42c1ac6835cf9680c9b073df22eb9c7b631f654`，artifact 15972347102，ZIP SHA-256 `c95bcec8e322f4404fb6dae6bd17bdea1c14071fdaf054fa53bd9c78056222c2`。B1 与九个 E10 行同样完成，finite-solenoid HOLD同样存在；export脚本因静态HTML尚无React挂载的canvas而误挡。此后只修测试断言，未碰产品。

其余迭代 run/artifact SHA 在 Q03-state.json 的 `last_evidence` 保留。

## A–G 判读边界

- TSV逐个白名单预设列出 A–G。PASS仅代表该列具体 oracle/窄测试；PARTIAL/HOLD/NOT_RUN 都没有被提升为 strict。
- B 的原图可读性未由我手动审阅，且本轮主要只跑 1440×900 dark/中文环境与全屏；用户规定的其他桌面/移动视口、双主题未覆盖。自动变像素数不能等同人工视觉验收。
- E10 的部分非 solenoid/wire 行缺少可核的投影包络 telemetry，C仍为PARTIAL；finite-wire-reverse 的投影安全区通过，finite-solenoid为HOLD。
- 早先 circle-magnetic-focusing 与 crossed-eb-cycloid 的物理证据仅保留冻结台账所列的focused结论；其旧run/artifact身份写入matrix，但旧源码SHA/member闭包没有在本轮复核，因此A仅标PARTIAL_REUSE。

## 交接给 Root/Sol

- Root/Sol可检查公开 Actions 原始 artifact 与 matrix，决定是否另行批准修正 SVG URL 检查并再次走公开 runner；未获得授权前保持 E=HOLD、G=NOT_RUN。
- finite-solenoid 的 whole-domain overlay 重叠应先复现再由有权者决定是否改共享层；不要把 body-only fit 当全域通过。
- 未签任何 strict 行；严格总账未改。此 STOPPED 是范围执行停工/交接，不代表全部 A–G 完成或视觉/硬件/严格验收通过。
