# Changelog

All notable changes to **Snab-Expert (StroySnab)** are documented in this file.

## [2.0.0] - 2026-12-15

### Added
- **100% Self-Hosted Local SQLite Backend (Zero Firebase / Zero Cloud Quotas)**:
  - Replaced Firebase Auth, Firestore, Storage, and Admin SDK with an autonomous **Node.js 22 built-in SQLite (`node:sqlite`, WAL mode)** engine stored in `./data/snab-expert.db`.
  - Added built-in server-side authentication (`crypto.scrypt` password hashing + timing-safe verification + HMAC-SHA256 signed tokens), multi-tenant RBAC checks, live **Server-Sent Events (SSE)** updates, and local file storage (`./data/uploads`).
  - Automatic first-run bootstrap: the very first account registered on a fresh server receives `super_admin` privileges (or can be seeded via `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`).
- **Turnkey Self-Hosting Guides & Packaging**:
  - Added `docker-compose.yml` with persistent `./data:/app/data` volume and upgraded `Dockerfile` to `node:22-slim`.
  - Updated `start-app.bat` for 1-click local Windows launch on Node.js 22+.
  - Added full bilingual server deployment guides ([DEPLOY.md](./DEPLOY.md) & [DEPLOY.ru.md](./DEPLOY.ru.md)) covering Docker Compose, Ubuntu VPS + `systemd` + Nginx + Let's Encrypt HTTPS, and Windows LAN setup.
  - Updated `scripts/export_db.js` and `scripts/import_db.js` for portable JSON backup & restore of the local SQLite database.
- **Full English & Russian Language Support (`EN` / `RU`)**:
  - Instant `EN / RU` toggle in every workspace header/taskbar and in the **Settings** modal.
  - Bilingual GitHub landing pages ([README.md](./README.md) & [README.ru.md](./README.ru.md)) with centered architectural logo-banner, switcher buttons, and 7-theme Dashboard fanned-cards showcase.
- **6 New Structural Workspace Themes (7 Themes Total, All Supporting Light & Dark Mode)**:
  - **CAD**, **Monolith**, **Site**, **Air**, **Pro**, **Fluent**, plus preserved **Standard** with 6 accent color palettes.

### Changed
- Renamed the staff directory menu label across all themes to **Employees** (`Сотрудники`).
- Widened the desktop left rail in **Monolith** (`lg:w-[106px]`) and updated backdrop to cool architectural gray concrete.
- Bumped application version to `2.0.0`.

### Security & Fixes
- Removed all cloud Firebase packages (`firebase`, `firebase-admin`) and legacy config files.
- Enforced parameterized SQLite queries, strict `companyId` tenant isolation, path-confined file uploads, CSRF protection on cookie-authenticated mutations, and formula-injection sanitized Excel exports.
- Cleared cached local data from `localStorage` on sign-out.
- Fixed theme-picker dropdown z-index and transparency stacking across all shells.
