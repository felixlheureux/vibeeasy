import { describe, expect, it } from "vitest";
import {
  ControlPanelAccountSchema,
  ControlPanelChangePasswordSchema,
  ControlPanelIdentitySchema,
  ControlPanelRevokeOtherSessionsSchema,
  ControlPanelSignInSchema,
  SessionSignInSchema,
} from "./auth.js";

describe("sign-in request contracts", () => {
  const password = "  unchanged password  ";

  it("shares credential acceptance without changing password bytes", () => {
    for (const email of ["person@example.com", "person+tag@sub.example.com"]) {
      const input = { email, password };
      expect(ControlPanelSignInSchema.parse(input)).toEqual(input);
      expect(SessionSignInSchema.parse(input)).toEqual(input);
    }
    for (const input of [
      { email: "not-an-email", password },
      { email: "person@example.com", password: "" },
      { email: "person@example.com", password: 12 },
      { password },
    ]) {
      expect(ControlPanelSignInSchema.safeParse(input).success).toBe(false);
      expect(SessionSignInSchema.safeParse(input).success).toBe(false);
    }
  });

  it("retains direct facade options and strips unrelated keys", () => {
    const credentials = { email: "person@example.com", password };
    expect(
      SessionSignInSchema.parse({
        ...credentials,
        rememberMe: false,
        callbackURL: "/after-sign-in",
        ignored: "value",
      }),
    ).toEqual({
      ...credentials,
      rememberMe: false,
      callbackURL: "/after-sign-in",
    });
    expect(
      SessionSignInSchema.safeParse({ ...credentials, rememberMe: "false" })
        .success,
    ).toBe(false);
  });
});

it("keeps account projection separate from minimal identity", () => {
  expect(
    ControlPanelAccountSchema.parse({
      email: "person@example.com",
      id: "private",
      token: "secret",
    }),
  ).toEqual({ email: "person@example.com" });
  expect(
    ControlPanelAccountSchema.safeParse({ email: "invalid" }).success,
  ).toBe(false);
  expect(
    ControlPanelIdentitySchema.parse({
      authenticated: true,
      accountScope: "a".repeat(64),
      email: "person@example.com",
    }),
  ).toEqual({ authenticated: true, accountScope: "a".repeat(64) });
});

it("bounds security inputs and preserves the canonical signup password policy", () => {
  const input = {
    current_password: " old bytes ",
    new_password: " new bytes ",
  };
  expect(ControlPanelChangePasswordSchema.parse(input)).toEqual(input);
  for (const value of [
    { ...input, current_password: "" },
    { ...input, current_password: "x".repeat(129) },
    { ...input, new_password: "short" },
    { ...input, new_password: "x".repeat(129) },
    { ...input, confirm_password: input.new_password },
    { ...input, revokeOtherSessions: false },
  ])
    expect(ControlPanelChangePasswordSchema.safeParse(value).success).toBe(
      false,
    );
  expect(ControlPanelRevokeOtherSessionsSchema.parse({})).toEqual({});
  expect(
    ControlPanelRevokeOtherSessionsSchema.safeParse({ token: "private" })
      .success,
  ).toBe(false);
});
