# Deploying SARVAM 2027 on GoDaddy VPS (All-in-One)

This guide deploys the full **SARVAM 2027** stack (React/Vite frontend + Express 5 API + Supabase PostgreSQL backend) on a **GoDaddy Ubuntu VPS** using **Node.js 22 LTS**, **PM2**, **Nginx**, and **Let's Encrypt HTTPS**.

> **Database Setup:**  
> Run `supabase/schema.sql` in your Supabase SQL Editor and pass `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` into the VPS `.env` (or pass them to `setup.sh`). Both Vercel and GoDaddy VPS share the exact same Supabase PostgreSQL database.

---

## 1. Point Your GoDaddy Domain to the VPS

In **GoDaddy DNS Management** for your domain:

| Type | Name | Value | TTL |
|------|------|-------|-----|
| `A` | `@` | `<YOUR_GODADDY_VPS_PUBLIC_IP>` | 600s |
| `A` | `www` | `<YOUR_GODADDY_VPS_PUBLIC_IP>` | 600s |

---

## 2. Run the Automated VPS Setup Script

SSH into your GoDaddy Ubuntu VPS (`ssh root@<YOUR_VPS_IP>`) and run:

```bash
curl -fsSL https://raw.githubusercontent.com/testingwebsite-easa/Sarvam/main/deploy/godaddy-vps-setup.sh -o setup.sh
sudo DOMAIN=yourdomain.com ADMIN_PASS='ChooseAStrongPassword123!' SUPABASE_URL='https://your-project.supabase.co' SUPABASE_SERVICE_ROLE_KEY='your-service-role-key' bash setup.sh
```

Wait 1–2 minutes for Node 22, PM2, dependencies, `vite build`, and Nginx to finish.

---

## 3. Enable Free HTTPS (Required for Mobile QR Camera Scanning)

Mobile browsers require `https://` to access the rear camera in `/admin` → **Pass Scanner**:

```bash
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Certbot updates `/etc/nginx/sites-available/sarvam27` and sets up automatic SSL renewal.

---

## 4. Verify Production Deployment

```bash
pm2 status
curl -I https://yourdomain.com/api/health
curl -I https://yourdomain.com/sitemap.xml
curl -I https://yourdomain.com/llms.txt
```

- Public site: `https://yourdomain.com/`
- Organizer Console & QR Pass Scanner: `https://yourdomain.com/admin`
- Android Scanner App Server URL: `https://yourdomain.com`

---

## 5. Updating Later After Pushing New Changes

```bash
cd /var/www/sarvam27
git pull
npm ci
npm run build
pm2 reload ecosystem.config.cjs --update-env
```
