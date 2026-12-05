# Gemini 第三批：19模型取景及可读性全预设专项
状态 ASSIGNED；用户确认第二批已停止，第三批启动未观测。
基线 ab29326a79bde963e4ccf1adb634176d4ad5aaf8；独立分支 assist/v4-reference-model-framing-gemini-batch3。上一批B5/C02/C03/X02/T01/T02由Sol集成验收，不重复编辑。
## 独占生产目录（19模型，三个可独立提交的工作包）
A（8）：M01 mech-kinematics-chase、M10 astro-orbital-mechanics、M11 mech-shm-resonance、E02 em-capacitor-millikan、E09 em-lc-rlc-oscillation、S02 stse-em-devices-suite、S04 stse-gravity-assist-rendezvous、N03 modern-nuclear-recoil-decay。
B（6）：N01 modern-photoelectric-compton、N02 modern-rutherford-bohr、O01 optics-wave-interference、S01 stse-tokamak-magnetic-mirror、W01 wave-vibration-coupling、W02 wave-2d-ripple-fdtd。
C（5）：M02 mech-dynamic-equilibrium、M03 mech-constrained-velocity、M07 mech-conical-turntable、E07 em-ac-generator-rms、E08 em-transformer-grid。
Sol独立负责E03/E05/E06/M04/C01/M09/M06、旗舰和公共stage/UI，禁止改动它们及公共引擎/相机。只改对应目录及独立 scripts/ui-reference-gemini-batch3-*、docs/ui-reference-replica/gemini-batch3-*。S02仅做常规教学器件可读性与真实物理可视化，非军事用途。其他未分配模型不碰。没有真实缺陷可记NO_CHANGE，不能凑改动。可以连续完成三个工作包，不等待逐次审批。
## 硬约束
完整读AGENTS.md §10/§11及 docs/V4_UI_REFERENCE_REPLICA_MISSION.md、docs/ui-reference-replica/sol-model-framing-queue.md；旧第二批任务书仅供流程借鉴。禁止私有仓Actions；云端构建/验收只允许已核实public的riyuewuxing/PhysForge标准runner。允许既有授权的本地非交互测试环境，禁止使用用户Edge/Chrome个人配置、触发PIN/Windows Hello/WebAuthn、浏览器登录、系统凭据或交互Git授权；遇认证失败立即停止该操作，记录，不重试、不索取PIN。无需获取旧私有凭据；若历史ZIP无法安全取得，仅按负责模块复采。禁止main合并、部署、发布、强推、清理用户文件。新worktree隔离；不要覆盖其他工作。
## 实施及验收
- 按真实可用舞台lane及当前物理包络逐模型全预设诊断，优先固定像素字号/小图/遮挡/局部取景。所有物理尺寸、场/力、引擎、初始值、数据、导出、坐标映射、真实交互、原著Story/手动镜头保持。不能根据宽高猜测是否工作台或假定面板固定296px；需要公共lane数据但无接口时，给Sol证据和建议，不擅改公共文件。近似显示窗不是严格数学包络（共振/逃逸/晚态尤其注意），裁切必须明示且可以恢复全域。不得用最小屏幕半径伪装物理真实尺寸；仅允许明确符号标记的视觉最小尺寸。
- 复用既有证据；每独立工作包共享构建，先测试脚本/类型，针对受影响stock预设真实浏览器截图及动态轨迹、关键事件、图层、暂停/重置、用户拖拽/缩放、工作台/直接演说/Story（适用）、白底、390×844 DPR2、1024×571、1920×1080、3840×2160。检查实际物理主体投影包围盒、关键文字、面板遮挡、坐标与读数，不只统计前景像素。验证源SHA、DPR、截图SHA、每项状态/限制。真实浏览器无页错/意外外网；保留失败证据。
- 旧坐标对齐失败的M04、W02：M04是Sol边界，W02由你定向复现并修复真实问题；若为测试假设错误先对照基线与物理语义，禁止降低阈值。第二批提到的所有截图仅本地可访问，第三批优先将证据以公开仓Actions artifact 或已授权安全的可复验位置交付；不能上传凭据、私密数据或本地个人路径。不要把本地桌面浏览器仿真称为物理实机。
- 逐工作包提交、推送独立分支、更新 docs/ui-reference-replica/gemini-batch3-handoff.md (RUNNING/STOPPED, 产品SHA、测试、原始证据、未完成)。19模型全处理后STOPPED；资源/阻塞时先继续独立任务。无需刻意耗尽额度；用户希望扩大有效工作量而非拖延。

## Sol 审核第二批发现的必须防回归项
- 不允许把预设和theme仅写入row字段。逐模型对照实际presets.ts和DOM完整option inventory；窄屏必须通过真实工具菜单打开参数栏、实际选择并断言值/绘制状态，再关栏；白底必须通过真实工具按钮切换并断言html[data-theme]。第二批T01实际8、T02实际7个预设，不是各3个。第三批禁止硬编码不完整清单冒充全覆盖。
- DPR2截图物理像素换算CSS坐标必须包含DPR，建议page.screenshot({scale:'css'})做量测并另留原生图。捕获前检查真实模拟帧和模型/模式/预设，动态需读实际t与状态变化，不能仅sleep后拍照；手动相机需检查真实前后scale/offset、晚态和返回演说，不只检查徽标非100%。没有通过这些门禁的截图只作诊断，不能标已验收。
- 不把有限初始显示窗称为强制/任意方程全局数学包络；不以强制比例覆盖实物真实尺寸。T01/X02已有公共测量式camera，不要再使用宽高比猜测工作台或固定面板宽。若需要新公用接口请只报告Sol。
