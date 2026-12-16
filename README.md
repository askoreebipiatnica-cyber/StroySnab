<div align="center">

<img src="./src/assets/images/snab_expert_banner_clean_1797371340637.jpg" alt="Snab-Expert v2.0 — Construction Supply & Procurement Platform" width="900" />

<br />
<br />

<!-- Language & Deployment Guide Buttons -->
<p>
  <a href="./README.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%AC%F0%9F%87%A7_English-Active-0ea5e9?style=for-the-badge" alt="English Version (Active)" />
  </a>
  &nbsp;
  <a href="./README.ru.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%B7%F0%9F%87%BA_%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-%D0%9E%D1%82%D0%BA%D1%80%D1%8B%D1%82%D1%8C-1e293b?style=for-the-badge" alt="Открыть русскую версию" />
  </a>
  &nbsp;
  <a href="./DEPLOY.md">
    <img src="https://img.shields.io/badge/%F0%9F%9A%80_Self--Host_Guide-Full_Configs-10b981?style=for-the-badge" alt="Full Server Deployment Guide" />
  </a>
</p>

<!-- Release & Stack Badges -->
<p>
  <img src="https://img.shields.io/badge/Release-v2.0.0-f59e0b?style=flat-square" alt="Release v2.0.0" />
  <img src="https://img.shields.io/badge/Database-100%25_Local_SQLite-10b981?style=flat-square" alt="100% Local SQLite" />
  <img src="https://img.shields.io/badge/Cloud_Fees-Zero-0ea5e9?style=flat-square" alt="Zero Cloud Fees" />
  <img src="https://img.shields.io/badge/UI_Themes-7_Workspaces-38bdf8?style=flat-square" alt="7 UI Themes" />
  <img src="https://img.shields.io/badge/Stack-React_19_+_Node_22_+_SQLite-334155?style=flat-square" alt="Tech Stack" />
</p>

<h3>100% Self-Hosted Construction Procurement, Site Supply & Budget Control Platform</h3>

<p>
  Download from GitHub and run directly on your own VPS, Docker server, or Windows PC — with a built-in local <b>SQLite</b> database, local file storage, live SSE updates, offline-first PWA support, and <b>zero Firebase, cloud accounts, or quotas</b>.
</p>

<br />

<!-- Real 7-Theme Dashboard Fan Showcase (Live App Screenshots) -->
<img src="./src/assets/images/dashboard_themes_fan_v2.png" alt="Snab-Expert Real Dashboard Screenshots — 7 Structural UI Themes Fanned Showcase" width="960" />

<p>
  <sub><b>Real screenshots of all 7 Structural Workspace Themes (every theme supports Light &amp; Dark mode):</b> Standard • Site • Monolith • CAD • Fluent • Pro • Air</sub>
</p>

</div>

---

## ✨ What's New in v2.0.0

- **100% Autonomous Self-Hosting (Zero Firebase / Zero Cloud Quotas)**: Completely migrated off cloud Firebase to a built-in **Node.js 22 SQLite** engine (`WAL` mode), server-side `scrypt` authentication, local attachment storage (`./data/uploads`), and real-time **Server-Sent Events (SSE)**. Deploy anywhere with zero external DB servers and zero monthly API fees.
- **Full Bilingual Interface (`EN` / `RU`)**: Instant, lossless language switching directly in the header/taskbar across all 7 workspaces and in **Settings** (defaults to English, 1-click switch to Russian).
- **7 Structural Workspace Themes**: Not simple palette swaps — each theme transforms layout geometry, navigation menus, typography, wallpapers, textures, cards, and buttons across both Light and Dark modes.
- **Turnkey Server Packaging**: Ready-to-run `docker-compose.yml`, Node 22 `Dockerfile`, 1-click Windows `start-app.bat`, and complete deployment configs in [DEPLOY.md](./DEPLOY.md).

---

## 🎨 7 Structural UI Themes

| Theme | Workspace Style | Layout & Visual Highlights |
| :--- | :--- | :--- |
| **Standard** | Corporate Classic | Left sidebar with 6 customizable accent palettes (*Slate, Blue, Green, Rose, Amber, Violet*). |
| **CAD** | Engineering / Drafting | AutoCAD & Revit-inspired dark-graphite command bar, left tool rail, view tabs, and precision coordinate grid. |
| **Monolith** | Architectural Brutalist | Cool gray architectural concrete backdrop, compact vertical steel navigation rail, and sharp geometric blocks. |
| **Site** | Field Operations Console | Rugged industrial construction theme with hazard accent header, high-contrast tabs, and durable field controls. |
| **Air** | Light Glass Desktop | Translucent daylight glass workspace with top menu bar, live clock, and bottom floating dock. |
| **Pro** | Dark Studio Desktop | Deep atmospheric dark-glass workspace with top menu bar, floating dock, and high-legibility contrast. |
| **Fluent** | Modern Floating Glass | Frosted glass panels over 3D sapphire-and-turquoise glass waves with a sleek bottom taskbar. |

---

## 🛠️ Core Functional Modules

### 📊 Interactive Dashboard
- Real-time KPI cards tracking total requests, pending approvals, approved/in-progress orders, and rejected items.
- Interactive construction site map displaying active project coordinates, live on-site weather forecasts, and currency exchange rates.
- Spending breakdown charts and delivery trends powered by `recharts`.

### 📝 Procurement Requests & Multi-Stage Approval
- Structured workflow: `pending` → `pm_approved` → `admin_approved` → `working` → `delivered` (or `rejected` with mandatory reason).
- Spreadsheet-style material item tables with quantities, units, pricing, automatic totals, and local file uploads (invoices, waybills, defect reports).
- Immutable **Audit Trail** recording timestamps, authors, actions, and before/after field diffs.

### 🏗️ Projects & Budgets
- Site catalog with addresses, geocoordinates, project managers, and delivery timelines.
- Real-time budget utilization tracking with automatic warnings when expenses approach or exceed project limits.

### 🤝 Suppliers, Companies & Employees
- Multi-company directory with tax IDs, banking details, downloadable company cards, and supplier categorization.
- Role-based access control (**Super Admin**, **Administrator**, **Employee / Foreman**) strictly scoped to assigned companies and sites.
- Fast 4-digit numeric ID login + invite links for field foremen and subcontractors.

### 🔔 Notifications & Reporting
- Real-time in-app notification bell powered by SSE with unread counters and 1-click "Mark all as read".
- Browser Push notifications via Service Worker (PWA), email notification hooks, and simulated SMS gateway.
- One-click **Excel (`.xlsx`)** and **PDF** export for accounting and management reporting.

---

## 🔒 Security & Self-Hosted Architecture

- **Strict Server-Side Multi-Tenant RBAC**: Every SQLite query and file download enforces `companyId` isolation and role checks on the Express backend.
- **Strong Local Auth**: Passwords are salted and hashed via `crypto.scrypt` with timing-safe verification; generated employee passwords are displayed strictly once and never stored in plaintext.
- **Parameterized SQL & Confined Storage**: All SQLite statements use parameterized bindings; uploaded files are validated by extension/size and confined strictly within `./data/uploads`.
- **Safe Exports & Offline-First PWA**: Excel exports strip spreadsheet formula prefixes (`=`, `+`, `-`, `@`); offline request drafts queue locally and sync automatically when reconnected.

---

## ⚖️ Honest Pros & Cons

### ✅ Pros
1. **100% Autonomous & Zero Cloud Costs**: Runs entirely on your own server with local SQLite — no Firebase, no third-party database accounts, no read/write quotas, and full corporate data sovereignty.
2. **2-Minute Deployment Anywhere**: Single `docker compose up -d`, Ubuntu VPS + Nginx, or 1-click `start-app.bat` on Windows — zero separate database server to install or maintain.
3. **Real-Time Sync & Offline-First Reliability**: Server-Sent Events (SSE) keep open dashboards live while PWA caching + local draft queuing let foremen work reliably on remote sites.
4. **7 Distinct Workspaces + Instant `EN / RU`**: Adapts visually to engineers (*CAD*), field managers (*Site / Monolith*), or desktop-style workflows (*Air / Pro / Fluent*), with zero-reload bilingual switching.
5. **Effortless Backups**: Your entire company database and uploaded attachments live inside a single `./data/` directory, plus built-in `npm run db:export` / `db:import` commands.

### ⚠️ Cons & Current Limitations
1. **Single-Node SQLite Scaling**: Built-in SQLite (WAL mode) easily handles typical construction companies (tens to hundreds of active users on one server), but horizontal multi-server clustering would require migrating to PostgreSQL.
2. **Self-Managed Operations**: Because there is no cloud vendor, your team is responsible for server uptime, periodic `./data/` backups, and HTTPS renewal (automated in [DEPLOY.md](./DEPLOY.md) via Certbot).
3. **SMS & SMTP Need External Providers for Live Delivery**: The backend includes rate-limited email/SMS hooks and simulated logs; sending real carrier SMS or external emails requires wiring your own SMTP credentials or commercial SMS gateway.
4. **Regional Defaults for Maps & Currency**: Interactive maps use Yandex Maps API and FX widgets default to CBR/RUB — international teams outside CIS may prefer swapping in Google Maps/Mapbox and local currency feeds.
5. **Heavier First-Load Bundle**: Bundling `xlsx`, `jspdf`, `html2canvas`, `recharts`, and high-resolution workspace wallpapers increases initial load size (cached automatically on repeat visits via PWA).
6. **Hybrid Translation Layer**: All navigation chrome, themes, Settings, and curated UI terminology switch seamlessly between English and Russian, while user-entered database records remain in the language typed by users.

---

## 🚀 Detailed Installation Guide (Your Own Server)

> **Prerequisites:** **Node.js 22 LTS** (for built-in `node:sqlite`, zero C++ compilers required) **OR** **Docker + Docker Compose**. No external database server or cloud accounts needed!

### 🐳 Method 1: Docker Compose (Recommended — 2 Minutes)

```bash
# 1. Clone from GitHub
git clone https://github.com/<your-username>/<your-repo>.git snab-expert
cd snab-expert

# 2. Prepare .env and generate a persistent session key (so logins survive restarts)
cp .env.example .env
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env

# 3. Build and start in background
docker compose up -d --build

# 4. Verify health
curl http://localhost:3000/api/health
# -> {"status":"ok","database":"local-sqlite"}
```
Open **`http://<your-server-ip>:3000`**. All data persists inside `./data/` on your host machine.  
To update later without losing data: `git pull && docker compose up -d --build`.

### 🐧 Method 2: Linux VPS (Ubuntu 22.04 / 24.04 + systemd + Nginx + Free HTTPS)

```bash
# 1. Install Node.js 22 LTS, Git, and Nginx
sudo apt update && sudo apt install -y curl git nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 2. Clone, configure, and build
git clone https://github.com/<your-username>/<your-repo>.git /opt/snab-expert
cd /opt/snab-expert
cp .env.example .env
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env
npm ci && npm run build

# 3. Start production server (port 3000)
NODE_ENV=production npm start
```
👉 For ready-to-paste **`systemd` auto-start service**, **Nginx reverse proxy config with SSE support (`proxy_buffering off`)**, and **free Let's Encrypt HTTPS (Certbot)** commands, open **[DEPLOY.md](./DEPLOY.md)**.

### 🪟 Method 3: Local Windows Server / Office PC (1-Click Launch)

1. Install **Node.js 22 LTS** from [https://nodejs.org/](https://nodejs.org/).
2. Download and extract the repository (e.g. to `C:\SnabExpert`).
3. Double-click **`start-app.bat`** — it automatically installs dependencies, builds the production server, starts local SQLite, and opens `http://localhost:3000`.
4. To share on office Wi-Fi/LAN, open TCP port `3000` in Windows Firewall (PowerShell as Admin):
   ```powershell
   New-NetFirewallRule -DisplayName "Snab-Expert Server" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
   ```

### 🔑 First-Run Super Admin & Backups
- **First Account = Super Admin:** On a brand-new server, open the app, click **Register**, and create your company — the very first account automatically receives the `super_admin` role (or pre-configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before first boot).
- **Backups:** Copy the `./data/` folder (database + uploaded invoices) or run:
  ```bash
  npm run db:export   # Export local SQLite database to ./backups/*.json
  npm run db:import   # Restore local SQLite database from JSON backup
  ```

---

## 📄 Release Notes & Extended Docs

- Full Deployment & Nginx/HTTPS Configs: [DEPLOY.md](./DEPLOY.md) | [DEPLOY.ru.md](./DEPLOY.ru.md)
- Release History (`v2.0.0`): [CHANGELOG.md](./CHANGELOG.md)
