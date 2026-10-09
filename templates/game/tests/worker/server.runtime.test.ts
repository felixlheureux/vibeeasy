import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import app from "../../src/server";

it("serves read-only JSON health without a database binding", async () => {
  const response = await app.request("https://game.test/health");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(await response.json()).toEqual({ status: "ok" });
  expect("DB" in env).toBe(false);
});
it("has no invented leaderboard or session API", async () => {
  const response = await app.request("https://game.test/api/leaderboard");
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "not_found" });
});
