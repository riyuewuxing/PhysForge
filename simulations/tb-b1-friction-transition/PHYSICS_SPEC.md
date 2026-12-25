# 静摩擦与滑动摩擦突变 (`tb-b1-friction-transition`) 物理规格

## 1. 坐标系与假设
- 水平向右为正，竖直向上为正，重力常数 $g = 9.8\text{ m/s}^2$；木块惯性质量 $m \ge 0.5\text{ kg}$、$\mu_s \ge 0.05$、引擎强制 $\mu_k = \min(\mu_s, \max(0.02, \mu_k))$。
- 两种实验装置：`'pull-block'`（静止桌面上拉动质量 $m$ 的木块）与 `'pull-board'`（定测力计拉木块、向右抽出质量 $1.5\text{ kg}$ 的光滑桌面木板，强调测力计始终稳读 $f_k$）。
- 两种驱动模式：`'manual'`（恒力 $F_{\text{pull}} = \max(0, \text{pullForceN})$）与 `'ramp'`（线性增力 $F_{\text{pull}}(t) = \min(40, r \cdot t)$）。
- **自动增力（`'ramp'`）饱和、等号与从静止起滑条件**：
  - 自动增力受测力计量程上限封顶：$F_{\text{pull}}(t) = \min(F_{\text{cap}},\, r \cdot t)$，其中 $F_{\text{cap}} = 40\text{ N}$，$r = \max(0, \text{rampRateNS})$。
  - **严格突破判据（与手动模式统一）**：从静止（`isSliding = false, v = 0`）进入滑动的充要条件为拉力**严格大于**最大静摩擦力，即 $F_{\text{pull}} > f_{\max} = \mu_s N$。当 $F_{\text{pull}} \le f_{\max}$（包括恰等 $F_{\text{pull}} = f_{\max} = 40\text{ N}$）时必须保持静止（$x = 0, v = 0, a = 0, f_{\text{静}} = F_{\text{pull}}$），无起滑事件、不设置 `breakawayTime`、不插入下降段采样。
  - **不可达保护**：在 `'ramp'` 模式下，仅当 $r > 0$ 且上限 $F_{\text{cap}} > f_{\max}$ 时才存在有限理论起滑时刻 $t^* = f_{\max}/r$；若 $F_{\text{cap}} \le f_{\max}$（例如 $m = 6\text{ kg}$、$\mu_s = 0.8$ 时指定 $N = 50\text{ N}$ 得 $f_{\max} = 40\text{ N}$，或 $N = 0$ 按 $mg = 58.8\text{ N}$ 得 $f_{\max} = 47.04\text{ N}$），在整个演化时间内均不可起滑，曲线封顶停留在 $(F_{\text{cap}}, F_{\text{cap}})$ 且不得出现任何下降段。
  - **步端恰等与跨步精确定位**：当步进终点恰满足 $F_{\text{pull}}(t_{\text{end}}) = f_{\max}$ 时仍保持静止；当跨步满足 $t_{\text{cur}} \le t^* < t_{\text{end}}$（即 $F_{\text{pull}}(t_{\text{end}}) > f_{\max}$）时，在当前步内直接于精确临界时刻 $t^*$（使用统一限幅规则与 `t* = f_max / r` 解析根，误差 $\ll 10^{-7}\text{ s}$）触发唯一一次起滑事件，不得推迟到下一帧，并将剩余时长 $t_{\text{end}} - t^*$ 按滑动方程积分。
  - **突变采样保真**：起滑瞬间必须在同一横坐标 $f_{\max}$ 处强制成对保留突变前 $(f_{\max}, f_{\max})$ 与突变后 $(f_{\max}, f_k)$ 两个真实采样点（禁止用 $f_{\max}+0.01$ 伪采样，且不受常规去重阈值吞并）；达到饱和上限 $(F_{\text{cap}}, F_{\text{cap}})$ 时同样强制记录终点，确保图像终点精确闭合。
  - **已滑动状态保持**：若物体已有正速度（`isSliding = true` 且 $v > 0$），即使手动拉力设为等于或小于 $f_{\max}$（如 `40 N` 或 `3 N`），仍维持滑动摩擦力 $f = f_k$，直至减速停驻 $v = 0$ 且 $F_{\text{pull}} \le f_{\max}$ 后方恢复静摩擦锁定。
- **手动拉力过程输入语义（`pullForceN`）**：
  - 在同一装置（`apparatusMode` 不变）且保持手动模式（`'manual' -> 'manual'`）下，仅改变 `pullForceN` 的普通用户编辑（`edit` / `undo` / `redo` / `live-formula`）属于**过程输入调整**，通过插件 `applyParamEdit` 调用引擎 `refreshManualPullState` 保留当前 `t`、`x`、`v`、`breakawayTime` 与历史采样 `samples`，不重置、不推进虚构时间。
  - 若当前已在滑动（`isSliding = true` 且 `v > 0`），把拉力降到 $f_k$（如 `5 N -> 3 N`）时仍维持滑动摩擦 $f = f_k$、合力与加速度为零并沿原方向匀速前进；降到小于 $f_k$（如 `2 N`）时先保持滑动摩擦并以 $a = (F_{\text{pull}} - f_k)/m_{\text{move}} < 0$ 减速，直至 $v = 0$ 后才转入静摩擦锁定。
  - 若从静止（`v = 0`、`isSliding = false`）直接施加 $F_{\text{pull}} \le f_{\max}$（如直接加载 `3 N`），必须始终保持静止（`x = 0, v = 0, a = 0, f = F_pull`）；两条轨迹不得混淆。
  - 显式重置、切换预设、切换装置、切换 `driveMode` 或改动 `massKg` / `normalForceOverrideN` / `muStatic` / `muKinetic` / `rampRateNS` 时，仍按原契约重新初始化。
- **法向载荷覆盖与竖直平衡（`normalForceOverrideN`）**：
  - 当 `normalForceOverrideN = 0`（默认）时，无额外竖直加载/卸载，桌面对木块的支持力自动按 $N = m g$ 计算，外加竖直力 $F_{\text{ext},y} = 0$。
  - 当 `normalForceOverrideN > 0` 时，表示通过外部竖直加载/卸载装置（如竖直轻绳向上提拉或竖直向下压载）将接触面支持力精确设定为指定值 $N = \text{normalForceOverrideN}$；取竖直向上为正，外加竖直力为
    $$F_{\text{ext},y} = m g - N,\qquad N + F_{\text{ext},y} - m g = 0$$
    例如 $m = 3\text{ kg}$（$mg = 29.4\text{ N}$）、指定 $N = 10\text{ N}$ 时，对应向上卸载外力 $F_{\text{ext},y} = +19.4\text{ N}$。
  - 无论是否指定支持力，**木块质量控件 `massKg` 始终保持其真实惯性质量语义 $m$**，绝不得用 $N/g$ 替代惯性质量。

## 2. 状态机与核心方程
- 有效法向支持力 $N = \text{normalForceOverrideN} > 0 \ ?\ \text{normalForceOverrideN} : m g$。
- 最大静摩擦力 $f_{\max} = \mu_s N$，滑动摩擦力 $f_k = \mu_k N$。
- 静摩擦阶段（未起滑）：$F_{\text{pull}} \le f_{\max} \implies f = F_{\text{pull}},\, v = 0,\, a = 0$。
- 突破事件：在 `'ramp'` 模式下仅当 $r > 0$ 且 $F_{\text{cap}} > f_{\max}$ 时存在突破时刻 $t^* = f_{\max}/r$；仅在 $t_{\text{cur}} \le t^* < t_{\text{end}}$（实际跨过阈值、$F_{\text{pull}}(t_{\text{end}}) > f_{\max}$）时于子步内截断切换状态（记录 `breakawayTime = t*`），强制写入 $(f_{\max}, f_{\max})$ 与 $(f_{\max}, f_k)$ 突变对。若 $F_{\text{cap}} \le f_{\max}$ 则永不触发突破。
- 滑动阶段：水平加速度严格按真实惯性质量计算
  $$a = \frac{F_{\text{pull}} - f_k}{m_{\text{move}}}$$
  其中 `'pull-block'` 下 $m_{\text{move}} = m$，`'pull-board'` 下 $m_{\text{move}} = 1.5\text{ kg}$；采用分段匀变速积分。
- 采样缓存 `MAX_SAMPLES = 600` 始终保留早期静摩擦 45° 斜升与 $f_{\max}$ 突破尖峰。

## 3. 解析特例与边界
- $F_{\text{pull}} < f_{\max}$：静止且 $f = F_{\text{pull}}$（破除“摩擦力总是 $\mu N$”误区）。
- 指定支持力 $N = 10\text{ N}, \mu_s = 0.4, \mu_k = 0.3, F_{\text{pull}} = 5\text{ N}$ 时，$f_{\max} = 4\text{ N}, f_k = 3\text{ N}$；木块质量 $m = 2, 3, 4\text{ kg}$ 时滑动加速度严格分别为 $1,\ 2/3,\ 0.5\text{ m/s}^2$；滑动中将拉力减至 $3\text{ N}$ 后 $a = 0$ 维持匀速。
- $\mu_k = \mu_s$：突变阶跃消失，连续进入滑动。
- `rampRateNS = 0` 或 `dt <= 0` 或 `pullForceN = 0`：无除零、无 `NaN`/`Infinity`。

## 4. 误差预算与验收
- 静摩擦段 $|f - F_{\text{pull}}| < 10^{-10}\text{ N}$；滑动段 $|f - \mu_k N| < 10^{-10}\text{ N}$；加速度 $|a - (F_{\text{pull}} - f_k)/m_{\text{move}}| < 10^{-10}\text{ m/s}^2$；`'ramp'` 起滑时刻误差 $< 10^{-8}\text{ s}$。
