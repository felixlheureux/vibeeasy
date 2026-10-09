FROM node:24.21.0-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates tini && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml templates/starter/pnpm-workspace.yaml /tmp/starter/
RUN cd /tmp/starter && pnpm fetch --store-dir /pnpm/store && rm -rf /tmp/starter
COPY tests/fixtures/astro-cloudflare/package.json tests/fixtures/astro-cloudflare/pnpm-lock.yaml tests/fixtures/astro-cloudflare/pnpm-workspace.yaml /tmp/astro/
RUN cd /tmp/astro && pnpm fetch --store-dir /pnpm/store && rm -rf /tmp/astro
COPY apps/platform/src/projects/templates/app-v1.json /tmp/app-v1.json
COPY apps/platform/src/projects/templates/basic-v1.json /tmp/basic-v1.json
COPY apps/platform/src/projects/templates/website-v1.json /tmp/website-v1.json
COPY apps/platform/src/projects/templates/game-v1.json /tmp/game-v1.json
COPY apps/platform/image-tooling/prefetch-app.mjs /tmp/prefetch-app.mjs
RUN node /tmp/prefetch-app.mjs /tmp/app-v1.json && node /tmp/prefetch-app.mjs /tmp/basic-v1.json \
    && node /tmp/prefetch-app.mjs /tmp/website-v1.json \
    && node /tmp/prefetch-app.mjs /tmp/game-v1.json \
    && rm /tmp/game-v1.json /tmp/website-v1.json /tmp/app-v1.json /tmp/basic-v1.json /tmp/prefetch-app.mjs \
    && cp -a /root/.cache/node/corepack/v1/pnpm/12.5.1 /opt/pnpm && chown -R 1000:1000 /pnpm/store
RUN mkdir -p /home/node/.cache && cp -a /root/.cache/pnpm /home/node/.cache/pnpm && chown -R 1000:1000 /home/node/.cache
COPY apps/platform/build-tooling/runner.mjs /opt/build-tooling/runner.mjs
COPY apps/platform/build-tooling/astro-profile.mjs /opt/build-tooling/astro-profile.mjs
COPY apps/platform/migration-tooling/runner.mjs /opt/migration-tooling/runner.mjs
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
WORKDIR /workspace
ENTRYPOINT ["/usr/bin/tini", "-s", "--"]
CMD ["sleep", "infinity"]
