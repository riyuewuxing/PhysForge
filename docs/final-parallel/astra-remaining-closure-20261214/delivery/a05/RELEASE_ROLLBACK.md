# R22：交付、恢复与不上线条件

**本页不是授权。** 只保留独立课堂内容；未产生新的站点、Release、tag 或生产回退点。精确决策见 [DECISIONS](DECISIONS.md)，五个实际下载路径、大小、内外层散列及过期时间见 [DELIVERY](DELIVERY.json)。

## 版本及核验

| 身份 | 完整 SHA 或 SHA-256 |
|---|---|
| R22 产品 | `45516977ec4119618ca80d38d509d0b55b942c45` |
| 热学单课首构、七件独立复构 | `afa89cb9b17bfbb3f7ec113eb37d05160a1159a3` / `cc11fb0ab4280322d4cd57c047c9a7e23908b388` |
| Web 产品 | `25cdf59d34d96a1b3c184cc2164509fab17027c6` |
| Web 首构、独立复构 | `53bfe3210b7cfe44b0b63906bf07a994414b9f97` / `3190527fa0a5148d6fdc0131998c5f72648a7d9c` |
| 218 个原生件 | [R18 产品及冻结源](R18_ADOPTION.json)，不是新构建 |
| R22 装包、恢复验证 | `3fa5e0bb1726aae6a06d255c0b6b6bdbecaa724e` / `13aa5588aad1179dd6d511226eadf4e824c227d0` |
| 常用完整版，一次解压的 GitHub ZIP，305,524,337 B | `dc4741a76452140570959ad47627554e1e9c95303330e957fe803688c7f24aca` |
| 三课示范，直接解压外包，3,469,522 B | `2bd1e850d0c599752f5f4c7c8b14086da4e107e501bc3e7bd19a6da0c8f5a00f` |
| 规范 ZIP（恢复外包内），306,823,940 B | `ad5f052d6e55ec87c296b04a02b49e79643195305e73581e5ea8c1c55fc9d8cb` |
| 压缩镜像内层 tar.xz，42,673,184 B | `1fb727ed5b5b67361a986aec1b8cd7438e1a9d9be072f5a260df051f7b2c2686` |
| 全包 SHA256SUMS（自身不在表内） | `85ed74ed23f9bc63320253bca124da3f755e1f10d1546bbc04ac43f265b53d17` |
| 全包 [INDEX.json](r22/INDEX.json) | `5f60142da4386603de59266401515899541d41c8f45993a41fa49618ad0a15ec` |

**先核外包，再对内件。** GitHub 重压的目录 ZIP 不是规范 ZIP；二者文件树相同，压缩封套不同。示范包也有两个封套，不能混用哈希。全部解压到新目录，先核清单自身摘要，再在包含 START.html 的目录执行 `sha256sum -c --strict SHA256SUMS`，1,550 项均须一致，整树应有 1,551 文件。Windows 可用 `Get-FileHash -Algorithm SHA256` 对照相应文件。未通过时停止使用，不在原档案环境开包。

## 实际恢复链

1. R21 先分别经 [主装配](https://github.com/riyuewuxing/PhysForge/actions/runs/49151085588) 与 [独立重建](https://github.com/riyuewuxing/PhysForge/actions/runs/49151763886)。后者使用第二次双 Web 构建和六个经逐件比较等价的原分片；[恢复锁](recovery/RECONSTRUCT.json)、[恢复脚本](recovery/reconstruct.py)、[配方](PACKAGE_RECIPE.json) 保留当时的原始来源而不谎称新构。该层是 R21 的物料，不是最终下载。R18 自身的 [原始交付](../../../astra-final-closure-20261213/delivery/a04/RELEASE_ROLLBACK.md) 及指纹没有更动。
2. [R22 主装配](https://github.com/riyuewuxing/PhysForge/actions/runs/49153325146) 按 [锁](r22/LOCK.json) 的 primary 取 16692126235 + 16692820861。替换七份 HTML、两份启动说明、索引、四个受影响分片说明和来源记录，共 15 个成员，再生成总清单。用 Chrome 真断网核对中文目录的 225 条链接与 6 组完整进入和返回。两 Web 子树不变。
3. [独立恢复](https://github.com/riyuewuxing/PhysForge/actions/runs/49153697763) 先取 **另外两个**输入 16691918147 + 16692765816。重新打开 R21 规范包，核清单、身份、链接安全和 CRC；对 R22 副本七件复核后重组。再生规范 ZIP 与两个镜像全部精确匹配，之后才下载用户能拿到的外包，核生产事件 ID、字节数、SHA、CRC 和 1,551+2 个内容逐件一致。两个来源不同，R22 采用同一固定的确定性装配逻辑，不是两套互不相关的实现。
4. 另经连接器取回恢复侧 3 个外包，核外层哈希、解压 CRC 及规范 ZIP、tar.xz、示范中三份 HTML 各自内层哈希；示范另带 MIT LICENSE 和第三方声明。中间 zip 和截图的保留期见 [RUN_INDEX](RUN_INDEX.json)，早于最终包。不能声称后端永久保存或执行过期后的恢复。

已获准的复核环境使用该仓**当时固定**的公开 runner 配置。保存原始输入时按工件数字 ID 命名为 `inputs/<id>.zip`，不要混入混合旧站或私人资料。复核命令在交付目录下为：

```sh
mkdir assembly
python3 r22/assemble.py r22/LOCK.json inputs assembly/PhysForge-V4-45516977-classroom.zip restore
python3 r22/repack.py assembly/PhysForge-V4-45516977-classroom.zip ad5f052d6e55ec87c296b04a02b49e79643195305e73581e5ea8c1c55fc9d8cb
```

这是已经实测的恢复方法，不是给用户的施工步骤。压缩库 zlib 1.3.1；独立于 runner 下载的完整镜像或规范 ZIP 本身也能恢复全树。若输入封套已过期，不可直接用同名文件顶替；保留的原始总包和摘要优先。经授权的干净同源构建必须另核实际工作流、来源、路径、文件字节与逐件摘要；只在另立的来源记录中绑定新证据，不篡改原锁，不把碰巧通过构建当恢复成功。

## 已演练的回退与未获许可的生产事务

[R18↔当前 Web 的 14 个阶段](ROLLBACK.json)，仅隔离课堂合成资料：对 `/` 与 `/PhysForge/` 各做 R18 存档及备份 → 同原点正常更新 → 离线另存并试搜 → 同原点回 R18 → 新上下文向 R18 导入新版备份 → 新上下文向新版导入 R18 备份 → 再前进后离线复载。每个阶段 611 个 SW 缓存项。旧内置的合成退役项原地保留而不冒充当前目录；用户副本由 1 到 2，并以内容摘要和 ZIP 验证，不靠清库重来。回到上一课堂快照可停止临时服务、关闭独立配置、回到原始未覆盖的预览。无须删除站点存储。

[旧部署可取性检查](https://github.com/riyuewuxing/PhysForge/actions/runs/49151036968) 只读元数据：main `30a8787454967049c373d80c4e18064dbbe1978e`，部署 8031716995 曾成功；45420910020、45420909500 均 0 个可取物，0 发行物、2 标签均不对应，未见 Pages 归档或缓存。源码号、成功标志、旧外壳都不是可原样回滚的站点。未下载、逆向或构建旧混合站。旧 V3 线上识别来自 A04 既有记录，并非 A05 实测生产页面。未观察到已批准的常驻隔离预览目标。

**只在未来另有明确生产授权且全部前提满足时**：发布人先取得站点保管方可合法使用的原部署来源、不可变清单及还原能力，或独立可核验的旧部署回指机制；先在许可隔离环境以合成档案演练旧站路径、缓存换代和可逆恢复。不得以旧受保护材料当验证输入。目标仓、站点、产品、方式、时间、质量与设备条件独立批准，预览决定不涵盖。无上述条件则不开始。

若批准的是项目 Pages，只取 `pages/PhysForge/` **内层 653 件**，绝不取父目录、整包、根版 Worker 或证据。核 [逐 URL 清单](recovery/01-pages.sha256) 及 [入口、SW 和 manifest](ROLLBACK.json)，主入口 `/PhysForge/assets/index-CuduCj86.js`，构建清单摘要 `55850c1bae75fe88e76d5be2928fdf7001b7841cf6510a6104abafe1e6ad0528`。独立根版的 [清单](recovery/03-root.sha256) 不可互换。保留正常 SW 接替和旧文件窗口，按响应解码后的内容复核混版、MIME、深链、冷/热启、离线、合成归档。出现哈希或作用域错配、资料不兼容、越界、课堂或物理回归即停止扩大发布，由获准的正式回退路径恢复旧版本和档案，不强推、不清库、不用课堂版代替旧生产。
