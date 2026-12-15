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

# Копируем только скомпилированные артефакты и публичную конфигурацию Firebase.
# Приватные секреты (.env, сервисные ключи) должны передаваться исключительно через переменные окружения среды запуска.
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json

RUN chown -R node:node /app
USER node

# Открываем порт, на котором слушает приложение
EXPOSE 3000

# Запуск приложения с помощью скрипта, указанного в package.json
CMD ["npm", "run", "start"]
