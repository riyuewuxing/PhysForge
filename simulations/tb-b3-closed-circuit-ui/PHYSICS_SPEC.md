# 闭合电路欧姆定律与功率 (`tb-b3-closed-circuit-ui`) 物理规格

## 1. 模型与参数域
- 单一闭合直流电源回路，电动势 $E \ge 0.5\text{ V}$、内阻 $r \ge 0.2\text{ }\Omega$。
- `autoSweep = false` 时外阻 $R = \text{clamp}(R_{\text{load}}, 0, 30)\text{ }\Omega$；`autoSweep = true` 时按 $R(t) = 0.05 + 18(0.5 - 0.5\cos(0.9t))$ 连续扫频以展现完整 $U\text{-}I$ 直线与 $P_{\text{出}}\text{-}R$ 曲线。

## 2. 核心解析方程
- 干路电流：$I = \frac{E}{R + r}$；路端电压：$U = IR = E - Ir$；内电压：$U_{\text{内}} = Ir$。
- 短路电流：$I_{\text{短}} = E / r$。
- 功率关系：$P_{\text{总}} = EI$，$P_{\text{出}} = UI = I^2 R$，$P_{\text{内}} = U_{\text{内}}I = I^2 r$。
- 最大输出功率：$P_{\max} = \frac{E^2}{4r}$（当 $R = r$ 时取得）。
- 电源效率：$\eta = \frac{R}{R + r} \times 100\%$。

## 3. 解析特例与边界
- $R = 0$（理想外短路）：$U = 0$，$I = E/r$，$P_{\text{出}} = 0$，$\eta = 0\%$。
- $R = r$：$U = E/2$，$P_{\text{出}} = P_{\text{内}} = E^2/(4r)$，$\eta = 50\%$。
- $R \gg r$：$U \to E$，$\eta \to 100\%$。
- `dt <= 0` 不推进时间，无 `NaN`/`Infinity`。

## 4. 守恒与误差预算
- 基尔霍夫电压平衡：$|U + U_{\text{内}} - E| < 10^{-6}\text{ V}$。
- 功率守恒：$|P_{\text{出}} + P_{\text{内}} - P_{\text{总}}| < 10^{-5}\text{ W}$。
