# Changelog

All notable changes to **Snab-Expert (StroySnab)** are documented in this file.

## [2.1.0] - 2026-12-18

### Added
- **Per-Request Real-Time Chat Panel (`RequestChatPanel`)**:
  - Dedicated right-side discussion panel directly inside every opened request page for field-to-procurement coordination without cluttering the main requests table.
  - Supports text messages, photo/document attachments with fullscreen lightbox preview, live Server-Sent Events (SSE) delivery, and instant notification bell alerts to request participants.
  - Compact default height tailored for 16-inch laptop displays, smooth mouse drag-resizing (bottom-right corner and left edge), one-click expand/collapse toggle, and saved window size preference in `localStorage`.
- **Smart Excel Import (`.xlsx`, `.xls`, `.csv`) & Conditional Mapping Modal**:
  - Automatic table header row detection (scans past multi-row document title headers above the table).
  - Synonym matching across Russian and English column names (*Наименование*, *Наименование ТМЦ*, *Материал*, *Номенклатура*, *Ед. изм.*, *Кол-во*, *Артикул*, *Поставщик*, *Примечание*, etc.), European decimal/thousands parsing (`1 250,5`), and automatic filtering of empty or summary rows (*Итого*, *Всего*).
  - Zero-friction 1-click import when the request table is empty and the material column is detected; opens an interactive **Column Mapping & 5-Row Live Preview** modal with a **Replace / Append** mode switcher only when the material column cannot be confidently identified or when the request already contains items.
- **Styled Printable Request Template (`Шаблон_заявки.xlsx`)**:
  - Added a **Download Request Template** (`Скачать шаблон заявки`) button in the Requests list header powered by lazy-loaded `exceljs`.
  - Generates a finished `.xlsx` blank with crisp grid borders across 25 numbered input rows, frozen dark header row, full text wrapping (`wrapText: true`) with auto-calculated row heights so demo examples never clip, unit dropdown validation, and a formatted **Инструкция** guide tab.
- **Procurement Ownership Reassignment & Split Invoice Upload**:
  - Separated claiming a request (**В снабжение**) from uploading invoices/commercial proposals (**Счет / КП**) and transferring ownership (**Переназначить**).
  - Enforced strict client-side and server-side access checks so only the assigned procurement specialist or an admin can upload invoices/quotes or reassign the request.

### Changed
- **Single-Step Request Approval**: Simplified approval so a single authorized approver is sufficient to approve a request (`pending` → `approved` → `working` → `ordered` → `delivered`), displaying the approver's name directly on the request badge and table.
- **Immediate Claim on «В снабжение»**: Clicking **В снабжение** now immediately assigns the request to the current specialist without opening an upload modal, making the responsible person's name immediately visible to directors, foremen, and teammates.
- Bumped application version to `2.1.0` and updated bilingual documentation (`README.md`, `README.ru.md`, `RELEASE_NOTES.md`, `DEPLOY.md`, `DEPLOY.ru.md`).

### Fixed
- **Clipped Action Buttons & Status Badge Overflow in Requests Table**: Widened the Status (`170px` with `truncate`) and Actions (`250px`) columns and increased dynamic virtualized row heights so all action buttons remain completely visible without clipping on desktop and mobile.
- **Yandex Maps Geocoding `scriptError` Fallback**: Added automatic silent fallback to OpenStreetMap Nominatim in both `ProjectMap` and `Projects` when `ymaps.geocode` rejects without an API key, eliminating console errors.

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
