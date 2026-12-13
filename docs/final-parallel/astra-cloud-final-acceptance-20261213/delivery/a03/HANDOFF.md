# PhysForge V4｜A03 云端课堂候选

**可以打开这份候选体验，尚不能称为全库正式版。** 实际源码 [5f720045](https://github.com/riyuewuxing/PhysForge/commit/5f720045dc51382fac50f1a1a03026fb56bc3f5d)，未合并、未发布、未修改线上站点。R11 修复投影标题及参数按钮重叠，取代 R10。原正式 176/258，四旗舰 0/4。保留旧结论，不冒用 A02 对新版本签字。

## 直接体验

- [完整可解压 ZIP](https://github.com/riyuewuxing/PhysForge/actions/runs/49123319121/artifacts/16679733223)（305,496,285 B，可能需登录 GitHub）。解压到新目录，打开 **START.html**，输入“单杆 反电动势”。可直接打开单课，无需服务器或密钥。
- [同内容压缩镜像及四示例 ZIP](https://github.com/riyuewuxing/PhysForge/actions/runs/49123319121/artifacts/16680036990)。四示例内直接选一张 HTML。完整镜像需解开 tar.xz；目录、Web、课件与完整 ZIP 的文件逐件相同。仓库工件计划于 **2027-01-12 14:47:15 UTC 起**陆续到期，已另交付独立文件。完整 tar.xz 为 42,654,448 B，SHA-256 `b4d68f0d7c3716e910d7bc86102475213e0d45fb4e7a2e1fe554f6f50989d02c`。
- 这是 42 模型的许可范围包：194 整族课，26 限定演示，5 仅被动首帧。由 `INDEX.json` 的 authorization 和 `LESSONS.md` 标明。限定课不扩展模式，5 件首帧不操作、不播放、不导出。建议在空白浏览器配置中打开，勿用真实凭据、唯一存档或覆盖现有站点。
- 离线 HTML 是单课，E10 是课堂侧投影。完整三维、课堂双窗、混合视角及 PWA 见整站 Web。现有 [线上入口](https://riyuewuxing.github.io/PhysForge/) 是**旧版**，不能当成这份候选。此轮未获生产修改授权。

## 证据导航

[核验与剩余门](FINAL_REPORT.md) · [机器状态](FINAL_STATUS.json) · [19 行门矩阵](GATE_MATRIX.json) · [文件与哈希](CANDIDATE_FILES.json) · [逐键口径](COVERAGE.json) · [公开运行索引](RUN_INDEX.json) · [产品差异](PRODUCT_HISTORY.json)。

- [同源构建](https://github.com/riyuewuxing/PhysForge/actions/runs/49122727582) 的工作流修订为 `88f0487dd724b85ffcd8bb2c3ff70099b44d39c6`，两基址分别 653 文件，225 原生 HTML 同源重建。工作流、产品和本说明不是同一 SHA。
- [最终装配和四次断网进出](https://github.com/riyuewuxing/PhysForge/actions/runs/49123319121) 的工作流修订为 `ef0b8ce4434b16ca1ac8e04fcce51e536a0d3dca`。注意 GitHub 传输 ZIP 摘要与组装脚本生成的中间 ZIP 不同，解压内容逐成员比对。目录沿用早期已审索引且页脚明确区分来源，核对每个稳定路径。
- [R11 实际画面](https://github.com/riyuewuxing/PhysForge/actions/runs/49122919880/artifacts/16679269708)与[投影修复对照](E10_PROJECTOR.json)。软件渲染下 720p / 1080p 的 Chrome 显示信号 18.52 / 13.13 Hz，不足 60 Hz。原库存 42/43、混合门、旧指纹审批及设备事实不因一次绿灯改变。**不是让使用者再执行测试，也不设本地施工阶段。** [独立历史裁定](https://github.com/riyuewuxing/PhysForge/blob/55488ed4b27a35c299cb7d528f3394cc8a441050/docs/final-parallel/astra-autonomous-evolution-20261213/delivery/a02/FINAL_GATE_MATRIX.json) 原样保留。

## 如需复现隔离 Web（非体验前置）

候选已在公开标准 runner 上通过真实隔离 HTTP 打开。runner 下线后临时端口不会保留。对已核实的完整包，在解压根目录分别启动两个只监听回环的静态服务即可复建原路径；无需构建。使用临时空配置，旧站点与数据保持不动。

```sh
python3 -m http.server 8741 --bind 127.0.0.1 --directory root-dist
python3 -m http.server 8742 --bind 127.0.0.1 --directory pages
```

入口分别为 `http://127.0.0.1:8741/` 和 `http://127.0.0.1:8742/PhysForge/`；可接 `?model=em-induction-double-rod&preset=single-rod-battery-drive`。前者不能替后者，Web 的 index 不是 file 单课。退出只停临时服务，不清理任何个人站点数据。
