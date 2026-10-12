import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { getDerivedCoordinates, getEnvironmentConfig } from "@vibeeasy/config";
import { expect, it } from "vitest";

const auth = resolve(import.meta.dirname, "../../apps/auth");
const placeholder = "0".repeat(32);
const kvId = "2".repeat(32);
const deployedPath = resolve(auth, "wrangler.generated.jsonc");

it("isolates local KV and requires a real deploy coordinate without exposing it as a variable", () => {
  const outputs = [
    "wrangler.types.jsonc",
    "wrangler.local.jsonc",
    "wrangler.generated.jsonc",
  ].map((name) => resolve(auth, name));
  const originals = outputs.map((path) =>
    existsSync(path) ? readFileSync(path) : null,
  );
  const childEnv = {
    PATH: process.env.PATH,
    VIBEEASY_ENVIRONMENT: "development",
    VIBEEASY_RELEASE: "a".repeat(40),
    VIBEEASY_HYPERDRIVE_ID: "1".repeat(32),
    VIBEEASY_OAUTH_KV_ID: kvId,
  };
  try {
    for (const mode of ["types", "local", "deploy"] as const) {
      execFileSync(
        process.execPath,
        ["--import", "tsx", "scripts/wrangler-config.ts", mode],
        {
          cwd: auth,
          env: childEnv,
          stdio: "pipe",
          timeout: 10_000,
        },
      );
      const config = JSON.parse(
        readFileSync(
          resolve(
            auth,
            mode === "deploy"
              ? "wrangler.generated.jsonc"
              : `wrangler.${mode}.jsonc`,
          ),
          "utf8",
        ),
      );
      const environment = getEnvironmentConfig(
        mode === "deploy" ? "development" : "local",
      );
      expect(config.kv_namespaces).toEqual([
        { binding: "OAUTH_KV", id: mode === "deploy" ? kvId : placeholder },
      ]);
      expect(config.compatibility_flags).toContain(
        "global_fetch_strictly_public",
      );
      expect(config.vars.BETTER_AUTH_URL).toBe(environment.authUrl);
      expect(config.vars.MCP_RESOURCE_URL).toBe(
        getDerivedCoordinates(environment).mcpResourceUrl,
      );
      expect(config.vars).not.toHaveProperty("VIBEEASY_OAUTH_KV_ID");
      expect(config.secrets.required).toEqual([
        "BETTER_AUTH_SECRET",
        ...(mode === "deploy" ? ["SENTRY_AUTH_DSN"] : []),
      ]);
      expect(config.upload_source_maps).toBe(
        mode === "deploy" ? true : undefined,
      );
      for (const key of [
        "SENTRY_AUTH_DSN",
        "SENTRY_AUTH_TOKEN",
        "SENTRY_VERIFICATION_TOKEN",
      ]) {
        expect(config.vars).not.toHaveProperty(key);
      }
    }
    const deployed = readFileSync(deployedPath);
    for (const invalid of [undefined, placeholder, "invalid", "1".repeat(31)]) {
      const result = spawnSync(
        process.execPath,
        ["--import", "tsx", "scripts/wrangler-config.ts", "deploy"],
        {
          cwd: auth,
          env: { ...childEnv, VIBEEASY_OAUTH_KV_ID: invalid },
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("VIBEEASY_OAUTH_KV_ID");
      expect(readFileSync(deployedPath)).toEqual(deployed);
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
