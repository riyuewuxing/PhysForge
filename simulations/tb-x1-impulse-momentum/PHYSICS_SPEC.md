# 冲量与动量定理 (`tb-x1-impulse-momentum`) 物理规格

## 1. 坐标系与接触几何约定
- 竖直向上为正；缓冲垫未压缩表面位于 $y = 0$；重力加速度 $g = 9.8\text{ m/s}^2$。
- 参数保护：$m \ge 0.01\text{ kg}$，$h \ge 0.1\text{ m}$，缓冲时间 $\Delta t \ge 5\text{ ms}$，恢复系数 $e \in [0, 0.95]$。
- 物理位移 $y(t)$ 与缓冲垫绘制形变 `cushionCompression` 严格分离：物理位置由速度精确积分得到，保证全程 $dy/dt = v$ 与 $y、v$ 连续；`cushionCompression ∈ [0, 1]` 仅用于渲染海绵垫压缩外观。

## 2. 三阶段解析运动学与自洽脉冲模型
- 触地前（$t < t_{\text{fall}} = \sqrt{2h/g}$）：自由落体，$y(t) = h - \frac{1}{2}gt^2$，$v(t) = -gt$，触地末速 $v_1 = -\sqrt{2gh}$。
- 缓冲接触（$t_{\text{fall}} \le t < t_{\text{end}} = t_{\text{fall}} + \Delta t$，令 $u = (t - t_{\text{fall}})/\Delta t \in [0, 1)$）：
  - 净冲量 $\Delta p = m(1 + e)\sqrt{2gh}$，速度总变化 $\Delta v = (1 + e)\sqrt{2gh}$。
  - 半正弦净力脉冲 $F_{\text{net}}(u) = \frac{\pi}{2}\frac{\Delta p}{\Delta t}\sin(\pi u)$，垫面总冲击力 $F_{\text{撞}}(u) = mg + F_{\text{net}}(u)$。
  - 速度精确积分：$v(u) = -|v_1| + \frac{\Delta v}{2}(1 - \cos(\pi u))$。
  - 位置精确积分（满足 $y(0) = 0$ 与 $dy/dt \equiv v$）：
    $$y(u) = \Delta t\left[-|v_1|\,u + \frac{\Delta v}{2}\left(u - \frac{\sin(\pi u)}{\pi}\right)\right]$$
  - 缓冲末位置 $y_{\text{end}} = y(1) = \frac{\Delta t}{2}(v_2 - |v_1|) = -\frac{\Delta t}{2}(1 - e)|v_1|$（物理上对应垫面在缓冲结束时的压缩深度；$e = 0$ 时最终停稳于 $y_{\text{end}}$，$e > 0$ 时自 $y_{\text{end}}$ 以 $v_2 = +e|v_1|$ 离垫上抛，保证起止位置与速度 $C^1$ 连续）。
- 碰撞后（$t \ge t_{\text{end}}$）：
  - 若 $e \le 10^{-4}$：停稳于 $y = y_{\text{end}}, v = 0, F_{\text{撞}} = mg$。
  - 若 $e > 10^{-4}$：令 $\tau = t - t_{\text{end}}$，在 $\tau < 2v_2/g$ 内按 $y = y_{\text{end}} + v_2\tau - \frac{1}{2}g\tau^2$、$v = v_2 - g\tau$、$F_{\text{撞}} = 0$ 竖直上抛；当落回 $y_{\text{end}}$（再次接触时刻 $t_{\text{recontact}} = t_{\text{end}} + 2v_2/g$）时，本课聚焦**单次冲量缓冲过程**，精确定位并停驻在接触前极限态（$y = y_{\text{end}}, v = -v_2, F_{\text{撞}} = 0$），触发 `recontact-halt` 事件并明示后续二次碰撞未模拟；严禁将速度瞬时清零。

## 3. 事件与边界
- 精确发出 `touchdown`（$t = t_{\text{fall}}, y = 0$）、`impact-end`（$t = t_{\text{end}}, y = y_{\text{end}}$），以及在 $e > 10^{-4}$ 时唯一发出 `recontact-halt`（$t = t_{\text{recontact}}, y = y_{\text{end}}, v = -v_2$）；`dt <= 0` 不推进状态。
- `step` 跨越终止时刻时返回真实部分步 `advancedTime` 与 `halt: true`；停驻后再调 `step` 返回 `advancedTime: 0, halt: true` 且保持极限态不变。不同步长（`1/240`, `1/480`, `1/960`）下位置、速度与事件时间一致。

## 4. 守恒与误差预算
- 冲量与恢复系数解析一致性误差 $< 10^{-6}\text{ N}\cdot\text{s}$。
- 动量定理对账：$|(\bar{F}_{\text{撞}} - mg)\Delta t - \Delta p| < 10^{-5}\text{ N}\cdot\text{s}$。
- 半正弦脉冲积分面积误差 $< 10^{-3}\text{ N}\cdot\text{s}$。
- 接触阶段中心差分 $|dy/dt - v| < 10^{-4}\text{ m/s}$（解析上为 $O(h^2)$）。
