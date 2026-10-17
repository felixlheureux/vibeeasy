FROM node:24.21.0-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates tini && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY tests/fixtures/astro-cloudflare/package.json tests/fixtures/astro-cloudflare/pnpm-lock.yaml tests/fixtures/astro-cloudflare/pnpm-workspace.yaml /tmp/astro/
RUN cd /tmp/astro && pnpm fetch --store-dir /pnpm/store && rm -rf /tmp/astro
COPY apps/platform/src/projects/templates/app-v1.json /tmp/app-v1.json
COPY apps/platform/src/projects/templates/basic-v1.json /tmp/basic-v1.json
COPY apps/platform/src/projects/templates/website-v1.json /tmp/website-v1.json
COPY apps/platform/src/projects/templates/game-v1.json /tmp/game-v1.json
COPY apps/platform/image-tooling/prefetch-app.mts /tmp/prefetch-app.mts
RUN node /tmp/prefetch-app.mts /tmp/app-v1.json && node /tmp/prefetch-app.mts /tmp/basic-v1.json \
    && node /tmp/prefetch-app.mts /tmp/website-v1.json \
    && node /tmp/prefetch-app.mts /tmp/game-v1.json \
    && rm /tmp/game-v1.json /tmp/website-v1.json /tmp/app-v1.json /tmp/basic-v1.json /tmp/prefetch-app.mts \
    && cp -a /root/.cache/node/corepack/v1/pnpm/12.5.1 /opt/pnpm && chown -R 1000:1000 /pnpm/store
RUN mkdir -p /home/node/.cache && cp -a /root/.cache/pnpm /home/node/.cache/pnpm && chown -R 1000:1000 /home/node/.cache
COPY apps/platform/build-tooling/runner.mts /opt/build-tooling/runner.mts
COPY apps/platform/build-tooling/astro-profile.mts /opt/build-tooling/astro-profile.mts
COPY apps/platform/image-tooling/build-migration-inputs/package*.json /opt/image-tooling/build-migration-inputs/
RUN npm ci --prefix /opt/image-tooling/build-migration-inputs --ignore-scripts --no-audit --no-fund
COPY --chmod=0644 apps/platform/image-tooling/build-migration-inputs/input-schema.mts /opt/image-tooling/build-migration-inputs/input-schema.mts
COPY apps/platform/migration-tooling/runner.mts /opt/migration-tooling/runner.mts
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
WORKDIR /workspace
ENTRYPOINT ["/usr/bin/tini", "-s", "--"]
CMD ["sleep", "infinity"]
