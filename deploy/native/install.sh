#!/usr/bin/env bash
# 直接部署安装脚本——不使用容器，在 Linux 上以 systemd 服务运行面板。
# 适用：Ubuntu 22.04 / Debian 12（其他发行版需自行调整包名）。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
SERVICE_NAME="unturned-manager"
RUN_USER="${RUN_USER:-unturned}"
INSTALL_BASE="${INSTALL_BASE:-/opt/unturned-manager}"
DATA_DIR="${DATA_DIR:-/var/lib/unturned-manager}"
GAME_DIR="${GAME_DIR:-/opt/unturned}"
STEAMCMD_DIR="${STEAMCMD_DIR:-/opt/steamcmd}"
PANEL_PORT="${PANEL_PORT:-3001}"

log() { printf '[安装] %s\n' "$*"; }
fail() { printf '[失败] %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "请用 root 运行：sudo bash $0"

command -v node >/dev/null 2>&1 || fail "未找到 Node.js，请先安装 Node 20"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || fail "Node.js 需要 20 或更高版本，当前为 $(node -v)"

log "项目目录：$PROJECT_DIR"

# ── 1. 系统依赖 ─────────────────────────────────────────
log "安装系统依赖（32 位运行库、编译工具、SteamCMD 依赖）"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
dpkg --add-architecture i386 2>/dev/null || true
apt-get install -y -qq --no-install-recommends \
  ca-certificates curl wget git build-essential python3 \
  lib32gcc-s1 libc6-i386 lib32stdc++6 \
  libncurses6:i386 libbz2-1.0:i386 libstdc++6:i386 libssl3:i386 \
  libsdl2-2.0-0 libsdl2-2.0-0:i386 \
  libpulse0 libpulse0:i386 libfontconfig1 libfontconfig1:i386 \
  libudev1 libudev1:i386 libvulkan1 libvulkan1:i386 \
  libgdiplus libasound2 libnss3 libcap2 \
  libatk1.0-0 libcairo2 libcups2 libgtk-3-0 \
  libgdk-pixbuf-2.0-0 libpango-1.0-0 libx11-6 libxt6 \
  libxrandr2 libxcursor2 libxi6 libxtst6 2>/dev/null \
  || apt-get install -y -qq --no-install-recommends \
    ca-certificates curl wget git build-essential python3 \
    lib32gcc-s1 libc6-i386 lib32stdc++6 libstdc++6:i386

# ── 2. 运行用户与目录 ───────────────────────────────────
if ! id "$RUN_USER" >/dev/null 2>&1; then
  log "创建运行用户 $RUN_USER"
  useradd --system --create-home --shell /usr/sbin/nologin "$RUN_USER"
fi

mkdir -p "$INSTALL_BASE" "$DATA_DIR" "$GAME_DIR" "$STEAMCMD_DIR"

# ── 3. 安装 SteamCMD ────────────────────────────────────
if [ ! -f "$STEAMCMD_DIR/steamcmd.sh" ]; then
  log "下载并安装 SteamCMD 到 $STEAMCMD_DIR"
  TMP_ARCHIVE="$(mktemp)"
  curl -fsSL --retry 5 --retry-all-errors \
    -o "$TMP_ARCHIVE" \
    https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz \
    || curl -fsSL --retry 5 --retry-all-errors \
      -o "$TMP_ARCHIVE" \
      https://media.steampowered.com/installer/steamcmd_linux.tar.gz \
      || fail "SteamCMD 下载失败，请检查网络或代理"
  tar -xzf "$TMP_ARCHIVE" -C "$STEAMCMD_DIR"
  rm -f "$TMP_ARCHIVE"
  chmod +x "$STEAMCMD_DIR/steamcmd.sh" 2>/dev/null || true
  sudo -u "$RUN_USER" "$STEAMCMD_DIR/steamcmd.sh" +quit 2>/dev/null || true
else
  log "SteamCMD 已存在，跳过"
fi

# ── 4. 复制项目文件 ─────────────────────────────────────
log "复制项目文件到 $INSTALL_BASE"
# 排除开发/测试/容器文件
rsync -a --delete \
  --exclude '.git' --exclude 'node_modules' --exclude '.test-install' \
  --exclude 'deploy' --exclude '*.log' --exclude 'data' \
  "$PROJECT_DIR/" "$INSTALL_BASE/" 2>/dev/null \
  || { log "未找到 rsync，改用 cp"; rm -rf "$INSTALL_BASE"; mkdir -p "$INSTALL_BASE"; cp -a "$PROJECT_DIR/." "$INSTALL_BASE/"; }

cd "$INSTALL_BASE"

# ── 5. 安装依赖与构建前端 ───────────────────────────────
log "安装 Node 依赖"
npm config set registry https://registry.npmmirror.com
npm install --prefer-offline --no-audit --no-fund

log "构建前端页面"
npm run build -w manager-web
mkdir -p public
cp -a manager-web/dist/. public/

# ── 6. 生成配置文件 ─────────────────────────────────────
if [ ! -f "$INSTALL_BASE/.env" ]; then
  log "生成随机密钥与配置文件"
  JWT_SECRET="$(openssl rand -hex 32)"
  ENCRYPTION_KEY="$(openssl rand -base64 32)"
  ADMIN_PASSWORD="${ADMIN_PASSWORD:-$(openssl rand -base64 12 | tr -d '/+=' )}"
  cat > "$INSTALL_BASE/.env" <<EOF
# 面板运行配置——由直接部署脚本生成，请妥善保管
NODE_ENV=production
SERVER_PORT=$PANEL_PORT
HOST=0.0.0.0
LOG_LEVEL=info
CORS_ORIGIN=*
JWT_SECRET=$JWT_SECRET
ENCRYPTION_KEY=$ENCRYPTION_KEY
ADMIN_PASSWORD=$ADMIN_PASSWORD
DB_PATH=$DATA_DIR/unturned-manager.db
DATA_DIR=$DATA_DIR
INSTALL_DIR=$GAME_DIR
STEAMCMD_DIR=$STEAMCMD_DIR
EOF
  chmod 600 "$INSTALL_BASE/.env"
  log "初始管理员密码：$ADMIN_PASSWORD（请立即登录并修改）"
else
  log "配置文件已存在，保留原有密钥"
fi

chown -R "$RUN_USER:$RUN_USER" "$INSTALL_BASE" "$DATA_DIR" "$GAME_DIR" "$STEAMCMD_DIR"

# ── 7. 注册 systemd 服务 ────────────────────────────────
log "注册 systemd 服务"
sed \
  -e "s|__INSTALL_BASE__|$INSTALL_BASE|g" \
  -e "s|__RUN_USER__|$RUN_USER|g" \
  "$SCRIPT_DIR/unturned-manager.service" > "/etc/systemd/system/$SERVICE_NAME.service"
chmod 644 "/etc/systemd/system/$SERVICE_NAME.service"
systemctl daemon-reload
systemctl enable "$SERVICE_NAME"

log "启动服务"
systemctl restart "$SERVICE_NAME"

log "完成。面板地址：http://服务器IP:$PANEL_PORT"
log "查看运行状态：systemctl status $SERVICE_NAME"
log "查看实时日志：journalctl -u $SERVICE_NAME -f"
