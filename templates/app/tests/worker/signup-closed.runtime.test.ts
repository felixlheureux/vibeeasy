import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, expect, it, vi } from "vitest";

vi.mock("../../src/shared/auth-policy", () => ({
  PUBLIC_SIGNUP_ENABLED: false,
}));

import app from "../../src/server/index";

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
it("rejects direct signup under intentionally closed source policy", async () => {
  const response = await app.fetch(
    new Request("https://app.test/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        Origin: "https://app.test",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Ordinary",
        email: "ordinary@app.test",
        password: "password123",
      }),
    }),
    env,
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: { code: "signup_closed" } });
  expect(response.headers.get("Set-Cookie")).toBeNull();
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
  ).toEqual({ count: 0 });
});
