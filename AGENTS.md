# LyctRides Company Website — Codex Instructions


## 共享开发台账(所有 AI 强制,2026-07-15 用户铁律)

开工前读 [`docs/dev-log/website.md`](docs/dev-log/website.md);修 bug 前必须先搜 [`docs/dev-log/bugs.md`](docs/dev-log/bugs.md)(同一个问题不许连续犯错);交付后同批提交内在台账顶部补一条。多 AI 记忆经 git 仓库共享,不走各家私有 memory。制度详情见平台仓 lyctrides-platform/docs/dev-log/README.md。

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

---

## 🛠️ 项目开发约定

### 技术栈

- 纯静态站：HTML + Tailwind + vanilla JS，服务器上不构建（2026 改版起 Tailwind 预编译成静态 CSS 提交进仓库，见 W1 施工单）
- 本地预览：`python3 -m http.server 8787`
- 字体（2026 品牌版，用户 2026-11-30 选方案 B）：标题英文 Cormorant Garamond、中文思源宋体；正文和界面英文 Albert Sans、中文系统黑体；全部自托管，不加载 Google Fonts
- 颜色（2026 品牌版）：海军蓝 `#0B1F3A`、深夜蓝 `#000A1E`、米白 `#F5F3EE` 为主，金 `#C8A44A` 只做点缀

### 设计系统单一来源

读仓库根目录 [`DESIGN-TOKENS.md`](DESIGN-TOKENS.md)（2026-11-30 品牌版，Blacklane 预订体验 + Apple 式克制）。品牌原件在 `brand/2026/`。

### 2026 改版与官网预订（进行中）

需求：[`docs/superpowers/specs/2026-11-30-brand-refresh-booking.md`](docs/superpowers/specs/2026-11-30-brand-refresh-booking.md)；施工单在 `docs/superpowers/plans/2026-11-30-*.md`。
施工方是 Codex 和 Antigravity，Claude 负责验收。**不要推 main，不要部署**；在自己的分支开 Draft PR，整体验收后由用户统一上线。

### 品牌红线（2026 品牌版）

- 英文品牌名**只**写 `Lyctrides`，中文**只**写「光年出行」。公司法定英文名 `LyctRides Car Service Co., Ltd.` 在版权、协议、隐私政策里保持原样
- 不用 `DESIGN-TOKENS.md` 以外的颜色；旧的 `#0A0A0A` / `#FAFAF7` / `#C6A45C` 停用
- 不用 CSS 滤镜给 logo 换色；不覆盖同名图片或字体文件（30 天强缓存）

### 双语机制

- 每段文案用 `<span class="lang-en">...</span><span class="lang-cn">...</span>` 配对
- 切换：`html[lang="en"] .lang-cn { display:none }` / `html[lang="cn"] .lang-en { display:none }`
- localStorage key（跟后台共用）：`lyct-lang`
- **不要混排**（不要在 `lang-en` 里塞中文，反之亦然）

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

- 简短。改完一句话确认。不复述刚做的事
- 不重复已建立的上下文
- 先执行再解释
- 代码改用 Edit 工具，只显 diff
- 不写"总结"段落
- 低风险任务（Read / Grep / Edit）直接动手，不问允许

---

## 🚫 不要做的事

- ❌ 把 Netlify 当作部署或预览来源：Netlify 早已停用（用户 2026-12-04 再次强调），PR 上 netlify[bot] 的评论和检查与官网无关，不要汇报，也不要据此判断上线状态。生产只看 ECS 与 lyctai.com
- ❌ 使用 `DESIGN-TOKENS.md` 以外的颜色（旧黑白双色已停用，见上方「品牌红线」）
- ❌ 使用「零担」物流术语（公司不做物流；零担 = on-demand order，单次出行）
- ❌ 品牌名写错：英文只写 `Lyctrides`，中文只写「光年出行」（法定英文名 `LyctRides Car Service Co., Ltd.` 例外）
- ❌ 在生产服务器上手动改文件（永远 git push → deploy.sh，保 git 是单一可信源）

---

## 🎯 Model Selection

```bash
Codex --model Codex-haiku-4-5     # 日常 HTML / CSS 编辑用 Haiku 够
```

Sonnet 用于设计决策 / 复杂 review。Opus 不需要。
