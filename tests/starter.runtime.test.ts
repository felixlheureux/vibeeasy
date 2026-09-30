import { env, exports } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";

beforeAll(async () => {
  const migrations = (
    env as typeof env & {
      TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
    }
  ).TEST_MIGRATIONS;
  await applyD1Migrations(env.DB, migrations);
});

it("serves the canonical starter API with migrated local D1", async () => {
  await env.DB.prepare("INSERT INTO notes (text) VALUES (?)")
    .bind("runtime proof")
    .run();
  for (const [path, expected] of [
    ["/health", { status: "ok" }],
    ["/api/hello", { message: "Hello from VibeEasy" }],
    ["/api/database", { status: "ok", count: 1 }],
  ] as const) {
    const response = await exports.default.fetch(
      new Request(`https://starter.test${path}`),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(expected);
  }
});
