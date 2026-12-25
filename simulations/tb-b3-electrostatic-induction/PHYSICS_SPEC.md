# 静电感应、验电器与屏蔽 (`tb-b3-electrostatic-induction`) 物理规格

## 1. 模式与参数范围
- 三种模式：`conductor-induction`（枕形导体感应起电与分离锁存）、`electroscope`（验电器金箔张角）、`shielding`（法拉第金属网罩静电屏蔽）。
- 带电棒距离钳位 $d = \text{clamp}(d, 0.3, 3.0)\text{ m}$；库仑换算系数 $k \cdot 10^{-9} = 8.98755\text{ kV}\cdot\text{m}/\mu\text{C}$。

## 2. 状态方程与物理近似
- 感应基量：$q_{\text{ind}} = 0.85\,Q / (1 + 1.35 d^2)$。
- 导体模式：未分离且不接地时 $q_A = -q_{\text{ind}}, q_B = +q_{\text{ind}}$；接地时 $q_B = 0$；分离瞬间锁存 `lockedChargeA/B` 并在移走带电棒后保持带电。
- 验电器金箔目标张角 $\theta_{\text{target}} = \text{clamp}(|q_{\text{foil}}|^{0.72} \cdot 14.5, 0, 72^\circ)$，按一阶阻尼 $\alpha = 0.28$ 平滑逼近。
- 静电屏蔽：外场 $E_{\text{ext}} = 8.98755\,Q/d^2$，开启屏蔽后屏蔽效率 $\eta_s = 0.996$，感应反向场 $E_{\text{ind}} = -\eta_s E_{\text{ext}}$，罩内合场 $E_{\text{in}} = E_{\text{ext}} + E_{\text{ind}}$。

## 3. 边界与适用说明
- **教学理想化说明**：导体感应耦合函数与金箔张角为定性/半定量教学模型；静电屏蔽效率取 0.996 表征有限网孔近似（非理想连续闭壳 100% 零场）。
- 边界：$Q = 0$ 时感应电荷与场强均为 0；`dt <= 0` 不推进状态。

## 4. 守恒与误差预算
- 孤立未分离导体电荷守恒：$|q_A + q_B| < 10^{-6}\text{ }\mu\text{C}$。
- 电场叠加一致性：$|E_{\text{in}} - (E_{\text{ext}} + E_{\text{ind}})| < 10^{-5}\text{ kV/m}$。
