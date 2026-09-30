import { describe, expect, it } from "vitest";
import { checkSandboxVersionParity } from "../scripts/check-sandbox-version.ts";

describe("sandbox version parity and container bootstrap compatibility", () => {
  it("passes against current repository files", () => {
    const result = checkSandboxVersionParity();

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.details.hostSandboxVersion).toBe("0.13.0-next.751.1");
    expect(result.details.dockerSandboxVersion).toBe("0.13.0-next.751.1");
    expect(result.details.nodeImageTag).toBe("24.21.0-bookworm-slim");
    expect(result.details.dockerPnpmVersion).toBe("12.5.1");
    expect(result.details.rootPnpmVersion).toBe("12.5.1");
  });

  it("rejects an image that copies the Sandbox server without its process reaper", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "0.13.0-next.751.1" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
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
          "@cloudflare/sandbox": "0.14.0",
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
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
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
        'apps/platform/package.json specifies "@cloudflare/sandbox": "0.14.0"',
      ),
    );
    expect(result.errors).toContainEqual(
      expect.stringContaining(
        'apps/platform/Dockerfile copies "cloudflare/sandbox:0.13.0-next.751.1"',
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
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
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
          "@cloudflare/sandbox": "^0.13.0-next.751.1",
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
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
ENTRYPOINT ["/sandbox"]
`,
      skipFileExistenceChecks: true,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(
      expect.stringContaining("must be pinned to an exact version"),
    );
  });

  it("fails when Dockerfile does not copy Cloudflare Sandbox server binary", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: {
          "@cloudflare/sandbox": "0.13.0-next.751.1",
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
        dependencies: { "@cloudflare/sandbox": "0.13.0-next.751.1" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
`,
      skipFileExistenceChecks: true,
    });

    expect(unpinnedResult.ok).toBe(false);
    expect(unpinnedResult.errors).toContainEqual(
      expect.stringContaining("must be pinned to an exact Node version"),
    );

    const alpineResult = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "0.13.0-next.751.1" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-alpine
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
`,
      skipFileExistenceChecks: true,
    });

    expect(alpineResult.ok).toBe(false);
    expect(alpineResult.errors).toContainEqual(
      expect.stringContaining(
        "uses Alpine. Cloudflare Sandbox container server requires glibc",
      ),
    );
  });

  it("fails when Dockerfile Node major version diverges from root package.json engines", () => {
    const result = checkSandboxVersionParity({
      platformPkgJson: {
        dependencies: { "@cloudflare/sandbox": "0.13.0-next.751.1" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "22.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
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
        dependencies: { "@cloudflare/sandbox": "0.13.0-next.751.1" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.4.0 --activate
COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml
COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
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
        dependencies: { "@cloudflare/sandbox": "0.13.0-next.751.1" },
      },
      rootPkgJson: {
        packageManager: "pnpm@12.5.1",
        engines: { node: "24.x" },
      },
      dockerfileContent: `FROM node:24.21.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.5.1 --activate
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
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
