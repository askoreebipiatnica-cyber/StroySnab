<div align="center">

<h1>🚀 Snab-Expert v2.1 — Self-Hosted Installation & Deployment Guide</h1>

<p>
  <a href="./DEPLOY.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%B7%F0%9F%87%BA_%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-%D0%9E%D1%82%D0%BA%D1%80%D1%8B%D1%82%D1%8C-1e293b?style=for-the-badge" alt="Русская инструкция" />
  </a>
  &nbsp;
  <a href="./DEPLOY.en.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%AC%F0%9F%87%A7_Eng_version-Active-0ea5e9?style=for-the-badge" alt="Eng version (Active)" />
  </a>
  &nbsp;
  <a href="./README.en.md">
    <img src="https://img.shields.io/badge/%E2%86%90_Back_to-README-334155?style=for-the-badge" alt="Back to README" />
  </a>
</p>

<p><b>Zero cloud accounts • Zero external database servers • Zero quotas or monthly fees</b><br />
Everything — authentication, local SQLite database, real-time SSE updates, and file uploads — runs directly on your own server.</p>

</div>

---

## 📋 System Requirements

- **OS:** Linux (Ubuntu/Debian/CentOS), Windows 10/11 / Windows Server, or macOS
- **Runtime:** **Node.js 22 LTS** (uses built-in `node:sqlite`, no C++ build tools needed) **OR** **Docker + Docker Compose**
- **Hardware:** 1 vCPU, 512 MB+ RAM, 1 GB+ free disk space (plus space for uploaded invoices/photos)

---

## 🐳 Option 1: Docker Compose (Recommended — 2 Minutes)

The fastest and cleanest way to deploy on any Linux VPS, NAS, or corporate server.

### 1. Download the repository
```bash
git clone https://github.com/askoreebipiatnica-cyber/StroySnab.git snab-expert
cd snab-expert
```

### 2. Create your environment file
```bash
cp .env.example .env
```
Edit `.env` if you want to customize `PORT`, `APP_URL`, or add a persistent `SESSION_SECRET` (recommended so user sessions stay logged in across container restarts):
```bash
# Generate a strong 64-char random session key and append it to .env:
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env
```

### 3. Build and launch
```bash
docker compose up -d --build
```

### 4. Verify it is running
```bash
curl http://localhost:3000/api/health
# Expected output: {"status":"ok","database":"local-sqlite"}
```
Open **`http://<your-server-ip>:3000`** in your browser!

> **Data persistence:** Your SQLite database (`snab-expert.db`) and all uploaded documents are stored on your host machine inside `./data/` (mounted to `/app/data` in the container).

### Updating to a newer release without losing data
```bash
git pull
docker compose up -d --build
```

---

## 🐧 Option 2: Linux VPS (Ubuntu 22.04 / 24.04 + systemd + Nginx + Free HTTPS)

Ideal for production deployment on your own domain (e.g., `https://snab.yourcompany.com`).

### 1. Install Node.js 22 LTS, Git, and Nginx
```bash
sudo apt update && sudo apt install -y curl git nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # Should print v22.x.x
```

### 2. Clone and build Snab-Expert
```bash
sudo mkdir -p /opt/snab-expert
sudo chown $USER:$USER /opt/snab-expert
git clone https://github.com/askoreebipiatnica-cyber/StroySnab.git /opt/snab-expert
cd /opt/snab-expert

cp .env.example .env
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env
# Optional: edit .env to set APP_URL=https://snab.yourcompany.com

npm ci
npm run build
```

### 3. Configure automatic startup with `systemd`
Create `/etc/systemd/system/snab-expert.service`:
```ini
[Unit]
Description=Snab-Expert Construction Supply Platform
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/snab-expert
Environment=NODE_ENV=production
EnvironmentFile=/opt/snab-expert/.env
ExecStart=/usr/bin/node /opt/snab-expert/dist/server.cjs
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Grant write permissions to the data folder and enable the service:
```bash
sudo mkdir -p /opt/snab-expert/data/uploads
sudo chown -R www-data:www-data /opt/snab-expert
sudo systemctl daemon-reload
sudo systemctl enable --now snab-expert
sudo systemctl status snab-expert
```

### 4. Configure Nginx Reverse Proxy (with Live SSE Support)
Create `/etc/nginx/sites-available/snab-expert`:
```nginx
server {
    listen 80;
    server_name snab.yourcompany.com;

    # Allow document uploads (invoices, PDFs, photos) up to 25 MB
    client_max_body_size 25M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Required for real-time Server-Sent Events (/api/db/events)
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
    }
}
```

Enable the site and reload Nginx:
```bash
sudo ln -s /etc/nginx/sites-available/snab-expert /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 5. Enable Free HTTPS (Let's Encrypt)
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d snab.yourcompany.com
```
Certbot will automatically configure HTTPS and set up auto-renewal.

---

## 🪟 Option 3: Local Windows Server / Office PC

Perfect for running inside an office LAN with zero Linux experience.

### 1. Install Node.js 22 LTS
1. Download **Node.js 22 LTS** from [https://nodejs.org/](https://nodejs.org/).
2. Run the installer with default options (make sure *"Add to PATH"* is checked).

### 2. Download & Launch in One Click
1. Download the project ZIP from GitHub (or run `git clone ...`) and extract it to e.g. `C:\SnabExpert`.
2. Double-click **`start-app.bat`**.
3. On first launch, the script automatically:
   - Verifies Node.js 22+
   - Installs dependencies (`npm install`)
   - Builds the production server (`npm run build`)
   - Starts the local SQLite server and opens **`http://localhost:3000`** in your browser.

### 3. Share Across Your Office Local Network (LAN)
1. Find the Windows PC's local IP address by opening Command Prompt and running `ipconfig` (look for `IPv4 Address`, e.g., `192.168.1.50`).
2. Allow TCP port `3000` in Windows Firewall (run PowerShell as Administrator):
   ```powershell
   New-NetFirewallRule -DisplayName "Snab-Expert Server" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
   ```
3. Colleagues on the same office Wi-Fi / LAN can now open **`http://192.168.1.50:3000`** from any PC, tablet, or smartphone!

---

## 🔑 First-Run Setup (Creating Super Admin)

You have **two ways** to create the first Super Administrator account on a brand-new database:

1. **Via the Web UI (Easiest):** Open `http://localhost:3000`, switch to **Register / Регистрация**, enter your name, company name, and email. Because the local SQLite database is empty, **the very first registered account automatically receives the `super_admin` role** and generates your 4-digit login ID + one-time password.
2. **Via `.env` (Automated / Headless):** Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before the first server boot. The server will automatically create the Super Admin account with login ID `0001` on startup.

---

## 💾 Backups & Restore

Because the entire application state lives locally in `./data/`, backups are effortless:

### Full Folder Backup (Database + Uploaded Invoices)
Simply copy or archive the `./data/` directory (e.g., via daily `cron` job):
```bash
tar -czf snab-backup-$(date +%F).tar.gz ./data/
```

### Portable JSON Database Export / Import
```bash
# Export SQLite accounts & documents to ./backups/snab-expert-backup-<date>.json
npm run db:export

# Restore from the latest backup file (or specify an exact file path)
npm run db:import
npm run db:import -- backups/snab-expert-backup-2026-12-15.json
```

---

## 🛠️ Troubleshooting

| Issue | Solution |
| :--- | :--- |
| **`Cannot find module 'node:sqlite'`** | Upgrade to **Node.js 22 LTS** (`node -v` must be `v22.x` or newer). |
| **Port `3000` already in use** | Set `PORT=8080` in `.env` (or in `docker-compose.yml`) and restart. |
| **Users get logged out after server restart** | Add a fixed `SESSION_SECRET=<random-64-char-hex>` to `.env` so signing keys persist across restarts. |
| **Live notifications delayed behind Nginx** | Ensure `proxy_buffering off;` and `proxy_read_timeout 3600s;` are set in your Nginx location block. |
