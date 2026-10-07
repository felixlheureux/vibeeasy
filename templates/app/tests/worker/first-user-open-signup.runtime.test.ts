import { env } from "cloudflare:workers";
import { expect, it, vi } from "vitest";

vi.mock("../../src/shared/auth-policy", () => ({
  PUBLIC_SIGNUP_ENABLED: true,
}));

import {
  createFirstUser,
  inspectFirstUser,
} from "../../src/server/accounts/first-user";

// DB has no migrations: policy rejection must happen before any D1 access.
it("disables internal first-user admission and inspection when source enables signup", async () => {
  expect(await inspectFirstUser(env)).toEqual({ state: "unavailable" });
  expect(
    await createFirstUser(env, {
      email: "first@example.com",
      name: "First",
      password: "password-123",
    }),
  ).toEqual({ state: "unavailable" });
});
