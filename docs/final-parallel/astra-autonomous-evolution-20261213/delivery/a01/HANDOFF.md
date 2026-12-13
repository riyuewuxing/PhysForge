# A01 · 集成入口 / IN_PROGRESS / 2026-12-13 18:53 北京

产品 [c9d3aa50](https://github.com/riyuewuxing/PhysForge/commit/c9d3aa500c6ac9c95e9a0b72168bef781cc1781b) · [工程及双基址/225 原件](RC_BINDINGS.json) · [每课来源](RC_NATIVE_INDEX.json) · [三宿主、双窗、合成密钥、教研与四图](RC_BROWSER.json)。精确使用边界与阻塞见 [状态](FINAL_STATUS.json) 和 [报告](FINAL_REPORT.md)。原生页面已固定，Web 演示模式新定位到波动光学标题和玻璃砖结论处遮挡。尚未取得联合验收，不得据此发布。

## 上一阶段 · 18:32 北京

**未封板。** 后续 [adba8941](https://github.com/riyuewuxing/PhysForge/commit/adba8941d289746dd051cefd2b47e899b405e39a) 已复验两 Web、工程门、E07 拖尺、打印；[17 个原 ZIP](FOCUS_BINDINGS.json)。尚未把它冒作完整交付。 本次 [b2ca0ffe](https://github.com/riyuewuxing/PhysForge/commit/b2ca0ffe3acbed08e5b9c3be5ecaade980fbd6fb) 是联合核查中的中间候选，尚非最终签收。查看 [状态](FINAL_STATUS.json) → [实作、证据与未闭项](FINAL_REPORT.md) → [后续原件绑定](JOINT_BINDINGS.json) → [225 页闭包与来源](JOINT_NATIVE_INDEX.json)、[220×2 教师实物](JOINT_TEACHER_INDEX.json)。两条路径独立真实导出已核，另 5 个首帧不互动。目录对比度已实修，紧凑画面复查与 A02 独立裁决未完。早期原件与旧红灯见报告。A02 位于自己分支的同级 delivery/a02，不由 A01 代签。工作区中断后重新核 SHA 续工，不假定中断期间做过其他工作。

## 早期记录 / 2026-12-12 19:05 UTC

- 产品集成仅在 `cloud/v4-astra-autonomous-a01-20261213`；A02 独立验收并保留否决权。禁止合并、部署、发布、代签。正式账仍 176/258、旗舰 0/4。
- 固定任务源 [276e1154](https://github.com/riyuewuxing/PhysForge/commit/276e115444ce233d9ab921a6291164bb2697935c) 直属 7200d1c4。完整父图 3,243 个提交。旧产品 [a4ba13aa](https://github.com/riyuewuxing/PhysForge/commit/a4ba13aa0e565b46b6ed5fdc942627d85a3de003) → 固定源仅文档/工作流增量。旧工作区未保存项 UNKNOWN。旧账以原 FINAL_CLOSURE_LEDGER.json 的原键/准入和 G27K_CONFIRMED_WORKER_AND_ROUTES.json 产品身份为基，新终验不预转绿。A02 单独保全原件并进行独立逐项裁定。
- 1048 个原 workflow 的事件头（Git tree `58d4d3cee6a8ba1be8e25b384aa4d7065718e160`）全核，1025 个 push，A01 当前分支零命中，无 create/workflow_run。仅授权公开标准 runner；非 cone 排除原模型与混合夹具、临时移除 registry/catalog，按逐项白名单运行。既有 31 限定、另两键仅计数、原正式类型/Vault/B4 红灯不变。

### 第一批产品差异（运行结论待同源验证）

1. 两宿主改为共用 `packages/sim-sdk/src/physicalTimeline.ts`，1/240 s 量子、手动四步、分镜逐步触发、终止事件局部步长、剩余时间分账。旧 Web 16 步硬截与两端 50 ms 截断会吃掉低刷倍速的物理时间；现有限批量偿还真实台前时间，切后台不补跑。保留独立历史采样频率与瞬时读数，HTML 不再把上一存档误作当前姿态。
2. 工作台把时钟、检查器、演示实时数值订阅与台面/工具树拆开。移动参考系测量及三维 HUD 保留动态订阅。旧数值特判移至实际观测族，改变初始值不应丢同步；首用载入量具，保留操作端点，公式使用有界内存缓存。
3. 独立 HTML 按已知模型、非用户参数在编译期选择 30 个完整获准课堂族。未加入的模型保留旧 schema 路径；B4 不通过删字、降清晰度或更改压缩器压线。单独使用旧匹配谓词与逐一显式导入实核，保留原 hash 门与现版本运行门区别。
4. 后续：公开隔离验证、持久化红灯并处理；课堂实测/对照工具、双端批量验收、A02 有效增量集成、最终同源复核及本地交接。执行脚本与结果将在此路径更新。非验收、非发布、非终局。

### 可核实的中间证据 · 2026-12-13 03:24 北京

精确原件及接入表见 [INTERIM_BINDINGS.json](INTERIM_BINDINGS.json)。首两轮和 R2b 13 份 ZIP 全部重下，逐件 SHA256、路径、CRC、run/源/产品已核验；中间证据不是最终准入。

- [R1 / 49014210199](https://github.com/riyuewuxing/PhysForge/actions/runs/49014210199)：产品 a562799f；6/6 任务，45 新、1,224 旧断言。649 × 2 Web 文件，入口 gzip 348016/348043 B。原生 15 件，B4 6 件 2394619–2394626 B。范围包与场景及 42 目录、7 项真实 ZIP 恢复绿，原 43 门真实 exit 1，隔离不即许可。
- [R2 / 49015128232](https://github.com/riyuewuxing/PhysForge/actions/runs/49015128232)：产品 8f6480257 已含 A02 E10 精确三件，29 件原生含 B4 全 6 件 2396393–2396400 B，Web 649 × 2，入口 348861/348870 B。209+5 文件 1224+64 断言；首轮 4/5，非全绿。新测试的空字段负例 TS2322 在运行已拒绝，类型推断仍错。b29512fd 只增加测试样例显式类型，原断言无删除。[R2b / 49015358332](https://github.com/riyuewuxing/PhysForge/actions/runs/49015358332) 类型、5 文件 64 断言两门均过。与原范围受限混合夹具 3 错无关。
- [浏览器 / 49015704209](https://github.com/riyuewuxing/PhysForge/actions/runs/49015704209)：只读 R2 已产字节，不再建另一套产品。独立 HTML 20/20、根 20/24、子路径 16/20。8 个 Web 失败均发生于演说时同时找到隐藏工作台和演说栏两个同名暂停键，严格选择器拒绝操作；改为核实每个副本均禁用且恰有一个可见后按原八项原件单独复测。2× 实际墙钟达成率另列，不以轨迹方程正确冒充 2× 跟随或 60 Hz。12 族秒制模型按工具→分析→两点测量，HTML 位于参数面板末端。回看直接使用样本时刻，不插值。已知门限：不用于约化/合成/静态时钟；不把平均斜率认作瞬时值，不保证快速振动无混叠。全屏仅用户激活，受限时退回窗口演说，外部退出恢复。固定比较模型拒绝快捷键及分镜暗中走时，不能把“未显示示波器”当作静态。
- A02 四球导轨与离轨阶段四件原样集成 5787487e，仍保留真实越端后的运动；R2 旧证据不含此改动，需重新绑定。E10 优化保留静态几何、原顺序和回退，旧软件试验不能外推 60 Hz 或实机。
