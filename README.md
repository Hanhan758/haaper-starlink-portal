# 外脑玩家 / Haaper 星链实验室门户（Starlink Lab Portal）

Haaper 星链实验室的静态对外门户与三核社区启动套件。站点由数据文件驱动，不依赖前端构建工具链，可直接部署至 GitHub Pages、Cloudflare Pages 或 Vercel。

## 目录结构

- `index.html`、`assets/`：实验室门户页面与静态资源，包含三核星座总览、可筛选的三轨贡献墙与学习飞轮。
- `data/satellites.json`：三核卫星（`TalosBrain`、`MCP 标准协议测试`、`TALOS GEB`）配置数据。
- `data/contributors.json`：跨社区三轨贡献墙与成员卫星名片数据源。
- `docs/`：社区文档套件，包含 `README_OBSERVER.md`、`GOOD_FIRST_MISSIONS.md`、`CONTRIBUTING_WALL.md`、`LAUNCH_RECRUIT_TALOSBRAIN.md` 与周报模板 `WEEKLY_DIGEST_TEMPLATE.md`。
- `scripts/validate_portal.py`：数据结构与脱敏安全校验脚本。

## 本地预览与校验

```bash
# 1. 运行数据完整性与脱敏校验
python3 scripts/validate_portal.py

# 2. 启动本地静态服务器预览门户
python3 -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765
```

## 页面回归检查

四个独立子页使用 `assets/pages.js`，首页仍使用 `assets/app.js`。
安装 Playwright 与其 Chromium 测试浏览器后，运行 `node scripts/test_pages.cjs`。
也可设置 `BROWSER_PATH` 使用已有 Chromium。测试会启动临时本地 HTTP 服务，检查五个直接入口、桌面/手机尺寸、贡献筛选与详情、主题、导航和数据加载失败提示，不访问线上页面。
