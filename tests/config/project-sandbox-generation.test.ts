import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  deploymentBuildContainerConfig,
  deploymentWorkflowConfig,
  getEnvironmentConfig,
  productionMigrationContainerConfig,
  projectSandboxContainerConfig,
} from "@vibeeasy/config";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const platform = resolve(root, "apps/platform");

describe("native ProjectSandbox Wrangler projection", () => {
  it("keeps base, local, types and deployment modes consistent without rewriting applied migrations", () => {
    const base = JSON.parse(
      readFileSync(resolve(platform, "wrangler.jsonc"), "utf8"),
    );
    expect(base).not.toHaveProperty("browser");
    expect(
      base.durable_objects.bindings.map(
        (binding: { name: string }) => binding.name,
      ),
    ).not.toContain("BROWSER_QUOTA");
    expect(base.workflows).toEqual([
      deploymentWorkflowConfig(getEnvironmentConfig("local")),
    ]);
    expect(base.containers).toEqual([
      projectSandboxContainerConfig(getEnvironmentConfig("local")),
      productionMigrationContainerConfig(getEnvironmentConfig("local")),
      deploymentBuildContainerConfig(getEnvironmentConfig("local")),
    ]);
    expect(base.migrations).toEqual([
      { tag: "v1", new_sqlite_classes: ["Sandbox"] },
      { tag: "v2", new_sqlite_classes: ["AppCoordinator"] },
      {
        tag: "v3",
        renamed_classes: [{ from: "AppCoordinator", to: "ProjectCoordinator" }],
      },
      { tag: "v4", new_sqlite_classes: ["BrowserQuotaLedger"] },
      { tag: "v5", new_sqlite_classes: ["ProjectSandbox"] },
      { tag: "v6", deleted_classes: ["Sandbox"] },
      { tag: "v7", new_sqlite_classes: ["ProjectMaintenance"] },
      { tag: "v8", new_sqlite_classes: ["ProductionMigrationRunner"] },
      { tag: "v9", new_sqlite_classes: ["DeploymentBuildRunner"] },
      { tag: "v10", deleted_classes: ["BrowserQuotaLedger"] },
    ]);
    const outputs = [
      "wrangler.types.jsonc",
      "wrangler.local.jsonc",
      "wrangler.generated.jsonc",
    ].map((name) => resolve(platform, name));
    const originals = outputs.map((path) =>
      existsSync(path) ? readFileSync(path) : null,
    );
    try {
      for (const mode of ["types", "local", "deploy"] as const) {
        execFileSync(
          process.execPath,
          ["--import", "tsx", "scripts/wrangler-config.ts", mode],
          {
            cwd: platform,
            env: {
              PATH: process.env.PATH,
              VIBEEASY_ENVIRONMENT: "development",
              VIBEEASY_PRODUCTION_ROUTE_KV_ID: "3".repeat(32),
              VIBEEASY_RELEASE: "a".repeat(40),
              VIBEEASY_HYPERDRIVE_ID: "1".repeat(32),
              CLOUDFLARE_ACCOUNT_ID: "2".repeat(32),
              VIBEEASY_QUOTA_MAX_CONCURRENT_DEPLOYMENTS: "3",
            },
            timeout: 10_000,
            stdio: "pipe",
          },
        );
        const generated = JSON.parse(
          readFileSync(
            resolve(
              platform,
              mode === "deploy"
                ? "wrangler.generated.jsonc"
                : `wrangler.${mode}.jsonc`,
            ),
            "utf8",
          ),
        );
        expect(generated).not.toHaveProperty("browser");
        expect(
          generated.durable_objects.bindings.map(
            (binding: { name: string }) => binding.name,
          ),
        ).not.toContain("BROWSER_QUOTA");
        expect(generated.migrations).toEqual(base.migrations);
        expect(generated.containers).toEqual([
          projectSandboxContainerConfig(
            getEnvironmentConfig(mode === "deploy" ? "development" : "local"),
          ),
          productionMigrationContainerConfig(
            getEnvironmentConfig(mode === "deploy" ? "development" : "local"),
          ),
          deploymentBuildContainerConfig(
            getEnvironmentConfig(mode === "deploy" ? "development" : "local"),
          ),
        ]);
        expect(generated.workflows[0].concurrency.limit).toBe(
          mode === "types" ? 1 : 3,
        );
        expect(generated.vars.VIBEEASY_QUOTA_MAX_CONCURRENT_DEPLOYMENTS).toBe(
          mode === "types" ? "1" : "3",
        );
        expect(generated.kv_namespaces).toEqual([
          {
            binding: "PRODUCTION_ROUTES",
            id: mode === "deploy" ? "3".repeat(32) : "0".repeat(32),
          },
        ]);
        expect(
          generated.r2_buckets.some(
            (bucket: { binding: string }) =>
              bucket.binding === "PRODUCTION_ROUTES",
          ),
        ).toBe(false);
        expect(generated.queues).toBeUndefined();
        expect(generated.vars).not.toHaveProperty("PREVIEW_BASE_HOST");
        expect(generated.vars).not.toHaveProperty("PREVIEW_HOST_PREFIX");
        expect(
          Object.keys(generated.vars).some((key) => key.startsWith("GITHUB_")),
        ).toBe(false);
        expect(generated.secrets?.required ?? []).toEqual([
          ...(mode === "deploy" ? ["SENTRY_PLATFORM_DSN"] : []),
        ]);
        expect(generated.upload_source_maps).toBe(
          mode === "deploy" ? true : undefined,
        );
        for (const key of [
          "SENTRY_PLATFORM_DSN",
          "SENTRY_AUTH_TOKEN",
          "SENTRY_VERIFICATION_TOKEN",
        ]) {
          expect(generated.vars).not.toHaveProperty(key);
        }
        expect(generated.durable_objects).toEqual(base.durable_objects);
        expect(generated.migrations).toEqual(base.migrations);
        expect(generated.services).toContainEqual({
          binding: "WORKSPACE_MAINTENANCE",
          service: generated.name,
          entrypoint: "WorkspaceMaintenance",
        });
        expect(generated.services).toContainEqual({
          binding: "WORKSPACE_OPERATIONS",
          service: generated.name,
          entrypoint: "WorkspaceOperations",
        });
        expect(generated.vars.SANDBOX_SLEEP_AFTER).toBe(
          getEnvironmentConfig(mode === "deploy" ? "development" : "local")
            .sandboxSleepAfter,
        );
        expect(generated.compatibility_flags).toContain("nodejs_compat");
      }
    } finally {
      outputs.forEach((path, index) => {
        const original = originals[index];
        if (original !== null && original !== undefined)
          writeFileSync(path, original);
        else if (existsSync(path)) unlinkSync(path);
      });
    }
  });
});
