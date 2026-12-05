# B4 stock 斜面滑块撞击 · Luna A 隔离回执

**STOPPED，模型局部已完成实际读回，未改总表。** 只涉及 builder-mechanics-lab / incline-slide-impact（simulations/mech-free-sandbox），由 canonical 02dcf5d3a0a2957b96c27351db2d92107d076df5 建立 cloud/v4-dot-luna-a-b4-incline。未改 Rapier、动力 engine、共享 Stage、图表、导出器、其他预设、canonical、台账、main、发布、设备或 Work。下列“实际”均指有原件的云 Chromium。

## 变更与构建

- 生产候选 4a3c1665826764523bb28b4bf7684dcb77dbbf10。生产 blobs：plugin.ts 7b33cbf3fb813cacc52403bef2d9a1db65cfcf89；新 inclineReadout.ts 8f9ef37879c3692bc6b0cea171e465a1d6f69d2c。测试 b4InclineReadout.test.ts 851d9beb84a4dfcdf5ebc9aab3df8e2c7922f240。严格参数门仅 stock 场景加 30°、e=.9、μ=.05、m₂=1.5 kg、g=9.8 与默认 k=20；其余参数组继续用原路径。
- 同一 stock 真实碰撞状态在 1920/2560/3840 的速度分别达到 15/17/22 CSS px，4K 状态字20px，1280 角色仍13px。不改变含符号物理值；仅小到舍入为 -0.00 的显示写为0.00。模型打印三个横排短标签离开实际轮廓；近碰撞两块标签分层。初始下载 SVG 去掉三个文本行后完整物理线条、固定视界和其余字节完全相同。共享 m₂ 仍11px；未改实际手柄。
- [候选 run 47421685618](https://github.com/riyuewuxing/PhysForge/actions/runs/47421685618)，job 145351573111：作用域、6/6 Vitest（含原两球字体负控）、Web typecheck 和 Pages 构建真绿。候选 runner 总红的精确原因在下。封存 Pages [dist 15889810219](https://github.com/riyuewuxing/PhysForge/actions/runs/47421685618/artifacts/15889810219)，完整 dist SHA-256 b035f0f73e6e3dc89325cf4dd0d1a6b2f05a2e24bfff981989a3986a9956a5e8，入口 gzip 352843 B。候选 [原件 15890270184](https://github.com/riyuewuxing/PhysForge/actions/runs/47421685618/artifacts/15890270184)，2,546,393 B，CRC17；ZIP b292bddd615853106a0de0a98fd8bcf7c5b2ceff419d950c1fe768d307bc9ec1，report 8ec7ae12233b3c1e4e1a21aebf55fe07da7dd5ac524fed4adfd8e6e314caef5d。

## A–G 范围

| 门 | 证据和限制 |
|---|---|
| A 实际浏览器 | [旧定向 47182145661/15763237182](https://github.com/riyuewuxing/PhysForge/actions/runs/47182145661/artifacts/15763237182) 本 stock 105 状态，早段、转接、碰撞、分离。紧凑 Studio/直出全屏、真实 Story3 和文件宿主各有确切原件。候选在 t=1.2875000s 真实暂停并退出全屏，物理逐字段同值。 |
| B 构图/分辨率 | 真 1280×720 chalkboard 和 3840×2160 projector Story3，候选真实同帧 1920/2560/3840 projector。速度到两块、另一速度和 m₂ 的最小文字盒净空约6px；4K 原 1:1 局部 [1516,1140,1951,1434) 亲读完整 –0.53/3.08 m/s；不改 .58 相机。不冒称全主题/DPR/硬件矩阵。 |
| C 定向和真实事件 | 两旧产品与现同引擎 3cc2ea8708f7de962913bb5e4b024c220b8d212e、loader 01f53e89600e04d613be39bdb02c4d2ca27cb7b3。独立 aₜ=g(sin30°−μcos30°)=4.47564755 m/s²，早段三个样本最大位移残差 .001040m。真近事件 t=1.250000→1.266667s，v₁=4.179956→2.508444、v₂=0→1.10；1.283333s 有 −.531627/+3.08 m/s。1.279167s 是旧定向另一观察采样，不把任一抽样点当解析冲量时刻或新离散 PhysicsEvent。有转动/地面摩擦，不能套孤立质点理想正碰。 |
| D 连续运动 | [旧真红 47192721382/15766179936](https://github.com/riyuewuxing/PhysForge/actions/runs/47192721382/artifacts/15766179936) 四处实字相叠已亲读；[随后紧凑修正 47197292972/15771605434](https://github.com/riyuewuxing/PhysForge/actions/runs/47197292972/artifacts/15771605434) 旧修正原件并非新返工。独立解码真 VP8 944×582 41 frames，PTS 0→1.803s 最大 .107s，帧0已微动另存真实 t=0 PNG。98 paints t=0→1.7666667s，最大物理观察间隔 .05s。实际目视帧0/12/24/29/34/40和关联转移 PNG；读得坡面加速、桌面接触、靶块前移及主块短时逆向。覆盖指定教学阶段，不冒称仿真物理终止或掉出桌面后续。 |
| E 原图 / 题卡 | [baseline 47420750442/15887480029](https://github.com/riyuewuxing/PhysForge/actions/runs/47420750442/artifacts/15887480029) 真实 3/6，03-web-incline-stock-story3-1280.png SHA 4bc310d4d2ba15a23a91ef164caedead102f0bb8214f032e0cf7528086aecac0；舞台944×492，公式在右 dock，不遮斜面/块体，HUD 在下。候选真白底 14-web-incline-stock-story3-3840.png SHA a832d54bd0917fefddce47c0cfc38ba85ccc6325ff9d3ec4a6baa755112bdb0a。SVG 原标签被斜面线/块边干涉，修后初始和碰撞 SVG 轮廓最小(8.532,8.732)单位，两块近碰撞标签最小 7.708。旧实际 TikZ 横画斜面属共享下游，已由总线集成 canonical 3123e796c054164c73073b75abca598a158fa403，独立真实下载 [47421789025/15890135341](https://github.com/riyuewuxing/PhysForge/actions/runs/47421789025/artifacts/15890135341) 两边 −29.998°/−30.003°；隔离分支保留的是历史失真源码，不当成当前未修。TeX 编译与实体打印均未声称。 |
| F 真操作 | baseline 真键盘 30→35→30°，真抓点拖 m₂ 1.5→2.0→1.5，真实 hit。Ground→COM 两块同步 +35.768/−40.003 CSS px 且 Ground 恢复原几何；滚轮 .58→.6496，指针 pan +27/+16，精确 Reset，物理不变；真直尺沿实坡 3.600m（Δx=3.12 / Δy=−1.80）。[最终 47422155087/15888551479](https://github.com/riyuewuxing/PhysForge/actions/runs/47422155087/artifacts/15888551479) 沿用已封存候选 dist 无重构，两图层 OFF 实 backing 变化、ON exact 恢复。真实 Enter Step t=1/60s、v₁=.064600423；A、B 独立切换 Pₓ/K→K/vₓ，与物理时间两真实采样一致、有效 plot alpha 3871、m/s/J 分轴；再恢复。三个真 hit ＋拖量角器贴实际坡面及桌面得30.0°，主动工具读数框仅暂盖靶块一角，不挡速度字/射线/角值；不是默认遮挡。真实生成 Story 切换进入首默认 lesson 又返回 stock，物理复原但通用 selector 经真实另一个参数组后无命名 ID；手动切回 stock，不声称 ID 没变。此模型无 3D，未声称完整接触力图（该工况插件只提供重力）或全教师模式复验。 |
| G 不回归及文件 | 不改求解、固定步长或物理。实际用户导出 366B JSON 驱动真正 file: 离线运行，0 HTTP/0页面错。Baseline 2,494,626 B（e5da5670…）实际 Play/Pause/Step、滑条 30→35°、Reset/Reload。候选 2,495,503 B SHA f696831eb000bfbd8d3c76bab3ec8545e6bd878e7821d35ff42a914576b7d785，真实 Δt=1/60：0.1166667→0.1333333s，v₁=.452202558→.516802907；靶块 0.00（不再是假负零）、13px、实际中文图。物理和控制不复跑已有效旧范围；实体 iPad/GPU/投影、无系统 CJK、真实 BYOK、完整 L3 均不冒称。 |

## 真红和原件索引

- Baseline 用产品 84a7db8422c593cd85748a2c4f38fad6e3549117，封存 dist bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b。ZIP 3,525,440 B / CRC12，629c92d8862ef43f367da9c31b8cb90893a5c5782d541a3e3da07e594bb6d28f，report 520f903c8b368c05f895a9495aaa237d27532ab6df29382001c50247f2313e8c。旧控制脚本误找“图层”，此前角度与质量确实操作，之后断言未达。候选原生红也保留：COM 实过，然后层控 locator 错把祖先当后代确实 timeout；另真实历史 TikZ 横坡。最终 R3 真正确打开“更多参数与图层”并检查 open；共享后者由根修。R3 job 145353190975 真成功，ZIP 829,715 B / CRC3，7887e2e95471384686f7e40082e69f4922f54fc0265393c838c5d2b4852778ff，report 871960b45d3267147704c842a447b48e52d512429df5f5453cb11758556963cf。工作台原图 SHA a5734ce2fe0e4aa52f37775fd968903b406fab4aae9ee029db01006ded5d3b11，量角原图 a0e7f5fcf8f6d87c0b0e22c97a5cacb68573adaf5236a25e16bfff98651e16dd。
- 隔离分支 evidence/b4-incline/ 保留真原件，不是重画：
  - retained-compact-real-motion.webm d8fe77442469eb7680484c969690029abe35e542d65f9ad63e793a16f7692bae
  - worksheet-before.svg 6f93c41d4f2edf76ac32f8b4a99b3bc76a298552722544f045d90a8b34bba18a
  - worksheet-after.svg df274e9db9c7816eba0e99fe1185147d51e3187e130d1603d7db2dbc0b4a9759
  - worksheet-transfer.svg 3889288430bf51d815b769bbb00e10ec773c35fc081b05130a0892366ba3e6ef
  - web-scene.json 5c2efa0ecd486aeb1d4a87d11a522282ed9ed2181ec42851b782406880ce96d4
  - 历史 tikz-before-shared-rotation-fix.tex 143994cf1a329679e0251e433284836e6e7521fa0d07d657463320c745cdbe16
  - transfer-projector-3840.png ed6ef46eaa35f82300f5a04318420454e487b38c3c70fd5bbc9cee84cd540210
- 其他原图、失败截图及实际单文件保存在相应原 ZIP。总线独立比对并集成/审阅总表；停止，不开始下一预设。
