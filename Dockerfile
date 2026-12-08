FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
RUN npm install --no-audit --no-fund
COPY . .
EXPOSE 3000 4000
CMD ["npm","run","dev"]
