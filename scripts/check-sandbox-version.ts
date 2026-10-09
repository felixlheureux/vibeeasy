import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

type PackageInfo = {
  dependencies?: Record<string, string>;
  engines?: { node?: string };
  packageManager?: string;
};

type CheckOptions = {
  rootDir?: string;
  platformPkgJson?: PackageInfo;
  rootPkgJson?: PackageInfo;
  dockerfileContent?: string;
  buildsDockerfileContent?: string;
  skipFileExistenceChecks?: boolean;
};

/**
 * Checks version parity and bootstrap reproducibility between:
 * 1. apps/platform/package.json @cloudflare/sandbox host SDK
 * 2. apps/platform/Dockerfile cloudflare/sandbox container binary
 * 3. Root package.json engines.node and Dockerfile base image
 * 4. Root package.json packageManager and Dockerfile pnpm activation
 * 5. Starter and retained App/Basic dependency cache inputs
 * 6. Tini subreaper + long-lived native bootstrap + process-control utilities
 */
export function checkSandboxVersionParity(options: CheckOptions = {}) {
  const rootDir = options.rootDir ?? defaultRoot;
  const errors = [];
  const details: Record<string, string | undefined> = {};

  // 1. Read files (allow injection for unit testing)
  let platformPkg: PackageInfo;
  let rootPkg: PackageInfo;
  let dockerfileContent: string;

  try {
    if (options.platformPkgJson) {
      platformPkg = options.platformPkgJson;
    } else {
      const platformPkgPath = resolve(rootDir, "apps/platform/package.json");
      platformPkg = JSON.parse(readFileSync(platformPkgPath, "utf8"));
    }
  } catch (err) {
    errors.push(`Failed to read apps/platform/package.json: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, errors, details };
  }

  try {
    if (options.rootPkgJson) {
      rootPkg = options.rootPkgJson;
    } else {
      const rootPkgPath = resolve(rootDir, "package.json");
      rootPkg = JSON.parse(readFileSync(rootPkgPath, "utf8"));
    }
  } catch (err) {
    errors.push(`Failed to read root package.json: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, errors, details };
  }

  try {
    if (options.dockerfileContent !== undefined) {
      dockerfileContent = options.dockerfileContent;
    } else {
      const dockerfilePath = resolve(rootDir, "apps/platform/Dockerfile");
      dockerfileContent = readFileSync(dockerfilePath, "utf8");
    }
  } catch (err) {
    errors.push(`Failed to read apps/platform/Dockerfile: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, errors, details };
  }

  // 2. Check Sandbox version parity
  const hostSandboxVersion = platformPkg.dependencies?.["@cloudflare/sandbox"];
  details.hostSandboxVersion = hostSandboxVersion;

  if (!hostSandboxVersion) {
    errors.push('apps/platform/package.json is missing required dependency "@cloudflare/sandbox"');
  } else if (/^[\^~><]/.test(hostSandboxVersion)) {
    errors.push(
      `apps/platform/package.json "@cloudflare/sandbox" must be pinned to an exact version (found "${hostSandboxVersion}")`,
    );
  }

  const sandboxCopyMatch = dockerfileContent.match(
    /COPY\s+--from=(?:docker\.io\/)?cloudflare\/sandbox:([^\s@]+)(?:@sha256:([0-9a-f]{64}))?\s+\/usr\/local\/bin\/sandbox-shim\s+\/usr\/local\/bin\/sandbox-shim/,
  );

  if (!sandboxCopyMatch) {
    errors.push(
      'apps/platform/Dockerfile does not contain expected COPY instruction for Cloudflare Sandbox shim: ' +
        'COPY --from=docker.io/cloudflare/sandbox:<version>@sha256:<digest> /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim',
    );
  } else {
    const dockerSandboxVersion = sandboxCopyMatch[1];
    details.dockerSandboxVersion = dockerSandboxVersion;
    details.shimDigest = sandboxCopyMatch[2];
    // Verified published linux/amd64 1.0.0 artifact. Update only after research
    // and image smoke verification; a version-looking tag alone isn't identity.
    const verifiedShim = "5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06";
    if (dockerSandboxVersion !== "1.0.0" || sandboxCopyMatch[2] !== verifiedShim)
      errors.push("Sandbox shim must use the verified 1.0.0 image digest");

    if (hostSandboxVersion && hostSandboxVersion !== dockerSandboxVersion) {
      errors.push(
        `Sandbox version mismatch: apps/platform/package.json specifies "@cloudflare/sandbox": "${hostSandboxVersion}", ` +
          `but apps/platform/Dockerfile copies "cloudflare/sandbox:${dockerSandboxVersion}". ` +
          "Host package and sandbox-shim must have exact version parity.",
      );
    }
  }

  if (!/^\s+tini\s*\\\s*$/m.test(dockerfileContent)) {
    errors.push("apps/platform/Dockerfile must install tini for Sandbox process reaping");
  }
  if (!/^ENTRYPOINT\s+\["\/usr\/bin\/tini",\s*"-s",\s*"--"\]\s*$/m.test(dockerfileContent)) {
    errors.push("apps/platform/Dockerfile must run the native main process under tini with subreaper support");
  }
  if (!/^CMD\s+\["sleep",\s*"infinity"\]\s*$/m.test(dockerfileContent))
    errors.push("apps/platform/Dockerfile must use the long-lived native sleep bootstrap");
  for (const utility of ["coreutils", "util-linux", "procps"]) {
    if (!dockerfileContent.split("\n").some((line) => line.trim() === `${utility} \\`))
      errors.push(`apps/platform/Dockerfile must install ${utility} for process control`);
  }
  if (/^EXPOSE\s/m.test(dockerfileContent) || dockerfileContent.includes("/container-server/sandbox"))
    errors.push("apps/platform/Dockerfile must not retain the legacy Sandbox daemon or exposed ports");

  // 3. Check Node base image policy
  const nodeFromMatch = dockerfileContent.match(/^FROM\s+node:([^\s]+)/m);
  if (!nodeFromMatch?.[1]) {
    errors.push('apps/platform/Dockerfile does not declare a "FROM node:<version>" base image');
  } else {
    const nodeTag = nodeFromMatch[1];
    details.nodeImageTag = nodeTag;

    // Check exact pinned version (e.g. 24.21.0-bookworm-slim)
    if (!/^\d+\.\d+\.\d+/.test(nodeTag)) {
      errors.push(
        `Dockerfile base image "node:${nodeTag}" must be pinned to an exact Node version (e.g., "node:24.21.0-bookworm-slim")`,
      );
    }

    if (nodeTag.includes("alpine")) {
      errors.push(
        `Dockerfile base image "node:${nodeTag}" uses Alpine. Cloudflare Sandbox shim requires glibc (e.g., bookworm-slim).`,
      );
    }

    const nodeMajorMatch = nodeTag.match(/^(\d+)/);
    const dockerNodeMajor = nodeMajorMatch ? nodeMajorMatch[1] : null;

    const rootEngineNode = rootPkg.engines?.node;
    if (rootEngineNode) {
      const rootMajorMatch = rootEngineNode.match(/^(\d+)/);
      const rootNodeMajor = rootMajorMatch ? rootMajorMatch[1] : null;

      if (dockerNodeMajor && rootNodeMajor && dockerNodeMajor !== rootNodeMajor) {
        errors.push(
          `Node major version mismatch: Dockerfile uses Node ${dockerNodeMajor} (${nodeTag}), ` +
            `but root package.json specifies engines.node "${rootEngineNode}".`,
        );
      }
    }
  }

  // 4. Check pnpm version parity
  const pnpmPrepareMatch = dockerfileContent.match(/corepack\s+prepare\s+pnpm@([^\s]+)\s+--activate/);
  if (!pnpmPrepareMatch) {
    errors.push('apps/platform/Dockerfile is missing "corepack prepare pnpm@<version> --activate"');
  } else {
    const dockerPnpmVersion = pnpmPrepareMatch[1];
    details.dockerPnpmVersion = dockerPnpmVersion;

    const rootPackageManager = rootPkg.packageManager;
    if (!rootPackageManager) {
      errors.push('Root package.json is missing "packageManager" declaration');
    } else {
      const rootPnpmMatch = rootPackageManager.match(/^pnpm@([^\s]+)$/);
      if (!rootPnpmMatch) {
        errors.push(`Root package.json packageManager is not a valid pnpm specifier: "${rootPackageManager}"`);
      } else {
        const rootPnpmVersion = rootPnpmMatch[1];
        details.rootPnpmVersion = rootPnpmVersion;

        if (dockerPnpmVersion !== rootPnpmVersion) {
          errors.push(
            `pnpm version mismatch: root package.json specifies "${rootPackageManager}", ` +
              `but Dockerfile activates "pnpm@${dockerPnpmVersion}".`,
          );
        }
      }
    }
  }

  // 5. Check starter lockfile prefetch inputs in Dockerfile & on filesystem
  if (!dockerfileContent.includes("COPY templates/starter/pnpm-lock.yaml /tmp/starter/pnpm-lock.yaml")) {
    errors.push('apps/platform/Dockerfile must copy "templates/starter/pnpm-lock.yaml" for dependency prefetching');
  }
  if (!dockerfileContent.includes("COPY templates/starter/pnpm-workspace.yaml /tmp/starter/pnpm-workspace.yaml")) {
    errors.push('apps/platform/Dockerfile must copy "templates/starter/pnpm-workspace.yaml" for dependency prefetching');
  }

  if (!options.skipFileExistenceChecks) {
    const starterLockPath = resolve(rootDir, "templates/starter/pnpm-lock.yaml");
    if (!existsSync(starterLockPath)) {
      errors.push("Missing required starter lockfile: templates/starter/pnpm-lock.yaml");
    } else if (statSync(starterLockPath).size === 0) {
      errors.push("Starter lockfile is empty: templates/starter/pnpm-lock.yaml");
    }

    const starterWorkspacePath = resolve(rootDir, "templates/starter/pnpm-workspace.yaml");
    if (!existsSync(starterWorkspacePath)) {
      errors.push("Missing required starter workspace file: templates/starter/pnpm-workspace.yaml");
    } else if (statSync(starterWorkspacePath).size === 0) {
      errors.push("Starter workspace file is empty: templates/starter/pnpm-workspace.yaml");
    }
  }

  // Both disposable runtime targets must cache the immutable App and Basic, including
  // pnpm's registry policy metadata. Authoring source is not the cache authority.
  const appInputs = [
    "COPY apps/platform/src/projects/templates/app-v1.json /tmp/app-v1.json",
    "COPY apps/platform/src/projects/templates/basic-v1.json /tmp/basic-v1.json",
    "node /tmp/prefetch-app.mjs /tmp/basic-v1.json",
    "COPY apps/platform/src/projects/templates/game-v1.json /tmp/game-v1.json",
    "node /tmp/prefetch-app.mjs /tmp/game-v1.json",
    "COPY apps/platform/src/projects/templates/website-v1.json /tmp/website-v1.json",
    "node /tmp/prefetch-app.mjs /tmp/website-v1.json",
    "COPY apps/platform/image-tooling/prefetch-app.mjs /tmp/prefetch-app.mjs",
    "RUN node /tmp/prefetch-app.mjs /tmp/app-v1.json",
  ];
  try {
    const buildsDockerfile = options.buildsDockerfileContent ??
      readFileSync(resolve(rootDir, "apps/platform/Builds.Dockerfile"), "utf8");
    for (const [name, content] of [
      ["Dockerfile", dockerfileContent],
      ["Builds.Dockerfile", buildsDockerfile],
    ]) {
      for (const input of appInputs) {
        if (!content?.includes(input))
          errors.push(`apps/platform/${name} must prefetch the retained App/Basic with: ${input}`);
      }
    }
  } catch (error) {
    errors.push(`Failed to check retained App cache inputs: ${error instanceof Error ? error.message : String(error)}`);
  }

  return {
    ok: errors.length === 0,
    errors,
    details,
  };
}

// Direct CLI invocation
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  console.log("\n📦 Checking Cloudflare Sandbox Runtime Version Parity & Bootstrap Inputs...\n");
  const result = checkSandboxVersionParity();

  if (!result.ok) {
    console.error("❌ Sandbox version parity check failed:\n");
    for (const error of result.errors) {
      console.error(`  - ${error}`);
    }
    console.error("");
    process.exit(1);
  }

  console.log(`  ✅ Sandbox package & Shim: ${result.details.hostSandboxVersion}`);
  console.log(`  ✅ Node Base Image: node:${result.details.nodeImageTag}`);
  console.log(`  ✅ Corepack pnpm: ${result.details.dockerPnpmVersion}`);
  console.log("  ✅ Native main process and process-control bootstrap verified.");
  console.log("  ✅ Starter and retained App/Basic prefetch inputs verified.");
  console.log("\n✅ All Sandbox version parity & reproducibility checks passed.\n");
  process.exit(0);
}
