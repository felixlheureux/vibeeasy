import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as ts from "typescript";

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Recursively find all files in dir matching a filter.
 */
function findFiles(
  dir: string,
  filter: (path: string) => boolean = () => true,
  fileList: string[] = [],
): string[] {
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

/** Extract import/export statements from file content. */
function extractImportSources(content: string): string[] {
  const sources: string[] = [];
  const regex =
    /(?:import|export)\s+(?:[\s\S]*?from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (;;) {
    const match = regex.exec(content);
    if (!match) break;
    const src = match[1] ?? match[2];
    if (src) sources.push(src);
  }
  return sources;
}

const sourceExtension = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const declarationExtension = /\.d\.(?:ts|mts|cts)$/;
const protectedImageRoots = [
  "apps/platform/build-tooling",
  "apps/platform/image-tooling",
  "apps/platform/migration-tooling",
  "apps/platform/sandbox-native",
  "apps/platform/semantic",
] as const;

function isSourceFile(path: string) {
  return (
    sourceExtension.test(path) &&
    !declarationExtension.test(path) &&
    !/\.test\./.test(path)
  );
}

// Every retained JavaScript implementation has a named migration owner. Entries
// are exact paths: adding a neighbor or removing one without updating the policy
// is a check failure. Raw test workers remain test fixtures, not image tooling.
const legacyJavaScript = {
  "apps/platform/build-tooling/astro-profile.mjs": "534 build tooling",
  "apps/platform/build-tooling/runner.mjs": "534 build tooling",
  "apps/platform/image-tooling/prefetch-app.mjs": "534 image prefetch",
  "apps/platform/migration-tooling/runner.mjs": "533 migration tooling",
  "apps/platform/sandbox-native/command-owner.mjs":
    "532 native process tooling",
  "apps/platform/sandbox-native/file-pin.mjs": "532 native process tooling",
  "apps/platform/sandbox-native/guest-identity.mjs":
    "532 native process tooling",
  "apps/platform/sandbox-native/guest-launcher.mjs":
    "532 native process tooling",
  "apps/platform/sandbox-native/process-identity.mjs":
    "532 native process tooling",
  "apps/platform/sandbox-native/process-supervisor.mjs":
    "532 native process tooling",
  "apps/platform/semantic/diagnostics.mjs": "535 semantic tooling",
  "apps/platform/semantic/failure.mjs": "535 semantic tooling",
  "apps/platform/semantic/locations.mjs": "535 semantic tooling",
  "apps/platform/semantic/outline-server.mjs": "535 semantic tooling",
  "apps/platform/semantic/outline.mjs": "535 semantic tooling",
  "apps/platform/semantic/synchronization.mjs": "535 semantic tooling",
  "apps/platform/tests/runtime/workflow-proof-worker.js":
    "raw Worker test fixture",
  "apps/platform/tests/support/namespace-ownership.mjs":
    "native test proof fixture",
  "apps/auth/tests/runtime/oauth-consumer-worker.mjs":
    "raw OAuth Worker test fixture",
  "apps/auth/tests/runtime/oauth-origin-worker.mjs":
    "raw OAuth Worker test fixture",
} as const;

function checkedSourceErrors(
  rootDir: string,
  exceptions: Readonly<Record<string, string>>,
  checkStale: boolean,
): string[] {
  const errors: string[] = [];
  const roots = [
    "scripts",
    "config",
    "apps/auth",
    "apps/dispatch",
    "apps/platform",
    "apps/control-panel",
    "packages",
  ];
  for (const root of roots) {
    for (const file of findFiles(join(rootDir, root), (path) =>
      sourceExtension.test(path),
    )) {
      const path = relative(rootDir, file);
      if (declarationExtension.test(path) || /\.(?:ts|tsx|mts|cts)$/.test(path))
        continue;
      if (!Object.hasOwn(exceptions, path))
        errors.push(
          `Unchecked maintained source ${path}: use checked TypeScript in an invoked strict noEmit program`,
        );
    }
  }
  if (checkStale)
    for (const path of Object.keys(exceptions)) {
      if (!existsSync(join(rootDir, path)))
        errors.push(`Stale checked-source exception ${path}`);
    }
  return errors;
}

export function checkCheckedSourcePolicy(options: {
  rootDir: string;
  exceptions: Readonly<Record<string, string>>;
  checkStale?: boolean;
}) {
  return checkedSourceErrors(
    options.rootDir,
    options.exceptions,
    options.checkStale ?? true,
  );
}

function staticImports(path: string, content: string): string[] {
  const source = ts.createSourceFile(
    path,
    content,
    ts.ScriptTarget.Latest,
    true,
    /\.(?:tsx|jsx)$/.test(path)
      ? path.endsWith(".tsx")
        ? ts.ScriptKind.TSX
        : ts.ScriptKind.JSX
      : /\.(?:js|mjs|cjs)$/.test(path)
        ? ts.ScriptKind.JS
        : ts.ScriptKind.TS,
  );
  const imports: string[] = [];
  function visit(node: ts.Node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      imports.push(node.moduleSpecifier.text);
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      const argument = node.arguments[0];
      if (
        node.arguments.length === 1 &&
        argument &&
        ts.isStringLiteral(argument)
      )
        imports.push(argument.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return imports;
}

function invokedCompilerConfigs(rootDir: string): string[] {
  const rootPackage = join(rootDir, "package.json");
  const platformPackage = join(rootDir, "apps/platform/package.json");
  const graphPath = join(rootDir, "turbo.json");
  if (![rootPackage, platformPackage, graphPath].every(existsSync)) return [];
  const rootScripts =
    JSON.parse(readFileSync(rootPackage, "utf8")).scripts ?? {};
  const platformScripts =
    JSON.parse(readFileSync(platformPackage, "utf8")).scripts ?? {};
  const graph = JSON.parse(readFileSync(graphPath, "utf8")).tasks ?? {};
  if (
    !String(rootScripts.check).includes("check:repo") ||
    !graph["//#check:repo"]?.dependsOn?.includes("//#typecheck:tooling") ||
    !graph["//#typecheck:tooling"]?.dependsOn?.includes(
      "@vibeeasy/platform#typecheck",
    )
  )
    return [];
  const configs: string[] = [];
  for (const [base, command] of [
    [rootDir, rootScripts["typecheck:tooling"]],
    [join(rootDir, "apps/platform"), platformScripts.typecheck],
  ] as const) {
    for (const match of String(command ?? "").matchAll(
      /(?:^|\s)(?:tsc|corepack\s+pnpm\s+exec\s+tsc)\s+-p\s+([^\s;&]+)/g,
    ))
      if (match[1]) configs.push(resolve(base, match[1]));
    if (
      base !== rootDir &&
      /(?:^|\s)tsc\s+--noEmit(?:\s|$)/.test(String(command))
    )
      configs.push(join(base, "tsconfig.json"));
  }
  return configs;
}

function checkedImageTypeScriptErrors(rootDir: string): string[] {
  const protectedFiles = protectedImageRoots.flatMap((root) =>
    findFiles(
      join(rootDir, root),
      (path) =>
        /\.(?:ts|tsx|mts|cts)$/.test(path) && !declarationExtension.test(path),
    ),
  );
  if (protectedFiles.length === 0) return [];
  const configs = invokedCompilerConfigs(rootDir);
  const covered = new Set<string>();
  for (const config of configs) {
    const file = ts.readConfigFile(config, ts.sys.readFile);
    if (file.error) continue;
    const parsed = ts.parseJsonConfigFileContent(
      file.config,
      ts.sys,
      dirname(config),
      undefined,
      config,
    );
    if (
      parsed.errors.length ||
      !parsed.options.strict ||
      !parsed.options.noEmit
    )
      continue;
    const program = ts.createProgram(parsed.fileNames, parsed.options);
    for (const source of program.getSourceFiles())
      covered.add(resolve(source.fileName));
  }
  return protectedFiles
    .filter((path) => !covered.has(resolve(path)))
    .map(
      (path) =>
        `Unchecked image TypeScript ${relative(rootDir, path)}: include implementation in an invoked strict noEmit TypeScript program (declarations do not count)`,
    );
}

/** Dispatch may import only the code-owned cache policy from config. */
function dispatchConfigPolicyOnly(path: string, content: string): boolean {
  const source = ts.createSourceFile(
    path,
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  const declarations = source.statements.filter(
    (node): node is ts.ImportDeclaration =>
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text === "@vibeeasy/config",
  );
  return (
    declarations.length > 0 &&
    declarations.length ===
      staticImports(path, content).filter(
        (value) => value === "@vibeeasy/config",
      ).length &&
    declarations.every((node) => {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      return (
        !clause?.name &&
        bindings &&
        ts.isNamedImports(bindings) &&
        bindings.elements.length === 1 &&
        (bindings.elements[0]?.propertyName ?? bindings.elements[0]?.name)
          ?.text === "PRODUCTION_ROUTE_CACHE_TTL_SECONDS"
      );
    })
  );
}

/**
 * Enforces VibeEasy architecture rules and boundaries:
 * 1. Platform product domains do not import apps/auth implementation or Better Auth server.
 * 2. Shared contracts do not import platform/internal/provider modules or database.
 * 3. Only apps/platform/src/sandbox/ may import @cloudflare/sandbox.
 * 4. Deployments does not import IDE workspace service/internals.
 * 5. Transports do not import database directly.
 * 6. Legacy apps/platform/src/apps/ product-domain directory is forbidden.
 * 7. Active Project-domain/runtime code must use Project vocabulary and /workspace/project.
 */
export function checkArchitecture(options: { rootDir?: string } = {}) {
  const rootDir = options.rootDir ?? defaultRoot;
  const errors = [];
  const details = {
    checkedFilesCount: 0,
    enforcedRules: [] as string[],
  };

  const platformSrc = join(rootDir, "apps/platform/src");
  const contractsSrc = join(rootDir, "packages/contracts/src");
  const dbSchemaSrc = join(rootDir, "packages/db/src/schema");
  const panelDir = join(rootDir, "apps/control-panel");
  const panelSrc = join(panelDir, "src");
  errors.push(
    ...checkedSourceErrors(rootDir, legacyJavaScript, rootDir === defaultRoot),
  );
  errors.push(...checkedImageTypeScriptErrors(rootDir));

  for (const retired of [
    "apps/preview",
    "tests/cloud/dashboard-preview.ts",
    "tests/cloud/dashboard-preview.test.ts",
    "tests/cloud/preview-hmr.cloud.test.ts",
    "tests/cloud/preview-private-boundary.cloud.test.ts",
    "tests/cloud/control-panel-preview.cloud.test.ts",
    "tests/support/preview-host.ts",
  ]) {
    if (existsSync(join(rootDir, retired)))
      errors.push(`Retired hosted-preview owner must not exist: ${retired}`);
  }
  for (const file of findFiles(join(rootDir, "tests/cloud"), (p) =>
    p.endsWith(".ts"),
  )) {
    const content = readFileSync(file, "utf8");
    if (
      /\b(?:DashboardPreview|PreviewBrowser|fixturePreviewHost)\b/.test(content)
    )
      errors.push(
        `Retired hosted-preview harness in ${relative(rootDir, file)}`,
      );
  }
  details.enforcedRules.push(
    "Hosted-preview fixtures and deployment unit remain removed",
  );

  // Serving-plane imports cannot acquire the control-plane database/runtime path.
  for (const file of findFiles(
    join(rootDir, "apps/dispatch/src"),
    isSourceFile,
  )) {
    const content = readFileSync(file, "utf8");
    details.checkedFilesCount++;
    for (const imp of staticImports(file, content)) {
      const allowed =
        imp === "@vibeeasy/contracts" ||
        (imp === "@vibeeasy/config" &&
          dispatchConfigPolicyOnly(file, content)) ||
        imp === "cloudflare:workers" ||
        (imp.startsWith(".") &&
          relative(
            join(rootDir, "apps/dispatch/src"),
            resolve(dirname(file), imp),
          ).split(/[\\/]/)[0] !== "..");
      if (!allowed)
        errors.push(
          `Production dispatch serving-plane boundary ${relative(rootDir, file)} must not import ${imp}`,
        );
    }
    for (const match of content.matchAll(/\benv\.([A-Z][A-Z0-9_]*)/g))
      if (
        !["APPS_DOMAIN", "PRODUCTION_ROUTES", "DISPATCHER"].includes(
          match[1] ?? "",
        )
      )
        errors.push(
          `Production dispatch serving-plane boundary ${relative(rootDir, file)} has forbidden binding ${match[1]}`,
        );
  }
  details.enforcedRules.push(
    "Production dispatch uses only route metadata and exact candidate dispatch",
  );

  if (existsSync(panelSrc)) {
    const browserFiles = findFiles(
      panelSrc,
      (path) =>
        isSourceFile(path) && !/\/worker(?:\.test)?\.[cm]?[jt]sx?$/.test(path),
    );
    details.checkedFilesCount += browserFiles.length;
    for (const file of browserFiles) {
      const relPath = relative(rootDir, file);
      const content = readFileSync(file, "utf8");
      for (const imp of staticImports(file, content)) {
        const target = imp.startsWith("@/")
          ? resolve(panelSrc, imp.slice(2))
          : imp.startsWith(".")
            ? resolve(dirname(file), imp)
            : null;
        if (target && !target.startsWith(`${panelSrc}/`))
          errors.push(
            `Control-panel browser import escapes src in ${relPath}: "${imp}"`,
          );
        if (target && /\/worker(?:\.test)?$/.test(target))
          errors.push(
            `Control-panel browser import reaches Worker in ${relPath}: "${imp}"`,
          );
        if (
          /^(node:|@cloudflare\/|@vibeeasy\/db(?:\/|$)|@vibeeasy\/auth(?:\/|$)|drizzle-orm(?:\/|$)|better-auth(?:\/|$)|wrangler(?:\/|$))/.test(
            imp,
          ) ||
          /^@vibeeasy\/[^/]+\/src\//.test(imp) ||
          imp.includes("/packages/") ||
          imp.includes("/apps/")
        )
          errors.push(
            `Forbidden control-panel browser dependency in ${relPath}: "${imp}"`,
          );
        if (
          imp === "@vibeeasy/config" ||
          (imp.startsWith("@vibeeasy/config/") &&
            imp !== "@vibeeasy/config/browser")
        )
          errors.push(
            `Unsafe control-panel browser config import in ${relPath}: "${imp}"`,
          );
      }
      if (
        !/\.test\.[jt]sx?$/.test(file) &&
        !file.endsWith("/routeTree.gen.ts")
      ) {
        const source = ts.createSourceFile(
          file,
          content,
          ts.ScriptTarget.Latest,
          true,
          file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
        );
        function visit(node: ts.Node): void {
          if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
            if (
              node.expression.text === "fetch" &&
              !file.endsWith("/lib/api/client.ts")
            )
              errors.push(
                `Control-panel browser fetch outside client in ${relPath}`,
              );
            if (
              (node.expression.text === "queryOptions" ||
                node.expression.text === "infiniteQueryOptions") &&
              !/\/features\/[^/]+\/queries\.ts$/.test(file)
            )
              errors.push(
                `Control-panel query options outside feature in ${relPath}`,
              );
          }
          if (
            ts.isPropertyAccessExpression(node) &&
            node.name.text === "env" &&
            ts.isMetaProperty(node.expression) &&
            node.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
            !file.endsWith("/lib/env.ts")
          )
            errors.push(
              `Control-panel import.meta.env outside config seam in ${relPath}`,
            );
          if (
            ts.isPropertyAssignment(node) &&
            node.name.getText(source) === "queryKey" &&
            !/\/features\/[^/]+\/queries\.ts$/.test(file) &&
            !(
              ts.isCallExpression(node.initializer) &&
              ts.isPropertyAccessExpression(node.initializer.expression) &&
              ts.isIdentifier(node.initializer.expression.expression) &&
              node.initializer.expression.expression.text === "queryKeys"
            )
          )
            errors.push(`Control-panel ad hoc query key in ${relPath}`);
          ts.forEachChild(node, visit);
        }
        visit(source);
      }
    }
    const packagePath = join(panelDir, "package.json");
    const componentsPath = join(panelDir, "components.json");
    const browserTsPath = join(panelDir, "tsconfig.json");
    const workerTsPath = join(panelDir, "tsconfig.worker.json");
    const toolingTsPath = join(panelDir, "tsconfig.tooling.json");
    if (
      !existsSync(packagePath) ||
      !existsSync(componentsPath) ||
      !existsSync(browserTsPath) ||
      !existsSync(workerTsPath) ||
      !existsSync(toolingTsPath)
    ) {
      errors.push(
        "Control-panel foundation requires package.json, components.json, and separate browser/Worker/tooling tsconfigs",
      );
    } else {
      const pkg = JSON.parse(readFileSync(packagePath, "utf8"));
      const components = JSON.parse(readFileSync(componentsPath, "utf8"));
      const browserTs = JSON.parse(readFileSync(browserTsPath, "utf8"));
      const workerTs = JSON.parse(readFileSync(workerTsPath, "utf8"));
      const toolingTs = JSON.parse(readFileSync(toolingTsPath, "utf8"));
      for (const dep of [
        "@tanstack/react-router",
        "@tanstack/react-form",
        "@tanstack/react-query",
        "@tanstack/router-plugin",
        "zustand",
        "date-fns",
        "react-error-boundary",
        "tailwindcss",
        "@tailwindcss/vite",
        "lucide-react",
        "sonner",
        "@testing-library/react",
        "@testing-library/user-event",
        "msw",
        "jsdom",
      ]) {
        if (!pkg.dependencies?.[dep] && !pkg.devDependencies?.[dep])
          errors.push(`Control-panel missing required dependency ${dep}`);
      }
      if (
        components.aliases?.ui !== "@/components/ui" ||
        components.aliases?.utils !== "@/lib/utils" ||
        components.style !== "base-vega"
      )
        errors.push(
          "Control-panel components.json must use the generated bIkeymG/Vega aliases and style",
        );
      const weakensStrictness = [browserTs, workerTs, toolingTs].some(
        (config) =>
          [
            "strict",
            "noUncheckedIndexedAccess",
            "exactOptionalPropertyTypes",
            "verbatimModuleSyntax",
          ].some((option) => config.compilerOptions?.[option] === false),
      );
      if (
        browserTs.extends !== "../../tsconfig.base.json" ||
        workerTs.extends !== browserTs.extends ||
        toolingTs.extends !== browserTs.extends ||
        weakensStrictness ||
        browserTs.compilerOptions?.paths?.["@/*"]?.[0] !== "./src/*" ||
        !browserTs.exclude?.includes("src/worker.ts") ||
        !workerTs.compilerOptions?.types?.includes(
          "@cloudflare/workers-types",
        ) ||
        !toolingTs.compilerOptions?.types?.includes("node")
      )
        errors.push(
          "Control-panel TypeScript must inherit root strictness and isolate browser, Worker, and tooling types",
        );
      const viteConfig = readFileSync(join(panelDir, "vite.config.ts"), "utf8");
      const viteImports = staticImports("vite.config.ts", viteConfig);
      if (
        !viteImports.includes("@tanstack/router-plugin/vite") ||
        !viteImports.includes("@tailwindcss/vite") ||
        !pkg.scripts?.build?.includes("vite build") ||
        !existsSync(join(panelSrc, "routeTree.gen.ts"))
      )
        errors.push(
          "Control-panel must configure file-route generation, Tailwind Vite, and production build",
        );
    }
  }

  // Project source is internal DirectoryBackup/R2 state. Legacy DB schema is
  // intentionally left to the immediately following baseline task.
  if (existsSync(join(platformSrc, "github")))
    errors.push("Project-source GitHub backend must not exist");
  if (existsSync(join(rootDir, "scripts/sync-starter.ts")))
    errors.push("Legacy starter publication script must not exist");
  for (const path of ["package.json", "apps/platform/package.json"]) {
    const manifest = join(rootDir, path);
    if (!existsSync(manifest)) continue;
    const pkg = JSON.parse(readFileSync(manifest, "utf8"));
    if (Object.hasOwn(pkg.scripts ?? {}, "starter:sync"))
      errors.push(
        `Legacy starter publication command in ${path}: starter:sync`,
      );
    for (const dependency of Object.keys({
      ...pkg.dependencies,
      ...pkg.devDependencies,
    }))
      if (dependency.startsWith("@octokit/"))
        errors.push(
          `Project-source Octokit dependency in ${path}: ${dependency}`,
        );
  }

  // MCP OAuth has one owner: Cloudflare's provider. Human identity/session
  // remains Better Auth; no legacy plugins, protocol storage or JWKS config.
  const retiredOAuthDependency = /^@better-auth\/(?:mcp|cimd)(?:\/|$)/;
  for (const file of findFiles(rootDir, (path) =>
    path.endsWith("/package.json"),
  )) {
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    for (const dependency of Object.keys({
      ...pkg.dependencies,
      ...pkg.devDependencies,
    }))
      if (retiredOAuthDependency.test(dependency))
        errors.push(
          `Retired Better Auth OAuth dependency in ${relative(rootDir, file)}: ${dependency}`,
        );
  }
  for (const dir of [
    "apps/auth/src",
    "apps/platform/src",
    "packages/db/src/schema",
    "packages/config/src",
    "config",
  ]) {
    for (const file of findFiles(
      join(rootDir, dir),
      (path) => isSourceFile(path) && !path.includes(".gen."),
    )) {
      const content = readFileSync(file, "utf8");
      const relPath = relative(rootDir, file);
      for (const imp of staticImports(file, content))
        if (
          retiredOAuthDependency.test(imp) ||
          (dir === "apps/platform/src" &&
            /^(?:better-auth|@better-auth)(?:\/|$)/.test(imp))
        )
          errors.push(`Retired Better Auth OAuth import in ${relPath}: ${imp}`);
      if (
        /\b(?:AUTH_JWKS_URL|authJwksUrl|dcrPublicClientEnforcementPlugin|failClosedCimdFetch|rejectUnconfiguredCimdFetch)\b/.test(
          content,
        )
      )
        errors.push(
          `Retired Better Auth OAuth configuration or implementation in ${relPath}`,
        );
      if (
        dir === "packages/db/src/schema" &&
        /pgTable\(\s*["'](?:oauth_[a-z_]+|jwks)["']/.test(content)
      )
        errors.push(`Retired Better Auth OAuth PostgreSQL table in ${relPath}`);
    }
  }
  if (existsSync(join(rootDir, "apps/auth/src/cimd.ts")))
    errors.push("Retired Better Auth OAuth CIMD transport must not exist");

  const legacyAppsDomain = join(platformSrc, "apps");
  if (existsSync(legacyAppsDomain)) {
    errors.push(
      "Legacy domain directory apps/platform/src/apps/ must not exist; domain was migrated to apps/platform/src/projects/",
    );
  }

  if (
    existsSync(platformSrc) ||
    protectedImageRoots.some((root) => existsSync(join(rootDir, root)))
  ) {
    const platformFiles = [
      ...findFiles(platformSrc, isSourceFile),
      ...protectedImageRoots.flatMap((root) =>
        findFiles(join(rootDir, root), isSourceFile),
      ),
    ];
    details.checkedFilesCount += platformFiles.length;

    for (const file of platformFiles) {
      const content = readFileSync(file, "utf8");
      const imports = extractImportSources(content);
      const relPath = relative(rootDir, file);
      const isImageAdapter = protectedImageRoots.some((root) =>
        relPath.startsWith(`${root}/`),
      );

      if (
        /^apps\/platform\/src\/(projects|ide|sandbox|browser)\//.test(relPath)
      ) {
        for (const imp of imports) {
          if (
            /deployments\/(production-database(?:-composition|-binding)?|cloudflare-d1|cloudflare-production-bindings)(?:\.|$)/.test(
              imp,
            )
          )
            errors.push(
              `Development paths cannot provision production D1 in ${relPath}: "${imp}"`,
            );
        }
        if (
          /\b(?:new\s+ProductionDatabaseService|new\s+CloudflareD1)\b/.test(
            content,
          )
        )
          errors.push(
            `Development paths cannot provision production D1 in ${relPath}`,
          );
      }

      // Project is the VibeEasy resource. Application/app remains valid only when it
      // truly describes executable/generated software or an upstream product term.
      // These legacy identifiers/literals have no legitimate meaning in active
      // platform source after the Project migration.
      if (/\bAppsService\b/.test(content)) {
        errors.push(
          `Legacy Project-domain vocabulary in ${relPath}: AppsService is forbidden; use ProjectsService`,
        );
      }
      if (/\bAppCoordinator\b/.test(content)) {
        errors.push(
          `Legacy Project-domain vocabulary in ${relPath}: AppCoordinator is forbidden; use ProjectSandbox admission`,
        );
      }
      if (/\bAPP_DIR\b/.test(content)) {
        errors.push(
          `Legacy Project workspace constant in ${relPath}: APP_DIR is forbidden; use PROJECT_DIR`,
        );
      }
      if (content.includes("/workspace/app")) {
        errors.push(
          `Legacy Project workspace root in ${relPath}: /workspace/app is forbidden; use /workspace/project`,
        );
      }

      const isProjectOwnedDomain =
        relPath.startsWith("apps/platform/src/projects/") ||
        relPath.startsWith("apps/platform/src/ide/") ||
        relPath.startsWith("apps/platform/src/deployments/") ||
        relPath.startsWith("apps/platform/src/sandbox/");
      if (isProjectOwnedDomain && /\bapp_id\b/.test(content)) {
        errors.push(
          `Legacy Project identity field in ${relPath}: app_id is forbidden; use project_id`,
        );
      }

      if (
        /\b(?:schema\.repositories|db\.query\.repositories|sourceRepository|RepositoryProvisioner|configureGitAccess|publishPreparedCheckpoint)\b/.test(
          content,
        )
      )
        errors.push(`Legacy Project-source repository access in ${relPath}`);
      for (const imp of imports) {
        if (
          isImageAdapter &&
          (imp === "@vibeeasy/db" ||
            imp.startsWith("@vibeeasy/db/") ||
            imp === "@vibeeasy/auth" ||
            imp.startsWith("@vibeeasy/auth/") ||
            imp === "@cloudflare/sandbox" ||
            imp.startsWith("@cloudflare/sandbox/") ||
            /(?:^|\/)apps\/(?:auth|platform\/src)(?:\/|$)/.test(imp))
        )
          errors.push(
            `Image Node adapter ${relPath} must not import Worker/domain implementation: imports "${imp}"`,
          );
        if (imp.startsWith("@octokit/") || /(?:^|\/)github(?:\/|$)/.test(imp))
          errors.push(`Project-source GitHub import in ${relPath}: "${imp}"`);
        let isAuthImport =
          imp.includes("apps/auth") ||
          imp === "@vibeeasy/auth" ||
          imp.startsWith("@vibeeasy/auth/");

        if (!isAuthImport && imp.startsWith(".")) {
          const resolved = resolve(dirname(file), imp);
          const relFromRoot = relative(rootDir, resolved);
          if (
            relFromRoot.startsWith("apps/auth") ||
            relFromRoot.startsWith("apps/auth/")
          ) {
            isAuthImport = true;
          }
        }

        if (isAuthImport) {
          errors.push(
            `Forbidden auth boundary import in ${relPath}: imports "${imp}"`,
          );
        }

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

        const isSandboxAdapter = relPath.startsWith(
          "apps/platform/src/sandbox/",
        );
        if (!isSandboxAdapter && imp.startsWith("@cloudflare/sandbox")) {
          errors.push(
            `Module ${relPath} must not import @cloudflare/sandbox directly; only apps/platform/src/sandbox/ may consume it: imports "${imp}"`,
          );
        }

        if (
          relPath.startsWith("apps/platform/src/deployments/") &&
          (imp.includes("/ide/") || imp.startsWith("../ide"))
        ) {
          errors.push(
            `Deployments domain ${relPath} must not depend on IDE domain: imports "${imp}"`,
          );
        }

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

  if (existsSync(contractsSrc)) {
    const contractsFiles = findFiles(contractsSrc, isSourceFile);
    details.checkedFilesCount += contractsFiles.length;

    for (const file of contractsFiles) {
      const content = readFileSync(file, "utf8");
      // Executable import/export dependencies, not example source inside strings.
      const imports = staticImports(file, content);
      const relPath = relative(rootDir, file);

      if (/\bapp_id\b/.test(content)) {
        errors.push(
          `Legacy Project identity field in ${relPath}: app_id is forbidden in public contracts; use project_id`,
        );
      }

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
            `Contracts module ${relPath} must remain pure cross-runtime; forbidden import: "${imp}"`,
          );
        }
      }
    }
  }

  const sharedUiSrc = join(rootDir, "packages/ui/src");
  if (existsSync(sharedUiSrc)) {
    const files = findFiles(sharedUiSrc, isSourceFile);
    details.checkedFilesCount += files.length;
    for (const file of files) {
      for (const imp of staticImports(file, readFileSync(file, "utf8"))) {
        const target = imp.startsWith(".") ? resolve(dirname(file), imp) : null;
        if (
          (target && !target.startsWith(`${sharedUiSrc}/`)) ||
          /^(node:|@cloudflare\/|@vibeeasy\/|@tanstack\/|drizzle-orm(?:\/|$)|better-auth(?:\/|$)|wrangler(?:\/|$)|react-dom\/server)/.test(
            imp,
          )
        )
          errors.push(
            `Shared UI must remain presentation-only in ${relative(rootDir, file)}: "${imp}"`,
          );
      }
    }
  }

  if (existsSync(dbSchemaSrc)) {
    const dbSchemaFiles = findFiles(dbSchemaSrc, isSourceFile);
    details.checkedFilesCount += dbSchemaFiles.length;
    for (const file of dbSchemaFiles) {
      const content = readFileSync(file, "utf8");
      const relPath = relative(rootDir, file);
      if (/\bapp_id\b/.test(content)) {
        errors.push(
          `Legacy Project persistence field in ${relPath}: app_id is forbidden; use project_id`,
        );
      }
      if (/\bapps\b/.test(content) && !relPath.endsWith("auth.ts")) {
        // This intentionally targets schema source, where the old Project table name
        // should never return. Auth/provider application terminology lives elsewhere.
        errors.push(
          `Legacy Project persistence vocabulary in ${relPath}: apps table/schema reference is forbidden; use projects`,
        );
      }
    }
  }

  details.enforcedRules = [
    "Maintained JavaScript uses exact legacy exceptions and image TypeScript belongs to an invoked strict noEmit program",
    "No Project-source GitHub/Octokit backend or legacy repository access",
    "No legacy starter publication script or starter:sync command",
    "No retired Better Auth MCP/CIMD stack, PostgreSQL OAuth tables or JWKS config",
    "No apps/auth imports in platform",
    "No better-auth server imports in product domains (projects, ide, deployments)",
    "No @cloudflare/sandbox imports outside apps/platform/src/sandbox/",
    "No IDE imports in deployments",
    "Development paths cannot provision production D1",
    "No database imports in transports",
    "No runtime/provider/database imports in packages/contracts",
    "Shared React UI stays presentation-only without backend or application-state imports",
    "No legacy apps/platform/src/apps/ directory",
    "Project-owned active code uses Project/project_id vocabulary",
    "Canonical Project source root is /workspace/project via PROJECT_DIR",
    "Control-panel browser imports, transport, config and query ownership are structurally checked",
  ];

  return {
    ok: errors.length === 0,
    errors,
    details,
  };
}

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
