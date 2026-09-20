FROM node:22-bookworm-slim

# Install essential system utilities
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Enable corepack and activate pnpm
RUN corepack enable && corepack prepare pnpm@10.17.1 --activate

# Pre-cache canonical starter dependencies into explicit /pnpm/store
COPY internal/providers/github/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
RUN cd /tmp/starter \
    && pnpm fetch --frozen-lockfile --store-dir /pnpm/store \
    && rm -rf /tmp/starter

# Setup default workspace directory
WORKDIR /workspace
RUN mkdir -p /workspace/app

EXPOSE 5173 3000

COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
ENTRYPOINT ["/sandbox"]
