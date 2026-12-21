<div align="center">

<h1>🚀 Снаб-Эксперт v2.1 — Подробная инструкция по установке на свой сервер</h1>

<p>
  <a href="./DEPLOY.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%AC%F0%9F%87%A7_English-Switch-1e293b?style=for-the-badge" alt="English Guide" />
  </a>
  &nbsp;
  <a href="./DEPLOY.ru.md">
    <img src="https://img.shields.io/badge/%F0%9F%87%B7%F0%9F%87%BA_%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-%D0%90%D0%BA%D1%82%D0%B8%D0%B2%D0%BD%D0%BE-0ea5e9?style=for-the-badge" alt="Русская инструкция (Активно)" />
  </a>
  &nbsp;
  <a href="./README.ru.md">
    <img src="https://img.shields.io/badge/%E2%86%90_%D0%9D%D0%B0%D0%B7%D0%B0%D0%B4_%D0%BA-README-334155?style=for-the-badge" alt="Назад к README" />
  </a>
</p>

<p><b>Без Firebase • Без облачных аккаунтов • Без квот и платных тарифов</b><br />
Авторизация, локальная база данных SQLite, живые обновления и хранение вложений работают полностью автономно прямо на вашем сервере.</p>

</div>

---

## 📋 Системные требования

- **ОС:** Linux (Ubuntu / Debian / CentOS), Windows 10 / 11 / Windows Server или macOS
- **Среда запуска:** **Node.js 22 LTS** (использует встроенный `node:sqlite`, компиляторы C++ не требуются) **ИЛИ** **Docker + Docker Compose**
- **Ресурсы:** 1 vCPU, от 512 МБ ОЗУ, от 1 ГБ на диске (+ место под загружаемые счета и фото накладных)

---

## 🐳 Вариант 1: Docker Compose (рекомендуется — запуск за 2 минуты)

Самый быстрый и надежный способ установки на любой Linux VPS, домашний сервер или корпоративный NAS.

### 1. Скачайте проект с GitHub
```bash
git clone https://github.com/askoreebipiatnica-cyber/StroySnab.git snab-expert
cd snab-expert
```

### 2. Создайте файл настроек `.env`
```bash
cp .env.example .env
```
Добавьте постоянный ключ подписи сессий `SESSION_SECRET` (чтобы пользователи не выходили из аккаунта после перезапуска контейнера):
```bash
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env
```

### 3. Соберите и запустите контейнер
```bash
docker compose up -d --build
```

### 4. Проверьте работу сервера
```bash
curl http://localhost:3000/api/health
# Ожидаемый ответ: {"status":"ok","database":"local-sqlite"}
```
Откройте в браузере **`http://<IP-вашего-сервера>:3000`**!

> **Сохранность данных:** Локальная база SQLite (`snab-expert.db`) и все загруженные файлы сохраняются прямо на вашем сервере в папке `./data/` (смонтирована в `/app/data` внутри контейнера).

### Обновление до новой версии без потери данных
```bash
git pull
docker compose up -d --build
```

---

## 🐧 Вариант 2: Linux VPS (Ubuntu 22.04 / 24.04 + systemd + Nginx + бесплатный HTTPS)

Оптимальный вариант для рабочего корпоративного сервера на вашем домене (например, `https://snab.yourcompany.ru`).

### 1. Установите Node.js 22 LTS, Git и Nginx
```bash
sudo apt update && sudo apt install -y curl git nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # Должно вывести v22.x.x
```

### 2. Скачайте и соберите проект
```bash
sudo mkdir -p /opt/snab-expert
sudo chown $USER:$USER /opt/snab-expert
git clone https://github.com/askoreebipiatnica-cyber/StroySnab.git /opt/snab-expert
cd /opt/snab-expert

cp .env.example .env
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env
# При желании укажите в .env ваш домен: APP_URL=https://snab.yourcompany.ru

npm ci
npm run build
```

### 3. Настройте автозапуск через `systemd`
Создайте файл `/etc/systemd/system/snab-expert.service`:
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

Выдайте права на папку данных и запустите службу:
```bash
sudo mkdir -p /opt/snab-expert/data/uploads
sudo chown -R www-data:www-data /opt/snab-expert
sudo systemctl daemon-reload
sudo systemctl enable --now snab-expert
sudo systemctl status snab-expert
```

### 4. Настройте Nginx (с поддержкой живых обновлений SSE)
Создайте конфигурацию `/etc/nginx/sites-available/snab-expert`:
```nginx
server {
    listen 80;
    server_name snab.yourcompany.ru;

    # Разрешаем загрузку счетов, PDF и фото до 25 МБ
    client_max_body_size 25M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Обязательно для мгновенных обновлений и уведомлений (SSE)
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
    }
}
```

Включите конфигурацию и перезагрузите Nginx:
```bash
sudo ln -s /etc/nginx/sites-available/snab-expert /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 5. Подключите бесплатный HTTPS (Let's Encrypt)
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d snab.yourcompany.ru
```
Certbot автоматически выпустит SSL-сертификат и настроит его автопродление.

---

## 🪟 Вариант 3: Локальный запуск на Windows (сервер или офисный ПК)

Идеально для работы внутри локальной сети офиса без опыта работы с Linux.

### 1. Установите Node.js 22 LTS
1. Скачайте **Node.js 22 LTS** с официального сайта [https://nodejs.org/](https://nodejs.org/).
2. Установите с параметрами по умолчанию (галочка *Add to PATH* должна быть включена).

### 2. Скачайте и запустите в 1 клик
1. Скачайте архив ZIP с GitHub (или выполните `git clone ...`) и распакуйте, например, в `C:\SnabExpert`.
2. Дважды кликните по файлу **`start-app.bat`**.
3. При первом запуске скрипт автоматически:
   - проверит наличие Node.js 22+;
   - установит пакеты (`npm install`);
   - соберет продакшн-версию (`npm run build`);
   - запустит сервер с локальной базой SQLite и откроет **`http://localhost:3000`** в браузере.

### 3. Доступ для сотрудников по локальной сети офиса (Wi-Fi / LAN)
1. Узнайте локальный IP-адрес компьютера-сервера: откройте командную строку и введите `ipconfig` (строка `IPv4-адрес`, например `192.168.1.50`).
2. Откройте порт `3000` в Брандмауэре Windows (запустите PowerShell от имени администратора):
   ```powershell
   New-NetFirewallRule -DisplayName "Snab-Expert Server" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
   ```
3. Теперь любой сотрудник в офисной сети может открыть **`http://192.168.1.50:3000`** с компьютера, планшета или телефона!

---

## 🔑 Первый вход (создание Супер-Администратора)

На чистом сервере есть **два способа** создать первого Супер-Администратора:

1. **Через веб-интерфейс (самый простой):** Откройте `http://localhost:3000`, нажмите **Регистрация**, введите ФИО, название компании и Email. Поскольку база пустая, **самый первый зарегистрированный аккаунт автоматически получит роль `super_admin`**, короткий ID и сгенерированный одноразовый пароль.
2. **Через файл `.env` (автоматически при старте):** Укажите `ADMIN_EMAIL` и `ADMIN_PASSWORD` в файле `.env` перед первым запуском — сервер сам создаст Супер-Администратора с ID `0001`.

---

## 💾 Резервное копирование и перенос на другой сервер

Все данные системы лежат локально в одной папке `./data/`:

### Полный бэкап (база SQLite + все загруженные счета и файлы)
Достаточно скопировать папку `./data/` (можно повесить на ежедневный `cron`):
```bash
tar -czf snab-backup-$(date +%F).tar.gz ./data/
```

### Экспорт / импорт базы в переносимый JSON
```bash
# Сохранить все аккаунты и документы в ./backups/snab-expert-backup-<дата>.json
npm run db:export

# Восстановить из последнего бэкапа (или указать конкретный файл)
npm run db:import
npm run db:import -- backups/snab-expert-backup-2026-12-15.json
```

---

## 🛠️ Решение частых проблем

| Проблема | Решение |
| :--- | :--- |
| **`Cannot find module 'node:sqlite'`** | Установите **Node.js 22 LTS** (команда `node -v` должна показывать `v22.x` или выше). |
| **Порт `3000` уже занят** | Укажите другой порт `PORT=8080` в файле `.env` (или в `docker-compose.yml`) и перезапустите сервер. |
| **После перезагрузки сервера просит войти заново** | Добавьте постоянный `SESSION_SECRET=<случайная-строка-64-символа>` в файл `.env`. |
| **Задержка живых уведомлений за Nginx** | Убедитесь, что в конфиге Nginx прописаны `proxy_buffering off;` и `proxy_read_timeout 3600s;`. |
