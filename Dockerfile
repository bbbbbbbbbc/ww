FROM node:22-slim AS build

WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --ignore-scripts --no-audit --no-fund; fi

COPY . .
RUN npm run build && test -f dist/index.html && test -f dist/server.cjs

FROM node:22-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && ffmpeg -version | head -n 1

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --ignore-scripts --omit=dev; else npm install --ignore-scripts --omit=dev --no-audit --no-fund; fi

COPY --from=build /app/dist ./dist

EXPOSE 3000 8080
ENV NODE_ENV=production
ENV PORT=8080
ENV FFMPEG_PATH=/usr/bin/ffmpeg

CMD ["node", "dist/server.cjs"]
