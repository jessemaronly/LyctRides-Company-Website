# LyctRides-Company-Website
About LyctRides

## 官网维护

根路径发布英文，`/zh-cn/` 发布简体中文。编辑根目录的双语页面和
`scripts/seo-pages.json` 中的搜索标题及描述。运行 `npm run sync:partials`
同步导航、页脚并生成中文页面和站点地图。只改正文或搜索文案时可直接运行
`npm run sync:seo`。提交生成文件前运行 `npm run check:seo`。

`/book.html` 和 `/zh-cn/book.html` 是公开预订入口。
选车、提交和私密行程使用现有的 `/booking.html` 和 `/trip.html`，
两页都带有 `noindex`。
