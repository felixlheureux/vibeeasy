import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("declares a source-only SPA with Worker-first API and no database packages", () => {
  const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
  expect(config.d1_databases).toBeUndefined();
  expect(config.assets.not_found_handling).toBe("single-page-application");
  expect(config.assets.run_worker_first).toEqual(["/api/*", "/health"]);
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  for (const name of Object.keys({
    ...pkg.dependencies,
    ...pkg.devDependencies,
  })) {
    expect(name).not.toMatch(
      /react|drizzle|better-auth|tanstack|zustand|matter/,
    );
  }
});
