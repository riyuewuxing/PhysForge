# 运动的合成与小船渡河 (`tb-b2-motion-composition`) 物理规格

## 1. 坐标系与假设
- 二维平面直角坐标系，岸边沿 $+x$ 轴、垂直河岸指向对岸为 $+y$ 轴；轨迹缓存 `MAX_TRAIL = 400` 且永不裁切起点 $(0,0)$。
- 两种模式：`'wax-block'`（玻璃管水平初速 $v_x$、加速度 $a_x$ 与蜡块竖直匀速 $v_y$ 合成）与 `'river-boat'`（水流速度 $v_w$、静水船速 $v_b$、船头夹角 $\theta$ 合成，河宽 $d$）。

## 2. 核心方程与事件定位
- `'wax-block'`：$x(t) = v_x t + \frac{1}{2} a_x t^2$，$y(t) = v_y t$，$v_x(t) = v_x + a_x t$，$v_y(t) = v_y$。
- `'river-boat'`：$v_{x,\text{res}} = v_w + v_b\cos\theta$，$v_{y,\text{res}} = \max(0.05, v_b\sin\theta)$；到达对岸（$y = d$）使用 `bisectEvent` 精确捕获渡河时刻 `crossTimeS`。

## 3. 解析特例与边界
- `'wax-block'`：$a_x = 0$ 时合运动为匀速直线；$a_x \ne 0$ 时合轨迹为抛物线，加速度方向始终指向轨迹凹侧。
- `'river-boat'` 最短时间渡河：$\theta = 90^\circ$（船头正对对岸），$t_{\min} = d / v_b$，下游偏移 $x = v_w d / v_b$。
- `'river-boat'` 最短位移（正对过河，$v_b > v_w$）：$\cos\theta = -v_w / v_b$，合成水平速度 $v_{x,\text{res}} = 0$，垂直过河。
- 边界：`vyRes` 夹紧 $\ge 0.05\text{ m/s}$ 防止 $\theta = 0^\circ/180^\circ$ 除零永不靠岸；`dt <= 0` 不推进。

## 4. 误差预算与验收
- 渡河时刻解析值 $d / v_{y,\text{res}}$ 与数值 `crossTimeS` 误差 $< 10^{-7}\text{ s}$；蜡块解析位置残差 $< 10^{-10}\text{ m}$。
