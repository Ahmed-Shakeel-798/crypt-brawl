# syntax=docker/dockerfile:1
# Production image: the game server, which also serves the built web app.
# Build:  docker build -t crypt-brawl .
# Run:    docker run -p 3001:3001 -e DATABASE_URL=... crypt-brawl

# ---- Build: install everything, build web + server, then isolate server runtime deps ----
FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
# Install dependencies first (cached unless a manifest or the lockfile changes).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/engine/package.json packages/engine/
COPY packages/game-data/package.json packages/game-data/
COPY packages/shared/package.json packages/shared/
COPY packages/simulator/package.json packages/simulator/
COPY packages/llm-arena/package.json packages/llm-arena/
COPY e2e/package.json e2e/
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
# Production dependencies of the server only (workspace packages are bundled into dist).
RUN pnpm --filter @crypt-brawl/server deploy --prod --legacy /out

# ---- Runtime: small image with just what the server needs ----
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3001 \
    WEB_DIST=/app/web
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./package.json
COPY --from=build /app/apps/server/dist ./dist
COPY --from=build /app/apps/web/dist ./web
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# `node dist/replay.js --latest` replays a recorded match (see docs/MATCH_LOG.md).
CMD ["node", "dist/index.js"]
