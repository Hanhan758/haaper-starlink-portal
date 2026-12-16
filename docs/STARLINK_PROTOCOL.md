# 星链三节点统一标签协议与分治运营规范（Starlink Protocol v1.0）

> **核心原则**：分节点独立维护与推广（不互相打扰），中枢通过 **GitHub Actions + 标准标签协议** 实现零人工搬运的统一调度与数据汇总。

---

## 一、三节点分治推广与维护矩阵

| 节点 | 人群定位 | 独立微信群 & GitHub 仓 | 错位推广主阵地 | 维护精力 & 星主接棒 |
|---|---|---|---|---|
| **卫星 A：`TalosBrain`** | 小白 / 知识工作者（重心） | A 群（搭脑新手村）+ `talosbrain` | 小红书 / 抖音 / 公众号（讲「10 分钟搭第二大脑 + 共同解锁开源」） | 前期 **70%** → 满 20 份实测后推举 A 节点星主 |
| **卫星 B：`MCP 标准`** | 工具玩家 / 开发者 | B 群（MCP 标准组）+ `mcp-conformance-lab` | X / 掘金 / 技术社区（发跨宿主兼容评测与标准讨论） | 前期 **20%** → 基准 v0.1 后推举 B 节点星主 |
| **卫星 C：`TALOS GEB`** | 重度 AI / 专业工程师 | C 群（GEB 架构组）+ `talos-geb-preview` | GitHub / B 站（硬核 Rust + Tauri 多 Agent 调度架构拆解） | 前期 **10%** → 内测期推举 C 节点星主 |

---

## 二、统一 GitHub 标签协议（中枢自动总控接口）

三个卫星仓库统一创建以下 5 个标准 Label，GitHub Actions 每日定时跨仓拉取并自动更新门户 JSON：

| GitHub Label | 触发语义 | 中枢自动动作 |
|---|---|---|
| `starlink:unlock` | 经核验的有效实测 / 解锁贡献 | TalosBrain 内每条带此标签的 Issue（开放或关闭）或已合并 PR 计 1，不等于独立安装人数 |
| `starlink:builder` | 核心构建者贡献（代码/架构/Skill） | 自动归类写入 `contributors.json` 的 `builder` 轨道 |
| `starlink:guardian` | 质量守门员贡献（实测/MCP 测试/Bug） | 自动归类写入 `contributors.json` 的 `guardian` 轨道 |
| `starlink:evangelist` | 共建传播者贡献（笔记/教程/FAQ） | 自动归类写入 `contributors.json` 的 `evangelist` 轨道 |
| `starlink:mission` | 开放认领的 15 分钟微任务 | 自动统计进各卫星 `missions_count` |

---

## 三、自动化总控运行方式

- **工作流文件**：`.github/workflows/starlink-sync.yml`（每日北京时间 02:00 定时运行 + 支持手动 `workflow_dispatch` 随时触发）。
- **同步脚本**：`scripts/sync_github_nodes.py`（纯 Python 3 标准库，零外部依赖；支持 `--dry-run` 本地离线冒烟测试）。
- **公开来源**：只同步 GitHub 明确标为公开的仓库。打卡模板上的 `starlink:guardian` 不表示已验收；TalosBrain 打卡须有 `starlink:unlock` 才进入贡献墙。
- **安全与门禁**：每次自动同步完成后，工作流强制执行 `python3 scripts/validate_portal.py`，校验数据完整性、DS7 合规与 0 敏感泄露后才允许自动提交更新。
