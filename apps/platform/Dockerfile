FROM node:24.21.0-bookworm-slim

# Install essential system utilities
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    squashfs-tools \
    squashfuse \
    fuse-overlayfs \
    fuse3 \
    ca-certificates \
    && test -x /usr/bin/squashfuse \
    && test -x /usr/bin/fuse-overlayfs \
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

# Setup default workspace directory
WORKDIR /workspace
RUN mkdir -p /workspace/project

EXPOSE 5173 3000

COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
ENTRYPOINT ["/sandbox"]
