FROM node:24.21.0-bookworm-slim

# Install essential system utilities
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    procps \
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

# The semantic adapter is immutable image tooling; generated projects supply tsserver.
RUN npm install --prefix /opt/vibeeasy-code-intelligence --no-audit --no-fund --save-exact typescript-language-server@6.0.1
COPY apps/platform/semantic/outline-server.mjs /opt/vibeeasy-code-intelligence/outline-server.mjs
COPY apps/platform/semantic/outline.mjs /opt/vibeeasy-code-intelligence/outline.mjs
COPY apps/platform/semantic/locations.mjs /opt/vibeeasy-code-intelligence/locations.mjs
COPY apps/platform/semantic/diagnostics.mjs /opt/vibeeasy-code-intelligence/diagnostics.mjs
COPY apps/platform/semantic/synchronization.mjs /opt/vibeeasy-code-intelligence/synchronization.mjs

# Setup default workspace directory
WORKDIR /workspace
RUN mkdir -p /workspace/project

EXPOSE 5173 3000

COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
ENTRYPOINT ["/usr/bin/tini", "-s", "--", "/sandbox"]
