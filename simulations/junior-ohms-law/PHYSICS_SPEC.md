# 欧姆定律与定值电阻 I–U 探究 (`junior-ohms-law`) 物理规格

## 1. 坐标系与模型
- 理想电压可调直流源向定值电阻 $R \in [0, 50]\text{ }\Omega$ 供电，负载两端电压 $U \in [0, 12]\text{ V}$。
- **图像坐标约定**：严格按初中课标 **横轴为负载电压 $U\text{ (V)}$，纵轴为电流 $I\text{ (A)}$**。

## 2. 核心方程与分组拟合
- 合法域（$R > 0$）：$I = U / R$，理论斜率 $k = dI/dU = 1/R\text{ (A/V)}$。
- 零阻值边界（$R = 0$）：显式标记 `shortCircuit = true`，禁止除零输出 `Infinity`/`NaN`。
- **分组与不混拟合约束**：支持 `record-sample` 采集 `(U, I)` 与 `clear-samples` 清空；当阻值 `resistanceOhm` 改变时自动将旧阻值数据点归档为独立参考组，并清空当前活动拟合，绝不将不同阻值的点混入同一拟合直线。

## 3. 解析特例与验收
- $R = 10\text{ }\Omega$、$U = 3.0\text{ V}$ $\implies I = 0.30\text{ A}$，拟合斜率 $k = 0.100\text{ A/V}$。
- 切换至 $R = 20\text{ }\Omega$ 后活动组斜率独立更新为 $0.050\text{ A/V}$，旧组保留独立标注。
