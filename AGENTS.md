# Lyctrides 官网（lyctai.com）— AGENTS.md

> 所有 AI（Codex、Antigravity、Cursor、Claude 等）和新人共用的入口规则。`CLAUDE.md` 通过 `@AGENTS.md` 引入本文件，只补 Claude 专用的内容；**仓库事实和通用规则只写在这里**（2026-12-14 起，以前两份并行维护，部署说法和模型名都漂移过）。

## 1. 这个仓库是什么

| 仓库 | 产物 | 和本仓库的关系 |
|---|---|---|
| `jessemaronly/LyctRides-Company-Website`（本仓库） | 公司官网 `www.lyctai.com`，纯静态站 | — |
| `jessemaronly/lyctrides-platform` | 运营平台 `www.lyctrides.com` 和对外 API `api.lyctai.com` | 官网表单、预订、价格、新闻、招聘调用的 `/api/public/*` 在那边；**官网的发布工作流 `.github/workflows/deploy-website.yml` 也在那边** |
| `jessemaronly/lyctrides-marketing` | 品牌原件（logo、图标、社交封面） | 本仓 `brand/2026/` 是它的副本 |

说「平台 / 后台 / 系统」的需求去平台仓。说「官网 / lyctai.com」但涉及接口字段、价格计算、预约进后台的，两个仓库都要看。

## 2. 接到需求的标准流程

1. **先读台账**：[`docs/dev-log/website.md`](docs/dev-log/website.md) 近两周的条目；修 bug 前先搜 [`docs/dev-log/bugs.md`](docs/dev-log/bugs.md)。制度与平台仓 `docs/dev-log/README.md` 相同。
2. **查清现状**：页面上的事实以 [`docs/site-facts.md`](docs/site-facts.md) 为准；平台侧的长期拍板（官网预约、对外口径、付款方式）在平台仓 `docs/dev-log/decisions.md`。查得到的事实（价格、容量、配置）自己去平台代码或公开接口查，查不到才问用户。
3. **意见不同就摆证据**：用户说法和代码、数据、已有拍板冲突时，列出冲突和证据，给出主张，由用户拍板（2026-12-12）。
4. **分工**：谁指挥、谁施工、谁评审，看平台仓 `docs/ops/ai-cli-tools-guide.md` 顶部状态栏。施工的一方不审自己的代码。施工单放 `docs/superpowers/plans/`，需求和规格放 `docs/superpowers/specs/`。
5. **施工**：在自己的分支开 Draft PR，施工方不推 `main`、不部署。按第 3 节跑检查。视觉改动和修复分开 PR，交付附改前改后截图（2026-12-12，教训是官网 PR #55）。
6. **评审**：独立评审，`BLOCKER` / `NEEDS-FIX` 修完才交付。涉及界面、动效或文案的改动，视觉粗糙、布局失调、卡片套卡片、动效断层、反馈缺失或违反 `DESIGN-TOKENS.md` 均属 `NEEDS-FIX`，不按 `NICE-TO-HAVE` 放行。
7. **合并与上线**：指挥 AI（用户当次指定的任一 AI）在评审 0 BLOCKER / 0 NEEDS-FIX 后决定是否合并，施工方和评审方不合并（平台仓 decisions 2026-12-14）；上线见第 4 节。
8. **落账**：合并、上线、备案和域名等仓外动作，同一批提交写进 `docs/dev-log/website.md` 顶部；上线同时在平台仓 `docs/dev-log/platform.md` 记一条发布回执。

**必须先停下问用户的情况**：
- 新增 `docs/site-facts.md` 里没有的承诺或数字；
- 改首页正文文案（见第 5 节）；
- 改用户协议、隐私政策（另须法务预检，见第 7 节）；
- 未经这一批授权就上线；
- 推翻平台仓 `decisions.md` 里的官网拍板。

产品判断、审美规范（`DESIGN-TOKENS.md`）与最终验收由人主导；在既定规范内，指挥方直接定方向，做完、评审过、附截图一次性交付，不再请用户挑半成品候选（2026-12-12 拍板，2026-12-24 明确分工）。

## 3. 技术栈与本地命令

- 纯静态站：HTML + 预编译 Tailwind CSS（`assets/tw.css`，提交进仓库）+ vanilla JS。服务器上不构建。
- 根路径是英文页，`/zh-cn/` 是简体中文页（由脚本从根目录双语页面生成）。
- 本地预览：`python3 -m http.server 8787`

| 命令 | 用途 |
|---|---|
| `npm run build:css` | 重新生成 `assets/tw.css` |
| `npm run sync:partials` | 同步导航、页脚，生成中文页面和站点地图 |
| `npm run sync:seo` | 只改正文或搜索文案时同步 SEO 字段（标题和描述在 `scripts/seo-pages.json`） |
| `npm run check:seo` | 提交生成文件前必跑，检查生成结果与源一致 |
| `npm run test:seo` | SEO 同步脚本的单元测试 |
| `node scripts/test-lyct-events.js` | 广告事件脚本回归测试 |
| `python3 scripts/test-booking-interactions.py` | 预订页交互回归（需要 Playwright 和 Chromium） |
| `npm run fetch:prices` | 从平台公开接口刷新 `data/price-from.json` 起价快照 |
| `npm run indexnow` | 上线后向搜索引擎提交站点地图网址 |

## 4. 合并与上线

**生产**：阿里云 ECS `8.166.115.148`，目录 `/var/www/lyctai-website/`（git checkout，nginx 直接服务）。基础设施细节见 [`INFRA.md`](INFRA.md)。Netlify 早已停用，PR 上 netlify[bot] 的评论和检查与官网无关，不汇报、不据此判断上线状态。

**原则**（平台仓 decisions 2026-12-14）：先走 GitHub 发布；只有 GitHub 因额度 / 账单拒绝运行、且生产还没开始改动时，才走 SSH。测试失败、状态不明、发布中断都不算，停下排查。

**收到本批上线指令后，指挥 AI 直接执行，无需用户再评论或点按钮。**

1. 评审通过后合并官网 PR。核对从线上版本到官网 `origin/main` 的全部改动。
2. 在平台仓开 PR 更新 `scripts/website-release.manifest`。首行写官网 `origin/main` 完整提交号，其余每行写 `<SHA-256> <公网相对路径>`，哈希取自该提交，路径不带前导斜线。至少核对一个公开文件。评审通过后合并。
3. 从平台仓执行 `./scripts/release-website.sh --yes`。先派发「Deploy Company Website」，仅当 GitHub 明确因额度或账单拒绝且生产还未开始时自动改走 SSH。两条路径共用生产锁、目标提交校验、服务器脚本和公网逐文件校验。
4. 云端有 Actions 写权限时可以走同一入口。令牌无法派发或需要 SSH 时交给部署 Mac 上的 AI 接续，先查原运行结果，禁止重复派发。平台的 `/release` 不负责发布官网。
5. 验证服务器提交号和公网文件。URL 或站点地图有变化时运行 `npm run indexnow`。按第 2 节第 8 步记录实际路径和验收结果。

**上线授权**：默认整体验收后由用户统一上线。用户对某一批明确说「直接上线」时可以发布，并在台账里引用原话（2026-12-12、12-13 两批即如此）。授权只对那一批有效。

**不要做**：在生产服务器上手动改文件或提交；用 `ssh` 手工 `git pull` 代替工作流；覆盖同名图片或字体。

## 5. 设计、品牌与文案

- **设计系统唯一来源**：[`DESIGN-TOKENS.md`](DESIGN-TOKENS.md)（2026-11-30 品牌版，Blacklane 式预订体验 + Apple 式克制）。颜色、字体、间距、组件、logo 用法都以它为准；需要新 token 先改它。品牌原件在 `brand/2026/`，只取用、不直接在页面里引用。
- **界面、交互与文案铁律（全站）**：
  - **UI 不好看、动效不自然、体验别扭都是 Bug**；全站统一 [`DESIGN-TOKENS.md`](DESIGN-TOKENS.md) 设计语言。
  - **视觉克制**：一屏一件事，不把页面塞满；需要信息密度的功能区（费用明细、车型规格、路线起价）保持清晰排版层级；禁止过度卡片化、容器套容器；颜色、阴影、渐变和毛玻璃都必须有功能理由（玻璃仅限首页三处及全站联系液态胶囊）。
  - **交互自然**：复杂度留在底层（自动匹配路线 / 价格 / 语言），二级信息按需展开；动效保持空间连续性（下拉 / 面板 / 分段滑块从触发源自然进出），操作必须即时反馈，后台算价 / 加载尽量无感；日常表单操作克制，仅首屏入场、预订框细光、选择车型按钮光晕与预约提交成功保留克制仪式感；交互样稿尽量使用真实交互态。
  - **文案说人话**：一句话只表达一个意思；禁止功能区（预订框、选车、费用明细、确认页）加无意义装饰小字、营销口号、PRD 腔、工程师腔或咨询报告腔；绝不向访客暴露接口、字段或内部流程词；新写文案初稿试删 30%（已冻结的首页正文和 `docs/site-facts.md` 事实口径不得改动）。
  - **首印象链路精雕细琢**：首页首屏预订 → 选车 → 填行程 → 预约成功回执及语言切换、空态、错误态决定访客第一印象，必须打磨到位。
- 字体：标题英文 Cormorant Garamond、中文思源宋体；正文和界面英文 Albert Sans、中文系统黑体；全部自托管，不加载 Google Fonts。
- 颜色：海军蓝 `#0B1F3A`、深夜蓝 `#000A1E`、米白 `#F5F3EE` 为主，金 `#C8A44A` 只做点缀，不做文字底色或按钮。旧的 `#0A0A0A` / `#FAFAF7` / `#C6A45C` 停用。
- 玻璃效果只用在首页预订框、顶部导航条、选服务 / 选车的分段切换三处（平台仓 decisions 2026-12-10），以及全站右下角可拖动联系液态胶囊（用户 2026-12-27 拍板恢复）。
- logo 用 `brand/2026/` 里对应配色的文件，不用 CSS 滤镜换色，不用普通字体打出 logo 文字。
- 品牌名：英文**只**写 `Lyctrides`，中文**只**写「光年出行」。例外：公司法定英文名 `LyctRides Car Service Co., Ltd.` 在版权、协议、隐私政策里保持原样。
- 不用「零担」等物流术语（公司不做物流；零担 = on-demand order，单次出行）。
- **首页正文文案冻结**（用户 2026-12-04 重申「首页不要再动了」）。施工单不得把首页正文列入范围，除非用户明确要求。全站共用的导航、页脚模板和品牌名拼写不受此限。
  - 2026-12-07 用户放开一句：「Vetted bilingual chauffeurs…／…双语礼宾管家全程守候」按 `docs/site-facts.md` 的司机口径改写；首页 `<title>` 和描述可以加 limousine、去掉「bilingual chauffeur」。其余正文仍冻结。
  - 首屏副标题定稿：英文 `Where technology elevates every mile. Executive chauffeur service across Greater China.`，中文 `LyctAI 智能护航，礼遇每一程出行。`；四个服务卡片的链接文字是 `Learn more / 了解更多`。SEO 也不要再改这几处（用户 2026-12-05）。

## 6. 双语、缓存与数据

- **双语**：每段文案用 `<span class="lang-en">...</span><span class="lang-cn">...</span>` 配对，不混排。官网语言为 `en` 和 `zh-CN`，`assets/brand.css` 用 `html:not([lang^="zh"]) .lang-cn` 和 `html[lang^="zh"] .lang-en` 隐藏另一种语言。官网与平台的 localStorage 键都叫 `lyct-lang`，不同域名各自保存。双语 span 之间不要留换行，否则会多出空格（bugs.md 2026-12-12）。
- **缓存**（nginx，2026-07-21 起）：图片和字体 `30d + immutable`；CSS 和 JS `1h + must-revalidate`；HTML 不缓存。
  - 改 CSS / JS 后老用户最迟 1 小时拿到新版；线上有可见 bug 要立刻生效，就改页面里的 `?v=YYYYMMDD` 版本号。
  - 换图片或字体一律换文件名，不复用同名文件。
- **内容数据源**：新闻并行加载 `data/news.json` 和 `/api/public/news`，按 ID（缺失时用 slug）合并，同键以静态数据为准。招聘先取 `/api/public/careers`，失败再取 `data/careers.json`。
- **表单与预订**：同源调用平台公开接口，如 `POST /api/public/leads`、`POST /api/public/careers/apply`、`/api/public/website-bookings*`、`/api/public/client-rates*`。接口实现在平台仓 `apps/api`。网站上的车型容量要与平台的网站容量常量一致（bugs.md 2026-12-12）。

## 7. 对外口径、法务与安全

- 页面、`llms.txt`、结构化数据、页面标题和描述里的事实以 [`docs/site-facts.md`](docs/site-facts.md) 为准（用户 2026-12-07 逐条确认）。表里没有的承诺和数字不写。
- 不写否定性自我限定（如「不从事网约车」），也不声称持有没有的许可；营销红线词（网约车、打车、即时叫车、司机入驻、招募司机等）不出现（平台仓 decisions 2026-12-04）。
- 改用户协议、隐私政策、预约须知，先过法务预检（平台仓 `docs/legal/README.md`，Claude 可用 `ai-legal` agent）；公司主体名与平台仓 `docs/legal/company-facts.md` 逐字一致。
- 官网不做线上付款。预约成功后只自动发一封「已收到需求」回执，之后所有对客邮件人工发送（平台仓 decisions 2026-12-04）。
- 广告统计只在访客单独同意后加载（`assets/ad-consent.js`）；未同意时页面不应向第三方域名发请求。新增任何第三方脚本前先问用户，并同步隐私政策。
- 仓库里不放任何凭证。nginx 已屏蔽 `.git/`、dotfile、`*.md` 和 `/scripts/` 的外网访问；新增不该公开的文件类型时同步改屏蔽规则（见 `INFRA.md`）。

## 8. 历史文件

以下文件是当时的记录，不是现行规则；与本文件、`DESIGN-TOKENS.md`、`docs/site-facts.md` 或平台仓 `decisions.md` 冲突时以后者为准：
- `BEIAN-CONTENT-CHANGES.md`（2026 备案前的内容清洗清单）
- `DESIGN-IS-2026-06-10/`（旧黑白设计的审计）
- `docs/superpowers/specs/2026-07-04-website-rebuild-design.md` 等 2026-11-30 品牌版之前的规格
- `docs/seo/` 下的审计快照
