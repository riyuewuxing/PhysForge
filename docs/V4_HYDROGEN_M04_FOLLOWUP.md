# PF-V4-H-M04-04 — Projectile coupling final qualification
2026-12-04，簇002 Turn4 恢复。用户确认 Luna 因额度耗尽暂时停止；Hydrogen S3 已交付并独立核实，已集成且最终回归通过。当前不恢复 Dot/Luna；Luna 原分支只读保留。
- Hydrogen 复用原会话，独占 M04 `mech-projectile-coupling` 四预设（flat-throw-onto-37deg、semicircle-trough-hit、oblique-safety-envelope、oblique-escape-rim）。从 Sol 产品基线 `70d3809e800b00bfe41714dc42a878e010803d99` 新建独立分支 `cloud/v4-chat-hydrogen-m04`。该基线已经含 M10 S3、单文件隔离修复及 M03 单步刷新，未含此后的 Luna M01/M02 集成，但 M04 源码相同。
- 仅修改 simulations/mech-projectile-coupling/**、M04专用测试/采证脚本和workflow、该线状态和交接。共享文件如必须修复，提供精确最小 patch 与证据供Sol集成；不得修改Sol、Luna、Dot、main或全局台账。Sol承担M08及M01/M02集成，不修改M04独占路径。
- 优先复用现有物理证据（相同源文件/条件），检查实际原图与真实动态，针对真实问题整改。重点：抛出点/轨迹/接触边界、半圆槽入口和槽壁接触、斜抛安全包络与越缘、事件前后真实状态、FBD速度方向和物体身份、轨迹单位、终止后锁定、全屏取景和标注净空；禁止为视觉修改物理轨迹或制造假证据。
- 四尺寸1280×720、1920×1080、2560×1440、3840×2160；双主题、工作台/全屏；真实播放和事件前后、非默认参数、单步/速度/暂停/复位、参考系及测量工具（适用时）、图层和FBD。对照项目金图并审查原图，不把CI绿色当全局strict。云端GitHub Actions真实构建和证据，优先共享构建、定向验证、只补影响域。物理硬件未实测如实标记。
- 遵守AGENTS.md、状态协议、原总任务书；及时保存产品、测试、真实run/job/artifact、失败及剩余。任务完成或停止写 docs/V4_CHAT_HYDROGEN_M04_HANDOFF.md 和 HYDROGEN_RUN_STATE.json；不等待Sol，不创建Work，不恢复Dot/Luna，不合并main、不发布。当前仅持久化任务，待用户发送/确认启动。
