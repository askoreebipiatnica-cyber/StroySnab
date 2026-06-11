# ==========================================================
# Этап 1: Сборка (Build Stage)
# ==========================================================
FROM node:20-slim AS builder

WORKDIR /app

# Копируем конфигурационные файлы зависимостей
COPY package*.json ./

# Устанавливаем все зависимости (включая devDependencies для компиляции)
RUN npm ci

# Копируем исходный код приложения
COPY . .

# Сборка клиентской части Vite и серверного TypeScript-файла в директорию /app/dist
RUN npm run build

# ==========================================================
# Этап 2: Запуск (Runtime Stage)
# ==========================================================
FROM node:20-slim AS runner

# Firestore требует системные сертификаты для gRPC-соединений
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Устанавливаем переменные окружения для продакшена
ENV NODE_ENV=production
ENV PORT=3000

# Копируем зависимости для установки production-пакетов
COPY package*.json ./

# Устанавливаем только production-зависимости (без devDependencies)
RUN npm ci --omit=dev

# Копируем скомпилированные артефакты из этапа сборки
COPY --from=builder /app/dist ./dist

# Безопасно копируем конфигурации, переменные окружения и файлы сервисных аккаунтов.
# Использование масок и перечисление вместе с гарантированно существующим файлом предотвращает ошибку сборки, если опциональные файлы (.env, json) отсутствуют.
COPY --from=builder /app/firebase-applet-config.json /app/.en[v] /app/*service-account*.jso[n] /app/*service_account*.jso[n] /app/service-account*.jso[n] ./

# Открываем порт, на котором слушает наше приложение
EXPOSE 3000

# Запуск приложения с помощью скрипта, указанного в package.json
CMD ["npm", "run", "start"]
