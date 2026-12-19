# Snab-Expert v2.1.0 — Заявки 2.1: Чат, Снабжение и Умный Excel / Per-Request Chat, Procurement Ownership & Smart Excel

> **Tag:** `v2.1.0` · **Дата / Date:** 2026-12-18  
> **Совместимость / Compatibility:** 100% обратно совместимо с базой SQLite версии `v2.0.0` (ручная миграция данных не требуется).

---

## 🇷🇺 Русский — Что нового в v2.1.0

### ✅ Ускоренный процесс согласования и снабжения
- **Согласование в 1 шаг:** Для утверждения заявки теперь достаточно подписи одного уполномоченного согласователя — без лишних этапов и задержек. В карточке и в таблице сразу видно, кто согласовал заявку.
- **Прозрачное взятие в работу («В снабжение»):** Нажатие **«В снабжение»** мгновенно закрепляет заявку за текущим сотрудником без лишних модальных окон, а его имя сразу отображается напротив заявки для директора, прорабов и коллег.
- **Отдельные кнопки «Счёт / КП» и «Переназначить»:** Загрузка счетов/коммерческих предложений и передача заявки другому снабженцу вынесены в отдельные действия. Доступ строго ограничен взявшим заявку сотрудником и администраторами (проверяется и в интерфейсе, и на сервере).

### 💬 Индивидуальный чат внутри каждой заявки
- **Переписка прямо в карточке заявки:** Правая панель чата открывается внутри конкретной заявки (не перегружая таблицу заявок), сохраняя всю историю уточнений и правок.
- **Фото, документы и уведомления:** Поддержка текстовых сообщений, вложений (фото с объекта, PDF, документы с просмотром на весь экран), мгновенной доставки через SSE и оповещений в колокольчик.
- **Удобный размер для 16" экранов:** Компактная высота по умолчанию (поле ввода и кнопка отправки видны сразу без прокрутки), плавное растягивание окна мышью за правый нижний угол и левый край, кнопка развернуть/свернуть и автоматическое сохранение выбранного размера.

### 📊 Умный импорт Excel и фирменный бланк заявки
- **Умный импорт (`.xlsx`, `.xls`, `.csv`):** Автоматически находит строку заголовков (даже если сверху есть «шапка» документа), распознаёт варианты названий колонок (*Наименование*, *Наименование ТМЦ*, *Материал*, *Номенклатура* и др.), корректно разбирает числа с запятыми и пробелами (`1 250,5`), отсекает пустые и итоговые строки (*Итого*, *Всего*).
- **Импорт в 1 клик или окно проверки:** В пустую заявку позиции загружаются сразу в один клик. Если колонка наименования не распознана автоматически или в заявке уже есть строки, открывается окно сопоставления колонок с предпросмотром первых 5 строк и выбором **«Добавить в конец списка» / «Заменить текущие позиции»**.
- **Кнопка «Скачать шаблон заявки»:** Новая кнопка в общем списке заявок формирует готовый разлинованный бланк `Шаблон_заявки.xlsx` с чёткой сеткой строк и столбцов (25 строк), закреплённой шапкой, переносом текста и рассчитанной высотой строк (весь демо-текст виден полностью), выпадающим списком единиц измерения и вкладкой-инструкцией.

### 🛠️ Исправления и стабильность
- **Таблица заявок:** Расширены колонки статусов и действий и увеличена динамическая высота строк — все кнопки действий видны полностью без обрезания и наложения бейджей на десктопе и мобильных.
- **Карта объектов и геокодирование:** Добавлено автоматическое резервное геокодирование через OpenStreetMap Nominatim при недоступности геокодера Яндекс.Карт (устранены ошибки `scriptError` в консоли).

### 🔄 Обновление существующего сервера с v2.0.0 (без потери данных)
```bash
# Docker Compose
git pull && docker compose up -d --build

# Linux VPS (Node.js 22)
git pull && npm ci && npm run build && sudo systemctl restart snab-expert
```
*(Локальная база `./data/snab-expert.db` и загруженные файлы `./data/uploads` сохраняются автоматически.)*

---

## 🇬🇧 English — What's New in v2.1.0

### ✅ Streamlined Approval & Procurement Ownership
- **Single-Step Approval:** One authorized approver is now sufficient to approve a request (`pending` → `approved` → `working` → `ordered` → `delivered`), with the approver's name shown immediately in both the list and detail view.
- **Instant Claim on «To Procurement»:** Clicking **To Procurement** immediately assigns the request to the specialist with zero modal friction, making ownership clearly visible to directors, foremen, and teammates.
- **Dedicated «Invoice / Quote» & «Reassign» Actions:** Uploading invoices/quotes and reassigning ownership are separate actions strictly enforced both client-side and server-side for the assigned specialist and administrators only.

### 💬 Per-Request Real-Time Chat
- **In-Request Discussion Panel:** Right-side chat drawer directly inside each opened request keeps field-to-procurement notes and revisions linked to the request without cluttering the requests table.
- **Photos, Files & Bell Alerts:** Supports text messages, image/PDF attachments with fullscreen lightbox preview, live Server-Sent Events (SSE) delivery, and instant notification bell alerts.
- **16-Inch Display Friendly & Resizable:** Compact default height keeps the message composer visible without scrolling, plus drag-to-resize (bottom-right corner & left edge), expand/collapse toggle, and persisted dimensions in `localStorage`.

### 📊 Smart Excel Import & Styled Printable Request Template
- **Smart Excel Importer (`.xlsx`, `.xls`, `.csv`):** Scans past document title headers to detect the real table header row, matches Russian/English column synonyms, parses European decimal/thousand formats, and filters out empty and summary rows.
- **Zero-Friction Import & Conditional Mapping Modal:** Auto-imports in 1 click into empty requests; opens an interactive Column Mapping + 5-row live preview modal with a **Replace / Append** switcher only when the material column isn't confidently detected or when items already exist.
- **Download Request Template (`Шаблон_заявки.xlsx`):** New button in the Requests list generates a print-ready styled `.xlsx` blank (via lazy-loaded `exceljs`) with full grid borders across 25 numbered rows, frozen dark header, wrapped text with auto-calculated row heights, unit dropdown validation, and an instruction guide tab.

### 🛠️ Fixes & Reliability
- **Requests Table Layout:** Widened Status (`170px` with truncation) and Actions (`250px`) columns plus dynamic row heights so all action buttons render completely without clipping.
- **Map Geocoding Fallback:** Added automatic silent fallback to OpenStreetMap Nominatim when `ymaps.geocode` rejects with `scriptError` without an API key.

### 🔄 Upgrading an Existing v2.0.0 Server (Zero Data Loss)
```bash
# Docker Compose
git pull && docker compose up -d --build

# Linux VPS (Node.js 22)
git pull && npm ci && npm run build && sudo systemctl restart snab-expert
```
*(Your local `./data/snab-expert.db` database and `./data/uploads` attachments remain fully intact.)*
