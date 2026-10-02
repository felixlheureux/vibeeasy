import { describe, expect, it } from "vitest";
import {
  ControlPanelSignInSchema,
  DashboardReturnPathSchema,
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

it("restricts dashboard continuation to canonical internal destinations", () => {
  for (const path of [
    "/",
    "/getting-started",
    "/projects/prj_token",
    "/?q=example%20value&include_archived=true",
  ])
    expect(DashboardReturnPathSchema.safeParse(path).success).toBe(true);
  for (const path of [
    "https://dash.vibeeasy.dev/",
    "https://evil.invalid/",
    "//evil.invalid",
    "/\\evil.invalid",
    "/%2f%2fevil.invalid",
    "/%252f%252fevil.invalid",
    "/foo/../getting-started",
    "/foo#fragment",
    "/api/auth/start",
    "javascript:alert(1)",
    "/?q=raw\nvalue",
  ])
    expect(DashboardReturnPathSchema.safeParse(path).success).toBe(false);
});
