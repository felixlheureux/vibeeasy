import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("development Platform observability deployment", () => {
  it("generates persistent invocation logs at full sampling", () => {
    execFileSync(process.execPath, ["--import", "tsx", "apps/platform/scripts/wrangler-config.ts", "deploy"], {
      cwd: process.cwd(),
      env: {
        PATH: process.env.PATH ?? "",
        VIBEEASY_ENVIRONMENT: "development",
        VIBEEASY_HYPERDRIVE_ID: "11111111111111111111111111111111",
        VIBEEASY_RELEASE: "a".repeat(40),
        GITHUB_APP_ID: "1",
        GITHUB_APP_INSTALLATION_ID: "1",
        CLOUDFLARE_ACCOUNT_ID: "1".repeat(32),
      },
    });
    const config = JSON.parse(readFileSync("apps/platform/wrangler.generated.jsonc", "utf8"));
    expect(config.observability).toMatchObject({
      enabled: true,
      logs: { enabled: true, invocation_logs: true, head_sampling_rate: 1 },
    });
    expect(config.vars).not.toHaveProperty("CLOUDFLARE_API_TOKEN");
  });
});
