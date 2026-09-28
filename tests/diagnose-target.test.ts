import { getEnvironmentConfig } from "@vibeeasy/config";
import { describe, expect, it } from "vitest";
import { resolveRemoteDiagnosticTarget } from "../scripts/diagnose/cli.js";

describe("diagnose remote target resolution", () => {
  it("uses the Doppler-projected account coordinate", () => {
    const development = getEnvironmentConfig("development");

    const target = resolveRemoteDiagnosticTarget("development", {
      CLOUDFLARE_API_TOKEN: "operator-token",
      CLOUDFLARE_ACCOUNT_ID: "11111111111111111111111111111111",
    });

    expect(target).toEqual({
      accountId: "11111111111111111111111111111111",
      apiToken: "operator-token",
      serviceName: development.platformServiceName,
    });
    expect(development.platformServiceName).toBe("api-dev");
  });

  it("selects provider coordinates from --env while keeping the token as operator credential", () => {
    const production = getEnvironmentConfig("production");

    const target = resolveRemoteDiagnosticTarget("production", {
      CLOUDFLARE_API_TOKEN: "shared-operator-token",
      CLOUDFLARE_ACCOUNT_ID: "22222222222222222222222222222222",
    });

    expect(target.accountId).toBe("22222222222222222222222222222222");
    expect(target.serviceName).toBe(production.platformServiceName);
    expect(target.apiToken).toBe("shared-operator-token");
  });
});
