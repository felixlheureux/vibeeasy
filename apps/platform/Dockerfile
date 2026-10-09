FROM node:24.21.0-bookworm-slim

# Install essential system utilities
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    procps \
    coreutils \
    util-linux \
    tini \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Enable corepack and activate pnpm
RUN corepack enable \
    && corepack prepare pnpm@12.5.1 --activate

# Pre-cache canonical starter dependencies into explicit /pnpm/store
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
RUN cd /tmp/starter \
    && corepack pnpm fetch --store-dir /pnpm/store \
    && rm -rf /tmp/starter

# Cache the exact retained App, Basic, Website and Game packages and pnpm supply-chain policy metadata.
COPY apps/platform/src/projects/templates/app-v1.json /tmp/app-v1.json
COPY apps/platform/src/projects/templates/basic-v1.json /tmp/basic-v1.json
COPY apps/platform/src/projects/templates/website-v1.json /tmp/website-v1.json
COPY apps/platform/src/projects/templates/game-v1.json /tmp/game-v1.json
COPY apps/platform/image-tooling/prefetch-app.mjs /tmp/prefetch-app.mjs
RUN node /tmp/prefetch-app.mjs /tmp/app-v1.json \
    && node /tmp/prefetch-app.mjs /tmp/basic-v1.json \
    && node /tmp/prefetch-app.mjs /tmp/website-v1.json \
    && node /tmp/prefetch-app.mjs /tmp/game-v1.json \
    && rm /tmp/game-v1.json /tmp/website-v1.json /tmp/app-v1.json /tmp/basic-v1.json /tmp/prefetch-app.mjs

# The semantic adapter is immutable image tooling; generated projects supply tsserver.
RUN npm install --prefix /opt/vibeeasy-code-intelligence --no-audit --no-fund --save-exact typescript-language-server@6.0.1
COPY apps/platform/semantic/outline-server.mjs /opt/vibeeasy-code-intelligence/outline-server.mjs
COPY apps/platform/semantic/outline.mjs /opt/vibeeasy-code-intelligence/outline.mjs
COPY apps/platform/semantic/locations.mjs /opt/vibeeasy-code-intelligence/locations.mjs
COPY apps/platform/semantic/diagnostics.mjs /opt/vibeeasy-code-intelligence/diagnostics.mjs
COPY apps/platform/semantic/synchronization.mjs /opt/vibeeasy-code-intelligence/synchronization.mjs

COPY apps/platform/sandbox-native/ /opt/vibeeasy-runtime/

# Project root must be runtime-created: DirectoryBackup restore under local Docker
# cannot atomically replace a directory from the image layer (EXDEV).
WORKDIR /workspace

# Version and digest identify the published 1.0.0 linux/amd64 shim artifact.
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
# Native exec is independent of the main process. Tini is a subreaper for
# orphaned descendants; Task 190 also owns explicit exec process-group cleanup.
ENTRYPOINT ["/usr/bin/tini", "-s", "--"]
CMD ["sleep", "infinity"]
