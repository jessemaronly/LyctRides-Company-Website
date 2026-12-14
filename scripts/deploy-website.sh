#!/bin/bash
# 官网服务器端脚本，由平台仓的 website-deploy-remote.sh 在生产锁内调用。
# 入口与回滚见 AGENTS.md 第 4 节和 INFRA.md 第 5 节。
# nginx 直接提供检出目录。标题仅供排查，外层必须核对生产提交和公网文件。

set -euo pipefail

REPO=/var/www/lyctai-website
BRANCH=main
DOMAIN=https://www.lyctai.com

BLUE='\033[1;34m'; GREEN='\033[1;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
log()  { echo -e "${BLUE}▶${NC} $1"; }
ok()   { echo -e "${GREEN}✓${NC} $1"; }
warn() { echo -e "${YELLOW}!${NC} $1"; }

# ─── ① git pull ───
log "git pull $REPO ($BRANCH)"
cd "$REPO"

# 护栏：必须在 main、工作区必须干净（保 git 是单一可信源，防手改文件被 pull 冲掉/污染部署）
if [ "$(git branch --show-current)" != "$BRANCH" ]; then
  echo "✗ 拒绝部署：当前分支 $(git branch --show-current)，应为 $BRANCH" >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "✗ 拒绝部署：工作区有未提交改动（生产服务器不允许手改文件）" >&2
  git status --short >&2
  exit 1
fi

OLD=$(git rev-parse --short HEAD)
git pull --ff-only origin "$BRANCH"
NEW=$(git rev-parse --short HEAD)

if [ "$OLD" = "$NEW" ]; then
  ok "no change · HEAD $NEW"
  exit 0
fi

ok "pulled $OLD → $NEW"

# ─── ② 验证 nginx 本地直 serve ───
LOCAL_TITLE=$(curl -s -H "Host: lyctai.com" http://localhost/ | grep -oE '<title>[^<]+</title>' | head -1)
log "nginx 本地: $LOCAL_TITLE"

# ─── ③ 验证线上（带 cache buster） ───
sleep 2
ONLINE_TITLE=$(curl -s -A "Mozilla/5.0" "$DOMAIN/?v=$NEW" | grep -oE '<title>[^<]+</title>' | head -1)
log "线上 $DOMAIN: $ONLINE_TITLE"

# ─── ④ 一致性判断 ───
if [ "$LOCAL_TITLE" = "$ONLINE_TITLE" ]; then
  ok "deploy done · $NEW"
else
  warn "标题不同，请核对生产提交 $NEW、HTTP 跳转和 HTTPS 公网文件内容"
fi
