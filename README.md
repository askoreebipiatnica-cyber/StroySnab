# 🏗️ Snab-Expert (StroySnab) — v2.0.0

**Construction Procurement, Site Supply & Budget Control Platform**  
*Bilingual (English / Russian) • Multi-Tenant RBAC • Offline-First PWA • 7 Structural UI Workspaces*

> **Русское краткое описание:** **«Снаб-Эксперт» (`v2.0.0`)** — корпоративная веб-система управления снабжением строительных объектов с многоэтапным согласованием заявок, изоляцией данных по компаниям, офлайн-режимом (PWA), экспортом в Excel/PDF, 7 полноценными структурными темами интерфейса и мгновенным переключением языка **EN / RU**.

---

## ✨ What's New in v2.0.0

- **Full English & Russian Localization (`EN` / `RU`)**: Instant, lossless language switching available right in the top bar / taskbar across every workspace theme and in **Settings**, defaulting to English with full Russian support.
- **7 Structural UI Themes (All with Light & Dark Mode)**: Not just color swaps — each theme transforms the layout geometry, navigation chrome, typography, textures, wallpapers, buttons, and cards:
  1. **Standard** — Classic left-sidebar corporate layout with 6 customizable accent palettes (*Slate, Blue, Green, Rose, Amber, Violet*).
  2. **CAD** — Professional dark-graphite AutoCAD / Revit-inspired engineering shell with coordinate grid, top command bar, left tool rail, and view tabs.
  3. **Monolith** — Brutalist cool architectural gray concrete workspace with a compact vertical steel navigation rail and sharp industrial typography.
  4. **Site** — Field-ops industrial console with safety striping, bold high-contrast status panels, and durable rugged controls.
  5. **Air** — Translucent glass desktop shell featuring a top menu bar, live clock, and bottom floating dock over serene daylight wallpapers.
  6. **Pro** — Deep atmospheric dark-glass desktop workspace with top bar, dock, and studio-grade contrast.
  7. **Fluent** — Modern floating glass workspace with a bottom taskbar, quick launcher, and 3D sapphire/turquoise glass wave backdrop.
- **Comprehensive Security Audit & Hardening**:
  - Strict multi-tenant Firestore security rules (`companyId` enforcement across all collections).
  - One-time generated credentials shown strictly once in UI and never persisted to Firestore.
  - Zero-IAM backend token verification and hardened Express API endpoints.
  - Formula-injection sanitization (`=`, `+`, `-`, `@`) on all Excel (`.xlsx`) exports and safe DOM rendering.
  - Automatic purge of local cached PII/records upon logout.
- **UI & Navigation Polish**: Unified **Employees** (`Сотрудники`) directory naming across all shells, fixed header/popover stacking across glass and textured workspaces, and refined compact rail typography.

---

## 🛠️ Core Functional Modules

### 📊 Interactive Dashboard
- Real-time KPI cards tracking budgets, spending, pending approvals, procurement in progress, and deliveries.
- Interactive construction site map displaying active project coordinates, live on-site weather forecasts, and currency exchange rates.
- Spending breakdown charts and delivery dynamics powered by `recharts`.

### 📝 Procurement Requests & Multi-Stage Approval
- Structured workflow: `pending` → `pm_approved` → `admin_approved` → `working` → `delivered` (or `rejected` with mandatory reason).
- Spreadsheet-style item tables with quantity, unit, pricing, totals, and attachment uploads (invoices, waybills, defect reports).
- Immutable **Audit Trail** logging timestamps, authors, actions, and before/after values.

### 🏗️ Projects & Budgets
- Site catalog with addresses, geocoordinates, project managers, and schedules.
- Real-time budget utilization tracking with over-budget warnings and expense categories.

### 🤝 Suppliers, Companies & Employees
- Multi-company directory with tax IDs (INN/KPP), banking details, downloadable company cards, and supplier categorization.
- Role-based access control (**Super Admin**, **Administrator**, **Employee / Foreman**) scoped to assigned companies and sites.
- Optional quick-login links for field foremen and subcontractors.

### 🔔 Notifications & Reporting
- In-app real-time notification bell with unread counters and 1-click "Mark all as read".
- Browser Push notifications via Service Worker (PWA), automated Email alerts, and SMS gateway simulation.
- One-click **Excel (`.xlsx`)** and **PDF** export for accounting and executive reporting.

---

## ⚖️ Honest Pros & Cons (Плюсы и минусы)

Every architecture involves real trade-offs. Here is an honest breakdown of where **Snab-Expert v2.0** excels and where its current limitations lie:

### ✅ Pros (Плюсы)
1. **Zero-Delay Real-Time Sync & Offline-First Field Reliability**: Built on Firebase Firestore + PWA caching + local draft queuing. Foremen on sites with poor or zero cellular coverage can draft requests offline and sync automatically once signal returns.
2. **True Multi-Tenant Data Isolation**: Every collection and API route enforces strict `companyId` and role checks via deployed `firestore.rules` and server-side token validation, preventing cross-company data leakage.
3. **7 Distinct Workspace Shells + Full Bilingual `EN / RU`**: Teams can choose anything from a minimalist corporate layout (*Standard*) or CAD-style drafting interface (*CAD*) to desktop-like workspaces (*Air / Pro / Fluent*), switching between English and Russian without reloading.
4. **Spreadsheet-Friendly Procurement & Clean Exports**: Built around the table-first workflow construction procurement teams actually use, with sanitized `.xlsx` and `.pdf` exports ready for accounting.
5. **Fast Deployment & Low Infrastructure Overhead**: Single Node.js/Express server + Vite React SPA + serverless Firebase backend means no database cluster maintenance or complex DevOps pipelines.
6. **Hardened Security Baseline**: Passwords are never stored in the database, cached records are wiped on sign-out, and spreadsheet exports strip CSV/Excel formula-injection vectors.

### ⚠️ Cons & Current Limitations (Минусы и ограничения)
1. **NoSQL Reporting Limits (Firestore vs. SQL)**: Complex cross-collection joins, multi-year financial ledgers, and heavy ad-hoc BI aggregations are less flexible in Firestore than in a relational PostgreSQL database and require client-side aggregation.
2. **Firebase Free-Tier Read Quota Sensitivity**: Real-time listeners across large organizations with thousands of monthly requests can consume Firestore read quotas quickly unless paired with a Blaze (pay-as-you-go) plan and pagination tuning.
3. **SMS Notifications Are Emulated by Default**: Email delivery works through configured SMTP/mail settings, while SMS notifications currently run through an emulated gateway stub and require plugging in a commercial SMS provider (e.g., Twilio, SMS.ru) for live cellular delivery.
4. **Regional Defaults for Maps & Currency**: Interactive maps use Yandex Maps API and currency widgets default to CBR/RUB conventions—international deployments outside CIS may want to swap the map provider (e.g., Google Maps / Mapbox) and default currency.
5. **Larger Client Bundle Size**: Bundling `xlsx`, `jspdf`, `html2canvas`, `recharts`, and high-resolution workspace wallpapers increases initial load size (mitigated on repeat visits via PWA service worker caching).
6. **Hybrid i18n Layer**: While navigation chrome, themes, Settings, and curated UI terms use native React i18n + a lossless dictionary translator, user-generated database content (company names, request comments, custom item names) remains in the language entered by the user.

---

## 🧱 Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, `@tanstack/react-table`, `recharts`, `lucide-react`, `motion`, `vite-plugin-pwa`
- **Backend**: Node.js, Express, `tsx`, `firebase-admin`
- **Database & Auth**: Firebase Firestore (with strict multi-tenant `firestore.rules`), Firebase Authentication
- **Exports**: `@e965/xlsx`, `jspdf`, `html2canvas`

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Fill in your Firebase, SMTP, and app settings in .env

# 3. Start development server (port 3000)
npm run dev

# 4. Build for production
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

See [CHANGELOG.md](./CHANGELOG.md) for full details of **v2.0.0**.
