<div align="center">

<img src="./src/assets/images/snab_expert_banner_clean_1797371340637.jpg" alt="Snab-Expert — Practical Construction Request Manager" width="900" />

<br />
<br />

<p>
  <a href="./README.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%B7%F0%9F%87%BA_%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-%D0%9E%D1%82%D0%BA%D1%80%D1%8B%D1%82%D1%8C-1e293b?style=for-the-badge" alt="Открыть русскую версию" />
  </a>
  &nbsp;
  <a href="./README.en.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%AC%F0%9F%87%A7_Eng_version-Active-0ea5e9?style=for-the-badge" alt="Eng version (Active)" />
  </a>
  &nbsp;
  <a href="./GUIDE_FAQ.ru.md">
    <img src="https://img.shields.io/badge/%F0%9F%93%96_Guide_%26_FAQ_(RU)-Open-10b981?style=for-the-badge" alt="Detailed User Guide and FAQ (Russian)" />
  </a>
</p>

<h3>A simple, practical tool for creating, tracking, and managing construction supply requests</h3>

<p>
  The goal of this project is <b>not</b> to compete with giant commercial suites like Cynteka.<br />
  It is simply a <b>comfortable, everyday self-hosted app</b> that solves real site-to-office work:<br />
  create request → approve → assign to procurement → discuss in chat → receive delivery docs (including partial shipments) → export to Excel.
</p>

<p>
  <b>Runs on your own PC or server</b> — built-in local <b>SQLite</b> database, zero subscriptions, zero cloud lock-in.
</p>

</div>

---

## 📖 Detailed User Guide & FAQ

A comprehensive step-by-step user guide and FAQ (in Russian) covering every button, role, budget setting, Excel workflow, chat, partial delivery, and troubleshooting is included right in the repository:

👉 **[Open `GUIDE_FAQ.ru.md`](./GUIDE_FAQ.ru.md)**

---

## ✨ What You Can Do With It

- **Request Lifecycle Tracking**: `Draft` → `Pending Approval` → `Approved` → `In Procurement` → `Ordered` → `Partially Delivered` → `Delivered` (or `Rejected` with reason).
- **One-Step Approval & Clear Ownership**: One authorized approver signs off, and one click assigns a visible procurement specialist.
- **Smart Excel Import & Printable Template**: Download the pre-styled Excel template, fill in materials, and upload it back with automatic header detection.
- **Per-Request Real-Time Chat**: Site foremen and procurement exchange messages, photos, and PDFs inside each request card.
- **Honest Partial Deliveries**: Receive materials in multiple batches on the same request until 100%, with remaining quantities tracked automatically and a **Force Close** button when needed.
- **Delivery Docs (UPD), Numbers, Dates & ZIP Export**: Enter document number and date during delivery confirmation, search the archive by document number, and download multiple files as a **single ZIP archive**.
- **Confidential Budget Limits**: Project and budget-code limits (with non-blocking overrun warnings) and request totals are visible **only** to administrators and employees with the **"Can view budgets & limits"** permission enabled. Site staff do not see company money.
- **Excel Exports**: Both **Supply Analytics** and the **Requests** export include **Has Delivery Doc (`Yes`/`No`)** and **Doc Date & Number** columns (plus **Amount** and a **TOTAL** row for users with budget access).
- **7 Workspace Themes** (Light & Dark) and instant **`EN / RU`** toggle.

<div align="center">
  <img src="./src/assets/images/dashboard_themes_fan_v2.png" alt="Real dashboard screenshots across 7 UI themes" width="900" />
</div>

---

## 🛠️ Where to Host It (Plain-English Options)

The app works like a small private website. You have two straightforward ways to run it:

### Option A. Your Own Computer or Home/Office Server
Use a regular Windows PC, an old desktop, a mini-PC, or a local server. Helpful free tools for managing your own server include:
- **Docker** / **Docker Desktop** — packages the app into one ready-to-run container;
- **Portainer** or **CasaOS** — friendly web dashboards to manage containers with a mouse;
- **Nginx Proxy Manager** or **Tailscale** — easy HTTPS reverse proxy or private remote access from phones without complex router setup.

### Option B. Rent a Small VPS
If you want 24/7 access from construction sites without leaving an office PC turned on, rent a budget Ubuntu Linux VPS from any cloud host (e.g., **Timeweb Cloud**, **Beget**, **Selectel**, **FirstVDS**, **Hetzner**, **DigitalOcean**). Even **1–2 vCPU, 1–2 GB RAM, 15–20 GB disk** is plenty for a typical construction team.

---

## 🧭 Beginner-Friendly Step-by-Step Installation

### Method 1: Windows PC (Easiest — No Coding Required)

1. **Install Node.js 22 LTS**
   - Go to **[https://nodejs.org/](https://nodejs.org/)**.
   - Download the **LTS (22.x or newer)** installer, run it, and click **Next → Next → Install → Finish**.
   - Restart your PC so Windows recognizes Node.js.
2. **Download the app from GitHub**
   - Open **[https://github.com/askoreebipiatnica-cyber/StroySnab](https://github.com/askoreebipiatnica-cyber/StroySnab)**.
   - Click the green **`<> Code`** button → **`Download ZIP`**.
3. **Extract the ZIP**
   - Do **not** run files inside the archive! Right-click → **Extract All** to a simple path without spaces, such as `C:\SnabExpert`.
4. **Start the app**
   - Double-click **`start-app.bat`**.
   - Keep the black console window open while working. On the first launch it downloads dependencies, builds the app, creates the local `data/` folder, and opens **`http://localhost:3000`** in your browser.
5. *(Optional)* **Allow coworkers on the same office Wi-Fi**
   - Run PowerShell as Administrator and execute:
     ```powershell
     New-NetFirewallRule -DisplayName "Snab-Expert Server" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
     ```
   - Run `ipconfig` in Command Prompt to find your `IPv4` address (e.g. `192.168.1.45`). Coworkers open `http://192.168.1.45:3000`.

### Method 2: Docker Compose (Recommended for Own Server or VPS)

```bash
# 1. Download the project
git clone https://github.com/askoreebipiatnica-cyber/StroySnab.git snab-expert
cd snab-expert

# 2. Create settings file & persistent session key (so users stay logged in after restarts)
cp .env.example .env
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env

# 3. Build and run in background
docker compose up -d --build

# 4. Verify it's alive
curl http://localhost:3000/api/health
# -> {"status":"ok","database":"local-sqlite"}
```
Open **`http://<your-server-ip>:3000`**. Update later without losing data: `git pull && docker compose up -d --build`.

### Method 3: Ubuntu Linux VPS (Without Docker)

```bash
sudo apt update && sudo apt install -y curl git nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

git clone https://github.com/askoreebipiatnica-cyber/StroySnab.git /opt/snab-expert
cd /opt/snab-expert
cp .env.example .env
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env
npm ci && npm run build
NODE_ENV=production npm start
```
Ready-to-paste `systemd` auto-start, `Nginx`, and free Let's Encrypt HTTPS configs are available in **[DEPLOY.en.md](./DEPLOY.en.md)**.

---

## 🔑 First Login & Backups

- **First account = Super Admin**: On a fresh database, registering the first company automatically grants `super_admin` access. Save the one-time ID and password displayed right after registration.
- **Backups**: Everything lives inside the single **`data/`** folder (`snab-expert.db` + `uploads/`). Back up that folder regularly. JSON table export/import commands are also built in:
  ```bash
  npm run db:export
  npm run db:import
  ```

---

## 📂 Documentation in This Repository

- **[GUIDE_FAQ.ru.md](./GUIDE_FAQ.ru.md)** — Full step-by-step user guide and FAQ (Russian)
- **[DEPLOY.md](./DEPLOY.md)** | **[DEPLOY.en.md](./DEPLOY.en.md)** — Production VPS, Nginx, systemd & HTTPS setup guides
- **[CHANGELOG.md](./CHANGELOG.md)** — Version history
- **[RELEASE_NOTES.md](./RELEASE_NOTES.md)** — GitHub release notes
