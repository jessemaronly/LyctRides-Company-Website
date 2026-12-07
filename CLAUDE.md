# LyctRides Company Website — Claude Instructions

## 🗺️ 第一件事：读 INFRA.md

完整的基础设施 / 部署架构 / 服务器路径 / 域名映射 / 清理建议在：

**`/Users/jz/WorkPlace/lyctai-website/INFRA.md`** ← 单一可信源

下面是简版速查 + 项目特定开发约定。

---

## ⚡ 部署速查

| 改什么 | 怎么部署 |
|---|---|
| 官网静态站（本项目） | `git push origin main` → `ssh lyctrides && /root/deploy-website.sh` |
| 后台 / API | 走 `~/WorkPlace/lyctrides-platform`（另一个 repo） |

**生产分支** = `main`
**生产服务器** = Aliyun ECS `8.166.115.148`（SSH 别名 `lyctrides`）
**生产部署目录** = `/var/www/lyctai-website/`（git checkout + nginx 直 serve 同一目录）
**生产域名** = lyctai.com（前端） / lyctrides.com（后台）

### ⚠️ 改 `assets/` 下的 CSS/JS 时注意缓存

nginx 对静态资源分两档缓存（2026-07-21 起）：

| 资源 | 策略 | 含义 |
|---|---|---|
| 图片 / 字体 | `30d + immutable` | 浏览器 30 天内**不回源、不询问** |
| **CSS / JS** | `1h + must-revalidate` | 靠 ETag 回源校验，最迟 1 小时拿到新版 |
| HTML | 不缓存 | 部署即生效 |

- **改 `assets/premium-motion.css|js` → 部署后老用户最迟 1 小时更新**，通常不用管
- **要立刻生效**（如线上正在出可见 bug）：把页面里的 `?v=YYYYMMDD` 版本号改掉。换 URL 是唯一能立刻突破客户端缓存的手段
- **换图片/字体时不要复用同名文件**（它们是 `immutable`，同名新图老用户 30 天看不到），改文件名或加版本号
- 教训来源：skip-link 白条事故——当时 css 是 `immutable` 且 URL 无版本号，导致一批 CSS 修复对回访用户长期不生效，且症状直到样式"漏出来"才被发现

---

## 🛠️ 项目开发约定

### 技术栈

- 纯静态站：HTML + Tailwind + vanilla JS，服务器上不构建（2026 改版起 Tailwind 预编译成静态 CSS 提交进仓库，见 W1 施工单）
- 本地预览：`python3 -m http.server 8787`
- 字体（2026 品牌版，用户 2026-11-30 选方案 B）：标题英文 Cormorant Garamond、中文思源宋体；正文和界面英文 Albert Sans、中文系统黑体；全部自托管，不加载 Google Fonts
- 颜色（2026 品牌版）：海军蓝 `#0B1F3A`、深夜蓝 `#000A1E`、米白 `#F5F3EE` 为主，金 `#C8A44A` 只做点缀。完整规则见 `DESIGN-TOKENS.md`

### 设计系统单一来源

读仓库根目录 [`DESIGN-TOKENS.md`](DESIGN-TOKENS.md)（2026-11-30 品牌版，方向是 Blacklane 预订体验 + Apple 式克制）。颜色、字体、间距、组件、logo 用法都以它为准；品牌原件在 `brand/2026/`。

### 2026 改版与官网预订（进行中）

需求与施工单：[`docs/superpowers/specs/2026-11-30-brand-refresh-booking.md`](docs/superpowers/specs/2026-11-30-brand-refresh-booking.md)。
分工（用户 2026-11-30 拍板）：**Claude 只做规划和验收，不写产品代码**；施工派给 Codex 和 Antigravity（aty），Cursor 额度用完暂停。施工的一方不审自己的代码。

### 双语机制

- 每段文案用 `<span class="lang-en">...</span><span class="lang-cn">...</span>` 配对
- 切换：`html[lang="en"] .lang-cn { display:none }` / `html[lang="cn"] .lang-en { display:none }`
- localStorage key（跟后台共用）：`lyct-lang`
- **不要混排**（不要在 `lang-en` 里塞中文，反之亦然）

### 对外口径

页面、`llms.txt`、结构化数据、页面标题和描述里的事实以 [`docs/site-facts.md`](docs/site-facts.md) 为准（用户 2026-12-07 逐条确认）。表里没有的承诺和数字不写，要加先找用户确认。

### 内容数据源

- 新闻：`data/news.json` + API `/api/public/news`（双层 fallback）
- 招聘：`data/careers.json` + API `/api/public/careers`（双层 fallback）

### Forms Backend

官网经公司 ECS 提供服务，表单调用同源相对路径。公网核验与主机核验状态见 [INFRA.md](INFRA.md)。

- `POST /api/public/leads` — contact form
- `POST /api/public/careers/apply` — careers form

API 后端在 `~/WorkPlace/lyctrides-platform/apps/api`。

---

## 📋 Token Efficiency 规则

- 和用户对话一律用中文（用户 2026-12-05 要求）
- 简短。改完一句话确认。不复述刚做的事
- 不重复已建立的上下文
- 先执行再解释
- 代码改用 Edit 工具，只显 diff
- 不写"总结"段落
- 低风险任务（Read / Grep / Edit）直接动手，不问允许

---

## 🚫 不要做的事

- ❌ 改首页 `index.html` 的正文文案：首页文案用户已确认（2026-12-04 重申「首页不要再动了」）。施工单不得把首页正文列入范围，除非用户明确要求。全站共用的导航、页脚模板和用户定的品牌名拼写 `Lyctrides` 不受此限
  - 2026-12-07 用户放开一句：「Vetted bilingual chauffeurs…／…双语礼宾管家全程守候」按 `docs/site-facts.md` 的司机口径改写（施工单 W3.7 第 10 点给出原文），首页 `<title>` 和描述可以加 limousine、去掉「bilingual chauffeur」。其余正文仍冻结
  - 用户定稿的首屏副标题：英文 `Where technology elevates every mile. Executive chauffeur service across Greater China.`，中文 `LyctAI 智能护航，礼遇每一程出行。`；四个服务卡片的链接文字是 `Learn more / 了解更多`。PR #40 为了 SEO 改过这几处，用户 2026-12-05 要求改回，以后 SEO 也不要动
- ❌ 把 Netlify 当作部署或预览来源：Netlify 早已停用（用户 2026-12-04 再次强调），PR 上 netlify[bot] 的评论和检查与官网无关，不要汇报，也不要据此判断上线状态。生产只看 ECS 与 lyctai.com
- ❌ 使用 `DESIGN-TOKENS.md` 以外的颜色（旧的 `#0A0A0A` / `#FAFAF7` / `#C6A45C` 停用）；金色不做文字底色、不做按钮
- ❌ 使用「零担」物流术语（公司不做物流；零担 = on-demand order，单次出行）
- ❌ 品牌名写错：英文**只**写 `Lyctrides`（2026 品牌版，不再写 LyctRides / LYCT-RIDES / Photon-Year），中文**只**写「光年出行」。**例外**：公司法定英文名 `LyctRides Car Service Co., Ltd.` 在版权、协议、隐私政策里保持原样，不改
- ❌ 用 CSS 滤镜给 logo 换色，或用普通字体打出 logo 文字（用 `brand/2026/` 里对应配色的文件）
- ❌ 覆盖同名图片或字体文件（30 天强缓存，内容变了就换文件名）
- ❌ 在生产服务器上手动改文件（永远 git push → deploy.sh，保 git 是单一可信源）

---

## 🎯 Model Selection

```bash
claude --model claude-haiku-4-5     # 日常 HTML / CSS 编辑用 Haiku 够
```

Sonnet 用于设计决策 / 复杂 review。Opus 不需要。
