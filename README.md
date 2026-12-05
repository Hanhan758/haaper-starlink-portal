# 外脑玩家 / Haaper 星链实验室门户（Starlink Lab Portal）

纯静态、数据驱动的 **Haaper 星链实验室** 统一对外门户与三核社区启动套件（零前端构建依赖，支持直接部署至 GitHub Pages / Cloudflare Pages / Vercel）。

## 目录结构

- `index.html` / `assets/`：星链实验室极简门户（三核星座总览 + 可筛选三轨贡献墙 + 学习飞轮）
- `data/satellites.json`：三核卫星（`TalosBrain`、`MCP 标准协议测试`、`TALOS GEB`）配置数据
- `data/contributors.json`：跨社区三轨贡献墙与成员卫星名片数据源
- `docs/`：社区防过载三件套（`README_OBSERVER.md`、`GOOD_FIRST_MISSIONS.md`、`CONTRIBUTING_WALL.md`）、首枪招募帖（`LAUNCH_RECRUIT_TALOSBRAIN.md`）与周报模板（`WEEKLY_DIGEST_TEMPLATE.md`）
- `scripts/validate_portal.py`：数据结构与脱敏安全校验脚本

## 本地预览与校验

```bash
# 1. 运行数据完整性与脱敏校验
python3 scripts/validate_portal.py

# 2. 启动本地静态服务器预览门户
python3 -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765
```
