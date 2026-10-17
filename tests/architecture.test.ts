import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checkArchitecture,
  checkCheckedSourcePolicy,
} from "../scripts/check-architecture.ts";

describe("architecture and boundary enforcement", () => {
  it("passes against a controlled repository fixture", () => {
    const rootDir = mkdtempSync(join(tmpdir(), "vibeeasy-arch-positive-"));
    const files = [
      "apps/dispatch/src/index.ts",
      "apps/platform/src/projects/service.ts",
      "packages/contracts/src/project.ts",
      "packages/db/src/schema/project.ts",
      "packages/ui/src/button.tsx",
    ];
    try {
      for (const file of files) {
        const path = join(rootDir, file);
        mkdirSync(join(path, ".."), { recursive: true });
        writeFileSync(path, "export const project = true;\n");
      }

      const result = checkArchitecture({ rootDir });
      expect(result.ok).toBe(true);
      expect(result.errors).toEqual([]);
      expect(result.details.checkedFilesCount).toBe(files.length);
      expect(result.details.enforcedRules).toContain(
        "No runtime/provider/database imports in packages/contracts",
      );
      expect(result.details.enforcedRules).toContain(
        "No apps/auth imports in platform",
      );

      writeFileSync(
        join(rootDir, "packages/contracts/src/project.ts"),
        'import { db } from "@vibeeasy/db";\n',
      );
      expect(checkArchitecture({ rootDir }).errors).toContainEqual(
        expect.stringContaining(
          "Contracts module packages/contracts/src/project.ts must remain pure cross-runtime",
        ),
      );
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  });

  describe("failure detection against boundary violations", () => {
    let tempDir: string;

    beforeEach(() => {
      tempDir = join(
        tmpdir(),
        `vibeeasy-arch-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      );
      mkdirSync(tempDir, { recursive: true });
    });

    afterEach(() => {
      rmSync(tempDir, { recursive: true, force: true });
    });

    function fixtureFile(path: string, source: string) {
      const absolute = join(tempDir, path);
      mkdirSync(join(absolute, ".."), { recursive: true });
      writeFileSync(absolute, source);
    }

    it.each(["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"])(
      "enforces image adapter imports in .%s",
      (extension) => {
        fixtureFile(
          `apps/platform/sandbox-native/escape.${extension}`,
          'import { db } from "@vibeeasy/db";',
        );
        const errors = checkArchitecture({ rootDir: tempDir }).errors.join(
          "\n",
        );
        expect(errors).toContain(
          `Image Node adapter apps/platform/sandbox-native/escape.${extension}`,
        );
      },
    );

    it("rejects new JavaScript helpers, accepts exact raw fixtures, and rejects stale exceptions", () => {
      fixtureFile(
        "apps/platform/sandbox-native/new.mjs",
        "export const value = 1;",
      );
      fixtureFile(
        "apps/platform/tests/runtime/raw-worker.js",
        "export default { fetch() {} };",
      );
      const exceptions = {
        "apps/platform/tests/runtime/raw-worker.js": "raw Worker fixture",
      };
      expect(
        checkCheckedSourcePolicy({ rootDir: tempDir, exceptions }),
      ).toEqual([
        expect.stringContaining(
          "Unchecked maintained source apps/platform/sandbox-native/new.mjs",
        ),
      ]);
      rmSync(join(tempDir, "apps/platform/tests/runtime/raw-worker.js"));
      expect(
        checkCheckedSourcePolicy({ rootDir: tempDir, exceptions }).join("\n"),
      ).toContain(
        "Stale checked-source exception apps/platform/tests/runtime/raw-worker.js",
      );
    });

    it("requires actual strict noEmit compiler membership for image TypeScript", () => {
      const source = "apps/platform/sandbox-native/process.mts";
      fixtureFile(source, "export const process = true;");
      fixtureFile(
        "apps/platform/sandbox-native/process.d.mts",
        "export declare const process: boolean;",
      );
      fixtureFile(
        "package.json",
        JSON.stringify({
          scripts: {
            check: "node scripts/repository-tasks.ts check:repo",
            "typecheck:tooling": "tsc -p tsconfig.runtime.json",
          },
        }),
      );
      fixtureFile(
        "apps/platform/package.json",
        JSON.stringify({ scripts: { typecheck: "tsc --noEmit" } }),
      );
      fixtureFile(
        "turbo.json",
        JSON.stringify({
          tasks: {
            "//#check:repo": { dependsOn: ["//#typecheck:tooling"] },
            "//#typecheck:tooling": {
              dependsOn: ["@vibeeasy/platform#typecheck"],
            },
          },
        }),
      );
      fixtureFile(
        "tsconfig.runtime.json",
        JSON.stringify({
          compilerOptions: { strict: true, noEmit: true },
          include: ["apps/platform/sandbox-native/**/*.d.mts"],
        }),
      );
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
      ).toContain(`Unchecked image TypeScript ${source}`);
      fixtureFile(
        "tsconfig.runtime.json",
        JSON.stringify({
          compilerOptions: { strict: true, noEmit: true },
          include: ["apps/platform/sandbox-native/**/*.mts"],
        }),
      );
      fixtureFile(
        source,
        'import { readFileSync } from "node:fs"; export const process = readFileSync;',
      );
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
      ).not.toContain(`Unchecked image TypeScript ${source}`);
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
      ).not.toContain(`Image Node adapter ${source}`);
      fixtureFile(
        "tsconfig.runtime.json",
        JSON.stringify({
          compilerOptions: { strict: false, noEmit: true },
          include: ["apps/platform/sandbox-native/**/*.mts"],
        }),
      );
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
      ).toContain(`Unchecked image TypeScript ${source}`);
      fixtureFile(
        "tsconfig.runtime.json",
        JSON.stringify({
          compilerOptions: { strict: true, noEmit: true },
          include: ["apps/platform/sandbox-native/**/*.mts"],
          exclude: ["apps/platform/sandbox-native/process.mts"],
        }),
      );
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
      ).toContain(`Unchecked image TypeScript ${source}`);
      fixtureFile(
        "tsconfig.runtime.json",
        JSON.stringify({
          compilerOptions: { strict: true, noEmit: true },
          include: ["apps/platform/sandbox-native/**/*.mts"],
        }),
      );
      fixtureFile(
        "turbo.json",
        JSON.stringify({ tasks: { "//#check:repo": { dependsOn: [] } } }),
      );
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
      ).toContain(`Unchecked image TypeScript ${source}`);
    });

    it("rejects a restored hosted viewer and its fixture harness", () => {
      mkdirSync(join(tempDir, "apps/preview"), { recursive: true });
      mkdirSync(join(tempDir, "tests/cloud"), { recursive: true });
      writeFileSync(
        join(tempDir, "tests/cloud/browser.ts"),
        "new PreviewBrowser();",
      );
      expect(checkArchitecture({ rootDir: tempDir }).errors.join("\n")).toMatch(
        /hosted-preview/,
      );
    });

    it.each([
      'import { createDb } from "@vibeeasy/db";',
      'import { getEnvironmentConfig } from "@vibeeasy/config";',
      'import { PRODUCTION_ROUTE_CACHE_TTL_SECONDS } from "@vibeeasy/config"; import * as config from "@vibeeasy/config";',
      'import { PRODUCTION_ROUTE_CACHE_TTL_SECONDS } from "@vibeeasy/config"; import("@vibeeasy/config");',

      'import { resolve } from "../../platform/src/routing.js";',
      "env.HYPERDRIVE.connectionString;",
      "env.PLATFORM.fetch(request);",
      "env.AUTH.fetch(request);",
      "env.ROUTING_KV.get(key);",
    ])("rejects control-plane access from production serving: %s", (source) => {
      const dir = join(tempDir, "apps/dispatch/src");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "index.ts"), source);
      expect(checkArchitecture({ rootDir: tempDir }).errors.join("\n")).toMatch(
        /serving-plane boundary/,
      );
    });

    it.each([
      'import { Octokit } from "@octokit/core";',
      'import { client } from "../github/client.js";',
      "db.query.repositories.findFirst();",
      "db.select().from(schema.repositories);",
      "const provider: RepositoryProvisioner = legacy;",
      "sandbox.configureGitAccess(policy);",
      "runtime.publishPreparedCheckpoint(projectId, sha);",
    ])("rejects removed Project source paths: %s", (source) => {
      const dir = join(tempDir, "apps/platform/src/projects");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "service.ts"), source);
      expect(checkArchitecture({ rootDir: tempDir }).errors.join("\n")).toMatch(
        /Project-source/,
      );
    });

    it("rejects reintroduced Octokit dependencies", () => {
      writeFileSync(
        join(tempDir, "package.json"),
        JSON.stringify({ devDependencies: { "@octokit/core": "7" } }),
      );
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
      ).toContain("Octokit dependency");
    });

    it.each(["projects", "ide", "sandbox", "browser"])(
      "rejects production D1 provisioning from %s",
      (domain) => {
        const dir = join(tempDir, "apps/platform/src", domain);
        mkdirSync(dir, { recursive: true });
        writeFileSync(
          join(dir, "service.ts"),
          'import { createProductionDatabaseService } from "../deployments/production-database-composition.js";',
        );
        expect(
          checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
        ).toContain("Development paths cannot provision production D1");
      },
    );

    it.each(["production-database-binding", "cloudflare-production-bindings"])(
      "rejects production binding capabilities from development paths: %s",
      (module) => {
        const dir = join(tempDir, "apps/platform/src/ide");
        mkdirSync(dir, { recursive: true });
        writeFileSync(
          join(dir, "service.ts"),
          `import { capability } from "../deployments/${module}.js";`,
        );
        expect(
          checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
        ).toContain("Development paths cannot provision production D1");
      },
    );

    it.each(["@better-auth/mcp", "@better-auth/cimd"])(
      "rejects retired OAuth dependency and import: %s",
      (dependency) => {
        writeFileSync(
          join(tempDir, "package.json"),
          JSON.stringify({ dependencies: { [dependency]: "1.7.7" } }),
        );
        const dir = join(tempDir, "apps/auth/src");
        mkdirSync(dir, { recursive: true });
        writeFileSync(
          join(dir, "options.ts"),
          `import { plugin } from "${dependency}";`,
        );
        const errors = checkArchitecture({ rootDir: tempDir }).errors.join(
          "\n",
        );
        expect(errors).toContain("Retired Better Auth OAuth dependency");
        expect(errors).toContain("Retired Better Auth OAuth import");
      },
    );

    it("rejects a retained Better Auth OAuth helper in Platform", () => {
      const dir = join(tempDir, "apps/platform/src/mcp");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "runner.ts"),
        'import { createInsufficientScopeError } from "better-auth/oauth2";',
      );
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
      ).toContain("Retired Better Auth OAuth import");
    });

    it("rejects retired OAuth storage, configuration and custom transport", () => {
      for (const [file, source] of [
        [
          "packages/db/src/schema/auth.ts",
          'const legacy = pgTable("oauth_client", {}); const keys = pgTable("jwks", {});',
        ],
        ["packages/config/src/contract.ts", 'const key = "AUTH_JWKS_URL";'],
        ["apps/auth/src/cimd.ts", "export const failClosedCimdFetch = fetch;"],
      ] as const) {
        const path = join(tempDir, file);
        mkdirSync(join(path, ".."), { recursive: true });
        writeFileSync(path, source);
      }
      const errors = checkArchitecture({ rootDir: tempDir }).errors.join("\n");
      expect(errors).toContain("Retired Better Auth OAuth PostgreSQL table");
      expect(errors).toContain("Retired Better Auth OAuth configuration");
      expect(errors).toContain("CIMD transport must not exist");
    });

    it("rejects restored starter publication tooling", () => {
      mkdirSync(join(tempDir, "scripts"));
      writeFileSync(join(tempDir, "scripts/sync-starter.ts"), "");
      writeFileSync(
        join(tempDir, "package.json"),
        JSON.stringify({
          scripts: { "starter:sync": "tsx scripts/sync-starter.ts" },
        }),
      );
      const errors = checkArchitecture({ rootDir: tempDir }).errors.join("\n");
      expect(errors).toContain("Legacy starter publication script");
      expect(errors).toContain("Legacy starter publication command");
    });

    it("detects forbidden apps/auth import in platform", () => {
      const dir = join(tempDir, "apps/platform/src/http");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "bad-auth.ts"),
        'import { auth } from "../../../auth/src/index.js";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("Forbidden auth boundary import"),
        ),
      ).toBe(true);
    });

    it("checks browser transport, config and query ownership in TSX", () => {
      const dir = join(tempDir, "apps/control-panel/src/features/projects");
      mkdirSync(dir, { recursive: true });
      const file = join(dir, "page.tsx");
      writeFileSync(
        file,
        'import { getJson } from "@/lib/api/client"; export const Page = () => <div />;',
      );
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.some((e) =>
          e.includes("browser fetch outside client"),
        ),
      ).toBe(false);
      writeFileSync(
        file,
        'import { load } from "@vibeeasy/config"; export const Page = () => { fetch("/api/projects"); const options = { queryKey: ["projects"] }; return <div>{import.meta.env.VITE_URL}</div> };',
      );
      const errors = checkArchitecture({ rootDir: tempDir }).errors.join("\n");
      expect(errors).toContain("Unsafe control-panel browser config import");
      expect(errors).toContain("browser fetch outside client");
      expect(errors).toContain("ad hoc query key");
      expect(errors).toContain("import.meta.env outside config seam");
    });

    it("detects better-auth import in product domain (projects)", () => {
      const dir = join(tempDir, "apps/platform/src/projects");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "service.ts"),
        'import { betterAuth } from "better-auth";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must not import Better Auth implementation"),
        ),
      ).toBe(true);
    });

    it("detects @cloudflare/sandbox import outside sandbox adapter", () => {
      const dir = join(tempDir, "apps/platform/src/ide");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "service.ts"),
        'import { getSandbox } from "@cloudflare/sandbox";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must not import @cloudflare/sandbox directly"),
        ),
      ).toBe(true);
    });

    it("detects ide import in deployments", () => {
      const dir = join(tempDir, "apps/platform/src/deployments");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "service.ts"),
        'import { HeadlessIdeService } from "../ide/service.js";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must not depend on IDE domain"),
        ),
      ).toBe(true);
    });

    it("detects direct database import in transport", () => {
      const dir = join(tempDir, "apps/platform/src/ide");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "http.ts"),
        'import { db } from "@vibeeasy/db";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must not import database directly"),
        ),
      ).toBe(true);
    });

    it.each([
      'import fs from "node:fs";',
      'export { readFile } from "node:fs/promises";',
      'const fs = await import("node:fs");',
    ])(
      "rejects actual Node dependency in cross-runtime contracts: %s",
      (source) => {
        const dir = join(tempDir, "packages/contracts/src");
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, "example.ts"), source);
        expect(
          checkArchitecture({ rootDir: tempDir }).errors.join("\n"),
        ).toContain("must remain pure cross-runtime");
      },
    );

    it("keeps executable examples as pure contract data", () => {
      const dir = join(tempDir, "packages/contracts/src");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "example.ts"),
        'export const example = `import fs from "node:fs"; const db = await import("@vibeeasy/db");`;',
      );
      expect(checkArchitecture({ rootDir: tempDir }).errors).toEqual([]);
    });

    it("detects database/provider import in packages/contracts", () => {
      const dir = join(tempDir, "packages/contracts/src");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "bad.ts"),
        'import { schema } from "@vibeeasy/db";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must remain pure cross-runtime"),
        ),
      ).toBe(true);
    });

    it("allows shared React presentation and rejects backend/application-state dependencies", () => {
      const dir = join(tempDir, "packages/ui/src");
      mkdirSync(dir, { recursive: true });
      const file = join(dir, "component.tsx");
      writeFileSync(
        file,
        'import type { ReactNode } from "react";\nexport const Frame = () => <div />;\n',
      );
      expect(checkArchitecture({ rootDir: tempDir }).ok).toBe(true);
      for (const dependency of [
        "@vibeeasy/db",
        "@tanstack/react-query",
        "better-auth",
        "node:fs",
        "../../../apps/auth/src/index.js",
      ]) {
        writeFileSync(
          file,
          `import { value } from "${dependency}";\nexport const Frame = () => <div />;\n`,
        );
        expect(
          checkArchitecture({ rootDir: tempDir }).errors.some((error) =>
            error.includes("Shared UI must remain presentation-only"),
          ),
        ).toBe(true);
      }
    });

    it("detects legacy Project-as-App service/coordinator vocabulary", () => {
      const dir = join(tempDir, "apps/platform/src/ide");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "legacy.ts"),
        "export class AppCoordinator {}\nexport class AppsService {}\n",
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) => e.includes("AppCoordinator")),
      ).toBe(true);
      expect(result.errors.some((e: string) => e.includes("AppsService"))).toBe(
        true,
      );
    });

    it("detects legacy Project workspace root and constant", () => {
      const dir = join(tempDir, "apps/platform/src/sandbox");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "legacy.ts"),
        'export const APP_DIR = "/workspace/app";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(result.errors.some((e: string) => e.includes("APP_DIR"))).toBe(
        true,
      );
      expect(
        result.errors.some((e: string) => e.includes("/workspace/app")),
      ).toBe(true);
    });

    it("detects app_id in Project-owned active code", () => {
      const dir = join(tempDir, "apps/platform/src/projects");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "legacy.ts"),
        'export const input = { app_id: "legacy" };\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(result.errors.some((e: string) => e.includes("app_id"))).toBe(
        true,
      );
    });

    function panelFixture() {
      const panel = join(tempDir, "apps/control-panel");
      mkdirSync(join(panel, "src/routes"), { recursive: true });
      const repoPanel = join(process.cwd(), "apps/control-panel");
      for (const file of [
        "package.json",
        "components.json",
        "tsconfig.json",
        "tsconfig.worker.json",
        "tsconfig.tooling.json",
        "vite.config.ts",
      ])
        copyFileSync(join(repoPanel, file), join(panel, file));
      writeFileSync(
        join(panel, "src/routeTree.gen.ts"),
        "export const routeTree = {};\n",
      );
      return panel;
    }

    it("accepts browser TSX using the local alias and package public export", () => {
      const panel = panelFixture();
      writeFileSync(
        join(panel, "src/routes/index.tsx"),
        'import { Button } from "@/components/ui/button";\nimport { ProjectPublicIdSchema } from "@vibeeasy/contracts";\nexport const view = <Button />;\n',
      );
      expect(checkArchitecture({ rootDir: tempDir }).ok).toBe(true);
    });

    it("rejects aliased Worker imports and deep package source imports in TSX", () => {
      const panel = panelFixture();
      writeFileSync(
        join(panel, "src/routes/index.tsx"),
        'import { handleControlPanel } from "@/worker";\nimport { x } from "@vibeeasy/contracts/src/auth";\nexport const view = <div />;\n',
      );
      const result = checkArchitecture({ rootDir: tempDir });
      expect(
        result.errors.some((error) => error.includes("reaches Worker")),
      ).toBe(true);
      expect(
        result.errors.some((error) =>
          error.includes("Forbidden control-panel browser dependency"),
        ),
      ).toBe(true);
    });

    it("rejects a missing generated foundation dependency", () => {
      const panel = panelFixture();
      const pkg = JSON.parse(readFileSync(join(panel, "package.json"), "utf8"));
      delete pkg.dependencies["@tanstack/react-form"];
      writeFileSync(join(panel, "package.json"), JSON.stringify(pkg));
      expect(
        checkArchitecture({ rootDir: tempDir }).errors.some((error) =>
          error.includes("@tanstack/react-form"),
        ),
      ).toBe(true);
    });
  });
});
