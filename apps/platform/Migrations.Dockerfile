FROM node:24.21.0-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates tini && rm -rf /var/lib/apt/lists/*
COPY apps/platform/image-tooling/build-migration-inputs/package*.json /opt/image-tooling/build-migration-inputs/
RUN npm ci --prefix /opt/image-tooling/build-migration-inputs --ignore-scripts --no-audit --no-fund
COPY --chmod=0644 apps/platform/image-tooling/build-migration-inputs/input-schema.mts /opt/image-tooling/build-migration-inputs/input-schema.mts
COPY apps/platform/migration-tooling/package*.json /opt/vibeeasy-migrations/
RUN npm ci --prefix /opt/vibeeasy-migrations --ignore-scripts --no-audit --no-fund
COPY apps/platform/migration-tooling/runner.mts /opt/vibeeasy-migrations/runner.mts
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
WORKDIR /workspace
ENTRYPOINT ["/usr/bin/tini", "-s", "--"]
CMD ["sleep", "infinity"]
