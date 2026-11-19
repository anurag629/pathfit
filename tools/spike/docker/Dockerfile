# P01.T08 and P02.T06: runs the Relate and embedding spike suites inside Linux.
#
#   docker build -f tools/spike/docker/Dockerfile -t pathfit-spike .
#   docker run --rm pathfit-spike
#   docker run --rm --network none pathfit-spike pnpm exec vitest run tools/spike/embed
#
# The last line proves the embedding model loads from the image with no network at all.
#
# BASE picks the image under test. Relate 1.1.0's Linux CLI and its amd64 Node library need
# glibc 2.39, so the default is Debian trixie (2.41). Bookworm (2.36) and Alpine (musl) are
# expected to fail; P01 records how.
ARG BASE=node:24-trixie-slim
FROM ${BASE}

ENV DO_NOT_TRACK=1 \
    CI=true \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    RELATE_BIN=/usr/local/bin/relate \
    PATHFIT_MODELS=/models

RUN corepack enable
WORKDIR /repo

# Dependencies first, for layer caching. The prepare script needs install-hooks.mjs, which is a
# no-op here because the image has no git.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tools/plan/install-hooks.mjs tools/plan/install-hooks.mjs
COPY tools/spike/package.json tools/spike/package.json
COPY packages/embed/package.json packages/embed/package.json
COPY packages/relate-kit/package.json packages/relate-kit/package.json
COPY packages/loom/package.json packages/loom/package.json
COPY packages/loom-openai/package.json packages/loom-openai/package.json
RUN pnpm install --frozen-lockfile --filter @pathfit/spike...

# The pinned Relate CLI. Without ssh-keygen in the image, install.mjs checks the pinned SHA-256.
COPY tools/relate tools/relate
RUN node tools/relate/install.mjs --dest /usr/local/bin/relate

# The pinned embedding model, checked file by file against tools/models/pin.json.
COPY tools/models tools/models
RUN node tools/models/fetch.mjs --dest /models

COPY tsconfig.base.json tsconfig.json vitest.config.ts ./
COPY tools/spike tools/spike
COPY packages/embed packages/embed
COPY packages/relate-kit packages/relate-kit
COPY packages/loom packages/loom
COPY packages/loom-openai packages/loom-openai

CMD ["pnpm", "exec", "vitest", "run", "tools/spike"]
