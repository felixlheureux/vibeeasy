import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Recursively find all files in dir matching a filter.
 */
function findFiles(dir, filter = () => true, fileList = []) {
  if (!existsSync(dir)) return fileList;
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === "node_modules" ||
        entry.name === ".git" ||
        entry.name === ".wrangler" ||
        entry.name === "dist"
      ) {
        continue;
      }
      findFiles(fullPath, filter, fileList);
    } else if (entry.isFile() && filter(fullPath)) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

/**
 * Extract import/export statements from file content.
 */
function extractImportSources(content) {
  const sources = [];
  // Match standard static imports and re-exports:
  // import ... from "source";
  // export ... from "source";
  // import("source");
  const regex =
    /(?:import|export)\s+(?:[\s\S]*?from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const src = match[1] ?? match[2];
    if (src) sources.push(src);
  }
  return sources;
}

/**
 * Enforces VibeEasy architecture rules and boundaries:
 * 1. Platform product domains do not import apps/auth implementation or Better Auth server.
 * 2. Public protocol does not import platform/internal/provider modules or database.
 * 3. Only apps/platform/src/sandbox/ may import @cloudflare/sandbox.
 * 4. Deployments does not import IDE workspace service/internals.
 * 5. Transports (projects/http.ts, ide/http.ts, projects/mcp.ts, ide/mcp.ts) do not import database directly.
 * 6. Legacy apps/platform/src/apps/ domain directory is forbidden.
 */
export function checkArchitecture(options = {}) {
  const rootDir = options.rootDir ?? defaultRoot;
  const errors = [];
  const details = {
    checkedFilesCount: 0,
    enforcedRules: [],
  };

  const platformSrc = join(rootDir, "apps/platform/src");
  const protocolSrc = join(rootDir, "packages/protocol/src");

  // Check forbidden legacy domain directory
  const legacyAppsDomain = join(platformSrc, "apps");
  if (existsSync(legacyAppsDomain)) {
    errors.push(
      "Legacy domain directory apps/platform/src/apps/ must not exist; domain was migrated to apps/platform/src/projects/",
    );
  }

  // 1. Platform must not import apps/auth or @vibeeasy/auth
  if (existsSync(platformSrc)) {
    const platformFiles = findFiles(
      platformSrc,
      (p) => (p.endsWith(".ts") || p.endsWith(".js")) && !p.includes(".test."),
    );
    details.checkedFilesCount += platformFiles.length;

    for (const file of platformFiles) {
      const content = readFileSync(file, "utf8");
      const imports = extractImportSources(content);
      const relPath = relative(rootDir, file);

      for (const imp of imports) {
        let isAuthImport =
          imp.includes("apps/auth") ||
          imp === "@vibeeasy/auth" ||
          imp.startsWith("@vibeeasy/auth/");

        if (!isAuthImport && imp.startsWith(".")) {
          const resolved = resolve(dirname(file), imp);
          const relFromRoot = relative(rootDir, resolved);
          if (relFromRoot.startsWith("apps/auth") || relFromRoot.startsWith("apps/auth/")) {
            isAuthImport = true;
          }
        }

        if (isAuthImport) {
          errors.push(
            `Forbidden auth boundary import in ${relPath}: imports "${imp}"`,
          );
        }

        // Product domains (projects, ide, deployments) must not import better-auth
        const isProductDomain =
          relPath.startsWith("apps/platform/src/projects/") ||
          relPath.startsWith("apps/platform/src/ide/") ||
          relPath.startsWith("apps/platform/src/deployments/");

        if (isProductDomain) {
          if (imp === "better-auth" || imp.startsWith("better-auth/")) {
            errors.push(
              `Product domain ${relPath} must not import Better Auth implementation: imports "${imp}"`,
            );
          }
          if (imp === "@better-auth/mcp" || imp.startsWith("@better-auth/")) {
            errors.push(
              `Product domain ${relPath} must not import Better Auth MCP/adapter: imports "${imp}"`,
            );
          }
        }

        // Only sandbox adapter may import @cloudflare/sandbox
        const isSandboxAdapter = relPath.startsWith(
          "apps/platform/src/sandbox/",
        );
        if (!isSandboxAdapter && imp.startsWith("@cloudflare/sandbox")) {
          errors.push(
            `Module ${relPath} must not import @cloudflare/sandbox directly; only apps/platform/src/sandbox/ may consume it: imports "${imp}"`,
          );
        }

        // Deployments must not import IDE
        if (
          relPath.startsWith("apps/platform/src/deployments/") &&
          (imp.includes("/ide/") || imp.startsWith("../ide"))
        ) {
          errors.push(
            `Deployments domain ${relPath} must not depend on IDE domain: imports "${imp}"`,
          );
        }

        // Transports must not import @vibeeasy/db or drizzle-orm directly
        const isTransport =
          relPath.endsWith("/http.ts") ||
          relPath.endsWith("/mcp.ts") ||
          relPath.startsWith("apps/platform/src/mcp/tools/");

        if (
          isTransport &&
          (imp === "@vibeeasy/db" ||
            imp.startsWith("@vibeeasy/db/") ||
            imp === "drizzle-orm" ||
            imp.startsWith("drizzle-orm/"))
        ) {
          errors.push(
            `Transport module ${relPath} must not import database directly: imports "${imp}"`,
          );
        }
      }
    }
  }

  // 2. Protocol must remain pure cross-runtime contracts
  if (existsSync(protocolSrc)) {
    const protocolFiles = findFiles(
      protocolSrc,
      (p) => (p.endsWith(".ts") || p.endsWith(".js")) && !p.includes(".test."),
    );
    details.checkedFilesCount += protocolFiles.length;

    for (const file of protocolFiles) {
      const content = readFileSync(file, "utf8");
      const imports = extractImportSources(content);
      const relPath = relative(rootDir, file);

      for (const imp of imports) {
        if (
          imp.startsWith("@cloudflare/") ||
          imp === "@vibeeasy/db" ||
          imp.startsWith("@vibeeasy/db/") ||
          imp === "drizzle-orm" ||
          imp.startsWith("drizzle-orm/") ||
          imp.includes("apps/") ||
          imp.startsWith("node:")
        ) {
          errors.push(
            `Protocol module ${relPath} must remain pure cross-runtime; forbidden import: "${imp}"`,
          );
        }
      }
    }
  }

  details.enforcedRules = [
    "No apps/auth imports in platform",
    "No better-auth server imports in product domains (projects, ide, deployments)",
    "No @cloudflare/sandbox imports outside apps/platform/src/sandbox/",
    "No IDE imports in deployments",
    "No database imports in transports",
    "No runtime/provider/database imports in packages/protocol",
    "No legacy apps/platform/src/apps/ directory",
  ];

  return {
    ok: errors.length === 0,
    errors,
    details,
  };
}

// Direct CLI invocation
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  console.log("\n📐 Checking VibeEasy Architecture & Module Boundaries...\n");
  const result = checkArchitecture();

  if (!result.ok) {
    console.error("❌ Architecture boundary violations found:\n");
    for (const error of result.errors) {
      console.error(`  - ${error}`);
    }
    console.error("");
    process.exit(1);
  }

  for (const rule of result.details.enforcedRules) {
    console.log(`  ✅ ${rule}`);
  }
  console.log(`\nChecked ${result.details.checkedFilesCount} source files.`);
  console.log("\n✅ All architecture boundaries verified successfully.\n");
  process.exit(0);
}
