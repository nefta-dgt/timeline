FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx vite build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DB_FILE=/app/data/timeline.db
COPY --from=build /app/dist ./dist
COPY server ./server
COPY package.json ./
# Database SQLite disimpan di volume persisten /app/data
VOLUME /app/data
EXPOSE 3000
CMD ["node", "server/index.js"]
