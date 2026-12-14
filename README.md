# Lyctrides 官网（lyctai.com）

公司官网静态站。**AI / 新人先读 [`AGENTS.md`](AGENTS.md)**：接需求的流程、何时问用户、上线方式、设计与口径的唯一来源都在那里（`CLAUDE.md` 引入它并只补 Claude 专用规则）。

| 主题 | 以哪份文件为准 |
|---|---|
| 开发与上线规则 | [`AGENTS.md`](AGENTS.md) |
| 服务器、域名、nginx | [`INFRA.md`](INFRA.md) |
| 视觉设计 | [`DESIGN-TOKENS.md`](DESIGN-TOKENS.md)，品牌原件在 `brand/2026/` |
| 页面上的事实与承诺 | [`docs/site-facts.md`](docs/site-facts.md) |
| 进度与防复发 | [`docs/dev-log/website.md`](docs/dev-log/website.md)、[`docs/dev-log/bugs.md`](docs/dev-log/bugs.md) |
| 需求与施工单 | `docs/superpowers/specs/`、`docs/superpowers/plans/` |
| 车型图片 | [`docs/fleet-images.md`](docs/fleet-images.md) |

## 官网维护

根路径发布英文，`/zh-cn/` 发布简体中文。编辑根目录的双语页面和
`scripts/seo-pages.json` 中的搜索标题及描述。运行 `npm run sync:partials`
同步导航、页脚并生成中文页面和站点地图。只改正文或搜索文案时可直接运行
`npm run sync:seo`。提交生成文件前运行 `npm run check:seo`。

`/book.html` 和 `/zh-cn/book.html` 是公开预订入口。
选车、提交和私密行程使用现有的 `/booking.html` 和 `/trip.html`，
两页都带有 `noindex`。
