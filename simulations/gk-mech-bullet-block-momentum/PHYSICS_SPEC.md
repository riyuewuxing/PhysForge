# 子弹打木块与动量能量综合 (`gk-mech-bullet-block-momentum`) 物理规格

## 1. 参数域与坐标系
- 光滑水平地面，向右为正；子弹/小滑块初始位置 $x_1=0$、速度 $v_0$，木块初始 $x_2=0$、静止。
- 参数下界：$m \ge 0.05\text{ kg}$，$M \ge 0.2\text{ kg}$，$f \ge 1\text{ N}$，$v_0 \ge 0.5\text{ m/s}$，$L \ge 0.2\text{ m}$。

## 2. 精确解析分段事件推进
- 相对滑动阶段（`phase = 0`）：$a_1 = -f/m$，$a_2 = f/M$，$a_{\text{rel}} = a_1 - a_2 < 0$。
- 同时解析求取共速时刻 $t_{\text{common}} = -v_{\text{rel}}/a_{\text{rel}}$ 与穿出时刻 $t_{\text{pierce}}$（二次方程较小正根），按 $\min(rem, t_{\text{common}}, t_{\text{pierce}})$ 精确分段推进，无时间丢失。
- 达穿出（`phase = 2`）钳位相对位移 $d_{\text{rel}} = L$；达共速（`phase = 1`）精确设为 $v_{\text{共}} = mv_0/(m+M)$。

## 3. 解析特例与误差预算
- 刚好不穿出所需最小木块长度：$L_{\min} = \frac{Mmv_0^2}{2f(m+M)}$。
- 水平动量守恒：$|mv_1 + Mv_2 - mv_0| < 10^{-4}\text{ kg}\cdot\text{m/s}$。
- 功能关系与摩擦生热：$|E_k + f\,d_{\text{rel}} - E_{k0}| \le \max(0.05\text{ J}, 10^{-4} E_{k0})$。
