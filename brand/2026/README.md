# 2026 品牌原件（只读）

来源：私有仓 `jessemaronly/lyctrides-marketing`（commit `d9f9a5e`，2026 品牌包）。
这里是**原件副本**，供官网施工取用；不要直接在页面里引用本目录的文件。

- `logo-svg/` — 全部标志 SVG（四种配色：彩色 / 反白 / 单色黑 / 单色白）
- `icons/` — favicon、apple-touch-icon、512 网站图标、社交头像
- `brand-tokens.css` — 品牌颜色与字体变量（官方）

网站用的版本由施工单 W1 生成到 `assets/brand/`：
文件名改成 ASCII、去掉 SVG 里的 `width/height` 属性和 C2PA 元数据、压缩体积。
规则见根目录 `DESIGN-TOKENS.md` 第 10 节。品牌包更新时，先同步本目录，再重新生成 `assets/brand/`，且**新内容必须用新文件名**（图片是 30 天强缓存）。
