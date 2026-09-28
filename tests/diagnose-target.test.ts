import { getEnvironmentConfig } from "@vibeeasy/config";
import { describe, expect, it } from "vitest";
import { resolveRemoteDiagnosticTarget } from "../scripts/diagnose/cli.js";

describe("diagnose remote target resolution", () => {
  it("uses the selected environment account even when an ambient account ID disagrees", () => {
    const development = getEnvironmentConfig("development");

    const target = resolveRemoteDiagnosticTarget("development", {
      CLOUDFLARE_API_TOKEN: "operator-token",
      CLOUDFLARE_ACCOUNT_ID: "wrong-ambient-account",
    });

    expect(target).toEqual({
      accountId: development.cloudflareAccountId,
      apiToken: "operator-token",
      serviceName: development.platformServiceName,
    });
    expect(target.accountId).not.toBe("wrong-ambient-account");
  });

  it("selects provider coordinates from --env while keeping the token as operator credential", () => {
    const production = getEnvironmentConfig("production");

    const target = resolveRemoteDiagnosticTarget("production", {
      CLOUDFLARE_API_TOKEN: "shared-operator-token",
      CLOUDFLARE_ACCOUNT_ID: "ignored-ambient-account",
    });

    expect(target.accountId).toBe(production.cloudflareAccountId);
    expect(target.serviceName).toBe(production.platformServiceName);
    expect(target.apiToken).toBe("shared-operator-token");
  });
});
