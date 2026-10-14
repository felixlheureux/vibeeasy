import { describe, expect, it } from "vitest";
import { CloudflareDiagnosticAdapter } from "../scripts/diagnose/cloudflare-adapter.js";
import { renderJsonReport, renderPlainReport } from "../scripts/diagnose/render.js";

interface TelemetryQueryBody {
  queryId?: string;
  view?: string;
  timeframe?: { from?: number; to?: number };
  parameters?: {
    filterCombination?: string;
    filters?: Array<{
      key?: string;
      operation?: string;
      type?: string;
      value?: string;
    }>;
  };
  limit?: number;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Cloudflare diagnostic telemetry adapter contract", () => {
  it("retains the hosted nested exception graph instead of rebuilding its lossy native Error copy", async () => {
    // Task 448's actual Workers Logs response nests dotted exception fields and
    // serializes the extra native Error argument's cause as { name: 'Error' }.
    const source = {
      event: "platform.error",
      level: "error",
      error_id: "448-owned-error",
      operation_id: "448-owned-operation",
      error_code: "internal.unexpected",
      exception: {
        name: "Error",
        type: "Error",
        message: "Native helper refused",
        stacktrace: "Error: Native helper refused\n    at ownedNative (index.js:10:2)",
        cause_type: "Error",
        cause_message: "Configuration unavailable password=nested-secret-canary",
        root_cause_type: "Error",
        root_cause_message: "Configuration unavailable password=nested-secret-canary",
        cause: { name: "Error" },
        evidence: {
          version: 1,
          incomplete: false,
          omitted: "unselected_payload_fields",
          nodes: [
            { id: 0, type: "Error", message: "Native helper refused" },
            {
              id: 1,
              parent: 0,
              relation: "cause",
              type: "Error",
              message: "Configuration unavailable password=nested-secret-canary",
              stack: "Error: Configuration unavailable\n    at ownedConfiguration (index.js:20:3)",
            },
          ],
        },
      },
    };
    const adapter = new CloudflareDiagnosticAdapter({
      accountId: "fixture-account",
      apiToken: "fixture-token",
      serviceName: "api-dev",
      fetchFn: async () =>
        jsonResponse({
          success: true,
          result: { events: { events: [{ timestamp: 2_000, source }] } },
        }),
    });
    const result = await adapter.query({ kind: "error_id", value: source.error_id });
    expect(result.found).toBe(true);
    expect(result.report?.error).toMatchObject({
      exception_type: "Error",
      exception_message: "Native helper refused",
      exception_stacktrace: expect.stringContaining("ownedNative"),
      exception_cause_type: "Error",
      exception_cause_message: "Configuration unavailable password=[REDACTED]",
      exception_root_cause_message: "Configuration unavailable password=[REDACTED]",
      exception_evidence: {
        incomplete: false,
        nodes: [
          { id: 0, type: "Error", message: "Native helper refused" },
          {
            id: 1,
            parent: 0,
            relation: "cause",
            type: "Error",
            message: "Configuration unavailable password=[REDACTED]",
            stack: expect.stringContaining("ownedConfiguration"),
          },
        ],
      },
    });
    const json = renderJsonReport(result);
    const text = renderPlainReport(result);
    expect(text).toContain("Cause #1 (parent #0): Error: Configuration unavailable");
    expect(text).not.toContain("Incomplete exception evidence");
    expect(json).toContain("ownedConfiguration");
    expect(json + text).not.toContain("nested-secret-canary");
    expect(json + text).not.toContain("unsupported_message");
  });

  it("uses the current ad-hoc query shape, scopes to the Worker service, and unwraps source payloads", async () => {
    const calls: TelemetryQueryBody[] = [];

    const mockFetch: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as TelemetryQueryBody;
      calls.push(body);

      const lookup = body.parameters?.filters?.find(
        (filter) => filter.key === "error_id" || filter.key === "operation_id",
      );

      if (lookup?.key === "error_id") {
        return jsonResponse({
          success: true,
          result: {
            events: {
              events: [
                {
                  timestamp: 2_000,
                  source: {
                    level: "error",
                    event: "platform.error",
                    service: "platform",
                    environment: "development",
                    release: "sha_test",
                    error_id: "err_cf_1",
                    error_code: "workspace.unavailable",
                    operation_id: "op_cf_correlated",
                  },
                },
              ],
            },
          },
        });
      }

      if (lookup?.key === "operation_id") {
        return jsonResponse({
          success: true,
          result: {
            events: {
              events: [
                {
                  timestamp: 1_000,
                  source: JSON.stringify({
                    level: "info",
                    event: "workspace.ensure",
                    service: "platform",
                    environment: "development",
                    release: "sha_test",
                    operation_id: "op_cf_correlated",
                    outcome: "succeeded",
                    duration_ms: 42,
                  }),
                },
                {
                  timestamp: 2_000,
                  source: {
                    level: "error",
                    event: "platform.error",
                    service: "platform",
                    environment: "development",
                    release: "sha_test",
                    error_id: "err_cf_1",
                    error_code: "workspace.unavailable",
                    operation_id: "op_cf_correlated",
                  },
                },
              ],
            },
          },
        });
      }

      throw new Error(`Unexpected telemetry query: ${JSON.stringify(body)}`);
    };

    const adapter = new CloudflareDiagnosticAdapter({
      accountId: "acc_cf_test",
      apiToken: "valid_token",
      serviceName: "api-dev",
      fetchFn: mockFetch,
    });

    const result = await adapter.query({
      kind: "error_id",
      value: "err_cf_1",
    });

    expect(result.found).toBe(true);
    expect(result.report?.operation_id).toBe("op_cf_correlated");
    expect(result.report?.events.map((event) => event.event)).toEqual([
      "workspace.ensure",
      "platform.error",
    ]);
    expect(result.report?.events[0]?.timestamp).toBe(1_000);

    expect(calls).toHaveLength(2);
    for (const body of calls) {
      expect(body.queryId).toBe("vibeeasy-diagnose");
      expect(body.view).toBe("events");
      expect(body.parameters?.filterCombination).toBe("and");
      expect(body.limit).toBe(100);
      expect(body.timeframe?.from).toEqual(expect.any(Number));
      expect(body.timeframe?.to).toEqual(expect.any(Number));

      const serviceFilter = body.parameters?.filters?.find(
        (filter) => filter.key === "$metadata.service",
      );
      expect(serviceFilter).toEqual({
        key: "$metadata.service",
        operation: "eq",
        type: "string",
        value: "api-dev",
      });

      const lookupFilter = body.parameters?.filters?.find(
        (filter) => filter.key !== "$metadata.service",
      );
      expect(lookupFilter?.operation).toBe("eq");
      expect(lookupFilter?.type).toBe("string");
    }

    expect(calls[0]?.parameters?.filters?.[0]?.key).toBe("error_id");
    expect(calls[1]?.parameters?.filters?.[0]?.key).toBe("operation_id");
  });

  it("reports HTTP 400 as a rejected query rather than a permission failure", async () => {
    const adapter = new CloudflareDiagnosticAdapter({
      accountId: "acc123",
      apiToken: "workers_admin_token",
      serviceName: "api-dev",
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            success: false,
            errors: [{ message: "invalid query payload" }],
          }),
          {
            status: 400,
            statusText: "Bad Request",
            headers: { "Content-Type": "application/json" },
          },
        ),
    });

    let message = "";
    try {
      await adapter.query({ kind: "error_id", value: "err_1" });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain("HTTP 400 Bad Request");
    expect(message).toContain("invalid query payload");
    expect(message).not.toMatch(/authorization failed/i);
    expect(message).not.toMatch(/permission/i);
  });

  it("distinguishes authentication from authorization and bounds/redacts provider errors", async () => {
    const unauthorized = new CloudflareDiagnosticAdapter({
      accountId: "acc123",
      apiToken: "expired_token",
      fetchFn: async () => new Response("Unauthorized", { status: 401 }),
    });

    await expect(
      unauthorized.query({ kind: "error_id", value: "err_1" }),
    ).rejects.toThrow(/authentication failed/i);

    const forbidden = new CloudflareDiagnosticAdapter({
      accountId: "acc123",
      apiToken: "wrong_scope_token",
      serviceName: "api-dev",
      fetchFn: async () =>
        new Response(
          "Authorization: Bearer super_secret_provider_token scope denied",
          { status: 403 },
        ),
    });

    let message = "";
    try {
      await forbidden.query({ kind: "error_id", value: "err_1" });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toMatch(/authorization failed/i);
    expect(message).toContain("account acc123, Worker api-dev");
    expect(message).toContain("Workers Observability Write");
    expect(message).toContain("[REDACTED]");
    expect(message).not.toContain("super_secret_provider_token");
  });
});
