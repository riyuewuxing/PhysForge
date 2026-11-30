# L2 交接：独立解析参考与 CSV 样本

日期：2026-11-30

分支：`local/luna-v4-parallel-20261130`

基线：`24601daa2b951eb172e0ef2787f5f8674be9f667`

最终被测代码 SHA：`568004a4a8681fe24ec290b82800d2cc13d8833c`

## 实际时间与提交

- 探索阶段起始时间未单独打点；首个新增 L2 测试文件的文件系统创建时间为 `2026-11-30T15:45:58+08:00`。
- 第一批测试/fixture 提交：`3910fdf7600142343646f61da1faf0d3ab5b478c`，提交时间 `2026-11-30T15:51:21+08:00`。
- X01 seeded 噪声及负加速度补充提交：`568004a4a8681fe24ec290b82800d2cc13d8833c`，最终代码冻结时间 `2026-11-30T15:55:53+08:00`。
- 最终 SHA 定向 Vitest：`2026-11-30T15:56:27.8859914+08:00` 至 `2026-11-30T15:56:34.4111574+08:00`；模拟目录类型检查结束时间 `2026-11-30T15:56:36.1164130+08:00`。

## 修改范围

只新增七个独立测试文件及四个原创合成 CSV fixture；没有修改引擎、模型规格、`packages/analysis-lab`、共享配置或现有测试。所有解析期望值直接来自规格中的公式、SI 参数与独立数值积分，未从被测引擎输出反向生成。

| 模型/范围 | 独立参考与通过阈值 |
|---|---|
| M11 单摆 | 同向过零周期与小角公式 `T=2π√(L/g)` 相对差 `<1e-4`；1°首阶振幅修正为 `θ₀²/16`。60° 对照以 Simpson 积分独立计算椭圆积分 `T=4√(L/g)K(sin(θ₀/2))`，相对差 `<1e-5`，并确认有限振幅周期比小角结果长 7% 以上。 |
| B2 RC | `E=9 V, r=1 kΩ, R1=1 kΩ, C=10 µF` 得 `τ=0.02 s`。充电 10 ms 解析值 `Uc=3.5412240626 V`、`Ic=2.7293879687 mA`；由 30 ms 解析充电态切到放电，再放电 15 ms，验证 `τ=R1C`、电压连续、源电流为零及解析电流符号。 |
| O01 光栅 | `λ=500 nm, a=50 µm, d=200 µm, N=4`。一阶 `q=λ/d=0.0025`，强度 `sinc²(π/4)=0.8105694691`；第 4 级 `q=λ/a=0.01` 为缺级，强度 `<1e-28`。仅在测试的长屏条件下作小角位置换算：`L=20 m`、全孔径 Fresnel 数 `<0.05`、`|q|<0.003`，远场与小角位置的相对差 `<4e-6`。 |
| W02 FDTD | 参数给出 `λ=0.5 m, c=2 m/s, f=4 Hz, d=1.5 m, a=0.25 m`，网格 `Δx=0.05 m`、屏距 `5.5 m`。检查内部 CFL、1 s 的 240 tick、两个物理时钟、单位换算与有限场。默认几何 `λ/d≈0.333`、`d²/(λL)≈0.818` 不满足远场/小角近似；测试不把 Young 公式当屏上实测峰值。重叠狭缝请求必须停机且不发布有效几何。 |
| X01 力学实验 | `M=0.5 kg, m=0.2 kg, θ=3°, f=0.05 N, g=9.8 m/s²` 独立力平衡答案 `a=3.0949231223 m/s²`。零噪声 50 Hz 纸带按 `x=0.15t+½at²` 逐点验算，六段逐差还原 `2.5 m/s²`；同 seed 噪声逐点相同、不同 seed 不同。负加速度 `−0.5 m/s²` 时七点仍单调正向运动，符合纸带的恒定反向摩擦假设。 |
| X02 电学实验 | `E=12 V, r=4 Ω, RV=1 kΩ` 电压表并接答案 `E测=11.9521912351 V, r测=3.9840637450 Ω`；串联 `RA=0.5 Ω` 答案为 `12 V, 4.5 Ω`。半偏 `E=6 V, Rg=120 Ω, I满=1 mA` 给 `R1=5880 Ω, R2=117.6 Ω`、偏差 2%。MNA 拟合相对解析值的最大绝对偏差 `<1e-6`。 |
| CSV | 覆盖标准 CSV、Tracker 多行表头、Phyphox 分号/制表符与逗号小数、BOM、缺失/非法单元格、重复及乱序时间、非 SI 单位保留且不换算、替换字符、重复表头、未闭合引号和超 1,000,000 字符输入。 |

CSV fixture 均为本仓原创合成测试数据，MIT 许可，无外部来源，也不代表真实测量：

- `phyphox-semicolon.csv` — SHA256 `9b27b6541e59e6544328e75077f753a46b511dc11a6884476aa8cfae9e00a31b`
- `phyphox-tab.csv` — SHA256 `ce0b51fb5be4da9b4391566bdc3adae710d280bf1b932362eb95822945add6bd`
- `standard-mechanics.csv` — SHA256 `2523cb5bc30950935a278baec6c47465aa9540f8ba474e5e3e05c6c72ae152e1`
- `tracker-multirow.csv` — SHA256 `c40c36bc52fa0d6af35291145af5a0a2f5990b1e248d85a4b2d723a03257e1cf`

## 验证与证据

- 最终 SHA 定向命令：`node_modules/.bin/vitest.cmd run simulations/mech-shm-resonance simulations/circuit-dc-capacitor-mna simulations/optics-wave-interference simulations/wave-2d-ripple-fdtd simulations/exp-mechanics-error-lab simulations/exp-electrical-error-lab packages/analysis-lab/src/analysis-lab.test.ts` — 退出码 0，18 个测试文件、152 项通过。覆盖六个模型目录及未修改的 Analysis Lab 解析器现有测试。
- 定向类型检查：`node_modules/.bin/tsc.cmd -p simulations/tsconfig.json --noEmit --jsx react-jsx` — 退出码 0。
- 首次省略 JSX 参数的命令 `node_modules/.bin/tsc.cmd -p simulations/tsconfig.json --noEmit` 退出码 1，TS6142 指出公共 `@physforge/analysis-lab` 入口会到达 TSX 组件而 `simulations/tsconfig.json` 未声明 JSX。追加项目现有 `react-jsx` 编译模式后通过；未更改共享配置。原始诊断与通过日志都保留。
- 完整仓库 `pnpm typecheck/test/build` 和内容校验留给 C 线最终集成；本包没有生产文件变化。无 UI/渲染改动，截图为 `NOT_APPLICABLE`。
- 原始日志、命令时间、退出码及 17 个证据文件（manifest、门禁结果、测试、fixture 和日志）的 SHA256 索引：`artifacts/local-delivery/L2/568004a/{manifest.json,gate-results.json,evidence-index.json,logs/}`。证据索引 SHA256：`d4e40c0fc3fe7351ef03c836c78f2a9d36ef9e26b99fdbbb7678964a3a641f71`。

## 结论与交接

独立解析标杆与 CSV 边界回归均通过，未发现需要修改引擎或分析包的缺陷。新测试可以作为 C 线实验/AI 接口集成时的定向 oracle；它们不宣称任何合成样本为真实实验数据，也没有修改 sweepRunner 或实验契约。下一工作包按任务书进入 L3 基准集与回归手册。
