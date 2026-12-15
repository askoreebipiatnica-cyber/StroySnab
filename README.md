<div align="center">

<img src="./src/assets/images/snab_expert_banner_clean_1797371340637.jpg" alt="Snab-Expert v2.0 — Construction Supply & Procurement Platform" width="900" />

<br />
<br />

<!-- Language Switcher Buttons -->
<p>
  <a href="./README.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%AC%F0%9F%87%A7_English-Active-0ea5e9?style=for-the-badge" alt="English Version (Active)" />
  </a>
  &nbsp;
  <a href="./README.ru.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%B7%F0%9F%87%BA_%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-%D0%9E%D1%82%D0%BA%D1%80%D1%8B%D1%82%D1%8C-1e293b?style=for-the-badge" alt="Открыть русскую версию" />
  </a>
</p>

<!-- Release & Stack Badges -->
<p>
  <img src="https://img.shields.io/badge/Release-v2.0.0-f59e0b?style=flat-square" alt="Release v2.0.0" />
  <img src="https://img.shields.io/badge/UI_Themes-7_Workspaces-38bdf8?style=flat-square" alt="7 UI Themes" />
  <img src="https://img.shields.io/badge/PWA-Offline--First-10b981?style=flat-square" alt="Offline-First PWA" />
  <img src="https://img.shields.io/badge/Security-Multi--Tenant_RBAC-6366f1?style=flat-square" alt="Multi-Tenant RBAC" />
  <img src="https://img.shields.io/badge/Stack-React_19_+_TypeScript_+_Firebase-334155?style=flat-square" alt="Tech Stack" />
</p>

<h3>Enterprise Construction Procurement, Site Supply & Budget Control Platform</h3>

<p>
  Automate material requisitions, multi-stage approvals, project budgets, contractor directories, and field deliveries — even offline on remote construction sites.
</p>

<br />

<!-- 7-Theme Dashboard Fan Showcase -->
<img src="./src/assets/images/dashboard_themes_fan_1797371324600.jpg" alt="Snab-Expert Dashboard — 7 Structural UI Themes Fanned Showcase" width="960" />

<p>
  <sub><b>7 Structural Workspace Themes (every theme supports Light &amp; Dark mode):</b> Standard • Site • Monolith • CAD • Fluent • Pro • Air</sub>
</p>

</div>

---

## ✨ What's New in v2.0.0

- **Full Bilingual Interface (`EN` / `RU`)**: Instant, lossless language switching available directly in the header/taskbar across all 7 workspaces and in **Settings** (defaults to English, 1-click switch to Russian).
- **7 Structural Workspace Themes**: Not simple palette swaps — each theme transforms layout geometry, navigation menus, typography, wallpapers, textures, cards, and buttons across both Light and Dark modes.
- **Security Audit & Hardening**: Strict multi-tenant `firestore.rules`, zero plaintext passwords in Firestore, zero-IAM backend token validation, formula-injection sanitized Excel exports, and full local PII purge on sign-out.
- **Navigation & UX Polish**: Unified **Employees** directory across every shell, crisp high-contrast dropdown stacking over glass headers, and responsive rail layouts.

---

## 🎨 7 Structural UI Themes

| Theme | Workspace Style | Layout & Visual Highlights |
| :--- | :--- | :--- |
| **Standard** | Corporate Classic | Left sidebar with 6 customizable accent palettes (*Slate, Blue, Green, Rose, Amber, Violet*). |
| **CAD** | Engineering / Drafting | AutoCAD & Revit-inspired dark-graphite command bar, left tool rail, view tabs, and precision coordinate grid. |
| **Monolith** | Architectural Brutalist | Cool gray architectural concrete backdrop, compact vertical steel navigation rail, and sharp geometric blocks. |
| **Site** | Field Operations Console | Rugged industrial construction theme with high-contrast status strips and tactile site controls. |
| **Air** | Light Glass Desktop | Translucent daylight glass workspace with top menu bar, live clock, and bottom floating dock. |
| **Pro** | Dark Studio Desktop | Deep atmospheric dark-glass workspace with top menu bar, floating dock, and high-legibility contrast. |
| **Fluent** | Modern Floating Glass | Frosted glass panels over 3D sapphire-and-turquoise glass waves with a sleek bottom taskbar. |

---

## 🛠️ Core Functional Modules

### 📊 Interactive Dashboard
- Real-time KPI cards tracking budgets, spending, pending approvals, procurement in progress, and deliveries.
- Interactive construction site map displaying active project coordinates, live on-site weather forecasts, and currency exchange rates.
- Spending breakdown charts and delivery trends powered by `recharts`.

### 📝 Procurement Requests & Multi-Stage Approval
- Structured workflow: `pending` → `pm_approved` → `admin_approved` → `working` → `delivered` (or `rejected` with mandatory reason).
- Spreadsheet-style material item tables with quantities, units, pricing, automatic totals, and document attachments (invoices, waybills, defect reports).
- Immutable **Audit Trail** recording timestamps, authors, actions, and before/after field diffs.

### 🏗️ Projects & Budgets
- Site catalog with addresses, geocoordinates, project managers, and delivery timelines.
- Real-time budget utilization tracking with automatic warnings when expenses approach or exceed project limits.

### 🤝 Suppliers, Companies & Employees
- Multi-company directory with tax IDs, banking details, downloadable company cards, and supplier categorization.
- Role-based access control (**Super Admin**, **Administrator**, **Employee / Foreman**) strictly scoped to assigned companies and sites.
- Optional quick-login links for field foremen and subcontractors.

### 🔔 Notifications & Reporting
- In-app real-time notification bell with unread counters and 1-click "Mark all as read".
- Browser Push notifications via Service Worker (PWA), automated Email alerts, and SMS gateway emulation.
- One-click **Excel (`.xlsx`)** and **PDF** export for accounting and management reporting.

---

## 🔒 Security & Multi-Tenant Architecture

- **Company-Level Isolation**: Every Firestore collection and Express API route enforces strict `companyId` and role checks via deployed `firestore.rules` and server-side token validation.
- **Zero-Password Storage**: Auto-generated employee credentials are displayed strictly once at creation time and are never written to Firestore.
- **Offline-First PWA**: Field teams can draft procurement requests without internet access; local queues automatically reconcile with Firestore once connectivity returns.
- **Safe Exports**: All Excel/CSV exports sanitize spreadsheet formula prefixes (`=`, `+`, `-`, `@`) to prevent CSV/Excel injection attacks.

---

## ⚖️ Honest Pros & Cons

### ✅ Pros
1. **Real-Time Sync & Offline-First Reliability**: Firebase Firestore + PWA caching + local draft queuing let foremen work reliably on remote sites with unstable cellular reception.
2. **True Multi-Tenant Isolation**: Strict `companyId` enforcement across database rules and backend endpoints protects commercial data between organizations.
3. **7 Distinct Workspaces + Instant `EN / RU`**: Adapts visually to engineers (*CAD*), field managers (*Site / Monolith*), or desktop-style workflows (*Air / Pro / Fluent*), with zero-reload bilingual switching.
4. **Spreadsheet-Ready Operations**: Built around fast tabular material entry and clean sanitized `.xlsx` / `.pdf` exports for accounting teams.
5. **Lightweight Operations**: Single Node.js/Express server + Vite React SPA + serverless Firebase backend removes database cluster maintenance overhead.

### ⚠️ Cons & Current Limitations
1. **NoSQL Aggregation Limits (Firestore vs. SQL)**: Complex multi-year financial joins and heavy ad-hoc BI reporting are less flexible in Firestore than in PostgreSQL and rely on client-side aggregation.
2. **Firestore Read Quotas at Scale**: Real-time listeners across large enterprises with thousands of monthly requisitions require a Firebase Blaze plan and careful query pagination.
3. **SMS Gateway Is Emulated by Default**: Email alerts work via configured SMTP, whereas SMS delivery uses a built-in simulated gateway until connected to a commercial SMS provider (e.g., Twilio).
4. **Regional Defaults for Maps & Currency**: Interactive maps use Yandex Maps API and currency widgets default to CBR/RUB — international deployments outside CIS may prefer swapping in Google Maps/Mapbox and local FX feeds.
5. **Heavier Initial Bundle**: Shipping `xlsx`, `jspdf`, `html2canvas`, `recharts`, and high-resolution theme wallpapers increases first-visit payload size (mitigated on repeat visits via PWA caching).
6. **Hybrid Translation Layer**: All app navigation, themes, Settings, and curated UI terminology switch seamlessly between English and Russian, while user-entered database records remain in the language typed by users.

---

## 🧱 Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, `@tanstack/react-table`, `recharts`, `lucide-react`, `motion`, `vite-plugin-pwa`
- **Backend**: Node.js, Express, `tsx`, `firebase-admin`
- **Database & Auth**: Firebase Firestore (strict multi-tenant `firestore.rules`), Firebase Authentication
- **Exports**: `@e965/xlsx`, `jspdf`, `html2canvas`

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Fill in your Firebase, SMTP, and application variables in .env

# 3. Run development server (port 3000)
npm run dev

# 4. Build and start production bundle
npm run build
npm start
```

### Database Backup Utilities
```bash
npm run db:export   # Export Firestore collections
npm run db:import   # Restore Firestore collections
```

---

## 📄 Release Notes

See [CHANGELOG.md](./CHANGELOG.md) for the full **v2.0.0** changelog.
