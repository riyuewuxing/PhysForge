# 超重、失重与完全失重 (`tb-b1-apparent-weight`) 物理规格

## 1. 坐标系与假设
- 竖直向上为正；电梯轿厢位移 $y$、速度 $v$、加速度 $a$ 均沿竖直方向，忽略空气阻力与台秤自身弹性延迟。
- 单向接触约束：台秤支持力（视重）非负 $N = m\max(0, g + a)$，不提供下拉力。
- 侧孔水瓶等效水头高度常量 $H_{\text{water}} = 0.25\text{ m}$。

## 2. 核心方程与模式
- 参数：`mode` (`'constant-accel'` | `'full-trip'` | `'free-fall'`), `massKg` ($\ge 0.5\text{ kg}$), `gravityG` ($\ge 0.1\text{ m/s}^2$), `accelA`, `v0`, `stageDurationS` ($\ge 0.5\text{ s}$)。
- 加速度分段：
  - `'free-fall'`：$a = -g$（完全失重，regime `-2`）；
  - `'full-trip'`：依次以 $+a_{\text{mag}}$ 加速、$0$ 匀速、$-a_{\text{mag}}$ 减速各持续 `stageDurationS`（$a_{\text{mag}} = |a|<0.1 ? 2.0 : a$），结束进入停靠阶段 `tripStage = 3` 并触发 `halt: true`；
  - `'constant-accel'`：恒定 $a = \text{accelA}$。
- 派生量：$g_{\text{eff}} = \max(0, g + a)$，$N = m g_{\text{eff}}$，视重质量 $m_{\text{app}} = N/g$，水流射速 $v_{\text{jet}} = \sqrt{2 g_{\text{eff}} H_{\text{water}}}$。
- 运动学：在分段切换点精确截断积分，每段采用匀变速解析公式更新 $y, v$。

## 3. 解析特例与边界
- 静止/匀速（$a = 0$）：$N = mg$，$m_{\text{app}} = m$，regime `0`。
- 完全失重（$a \le -g$）：$g_{\text{eff}} = 0$，$N = 0$，$v_{\text{jet}} = 0$（水柱停喷），regime `-2`。
- 超重（$a > 0$）：$N = m(g+a) > mg$；失重（$-g < a < 0$）：$0 < N < mg$。
- 边界：`dt <= 0` 不推进、`massKg` 夹紧 $\ge 0.5$、`gravityG` 夹紧 $\ge 0.1$，无 `NaN`/`Infinity`。

## 4. 误差预算与验收
- 分段切换截断与匀变速解析解误差 $< 10^{-10}$（含 `EPS = 1e-6` 切换保护）；`full-trip` 到达 `3 * stageDurationS` 后停靠且不再改变位置。
