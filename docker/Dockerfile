# P09.T01: Pathfit's image. One process serves the API and the UI and is the only Relate writer
# (D-008). The store lives on a volume; on first boot the server clones the
# committed data/pathfit.rl into it (D-007).
#
#   docker compose up        builds this, boots, and serves on http://localhost:8787
#
# Relate 1.1.0's Linux CLI and amd64 Node library need glibc 2.39, so the base is Debian trixie
# (2.41, D-019). Both arm64 and amd64 build from this file: each stage runs on the target
# platform, so the installers pick that platform's pinned binaries.
ARG BASE=node:24-trixie-slim

# 1. The pinned Relate CLI and embedding model, each checked against its pin. openssh-client
#    lets install.mjs check the release signature as well as the SHA-256.
FROM ${BASE} AS tools
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssh-client ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY tools/relate tools/relate
RUN node tools/relate/install.mjs --dest /out/relate
COPY tools/models tools/models
RUN node tools/models/fetch.mjs --dest /out/models

# 2. Production dependencies for the server and the workspace packages it imports, then the
#    source. onnxruntime-node ships every platform's binaries (about 290 MB); only this one stays.
#    onnxruntime-web (140 MB) comes with the transformers library for browsers; under Node the
#    embeddings are identical without it (checked in P09), so it goes.
FROM ${BASE} AS deps
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=true DO_NOT_TRACK=1
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tools/plan/install-hooks.mjs tools/plan/install-hooks.mjs
COPY apps/server/package.json apps/server/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/embed/package.json packages/embed/package.json
COPY packages/loom/package.json packages/loom/package.json
COPY packages/loom-openai/package.json packages/loom-openai/package.json
COPY packages/pathfit/package.json packages/pathfit/package.json
COPY packages/relate-kit/package.json packages/relate-kit/package.json
RUN pnpm install --frozen-lockfile --prod --filter "@pathfit/server..."
RUN set -eu; arch="$(node -p process.arch)"; \
    for d in node_modules/.pnpm/onnxruntime-node@*/node_modules/onnxruntime-node/bin/napi-v*; do \
      rm -rf "$d/darwin" "$d/win32"; \
      for a in "$d"/linux/*; do [ "$(basename "$a")" = "$arch" ] || rm -rf "$a"; done; \
    done; \
    rm -rf node_modules/.pnpm/onnxruntime-web@*
COPY tsconfig.base.json ./
COPY tools/models/pin.json tools/models/pin.json
COPY apps/server apps/server
COPY packages packages
COPY data/*.rl data/*.json data/
# Readable by `node` whatever the working copy says: relate clone writes the .rl as 0600.
RUN chmod 0644 data/*.rl data/*.json

# 3. The web UI (P08), built here so the image never depends on a dist/ left in a working copy.
#    Only the web app's own dependencies are installed: it imports types and two plain files from
#    contracts, and nothing else from the server's packages.
FROM ${BASE} AS web
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=true DO_NOT_TRACK=1
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tools/plan/install-hooks.mjs tools/plan/install-hooks.mjs
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN pnpm install --frozen-lockfile --filter "@pathfit/web"
COPY tsconfig.base.json ./
COPY apps/web apps/web
COPY packages/contracts/src packages/contracts/src
RUN pnpm --filter @pathfit/web build

# 4. What runs: node, the app, the binary and the model. Not root; the store volume is the only
#    place it writes.
FROM ${BASE} AS runtime
ENV NODE_ENV=production \
    DO_NOT_TRACK=1 \
    RELATE_BIN=/usr/local/bin/relate \
    PATHFIT_MODELS=/models \
    PATHFIT_STORE=/data/store \
    PATHFIT_HOST=0.0.0.0 \
    PATHFIT_PORT=8787
COPY --from=tools /out/relate /usr/local/bin/relate
COPY --from=tools /out/models /models
COPY --from=deps /app /app
COPY --from=web /app/apps/web/dist /app/apps/web/dist
RUN mkdir -p /data && chown node:node /data
WORKDIR /app
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=5s --timeout=3s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PATHFIT_PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "apps/server/src/main.ts"]
