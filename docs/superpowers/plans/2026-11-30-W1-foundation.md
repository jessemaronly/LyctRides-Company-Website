# W1 · 官网基础层 施工单

- 施工：**Antigravity（aty）** ｜ 评审：Codex + Claude（验收）
- 需求：[`specs/2026-11-30-brand-refresh-booking.md`](../specs/2026-11-30-brand-refresh-booking.md) ｜ 规范：[`DESIGN-TOKENS.md`](../../../DESIGN-TOKENS.md)
- 基线分支：`claude/determined-mayer-l889jg`（改版集成分支）。从它切出 `feat/w1-foundation`，Draft PR 也提到这个分支。**不推 main，不部署。**
- 开工前读：`CLAUDE.md`、`DESIGN-TOKENS.md`、`docs/dev-log/website.md`、`docs/dev-log/bugs.md`

## 目标

把全站的"地基"换成 2026 新品牌，并去掉对海外 CDN 的依赖。**这一单不改页面正文的版式**（那是 W2 / W3 的事），只做下面 7 件。

## 任务

### 1. Tailwind 预编译（先做，并且单独提交）
- 加入 `tailwindcss@3.4.17`、`@tailwindcss/forms@0.5.9`、`@tailwindcss/container-queries@0.1.1`，作为开发依赖。仓库根目录新增 `package.json` 和 `package-lock.json`；`node_modules` 写进 `.gitignore`。
- 新增 `tailwind.config.js`：
  - `content` 覆盖 `*.html`、`services/*.html`、`assets/**/*.js`。
  - 主题先照抄现在页面里内联的 `tailwind.config`（保证换完看不出差别），再加上第 4 步的新 token 名。
- 新增 `assets/tailwind.input.css` 和 `scripts/build-css.sh`。脚本输出压缩后的 `assets/tw.css`，**编译结果提交进仓库**，因为服务器上不构建。
- 全部 22 个页面：删掉 `<script src="https://cdn.tailwindcss.com…">` 和内联的 `tailwind.config = {…}`，换成 `<link rel="stylesheet" href="/assets/tw.css?v=20261130">`。
- **一致性检查**：替换前后，对 16 个主要页面在 1440 和 390 两种宽度下截图对比，必须看不出差别。截图放进 PR 描述。
  - 页面清单：`index` `services` `vehicles` `enterprise` `lyctai` `coverage` `about` `contact` `news` `careers` `article` `holding` `privacy` `terms` `services/airport` `services/hourly`。
  - 这一步做完先单独提交一次。

### 2. 品牌文件 → `assets/brand/`
从 `brand/2026/` 生成网站用的文件，**一律用新文件名**（图片和字体是 30 天强缓存）：

| 输出 | 来源 |
|---|---|
| `assets/brand/nav-en-color.svg` | `logo-svg/图形加英文-方底-横排-彩色.svg` |
| `assets/brand/nav-en-reverse.svg` | `logo-svg/图形加英文-方底-横排-反白.svg` |
| `assets/brand/nav-cn-color.svg` | `logo-svg/图形加中文-方底-横排-彩色.svg` |
| `assets/brand/nav-cn-reverse.svg` | `logo-svg/图形加中文-方底-横排-反白.svg` |
| `assets/brand/footer-reverse.svg` | `logo-svg/图形加中英-方底-横排-反白.svg` |
| `assets/brand/lockup-v-color.svg` | `logo-svg/中英上下组合-彩色.svg`（关于页等大块品牌展示用） |
| `assets/brand/symbol-color.svg` | `logo-svg/图形-彩色.svg` |
| `/favicon.ico`（根目录，新增） | `icons/favicon.ico` |
| `assets/brand/favicon-2026.svg` | `icons/favicon.svg` |
| `assets/brand/favicon-32-2026.png` | `icons/favicon-32.png` |
| `/apple-touch-icon.png`（根目录，新增） | `icons/apple-touch-icon-180.png` |
| `assets/brand/icon-512-2026.png` | `icons/网站图标-512.png` |
| `/site.webmanifest`（新增） | 名称"光年出行 Lyctrides"，主题色 `#0B1F3A`，背景色 `#F5F3EE` |

- SVG 优化：用 svgo 去掉 `width`/`height` 属性（保留 `viewBox`）、C2PA 元数据和多余命名空间。优化后与原件在 4 倍放大下肉眼一致，单个文件目标小于 4KB。
- **不改颜色，不重画，不用字体重新打 logo。**

### 3. 分享图
- 生成 `assets/brand/og-2026.jpg`，尺寸 1200×630：深夜蓝 `#000A1E` 底，居中放"中英上下组合 · 反白"，下方一行品牌语"始终如约　Always as Promised"（`--lyct-mist` 色）。参考 marketing 仓的社交横幅。
- 用脚本生成（Node + sharp/resvg 或 Python 均可），脚本放进 `scripts/`。

### 4. `assets/brand.css`（新品牌 token 和组件）
- `:root` 放 DESIGN-TOKENS 第 3–6 节的全部变量（颜色、遮罩、字体、圆角、阴影、间距）。
- 基础样式：`body` 用 `--font-body`、`--lyct-ink` 字色、`--lyct-paper` 背景；`h1`–`h3` 用 `--font-display`；统一 `:focus-visible` 样式；`prefers-reduced-motion` 处理。
- 组件类统一加 `ly-` 前缀，避免和各页面旧样式冲突：
  `ly-btn`（`--primary` / `--inverse` / `--secondary`）、`ly-link-more`、`ly-segmented`、`ly-field`（含 label、input、select、error）、`ly-card`、`ly-vehicle-card`、`ly-nav`、`ly-footer`。
  样式全部按 DESIGN-TOKENS 第 7 节。
- 把这些 token 名同步写进 `tailwind.config.js` 的主题（颜色 `navy` `ink` `muted` `paper` `night` `mist` `gold` `line`，字体 `display` `body`，以及对应圆角），然后重新编译 `tw.css`。
- 新增 `brand-preview.html`（加 `noindex`，不放进 sitemap）：把所有组件的各个状态都摆出来，方便验收。

### 5. 字体自托管
- 从 `@fontsource/syne`（500、600）和 `@fontsource/albert-sans`（400、500、600）取 latin 和 latin-ext 子集的 woff2，放进 `assets/fonts/`。文件名带版本号，例如 `syne-600-2026.woff2`。同时附上 OFL 许可证文件。
- 在 `brand.css` 里写 `@font-face`，设 `font-display: swap`。（2026-11-30 起标题字体改为方案 B，见文末「W1.1 返工」。）
- 全站删除 `fonts.googleapis.com` / `fonts.gstatic.com` 的 `<link>` 和 `preconnect`。旧字体（Crimson Pro、Noto Serif SC、JetBrains Mono）不再加载；页面正文暂时会显示后备字体，这是预期中的，W3 会处理。

### 6. 统一导航和页脚（22 个页面）
- 新增 `partials/nav.html` 和 `partials/footer.html`，结构和样式按 DESIGN-TOKENS 7.1 和 7.8。
  - 导航内容：logo；"服务"下拉列出 8 个服务；企业用车；车型与管家；LyctAI；联系我们；语言切换；企业登录（`https://www.lyctrides.com/login`）；手机全屏菜单。
  - **logo 跟语言和背景切换**（用户拍板，规则见 DESIGN-TOKENS 7.1 和第 10 节）：
    - 英文模式用 `nav-en-*`，中文模式用 `nav-cn-*`，两张图分别放在 `lang-en` / `lang-cn` 里，跟着现有的语言切换显示。
    - 首页首屏用 `*-reverse`（透明导航）；滚动后和所有子页用 `*-color`（米白导航）。
    - 桌面高 32px，手机高 28px。
  - 首页首屏状态通过 `<body data-nav="over-hero">` 开启；滚动超过 8px 后切换到米白毛玻璃，同时把 logo 换成彩色版。其他页面始终是米白状态和彩色 logo。
  - 页脚 logo 用 `footer-reverse.svg`，中英文模式通用。
  - 页脚：**原样保留**现有的 `<!-- BEIAN:start --> … <!-- BEIAN:end -->` 备案块；版权行用法定名称。
- 新增 `scripts/sync-partials.js`：把每个页面里 `<!-- NAV:start -->…<!-- NAV:end -->` 和 `<!-- FOOTER:start -->…<!-- FOOTER:end -->` 之间的内容替换成 partial。各页当前高亮哪一项，用 `<body data-page="…">` 传入。**同一个脚本连续跑两次，第二次不应产生任何改动。**
- 删除旧导航和页脚，以及页脚 logo 上的 `brightness-0 invert`。

### 7. 页面 `<head>` 统一
- favicon、`apple-touch-icon` 和 `manifest` 改指向第 2 步的新文件；删除 `/images/logo.svg?v=4` 作 favicon 的写法。
- `og:image` 和 `twitter:image` 改为 `https://www.lyctai.com/assets/brand/og-2026.jpg`。
- JSON-LD 里的 `logo` 改为 `https://www.lyctai.com/assets/brand/icon-512-2026.png`，`name` 改为 `Lyctrides`，`alternateName` 加上"光年出行"。**法定名称字段保持原样。**
- 新增 `<meta name="theme-color" content="#F5F3EE">`。

### 8. 首页主图导出
- 原图已到位：`brand/2026/photos/hero-maybach-s680-2026.png`（1966×1311，来自 marketing 仓 `451bf4a`）。
- **不要放大**，原图宽度就是上限。桌面版导出 `assets/img/hero-2026-{1966,1600,1200}.{webp,jpg}`。
- 手机版不用单独裁竖图，直接用 1200 宽的那张，靠 `object-position` 取景（见 W2）。
- 1966 宽的 WebP 不超过 300KB，JPEG 不超过 450KB。导出脚本放进 `scripts/`。
- 以后如果用户提供更高清的版本，用新文件名重新导出（比如 `hero-2026b-*`），不要覆盖旧文件。

## 不要做
- 不改页面正文的版式和文案（W2 / W3 负责）。
- 不改 `assets/lyct-events.js` 的转化逻辑。
- 不删 `images/` 里的旧图片（W3 确认没有引用后再清理）。

## 交付
- 一个 Draft PR，目标分支 `claude/determined-mayer-l889jg`。PR 描述附上：
  - 第 1 步的前后对比截图；
  - `brand-preview.html` 在 1440 和 390 宽度下的截图；
  - 下面三条 grep 的结果，都应该是 0：

```bash
grep -rl "cdn.tailwindcss.com" --include=*.html .
```

```bash
grep -rl "fonts.googleapis.com" --include=*.html .
```

```bash
grep -rn "brightness-0 invert" --include=*.html .
```

- 在 `docs/dev-log/website.md` 顶部补一条记录，并署名。

---

## W1.1 返工（2026-11-30 Claude 验收后追加，在同一分支 `feat/w1-foundation` 上做）

W1 验收结论：**通过**。导航 logo 的语言和背景切换、页头、备案块、partial 同步、主图导出都符合要求。下面 4 处要在同一个 PR #25 里补：

1. **标题字体换成方案 B**（用户 2026-11-30 拍板，规则见 DESIGN-TOKENS 第 4 节）：
   - 删除 Syne 的字体文件、OFL 许可证、`@font-face` 声明和 preload。
   - 加入 `@fontsource/cormorant-garamond`：500 正体、500 斜体、600 正体，各取 latin + latin-ext 子集。文件名带 `-2026`，并附上 OFL 许可证。
   - 加入 `@fontsource/noto-serif-sc` 500 字重的**全部** `unicode-range` 切片文件，放在 `assets/fonts/noto-serif-sc-2026/`。`@font-face` 照搬 fontsource 的 `500.css`（保留每个切片的 `unicode-range`），只把路径改成自托管路径。
   - `--font-display`、`--font-cjk-serif` 按 DESIGN-TOKENS 改写，`h1`–`h3` 和 `.ly-display` 都用它。价格数字改用 Albert Sans 600 + `tabular-nums`。
   - 每页 preload 改为 Cormorant 500 斜体（latin）和 Albert Sans 400（latin）两个。思源宋体不要 preload。
   - 验收标准：首页中文模式下，Network 面板里 `noto-serif-sc` 只下载了几个切片（不超过 10 个），而不是全部。
2. **滚动后导航的米白透明度**从 80% 改为 92%（DESIGN-TOKENS 6、7.1）。
3. **重新编译 `assets/tw.css`** 后再提交。现在仓库里的版本比源码多了 10 个已经没人用的类，说明不是最后一次改完才编译的。提交前确认运行 `bash scripts/build-css.sh` 之后 `git status` 没有变化。
4. **`brand-preview.html` 补一节"标题"**：展示 display、h1、h2 的中英文样式，以及首页品牌语的斜体样式。

交付：在 PR #25 里回复改了什么，附上 brand-preview 中英文两张截图，以及"首页中文模式下载了哪些 `noto-serif-sc` 切片"的列表。
