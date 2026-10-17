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

# Cache the exact retained App, Basic, Website and Game packages and pnpm supply-chain policy metadata.
COPY apps/platform/src/projects/templates/app-v1.json /tmp/app-v1.json
COPY apps/platform/src/projects/templates/basic-v1.json /tmp/basic-v1.json
COPY apps/platform/src/projects/templates/website-v1.json /tmp/website-v1.json
COPY apps/platform/src/projects/templates/game-v1.json /tmp/game-v1.json
COPY apps/platform/image-tooling/prefetch-app.mts /tmp/prefetch-app.mts
RUN node /tmp/prefetch-app.mts /tmp/app-v1.json \
    && node /tmp/prefetch-app.mts /tmp/basic-v1.json \
    && node /tmp/prefetch-app.mts /tmp/website-v1.json \
    && node /tmp/prefetch-app.mts /tmp/game-v1.json \
    && rm /tmp/game-v1.json /tmp/website-v1.json /tmp/app-v1.json /tmp/basic-v1.json /tmp/prefetch-app.mts

# The semantic adapter is immutable image tooling; generated projects supply tsserver.
COPY apps/platform/image-tooling/code-intelligence/package*.json /opt/vibeeasy-code-intelligence/
RUN npm ci --prefix /opt/vibeeasy-code-intelligence --ignore-scripts --no-audit --no-fund

# Only development compute owns the matched upstream library and Chromium.
# npm ci verifies the committed dependency graph; browser revision is owned by it.
COPY apps/platform/image-tooling/playwright/package*.json /opt/vibeeasy-playwright/
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/vibeeasy-playwright/browsers
RUN npm ci --prefix /opt/vibeeasy-playwright --ignore-scripts --no-audit --no-fund \
    && node /opt/vibeeasy-playwright/node_modules/playwright/cli.js install --with-deps --no-shell chromium \
    && rm -rf /var/lib/apt/lists/*

# Keep semantic-only edits after the larger Chromium dependency layer.
COPY apps/platform/semantic/outline-server.mts /opt/vibeeasy-code-intelligence/outline-server.mts
COPY apps/platform/semantic/byte-admission.mts /opt/vibeeasy-code-intelligence/byte-admission.mts
COPY apps/platform/semantic/outline.mts /opt/vibeeasy-code-intelligence/outline.mts
COPY apps/platform/semantic/locations.mts /opt/vibeeasy-code-intelligence/locations.mts
COPY apps/platform/semantic/diagnostics.mts /opt/vibeeasy-code-intelligence/diagnostics.mts
COPY apps/platform/semantic/synchronization.mts /opt/vibeeasy-code-intelligence/synchronization.mts
COPY apps/platform/semantic/failure.mts /opt/vibeeasy-code-intelligence/failure.mts
RUN chmod -R a+rX,go-w /opt/vibeeasy-code-intelligence
RUN mkdir -p /workspace/.vibeeasy/verification
# Store blobs stay image-owned and readable. Guest owns the store directories
# so pnpm can add content without copying the prefetched gigabyte.
RUN groupadd --gid 10001 vibeeasy \
    && useradd --uid 10001 --gid 10001 --home-dir /home/vibeeasy --create-home vibeeasy \
    && mkdir -p /home/vibeeasy/.cache/node /home/vibeeasy/.npm \
    && cp -a /root/.cache/node/corepack /home/vibeeasy/.cache/node/corepack \
    && cp -a /root/.cache/pnpm /home/vibeeasy/.cache/pnpm \
    && chown -R 10001:10001 /home/vibeeasy /workspace/.vibeeasy \
    && find /pnpm/store -type d -exec chown 10001:10001 {} +

COPY apps/platform/image-tooling/native-inputs/package*.json /opt/vibeeasy-runtime/
RUN npm ci --prefix /opt/vibeeasy-runtime --ignore-scripts --no-audit --no-fund
COPY apps/platform/sandbox-native/ /opt/vibeeasy-runtime/
COPY apps/platform/src/development-source/policy.ts /opt/src/development-source/policy.ts
RUN chmod -R a+rX,go-w /opt/vibeeasy-runtime

# Project root must be runtime-created: DirectoryBackup restore under local Docker
# cannot atomically replace a directory from the image layer (EXDEV).
WORKDIR /workspace

# Version and digest identify the published 1.0.0 linux/amd64 shim artifact.
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
# Native exec is independent of the main process. Tini is a subreaper for
# orphaned descendants; Task 190 also owns explicit exec process-group cleanup.
ENTRYPOINT ["/usr/bin/tini", "-s", "--"]
CMD ["sleep", "infinity"]
