import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkSandboxVersionParity } from "../scripts/check-sandbox-version.ts";

describe("sandbox version parity and container bootstrap compatibility", () => {
  it("rejects either runtime image losing immutable App dependency prefetch", () => {
    for (const name of ["Dockerfile", "Builds.Dockerfile"] as const) {
      const content = readFileSync(new URL(`../apps/platform/${name}`, import.meta.url), "utf8");
      const changed = content.replace("RUN node /tmp/prefetch-app.mjs /tmp/app-v1.json", "RUN true");
      const result = checkSandboxVersionParity(name === "Dockerfile"
        ? { dockerfileContent: changed }
        : { buildsDockerfileContent: changed });
      expect(result.errors).toContainEqual(expect.stringContaining(`apps/platform/${name} must prefetch the retained App`));
    }
  });
  it("rejects either runtime image losing immutable Basic dependency prefetch", () => {
    for (const name of ["Dockerfile", "Builds.Dockerfile"] as const) {
      const content = readFileSync(new URL(`../apps/platform/${name}`, import.meta.url), "utf8");
      for (const input of ["COPY apps/platform/src/projects/templates/basic-v1.json /tmp/basic-v1.json", "node /tmp/prefetch-app.mjs /tmp/basic-v1.json"]) {
        const changed = content.replace(input, "true");
        const result = checkSandboxVersionParity(name === "Dockerfile" ? { dockerfileContent: changed } : { buildsDockerfileContent: changed });
        expect(result.ok).toBe(false);
        expect(result.errors).toContainEqual(expect.stringContaining(input));
      }
    }
  });
  it("rejects either runtime image losing immutable Website dependency prefetch", () => {
    for (const name of ["Dockerfile", "Builds.Dockerfile"] as const) {
      const content = readFileSync(new URL(`../apps/platform/${name}`, import.meta.url), "utf8");
      for (const input of ["COPY apps/platform/src/projects/templates/website-v1.json /tmp/website-v1.json", "node /tmp/prefetch-app.mjs /tmp/website-v1.json", "COPY apps/platform/src/projects/templates/game-v1.json /tmp/game-v1.json", "node /tmp/prefetch-app.mjs /tmp/game-v1.json"]) {
        const changed = content.replace(input, "true");
        const result = checkSandboxVersionParity(name === "Dockerfile" ? { dockerfileContent: changed } : { buildsDockerfileContent: changed });
        expect(result.ok).toBe(false);
        expect(result.errors).toContainEqual(expect.stringContaining(input));
      }
    }
  });
  it("rejects a matching version tag with a substituted or missing shim digest", () => {
    const dockerfile = readFileSync(new URL("../apps/platform/Dockerfile", import.meta.url), "utf8");
    for (const replacement of ["", `@sha256:${"0".repeat(64)}`]) {
      const result = checkSandboxVersionParity({
        dockerfileContent: dockerfile.replace(/@sha256:[0-9a-f]{64}/, replacement),
      });
      expect(result.errors).toContain("Sandbox shim must use the verified 1.0.0 image digest");
    }
  });

  it("rejects a native image without its long-lived bootstrap or process-control utilities", () => {
    const dockerfile = readFileSync(new URL("../apps/platform/Dockerfile", import.meta.url), "utf8");
    const result = checkSandboxVersionParity({
      dockerfileContent: dockerfile.replace('CMD ["sleep", "infinity"]', '').replace('    util-linux \\\n', ''),
    });
    expect(result.errors).toContainEqual(expect.stringContaining("long-lived native sleep bootstrap"));
    expect(result.errors).toContainEqual(expect.stringContaining("install util-linux"));
  });
  it("passes against current repository files", () => {
    const result = checkSandboxVersionParity();

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.details.hostSandboxVersion).toBe("1.0.0");
    expect(result.details.dockerSandboxVersion).toBe("1.0.0");
    expect(result.details.nodeImageTag).toBe("24.21.0-bookworm-slim");
    expect(result.details.dockerPnpmVersion).toBe("12.5.1");
    expect(result.details.rootPnpmVersion).toBe("12.5.1");
  });

  it("rejects an image that copies the Sandbox shim without its process reaper", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "1.0.0" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
ENTRYPOINT ["/sandbox"]
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(expect.stringContaining("install tini"));
    expect(result.errors).toContainEqual(expect.stringContaining("under tini"));
  });

  it("fails when @cloudflare/sandbox versions diverge between package.json and Dockerfile", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: {
          "@cloudflare/sandbox": "1.0.1",
        },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
ENTRYPOINT ["/sandbox"]
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(
      expect.stringContaining("Sandbox version mismatch"),
    );
    expect(result.errors).toContainEqual(
      expect.stringContaining(
        'apps/platform/package.json specifies "@cloudflare/sandbox": "1.0.1"',
      ),
    );
    expect(result.errors).toContainEqual(
      expect.stringContaining(
        'apps/platform/Dockerfile copies "cloudflare/sandbox:1.0.0"',
      ),
    );
  });

  it("fails when @cloudflare/sandbox dependency is missing in platform package.json", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: {},
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
ENTRYPOINT ["/sandbox"]
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(
      'apps/platform/package.json is missing required dependency "@cloudflare/sandbox"',
    );
  });

  it("fails when @cloudflare/sandbox is not pinned to an exact version", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: {
          "@cloudflare/sandbox": "^1.0.0",
        },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
ENTRYPOINT ["/sandbox"]
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(
      expect.stringContaining("must be pinned to an exact version"),
    );
  });

  it("fails when Dockerfile does not copy Cloudflare Sandbox shim binary", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: {
          "@cloudflare/sandbox": "1.0.0",
        },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
ENTRYPOINT ["/bin/bash"]
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(
      expect.stringContaining(
        "apps/platform/Dockerfile does not contain expected COPY instruction",
      ),
    );
  });

  it("fails when Dockerfile base image is unpinned or uses alpine", () => {
    const unpinnedResult = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "1.0.0" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
`,
      skipFileExistenceChecks: true,
    });

    expect(unpinnedResult.ok).toBe(false);
    expect(unpinnedResult.errors).toContainEqual(
      expect.stringContaining("must be pinned to an exact Node version"),
    );

    const alpineResult = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "1.0.0" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-alpine
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
`,
      skipFileExistenceChecks: true,
    });

    expect(alpineResult.ok).toBe(false);
    expect(alpineResult.errors).toContainEqual(
      expect.stringContaining(
        "uses Alpine. Cloudflare Sandbox shim requires glibc",
      ),
    );
  });

  it("fails when Dockerfile Node major version diverges from root package.json engines", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "1.0.0" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "22.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(
      expect.stringContaining(
        'Node major version mismatch: Dockerfile uses Node 24 (24.21.0-bookworm-slim), but root package.json specifies engines.node "22.x"',
      ),
    );
  });

  it("fails when pnpm version diverges between package.json and Dockerfile", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "1.0.0" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.4.0 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(
      expect.stringContaining(
        'pnpm version mismatch: root package.json specifies "pnpm@12.5.1", but Dockerfile activates "pnpm@12.4.0"',
      ),
    );
  });

  it("fails when Dockerfile does not copy starter lockfile prefetch inputs", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "1.0.0" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY --from=docker.io/cloudflare/sandbox:1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(
      'apps/platform/Dockerfile must copy "templates/starter/pnpm-lock.yaml" for dependency prefetching',
    );
    expect(result.errors).toContainEqual(
      'apps/platform/Dockerfile must copy "templates/starter/pnpm-workspace.yaml" for dependency prefetching',
    );
  });
});
