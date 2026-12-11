# LyctRides 基础设施地图 · 单一可信源

> 写这份是为了**以后再也不迷路**：所有代码、服务器、域名、部署流程、能删的废物，一张图说清楚。
>
> **任何 Claude / 工程师在 LyctRides 项目里干活前，必须先读这一份。**
>
> 公网入口核对日期：2026-12-03。官网生产分支为 `main`，服务器目录和服务信息沿用上次主机记录。

---

## 1. 一图看完

```
访客 → www.lyctai.com → 公司阿里云 ECS（8.166.115.148）
                         ├─ 官网静态页面
                         └─ 同源 /api/public/* → 平台 API
```

2026-12-03 在云开发环境查询 IPv4，`lyctai.com`、`www.lyctai.com` 和 `www.lyctrides.com` 均返回上述 ECS 地址。HTTPS 实测裸官网域名最终到达 www 首页并返回 HTML 200，同源招聘 API 返回 JSON 200。结果与公司确认的官网直连方式一致。

本次环境没有生产 SSH 身份。当前 nginx 生效配置、证书路径、真实客户端 IP 传递及 `cloudflared` 运行状态须在 ECS 上只读核验，公网响应无法证明这些细节。

---

## 2. 本地工作区（/Users/jz/WorkPlace/）

| 路径 | 含义 | 用途 |
|---|---|---|
| `lyctai-website/` | git clone · 分支 `main` | 官网工作目录（含 `.git/`） |
| `lyctrides-platform/` | 独立 monorepo | 后台 / API / iOS 项目（跟官网无关） |

历史包袱 jolly worktree 已清理。Step 7 / 8 之后**只有 `main` 一个分支 + 一个工作目录**，本地 / 远程 / 服务器三处都对齐。

---

## 3. 远端 GitHub repo

| Repo | 地址 | 用途 |
|---|---|---|
| 官网静态站 | `https://github.com/jessemaronly/LyctRides-Company-Website` | 生产分支为 `main` |
| 后台 + API + iOS | （在 `lyctrides-platform/` 目录） | 后台 SaaS + REST API |

---

## 4. 生产服务器 · Aliyun ECS

### 接入

```bash
ssh lyctrides
# = ssh -i ~/.ssh/lyctrides_deploy root@8.166.115.148
```

### 关键目录

| 路径 | 大小 | 内容 | 谁服务 | 域名 |
|---|---|---|---|---|
| `/var/www/lyctai-website/` | ~36M | **git checkout + nginx 直 serve（合一）** | nginx `server_name lyctai.com` | **lyctai.com** |
| `/root/lyctrides-platform/apps/web/` | — | Next.js 后台前端 | systemd: `lyctrides-web.service` → localhost:3000 | **lyctrides.com** |
| `/root/lyctrides-platform/apps/api/` | — | NestJS API | systemd: `lyctrides-api.service` → localhost:3001 | `*/api/*` |

✅ **Step 6 之后**：git 仓库本身就在 nginx 服务目录，无需 rsync。`git pull` 即上线。

### nginx 安全屏蔽

`/etc/nginx/conf.d/lyctai.conf` 已配置 deny 规则，禁止外网访问以下路径：
- `.git/` 及任何 dotfile（`location ~ /\.`）
- `*.md`（CLAUDE.md / INFRA.md / DESIGN-TOKENS.md）
- `/scripts/`（含 deploy-website.sh）
- `/preview-all.html`

### 官网文本编码

2026-12-07 在 ECS 的 `/etc/nginx/conf.d/lyctai.conf` 第 9 行为 `lyctai.com www.lyctai.com` 的 `server` 块新增 `charset utf-8;`。改动前备份至 `/etc/nginx/conf.d/lyctai.conf.bak-20261207`。`nginx -t` 通过后执行 `systemctl reload nginx`。公网 `/llms.txt` 返回 `Content-Type: text/plain; charset=utf-8`，浏览器绕开旧缓存刷新后显示中文与 ¥ 正常。首页、`/robots.txt` 和 `/sitemap.xml` 均返回 200。

### 关键 systemd 服务

```bash
systemctl status nginx              # nginx 反代 + 静态 serve
systemctl status lyctrides-web      # Next.js 后台前端 (localhost:3000)
systemctl status lyctrides-api      # NestJS API (localhost:3001)
```

### 公网路由与主机复核

| 入口 | 2026-12-03 公网结果 |
|---|---|
| lyctai.com / www.lyctai.com | 最终到达 www.lyctai.com/ |
| www.lyctai.com/api/public/careers | 返回招聘 JSON |
| www.lyctrides.com | 最终到达平台 /launch 页面 |

在已授权的生产 SSH 会话中，运行 `nginx -T` 查看上述域名的监听、证书、静态目录和 API 上游。用 `systemctl is-active cloudflared` 核实旧连接程序是否运行。若仍在运行，由维护人核对其他路由依赖后决定其处置。2026 年 5 月记录的 Tunnel 路由只反映当时部署。

---

## 5. 部署流程（真实管用的）

### 改官网静态站（一行 deploy）

```bash
# ─── 本地 ───
cd ~/WorkPlace/lyctai-website
# ... 改代码 ...
git add <具体文件>
git commit -m "feat(xxx): ..."
git push origin main

# ─── 服务器 ───
ssh lyctrides
/root/deploy-website.sh         # = cd /var/www/lyctai-website && git pull + 验证

# 或裸命令版（不通过脚本）：
# cd /var/www/lyctai-website && git pull --ff-only origin main
```

`deploy-website.sh` 比较本机和公网标题。旧脚本的缓存提示来自历史部署，当前检查应对照生产提交、域名跳转及响应内容。

### 回滚（如果新版有问题）

```bash
ssh lyctrides
cd /var/www/lyctai-website
git log --oneline | head -5      # 看历史
git reset --hard <good-commit>   # 回滚到之前 commit
```

### 核对静态资源更新

先核对生产 checkout 的提交号，再请求 www 官网和带版本号的静态资源，比较实际内容与响应缓存头。长期缓存的图片发布时使用新文件名。

### 改后台 / API

```bash
cd ~/WorkPlace/lyctrides-platform
# ... 改代码 ...
git push

ssh lyctrides
cd /root/lyctrides-platform
git pull && pnpm install && pnpm build
systemctl restart lyctrides-web   # Next.js 要重启才生效
# API 同理 systemctl restart lyctrides-api
```

### ⚠️ 已废弃，不要用

- `lyctai-website-repo/deploy.sh` —— 指向已删除的 `NEW-Lyctai.com` 同步源，**整个文件作废**

---

## 6. 可以清理的东西

### A. 服务器 24h 观察期后清理

```bash
ssh lyctrides
rm -rf /var/www/lyctai-website.bak.20260516-150330       # 5/16 第一次 rsync 备份
rm -rf /var/www/lyctai-website.bak.20260516-150909       # 5/16 deploy.sh 备份
rm -rf /var/www/lyctai-website.pre-swap-20260516-151842  # Step 6 swap 备份
```

### B. 服务器旧 mockup 文件（可删，已 noindex）

```bash
ssh lyctrides
cd /var/www/lyctai-website
rm -f page-a.html page-b.html hero-preview-a.html hero-preview-b.html preview-all.html
git add -u && git commit -m "chore: remove deprecated mockup files" && git push
```

### C. 本地 lyctai-website-repo / lyctai-website-jolly 收尾

Step 7 后只保留一个工作目录，详见 §2 末尾。

---

## 7. 快速诊断手册（出问题时）

| 症状 | 检查 |
|---|---|
| `lyctai.com` 打不开 | 核对 DNS 解析、HTTPS 跳转和 nginx 状态 |
| `lyctai.com` 内容不是最新 | 在服务器跑 `cd /var/www/lyctai-website && git log -1` 与待发布提交比对；不是的话 `git pull` |
| `lyctrides.com` 打不开 | `ssh lyctrides && systemctl status lyctrides-web` |
| 后台 API 不响应 | `ssh lyctrides && systemctl status lyctrides-api && journalctl -u lyctrides-api -n 50` |
| 表单提交失败 | 检查浏览器 console，看是 CORS（生产应同源）还是 API 500 |
| 静态资源仍旧 | 核对页面实际引用、资源版本及浏览器缓存头 |

---

## 9. 内容数据源

`lyctai.com` 的新闻和招聘页有两层加载策略：

1. **优先** `/api/public/news` / `/api/public/careers` —— 后台数据库实时（在 `lyctrides-platform/apps/api`）
2. **失败 fallback** `/data/news.json` / `/data/careers.json` —— 静态 JSON（位于官网仓库 `data/`）

意味着：
- 后台管理新闻 / 招聘 → 写 DB → API 返回 → 网站自动显示
- 本地开发 / 后台挂掉时 → 自动用静态 JSON 兜底 → 不空白

**不会失去后台管理能力。**

---

## 10. 联系信息（公司层面）

- 域名：lyctai.com（公司官网） / lyctrides.com（后台）
- 联系邮箱：bd@lyctai.com
- 公司电话：+86 158 2291 8415

---

## 附：以前哪些地方写错了/过时了

| 来源 | 错误 | 真相（本文档已修正） |
|---|---|---|
| 旧 CLAUDE.md | 指向 `deploy.sh` | 那个脚本已废，不要跑 |
