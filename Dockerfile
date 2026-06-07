# ==========================================================
# Этап 1: Сборка (Build Stage)
# ==========================================================
FROM node:20-alpine AS builder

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
FROM node:20-alpine AS runner

WORKDIR /app

# Устанавливаем переменную окружения для продакшена
ENV NODE_ENV=production
ENV PORT=3000

# Копируем зависимости для установки production-пакетов
COPY package*.json ./

# Устанавливаем только production-зависимости (без devDependencies)
RUN npm ci --omit=dev

# Копируем скомпилированные артефакты и файл конфигурации Firebase из этапа сборки
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json

# Открываем порт, на котором слушает наше приложение
EXPOSE 3000

# Запуск приложения с помощью скрипта, указанного в package.json
CMD ["npm", "run", "start"]
