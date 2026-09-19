FROM node:22-bookworm-slim

# Install system utilities needed for building and extracting revisions
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    tar \
    gzip \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Enable corepack and activate pnpm
RUN corepack enable && corepack prepare pnpm@10.17.1 --activate

# Setup default workspace directory
WORKDIR /workspace
RUN mkdir -p /workspace/source /workspace/.data

EXPOSE 5173 3000

COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
ENTRYPOINT ["/sandbox"]
