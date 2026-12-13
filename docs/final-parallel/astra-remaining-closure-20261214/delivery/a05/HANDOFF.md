# PhysForge V4 · 课堂交付

**已采纳的是 [R18 独立课堂预览](R18_ADOPTION.json)，不上线。** 现在可试用的新工程版本是 [R22](https://github.com/riyuewuxing/PhysForge/commit/45516977ec4119618ca80d38d509d0b55b942c45)，未采纳、未封板、未发布。原 V3 网页不是这个版本。建议先看花粉课：旧单课在平板竖屏会截掉初速轨和统计字，这次已修，见[前后原图](FINAL_REPORT.md)。

| 需要什么 | 操作 |
|---|---|
| [R22 热学三课，3.47 MB](https://github.com/riyuewuxing/PhysForge/actions/runs/49153697763/artifacts/16692444376) | 解压后双击 `01-md-400-pollen.html`。先单步，再点“分子盒初始样本”改气体数，重新运行看速度直方图和时间曲线。02 卡诺、03 矩形循环是参数可调的静图，不会自动播放。 |
| [R22 完整包，305.52 MB](https://github.com/riyuewuxing/PhysForge/actions/runs/49153325146/artifacts/16692950734) | 一次解压，双击 **START.html**，搜“400 花粉”或“单杆 反电动势”。225 份原生课件可断网使用。附两套 Web 和 LC/RLC 教案。 |
| [R22 相同内容小镜像，42.67 MB](https://github.com/riyuewuxing/PhysForge/actions/runs/49153697763/artifacts/16693285652) | 先解开 ZIP，再解开其中的 `.tar.xz`；课堂文件与完整包相同。 |
| [保留的 R18 原预览](https://github.com/riyuewuxing/PhysForge/actions/runs/49139071123/artifacts/16687090886) | 这是 02:17:32 已采纳的版本；[原下载说明](../../../astra-final-closure-20261213/delivery/a04/HANDOFF.md) 写于采纳决定之前，历史文字不改。 |

GitHub 下载可能需要登录。R22 上表三份按当前记录保留到北京时间 2027-03-14 03:27–03:31，R18 期限更早。先核对[下载摘要](RELEASE_ROLLBACK.md)，解压至新目录、用临时浏览器配置。不覆盖旧站点或存档，不输入真实密钥和个人信息。

## Web 体验

在完整包目录中，任选下面一种方式。只在本机临时提供内容；单课不需要服务器。

```sh
python3 -m http.server 8741 --bind 127.0.0.1 --directory root-dist
```

打开 `http://127.0.0.1:8741/?model=thermo-cycles-kinetic-md&preset=md-400-pollen`。也可关闭后换子路径版：

```sh
python3 -m http.server 8742 --bind 127.0.0.1 --directory pages
```

打开 `http://127.0.0.1:8742/PhysForge/?model=em-transformer-grid&preset=high-voltage-10x-vs-20x`，在全屏公式中读到损耗和末单位。看三维时切到有限螺线管；单课 HTML 是二维侧投影，不是 Web 旋转镜头。Windows 可把 `python3` 改为 `py -3`，退出用 Ctrl+C。不把 Web 的 index.html 当成单课双击。

## 范围与结论

- 42 模型、225 个分级入口：194 个整族、26 个按许可演示、5 个仅首帧。以 [INDEX](r22/INDEX.json) 的 authorization 与 profile 为准；不进入课外受限模式，不给首帧课播放、编辑或导出。独立课堂 6 包、10 场景不是原始 43 库存通过。
- Web 保留 R21 两套原字节，R22 更新七份单课，另 218 件沿用 R18。新版本没有补签。E10 同轮软件合成信号 720p **37.84 Hz**、1080p **36.56 Hz**，未到 60；1024×571 热学默认净舞台静态 **65.34%**、动态 **56.93%**，原 85/72 未达。已转交的窄窗取舍未获批准。实体硬件、真实服务和旧生产回滚未验。
- [结果与图](FINAL_REPORT.md) · [原门和新范围](GATE_MATRIX.json) · [82 未签与四旗舰](DECISIONS.md) · [逐项证据](COORDINATES.json) · [复用及保留失败](REUSE.md) · [实际下载](DELIVERY.json) · [恢复与不上线前提](RELEASE_ROLLBACK.md) · [运行索引](RUN_INDEX.json) · [机器状态](FINAL_STATUS.json)
