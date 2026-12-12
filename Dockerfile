FROM node:22-bookworm-slim AS development
WORKDIR /app
COPY package*.json ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
RUN npm ci --no-audit --no-fund
COPY . .
RUN node scripts/setup.mjs
EXPOSE 3200 4000
CMD ["npm","run","dev"]

FROM node:22-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=10000
ENV PUBLIC_DEMO=true
COPY package*.json ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
RUN npm ci --include=dev --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund \
    && chown -R node:node frontend/.next
EXPOSE 10000
USER node
CMD ["node","scripts/start-hosted.mjs"]
