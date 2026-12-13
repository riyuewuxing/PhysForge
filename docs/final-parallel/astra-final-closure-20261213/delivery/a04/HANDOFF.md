# PhysForge V4 · R18 独立课堂预览候选

**可以打开试用，但尚未采纳、封板或上线。** [程序 465538eb](https://github.com/riyuewuxing/PhysForge/commit/465538eb9fafb229af0cedaf04566d06e9a52065)，不是当前公开站。普通课堂建议先下载四节示范；想用三维视角、教研包和双屏，再用完整包里的 Web 版。

## 直接开课

| 下载 | 解压后 |
|---|---|
| [四节示范，4.64 MB](https://github.com/riyuewuxing/PhysForge/actions/runs/49140088454/artifacts/16686852203) | 直接打开编号 HTML。依次为单杆、折射与全反射、分压测灯、有限螺线管。第四节是 z−y 侧投影，不是 Web 的三维旋转。 |
| [只取单杆，1.17 MB](https://github.com/riyuewuxing/PhysForge/actions/runs/49140088454/artifacts/16686923065) | 直接打开 HTML。先单步看电流、速度和力的方向，复位后再改参数。 |
| [完整包，305.52 MB](https://github.com/riyuewuxing/PhysForge/actions/runs/49139071123/artifacts/16687090886) | 全部解压到新文件夹，双击 **START.html**，搜“单杆 反电动势”。225 份独立单课可断网使用，另含两套 Web 和 [LC/RLC 导学案](LC-RLC.md)。 |
| [同内容压缩镜像，43.83 MB](https://github.com/riyuewuxing/PhysForge/actions/runs/49140088454/artifacts/16686852206) | 解开外层 ZIP，再解开其中的 `PhysForge-V4-465538eb-classroom.tar.xz`。另有一份四节示范压缩镜像。 |

这是 GitHub Actions 下载，可能需登录 GitHub。完整包按当前记录保留至北京时间 2027-01-13 01:16，另三项至 2027-03-14 01:23，受仓库策略影响。下载后先按 [完整性说明](RELEASE_ROLLBACK.md) 核对；建议保留原包。用独立临时浏览器配置，不覆盖老站、不填密钥、不导入私人档案。

**分级范围**：42 个模型下的 225 个入口中，194 个按整族许可，26 个仅按 `INDEX.json` 的许可示范，5 个只看首帧，不播放、改参或导出。不要从地址、存档等入口进入范围外内容。不能把 225 称为 225 个全功能验收通过。

## 使用完整 Web（可选）

在完整包解压目录任选一条，仅监听本机。在有 Python 3 的电脑上可直接运行，Windows 可将 `python3` 换成 `py -3`：

```sh
python3 -m http.server 8741 --bind 127.0.0.1 --directory root-dist
```

打开 `http://127.0.0.1:8741/?model=em-induction-double-rod&preset=single-rod-battery-drive`。复现项目子路径则使用：

```sh
python3 -m http.server 8742 --bind 127.0.0.1 --directory pages
```

打开 `http://127.0.0.1:8742/PhysForge/`。这是使用方法，不是公网预览地址。不要双击 Web 版 index.html；首次缓存前需先完整加载。停止服务用 Ctrl+C。直接打开单课不需要启动服务。

- 导学：进入 LC/RLC 教研包，先让学生预测第一次放完电时电流是否为零。再用两点读数核对能量，改到四倍电容，对比周期和初始储能。
- 窄屏：T02 看大图可用「工具 → 收起参数栏」。在 1024×571 下七节实际绘图区都从 756×509 增至 972×509。全屏演说另留公式、读数和控制区，并非更大的图。E08 的长式可横滚到最末单位。
- E10 在云端软件图形环境的显示信号为 46.20 / 36.99 Hz（720p / 1080p），**未达 60 Hz**。真机、实体投影和真实在线服务未验，不能按此推断其帧率。窄窗的原 72% / 85% 面积门也没有补判。

## 精确身份和状态

- 程序 `465538eb9fafb229af0cedaf04566d06e9a52065`。构建工作流 `169841aae402cfc269276a394e0bd9d734af0c31`，[49138301632](https://github.com/riyuewuxing/PhysForge/actions/runs/49138301632)。组包工作流 `1da72803ed08e70b57b28369e4793e59f6234dba`，[49139071123](https://github.com/riyuewuxing/PhysForge/actions/runs/49139071123)。[独立恢复](https://github.com/riyuewuxing/PhysForge/actions/runs/49140088454) 逐件复原同样内容。
- 完整 Actions 外 ZIP：SHA-256 `6720fba6e1353ce2dc6e7823407c22abf90f47475c20776617e7b43fcbb8a1c0`。不要拿它与重新压缩的规范包比较。
- [逐门结果](GATE_MATRIX.json) · [本次报告](FINAL_REPORT.md) · [机器状态](FINAL_STATUS.json) · [逐键证据](KEYS.json) · [运行索引](RUN_INDEX.json) · [授权与未决](AUTHORITY.md) · [下载校验及回退](RELEASE_ROLLBACK.md)。历史 176/258，四旗舰正式 0/4；没有把本次工作当作签字。
