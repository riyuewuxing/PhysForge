# PhysForge V4 最终恢复与发布复核入口

- 冻结候选：`8361aed95767a994fab2b07c71b775249c97bbe8`；独占后继分支 `cloud/v4-sol-closure-p03-20261210`。原恢复点 `da50f59dc62ca6ff12cbe17e94817b3349cdc7d8`（上轮最终临时产品 `16a3bbb1e474e58b43083af2e784880eebf88597`）。不重置、不强推、没有合并 main。
- 采用 P01、P02 按属主允许的修复；共 23+9 目标文件按 Git blob 对账。P01 [固定交接](https://github.com/riyuewuxing/PhysForge/blob/921fd748be89cbba5504591ffccaf45725553668/docs/final-parallel/sol-closure-20261210/p01/FINAL_OWNER_HANDOFF.json)，P02 [固定交接](https://github.com/riyuewuxing/PhysForge/blob/8b785696a151ca389d0e9418fe873c558253d830/docs/final-parallel/sol-closure-20261210/p02/DELIVERY.md)。E10 两次无正收益（CPU 缓存、静态裁剪）均有拒绝及回退记录。原 Codex W02/X01-X02 HEAD 分别 `4c37e0edd047`／`a656c24520f4`，继承有用原件，未重新运行或覆盖；其任务服务活性 UNKNOWN。
- 首先看 [最终候选](FINAL_RELEASE_CANDIDATE.md)、[逐行门禁](FINAL_GATE_MATRIX.json)、[逐库存](STOCK_RECONCILIATION.tsv)、[42 单页](FINAL_FILE_FLOW_CATALOG.json)、[联系表及实际图哈希](FINAL_VISUAL_ORIGINALS_INDEX.json)。如失去下载链接，在固定 `8361aed95767a994fab2b07c71b775249c97bbe8` 构建输入、带独占分支安全门禁的 `v4-sol-closure-p03-hybrid-final.yml` 与 `v4-sol-closure-p03-engineering.yml` 框架内复现并标新证据 SHA；旧来源用 [证据闭包](FINAL_SOURCE_AND_ARTIFACT_INDEX.json) 区分。不得拿旧图覆盖已变化的依赖，不为恢复证据改变任何门禁。
- 实机最小补验：在已授权的 GPU 浏览器核查 E10 有限螺线管，实际推进同一物理历程，同时采样真实不同画面、p95 和渲染分辨率，不能只数 RAF；在实际 iPad/投影核查 R19 缩放、横竖切换、E01 双触点边界与字体/图表。设备、时钟、GPU 打印到报告，不复用云端截图冒签。
- BYOK 若获准，密钥由所有者自行在合法网络及设备输入；需验证允许模型列表、拒绝路径、停用/重锁和实际 CORS。不要在聊天、源码、截图或 CI 日志中传递真实密钥。隔离 canonical 红灯不得借实机复验扩大权限。
- 经授权者核对四旗舰（特别是 B3 的原图与真实角度冲突）及真实门禁后，方可进行正式审批。部署、主线合并、标签/实际发行另需明确授权。在没有获准替代原混合测试前，继续保留原 canonical 红灯和安全边界。

**最终状态：授权范围内可执行施工及发布准备完成；正式 V4 未封板。** 不把局部工程绿色或个人图审替代任何正式门禁。
