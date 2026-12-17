#!/usr/bin/env bash
set -euo pipefail

# SARVAM 2027 — All-in-One GoDaddy Ubuntu VPS Setup Script (Node 22 + PM2 + Supabase + Nginx + Certbot)
# Usage:
#   sudo DOMAIN=yourdomain.com ADMIN_PASS='StrongPass123!' SUPABASE_URL='https://...' SUPABASE_SERVICE_ROLE_KEY='...' bash deploy/godaddy-vps-setup.sh

DOMAIN="${DOMAIN:-_}"
APP_DIR="${APP_DIR:-/var/www/sarvam27}"
REPO_URL="${REPO_URL:-https://github.com/testingwebsite-easa/Sarvam.git}"
ADMIN_USER="${ADMIN_USER:-admin}"
ADMIN_PASS="${ADMIN_PASS:-sarvam2027admin}"
SUPABASE_URL="${SUPABASE_URL:-}"
SUPABASE_SERVICE_ROLE_KEY="${SUPABASE_SERVICE_ROLE_KEY:-}"

echo "[1/6] Installing system packages, Nginx, and Certbot..."
apt-get update -y
apt-get install -y curl git nginx certbot python3-certbot-nginx

if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt 20 ]; then
  echo "[2/6] Installing Node.js 22 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi

echo "[3/6] Fetching repository into ${APP_DIR}..."
if [ ! -d "${APP_DIR}/.git" ]; then
  mkdir -p "$(dirname "${APP_DIR}")"
  git clone "${REPO_URL}" "${APP_DIR}"
else
  git -C "${APP_DIR}" pull --ff-only
fi

cd "${APP_DIR}"

echo "[4/6] Writing production .env (if missing)..."
if [ ! -f .env ]; then
  SECRET="$(openssl rand -hex 32)"
  SITE_URL="http://${DOMAIN}"
  ORIGINS="http://${DOMAIN}"
  if [ "${DOMAIN}" != "_" ]; then
    SITE_URL="https://${DOMAIN}"
    ORIGINS="https://${DOMAIN},https://www.${DOMAIN},http://${DOMAIN},http://www.${DOMAIN}"
  fi

  cat > .env <<EOF
NODE_ENV=production
PORT=3001
HOST=127.0.0.1
ALLOWED_ORIGIN=${ORIGINS}
PUBLIC_SITE_URL=${SITE_URL}
VITE_SITE_URL=${SITE_URL}
ENABLE_HSTS=true
TRUST_PROXY=true
ADMIN_USERNAME=${ADMIN_USER}
ADMIN_PASSWORD=${ADMIN_PASS}
SESSION_SECRET=${SECRET}
SUPABASE_URL=${SUPABASE_URL}
SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY}
EOF
  chmod 600 .env
fi

echo "[5/6] Installing dependencies & building production frontend..."
npm ci
npm run build

echo "[6/6] Starting PM2 cluster & configuring Nginx..."
pm2 start ecosystem.config.cjs --update-env || pm2 reload ecosystem.config.cjs --update-env
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

cp deploy/nginx.conf /etc/nginx/sites-available/sarvam27
if [ "${DOMAIN}" != "_" ]; then
  sed -i "s/server_name _;/server_name ${DOMAIN} www.${DOMAIN};/" /etc/nginx/sites-available/sarvam27
fi
ln -sf /etc/nginx/sites-available/sarvam27 /etc/nginx/sites-enabled/sarvam27
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo ""
echo "Deployment complete!"
echo "If your GoDaddy DNS A records already point to this VPS IP, enable HTTPS with:"
echo "  sudo certbot --nginx -d ${DOMAIN} -d www.${DOMAIN}"
