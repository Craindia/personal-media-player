FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY apps ./apps
COPY packages ./packages
RUN npm ci --workspace @personal-media-player/mobile --workspace @personal-media-player/server --no-audit --no-fund
RUN npm run build:mobile
RUN npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=mwader/static-ffmpeg:9.0.2-1 /ffmpeg /usr/local/bin/ffmpeg
COPY --from=build /app /app
USER node
CMD ["node", "apps/server/src/index.js"]
