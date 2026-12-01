FROM node:22-slim AS build

WORKDIR /app

COPY package.json package-lock.json* .npmrc* ./
RUN if [ -f package-lock.json ]; then npm ci --ignore-scripts --legacy-peer-deps; else npm install --ignore-scripts --legacy-peer-deps --no-audit --no-fund; fi

COPY . .
RUN npm run build && test -f dist/index.html && test -f dist/server.cjs

FROM node:22-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && ffmpeg -version | head -n 1

COPY package.json package-lock.json* .npmrc* ./
RUN if [ -f package-lock.json ]; then npm ci --ignore-scripts --omit=dev --legacy-peer-deps; else npm install --ignore-scripts --omit=dev --legacy-peer-deps --no-audit --no-fund; fi

COPY --from=build /app/dist ./dist

EXPOSE 3000 8080
ENV NODE_ENV=production
ENV PORT=8080
ENV FFMPEG_PATH=/usr/bin/ffmpeg

CMD ["node", "dist/server.cjs"]
