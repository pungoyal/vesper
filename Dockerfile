ARG PNPM_STORE=/root/.local/share/pnpm/store

FROM --platform=$BUILDPLATFORM ghcr.io/pnpm/pnpm:12.29.0@sha256:c1e1c5314d3d41c540c138073b33094f482ebbff3e8b6f80e3ad62157664377c AS pnpm

FROM --platform=$BUILDPLATFORM node:26.15.0-trixie-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS deps
ARG PNPM_STORE
# Keep pnpm pinned to the digest-verified binary above rather than auto-fetching packageManager.
ENV CI=true \
    PATH="/opt/pnpm:${PATH}" \
    pnpm_config_manage_package_manager_versions=false
COPY --from=pnpm /opt/pnpm /opt/pnpm
WORKDIR /app
# Manifests only, so source edits don't invalidate dependency install.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY server/package.json ./server/package.json
COPY client/package.json ./client/package.json
RUN --mount=type=cache,target=${PNPM_STORE} \
    pnpm install --frozen-lockfile

FROM deps AS build
COPY tsconfig.base.json ./
COPY server ./server
COPY client ./client
RUN pnpm build

# Isolate only @vesper/server's pure-JS runtime deps (`ws`), dropping React/Vite/devDeps.
FROM deps AS prod-deps
ARG PNPM_STORE
RUN --mount=type=cache,target=${PNPM_STORE} \
    pnpm --filter @vesper/server --prod --legacy deploy /prod

FROM node:26.15.0-trixie-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS runtime
LABEL org.opencontainers.image.title="vesper" \
      org.opencontainers.image.source=https://github.com/pungoyal/vesper \
      org.opencontainers.image.description="Vesper: private E2E P2P stranger text chat & burn-after-reading notes" \
      org.opencontainers.image.licenses=MIT
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    NODE_OPTIONS="--max-old-space-size=384"
WORKDIR /app
COPY --from=prod-deps /prod/node_modules ./server/node_modules
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/client/dist ./client/dist
USER node
EXPOSE 8787
STOPSIGNAL SIGTERM
# Last, so a new commit rebuilds nothing above it.
ARG BUILD_SHA=dev
LABEL org.opencontainers.image.revision=$BUILD_SHA
ENV BUILD_SHA=$BUILD_SHA
CMD ["node", "server/dist/index.js"]
