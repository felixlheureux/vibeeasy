import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("development Platform observability deployment", () => {
  it("generates invocation logs and automatic RPC traces at full development sampling", () => {
    execFileSync(process.execPath, ["--import", "tsx", "apps/platform/scripts/wrangler-config.ts", "deploy"], {
      cwd: process.cwd(),
      env: {
        PATH: process.env.PATH ?? "",
        VIBEEASY_ENVIRONMENT: "development",
          VIBEEASY_PRODUCTION_ROUTE_KV_ID: "3".repeat(32),
        VIBEEASY_HYPERDRIVE_ID: "11111111111111111111111111111111",
        VIBEEASY_RELEASE: "a".repeat(40),
        CLOUDFLARE_ACCOUNT_ID: "1".repeat(32),
      },
    });
    const config = JSON.parse(readFileSync("apps/platform/wrangler.generated.jsonc", "utf8"));
    expect(config.observability).toMatchObject({
      enabled: true,
      redact_query_string: true,
      logs: { enabled: true, invocation_logs: true, head_sampling_rate: 1 },
      traces: { enabled: true, head_sampling_rate: 1 },
    });
    expect(config.compatibility_date).toBe("2026-09-21");
    expect(config.compatibility_flags).toEqual([
      "nodejs_compat",
      "global_fetch_strictly_public",
      "enable_request_signal",
      "durable_object_io_tasks_prevent_eviction",
    ]);
    expect(config.vars).not.toHaveProperty("CLOUDFLARE_API_TOKEN");
  });
});
