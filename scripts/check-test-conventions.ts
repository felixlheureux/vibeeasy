import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Recursively find all files in dir matching a filter.
 */
function findFiles(dir: string, filter: (path: string) => boolean = () => true, fileList: string[] = []): string[] {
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
 * Checks repository testing architecture and conventions:
 * 1. no test/cloud active path references
 * 2. *.cloud.test.ts only under tests/cloud
 * 3. cloud tests excluded from ordinary test/check selectors
 * 4. runtime tests not included by Node unit/integration selectors
 * 5. integration tests not included by unit selector
 * 6. no .env.test cloud convention
 * 7. raw VIBEEASY_CLOUD_TEST_* process.env reads only in tests/cloud/config.ts
 * 8. no obvious real-cloud provider credential references in ordinary platform tests
 */
export function checkTestConventions(options: { rootDir?: string } = {}) {
  const rootDir = options.rootDir ?? defaultRoot;
  const errors = [];
  const details = {
    cloudTestFiles: [] as string[],
    checkedPackages: [] as string[],
  };

  // 1. No test/cloud active path references in docs, scripts, apps, packages, config, templates
  const activeDocFiles = findFiles(
    join(rootDir, "docs"),
    (p) => p.endsWith(".md") && !p.includes("/docs/archive/"),
  );
  const codeFilesToScan = [
    ...activeDocFiles,
    ...findFiles(
      join(rootDir, "scripts"),
      (p) =>
        (p.endsWith(".mjs") || p.endsWith(".ts")) &&
        !p.includes("scripts/check-test-conventions.ts"),
    ),
    ...findFiles(join(rootDir, "config"), (p) => p.endsWith(".js") || p.endsWith(".ts")),
    ...findFiles(join(rootDir, "apps"), (p) => p.endsWith(".ts") || p.endsWith(".json") || p.endsWith(".jsonc")),
    ...findFiles(join(rootDir, "packages"), (p) => p.endsWith(".ts") || p.endsWith(".json")),
    ...findFiles(join(rootDir, "templates"), (p) => p.endsWith(".ts") || p.endsWith(".json") || p.endsWith(".jsonc")),
    join(rootDir, "package.json"),
  ];

  for (const file of codeFilesToScan) {
    if (!existsSync(file)) continue;
    const content = readFileSync(file, "utf8");
    // Look for test/cloud (singular) path references
    const matches = content.match(/(['"`\s/=])test\/cloud([/'"`\s])/g);
    if (matches) {
      errors.push(
        `Stale singular test/cloud path reference found in ${relative(rootDir, file)}: ${matches.map((m) => m.trim()).join(", ")}`,
      );
    }
  }

  // 2. *.cloud.test.ts only under tests/cloud
  const allCloudTests = findFiles(rootDir, (p) => p.endsWith(".cloud.test.ts"));
  details.cloudTestFiles = allCloudTests.map((p) => relative(rootDir, p));
  for (const cloudTest of allCloudTests) {
    const rel = relative(rootDir, cloudTest);
    if (!rel.startsWith("tests/cloud/")) {
      errors.push(`*.cloud.test.ts found outside tests/cloud/: ${rel}`);
    }
  }

  // 3. Cloud tests excluded from ordinary test/check selectors
  const rootPkgPath = join(rootDir, "package.json");
  if (existsSync(rootPkgPath)) {
    const rootPkg = JSON.parse(readFileSync(rootPkgPath, "utf8"));
    const testScript = rootPkg.scripts?.test ?? "";
    const checkScript = rootPkg.scripts?.check ?? "";
    if (testScript.includes("test:cloud") || testScript.includes(".cloud.test.ts")) {
      errors.push("Root 'test' script must not discover or execute cloud tests");
    }
    if (checkScript.includes("test:cloud") || checkScript.includes(".cloud.test.ts")) {
      errors.push("Root 'check' script must not discover or execute cloud tests");
    }
    for (const [name, script] of Object.entries(rootPkg.scripts ?? {})) {
      if (["test", "check"].includes(name) && typeof script === "string" &&
          (script.includes("test:llm:") || script.includes(".llm.test.ts"))) {
        errors.push(`Root '${name}' script must not execute local LLM acceptance`);
      }
    }
    details.checkedPackages.push("root");
  }

  const llmTests = findFiles(rootDir, (p) => p.endsWith(".llm.test.ts"));
  for (const file of llmTests) {
    if (!relative(rootDir, file).startsWith("tests/llm-mcp/")) {
      errors.push(`*.llm.test.ts found outside tests/llm-mcp/: ${relative(rootDir, file)}`);
    }
  }

  const platformPkgPath = join(rootDir, "apps/platform/package.json");
  if (existsSync(platformPkgPath)) {
    const platformPkg = JSON.parse(readFileSync(platformPkgPath, "utf8"));
    const unitScript = platformPkg.scripts?.["test:unit"] ?? "";
    const integrationScript = platformPkg.scripts?.["test:integration"] ?? "";
    const runtimeScript = platformPkg.scripts?.["test:runtime"] ?? "";
    const testScript = platformPkg.scripts?.test ?? "";

    if (testScript.includes("cloud") || unitScript.includes("cloud")) {
      errors.push("apps/platform 'test' or 'test:unit' script references cloud tests");
    }

    // 4 & 5. Selection semantics
    // Unit script should select src, not integration or runtime tests
    if (unitScript.includes("integration") && !unitScript.includes("--exclude")) {
      errors.push("apps/platform 'test:unit' includes integration tests");
    }
    if (unitScript.includes("runtime") && !unitScript.includes("--exclude")) {
      errors.push("apps/platform 'test:unit' includes runtime tests");
    }

    // Integration config should include tests/integration
    const integrationConfigPath = join(rootDir, "apps/platform/vitest.integration.config.ts");
    if (existsSync(integrationConfigPath)) {
      const integrationConfig = readFileSync(integrationConfigPath, "utf8");
      if (integrationConfig.includes(".runtime.test.ts")) {
        errors.push("vitest.integration.config.ts must not include runtime tests");
      }
      if (!integrationConfig.includes("tests/integration/")) {
        errors.push("vitest.integration.config.ts must target tests/integration/");
      }
    }

    // Runtime config should include tests/runtime
    const runtimeConfigPath = join(rootDir, "apps/platform/vitest.runtime.config.ts");
    if (existsSync(runtimeConfigPath)) {
      const runtimeConfig = readFileSync(runtimeConfigPath, "utf8");
      if (runtimeConfig.includes(".integration.test.ts")) {
        errors.push("vitest.runtime.config.ts must not include integration tests");
      }
      if (!runtimeConfig.includes("tests/runtime/")) {
        errors.push("vitest.runtime.config.ts must target tests/runtime/");
      }
    }

    details.checkedPackages.push("apps/platform");
  }

  // 6. No .env.test cloud convention
  if (existsSync(join(rootDir, ".env.test"))) {
    errors.push("Forbidden file .env.test exists; cloud acceptance must use .env.cloud only");
  }

  // 7. raw VIBEEASY_CLOUD_TEST_* process.env reads only in tests/cloud/config.ts
  const allSourceFiles = findFiles(
    rootDir,
    (p) =>
      (p.endsWith(".ts") || p.endsWith(".js") || p.endsWith(".mjs")) &&
      !p.includes("tests/cloud/config.ts") &&
      !p.includes("scripts/check-test-conventions.ts") &&
      !p.includes("tests/test-conventions.test.ts") &&
      !p.includes("tests/config/"),
  );

  for (const file of allSourceFiles) {
    const content = readFileSync(file, "utf8");
    if (/process\.env\.VIBEEASY_CLOUD_TEST_|process\.env\[['"]VIBEEASY_CLOUD_TEST_/.test(content)) {
      errors.push(
        `Raw process.env.VIBEEASY_CLOUD_TEST_* read found outside tests/cloud/config.ts: ${relative(rootDir, file)}`,
      );
    }
  }

  // 8. No obvious real-cloud provider credential references in ordinary platform tests
  const platformTestFiles = [
    ...findFiles(join(rootDir, "apps/platform/src"), (p) => p.endsWith(".test.ts")),
    ...findFiles(join(rootDir, "apps/platform/tests"), (p) => p.endsWith(".test.ts")),
  ];

  for (const file of platformTestFiles) {
    const content = readFileSync(file, "utf8");
    if (content.includes("VIBEEASY_CLOUD_TEST_")) {
      errors.push(
        `Ordinary platform test references VIBEEASY_CLOUD_TEST_: ${relative(rootDir, file)}`,
      );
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
  console.log("\n🧪 Checking Testing Architecture & Conventions...\n");
  const result = checkTestConventions();

  if (!result.ok) {
    console.error("❌ Testing architecture & convention checks failed:\n");
    for (const error of result.errors) {
      console.error(`  - ${error}`);
    }
    console.error("");
    process.exit(1);
  }

  console.log(`  ✅ All cloud tests located in tests/cloud/ (${result.details.cloudTestFiles.length} files)`);
  console.log("  ✅ No active stale 'test/cloud' singular path references");
  console.log("  ✅ Selection boundaries verified for unit, integration, runtime, and cloud suites");
  console.log("  ✅ .env.cloud is sole local cloud test convention (no .env.test)");
  console.log("  ✅ Raw VIBEEASY_CLOUD_TEST_* reads confined exclusively to tests/cloud/config.ts");
  console.log("  ✅ Platform ordinary tests free of real-cloud credentials/selectors");
  console.log("\n✅ All testing architecture & convention checks passed.\n");
  process.exit(0);
}
