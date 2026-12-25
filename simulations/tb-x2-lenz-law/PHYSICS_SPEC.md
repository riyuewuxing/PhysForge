# 楞次定律与“来拒去留” (`tb-x2-lenz-law`) 物理规格

## 1. 偶极近场模型
- 磁铁前端距线圈口距离 $z \in [0.25, 1.55]\text{ m}$，线圈尺度常数 $a = 0.55\text{ m}$。
- 磁极符号 `sign`：`N-down` 为 `+1`，`S-down` 为 `-1`。
- 磁通量与空间导数：$k = 0.008 \cdot M$，
  $$\Phi(z) = \frac{\text{sign}\cdot k}{(z^2 + a^2)^{3/2}},\qquad \frac{d\Phi}{dz} = \frac{-3\,\text{sign}\cdot k\,z}{(z^2 + a^2)^{5/2}}$$

## 2. 法拉第定律与电磁阻尼
- 感应电动势：$E = -N\frac{d\Phi}{dt} = -N\frac{d\Phi}{dz}\dot{z}$；回路电流：$I = E / \max(0.5, R)$。
- 电磁阻尼阻力：$F_{\text{opp}} = -\frac{(N\,d\Phi/dz)^2}{R}\dot{z}$（保证能量耗散功率 $I^2 R = -F_{\text{opp}}\dot{z} \ge 0$）。
- “增反减同”判据：$\Phi\dot{\Phi} > 0 \implies -1$（增反），$< 0 \implies +1$（减同），近零为 `0`。

## 3. 边界与运动模式
- `autoOscillate = true` 时磁铁按正弦往返（中心 $0.88\text{ m}$、幅值 $0.55\text{ m}$）；否则以恒速往复循环于 $[0.25, 1.55]\text{ m}$。
- `dt <= 0` 不推进。

## 4. 不变量与误差预算
- 法拉第定律：$|E + N\,d\Phi/dt| < 10^{-5}\text{ V}$。
- 楞次定律能量符号：$F_{\text{opp}}\cdot \dot{z} \le 10^{-6}\text{ W}$。
