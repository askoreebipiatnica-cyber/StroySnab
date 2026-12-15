# Changelog

All notable changes to **Snab-Expert (StroySnab)** are documented in this file.

## [2.0.0] - 2026-12-15

### Added
- **Full English & Russian Language Support (`EN` / `RU`)**:
  - Instant `EN / RU` toggle in every workspace header/taskbar and in the **Settings** modal.
  - Defaults to English (`en`) on fresh launch while preserving lossless 1-click Russian (`ru`) switching across all pages, modals, statuses, and navigation shells.
- **6 New Structural Workspace Themes (7 Themes Total, All Supporting Light & Dark Mode)**:
  - **CAD** — AutoCAD / Revit-inspired dark-graphite drafting interface with coordinate grid, top toolbar, left tool rail, and view tabs.
  - **Monolith** — Cool architectural gray concrete aesthetic with compact steel left rail and bold geometric blocks.
  - **Site** — Industrial field-console design with safety accents and high-contrast status indicators.
  - **Air** — Translucent light glass desktop workspace with top menu bar, live clock, and floating bottom dock.
  - **Pro** — Deep dark-glass studio desktop workspace with top bar and dock.
  - **Fluent** — Floating glass interface with bottom taskbar and custom 3D sapphire/turquoise glass wave wallpaper.
  - **Standard** (preserved) — Classic corporate sidebar layout with 6 accent color palettes (*Slate, Blue, Green, Rose, Amber, Violet*).
- **Expanded GitHub Documentation**: Rewrote `README.md` with bilingual overview, architecture guide, and an honest **Pros & Cons** breakdown.

### Changed
- Renamed the staff directory menu label across all themes to **Employees** (`Сотрудники`).
- Widened the desktop left rail in **Monolith** (`lg:w-[106px]`) so uppercase labels never clip.
- Updated **Monolith** workspace backdrop from warm sand to cool architectural gray concrete.
- Bumped application version to `2.0.0`.

### Security & Fixes
- Deployed hardened multi-tenant `firestore.rules` enforcing strict `companyId` isolation and role checks.
- Removed plaintext password persistence in Firestore; generated credentials are shown once at creation time.
- Resolved `7 PERMISSION_DENIED` backend verification issue using zero-IAM token verification.
- Sanitized `.xlsx` exports against spreadsheet formula injection (`=`, `+`, `-`, `@`).
- Cleared cached database records from `localStorage` on logout.
- Fixed theme-picker dropdown z-index and transparency stacking bugs over workspace cards and glass headers across all shells.
