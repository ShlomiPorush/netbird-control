# ── Web: build the React (Vite) frontend → /backend/public ──
FROM --platform=$BUILDPLATFORM node:24-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install
# CACHEBUST (passed fresh by scripts/local.sh -b) forces the frontend source copy +
# build below to re-run every rebuild, so code changes always land. npm install above
# stays cached, so it's still fast.
ARG CACHEBUST=0
COPY frontend/ ./
# SOURCE_URL: the address of the exact source this image is built from, shown as the version link.
# Release builds pass the release tag's address. Without it, the link points at the repository's home page.
ARG SOURCE_URL=
# vite.config.ts outDir is '../backend/public' → emits to /backend/public
RUN VITE_SOURCE_URL="$SOURCE_URL" npm run build:only

# ── Base: backend dependency layer ──
FROM node:24-alpine AS base
WORKDIR /app
COPY backend/package.json backend/package-lock.json* ./

# ── Dev: backend deps, restarts on changes. Serves the built SPA (no frontend HMR in Docker;
#    for HMR run `cd frontend && npm run dev`). Built as netbird-control:dev ──
FROM base AS dev
RUN npm install
ARG CACHEBUST=0
COPY backend/*.js VERSION ./
# Extracted backend modules (backend/lib/*) - *.js above only matches top-level files.
COPY backend/lib/ ./lib/
# The Windows diagnostics script - served as a download by the Troubleshoot page.
COPY backend/scripts/ ./scripts/
COPY --from=web /backend/public ./public
COPY frontend/src/netbird-dashboard/LICENSE frontend/src/netbird-dashboard/NOTICE.md ./licenses/netbird-dashboard/
# Run as the built-in non-root `node` user (drops root inside the container).
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 3000
# Liveness probe: healthcheck.js hits GET /api/health (see backend/healthcheck.js).
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD ["node", "healthcheck.js"]
CMD ["npm", "run", "dev"]

# ── Prod: production backend deps + the prebuilt SPA ──
FROM base AS prod
RUN npm ci --only=production 2>/dev/null || npm install --only=production
ARG CACHEBUST=0
COPY backend/*.js VERSION ./
# Extracted backend modules (backend/lib/*) - *.js above only matches top-level files.
COPY backend/lib/ ./lib/
# The Windows diagnostics script - served as a download by the Troubleshoot page.
COPY backend/scripts/ ./scripts/
COPY --from=web /backend/public ./public
COPY frontend/src/netbird-dashboard/LICENSE frontend/src/netbird-dashboard/NOTICE.md ./licenses/netbird-dashboard/
# Run as the built-in non-root `node` user (drops root inside the container).
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 3000
# healthcheck.js asks GET /api/health, which answers 503 while the container drains. The start
# period is the app's start-up budget (it waits up to 240 s for the database and its migrations).
HEALTHCHECK --interval=5s --timeout=3s --start-period=240s --start-interval=2s --retries=2 \
    CMD ["node", "healthcheck.js"]
# This version can run beside another instance of itself for a moment (one leader runs the jobs,
# SIGTERM shuts down cleanly, /api/health drains): scripts/update.sh updates only services whose
# image declares it, and rolls one without downtime only when its running container declares it too.
LABEL netbird-control.zero-downtime-update="1"
# docker rollout runs this in the old container before it stops it: the drain makes the health check
# fail (two checks 5 s apart, at most 3 s each), and Traefik stops routing to an unhealthy container.
LABEL docker-rollout.pre-stop-hook="touch /tmp/drain && sleep 20"
CMD ["node", "server.js"]
