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
  skipFileExistenceChecks?: boolean;
};

/**
 * Checks version parity and bootstrap reproducibility between:
 * 1. apps/platform/package.json @cloudflare/sandbox host SDK
 * 2. apps/platform/Dockerfile cloudflare/sandbox container binary
 * 3. Root package.json engines.node and Dockerfile base image
 * 4. Root package.json packageManager and Dockerfile pnpm activation
 * 5. Starter template lockfile prefetch inputs
 * 6. Tini subreaper bootstrap for supervised process completion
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
    /COPY\s+--from=(?:docker\.io\/)?(?:cloudflare\/sandbox):([^\s]+)\s+\/container-server\/sandbox\s+\/sandbox/,
  );

  if (!sandboxCopyMatch) {
    errors.push(
      'apps/platform/Dockerfile does not contain expected COPY instruction for Cloudflare Sandbox server: ' +
        'COPY --from=docker.io/cloudflare/sandbox:<version> /container-server/sandbox /sandbox',
    );
  } else {
    const dockerSandboxVersion = sandboxCopyMatch[1];
    details.dockerSandboxVersion = dockerSandboxVersion;

    if (hostSandboxVersion && hostSandboxVersion !== dockerSandboxVersion) {
      errors.push(
        `Sandbox version mismatch: apps/platform/package.json specifies "@cloudflare/sandbox": "${hostSandboxVersion}", ` +
          `but apps/platform/Dockerfile copies "cloudflare/sandbox:${dockerSandboxVersion}". ` +
          "Host SDK and container-server binary must have exact version parity.",
      );
    }
  }

  if (!/^\s+tini\s*\\\s*$/m.test(dockerfileContent)) {
    errors.push("apps/platform/Dockerfile must install tini for Sandbox process reaping");
  }
  if (!/^ENTRYPOINT\s+\["\/usr\/bin\/tini",\s*"-s",\s*"--",\s*"\/sandbox"\]\s*$/m.test(dockerfileContent)) {
    errors.push("apps/platform/Dockerfile must run /sandbox under tini with subreaper support");
  }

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
        `Dockerfile base image "node:${nodeTag}" uses Alpine. Cloudflare Sandbox container server requires glibc (e.g., bookworm-slim).`,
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

  console.log(`  ✅ Sandbox SDK & Container Server: ${result.details.hostSandboxVersion}`);
  console.log(`  ✅ Node Base Image: node:${result.details.nodeImageTag}`);
  console.log(`  ✅ Corepack pnpm: ${result.details.dockerPnpmVersion}`);
  console.log("  ✅ Tini subreaper entrypoint verified.");
  console.log("  ✅ Starter prefetch lockfile inputs verified.");
  console.log("\n✅ All Sandbox version parity & reproducibility checks passed.\n");
  process.exit(0);
}
