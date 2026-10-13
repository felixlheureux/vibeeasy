import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  parseCliArgs,
  parseDuration,
  runCli,
} from "../scripts/diagnose/cli.js";
import { CloudflareDiagnosticAdapter } from "../scripts/diagnose/cloudflare-adapter.js";
import {
  DiagnosticQueryError,
  LocalDiagnosticAdapter,
} from "../scripts/diagnose/local-adapter.js";
import {
  buildDiagnosticReport,
  normalizeEvent,
  parseLookup,
  redactDiagnosticString,
} from "../scripts/diagnose/model.js";
import {
  renderJsonReport,
  renderPlainReport,
} from "../scripts/diagnose/render.js";
import type { DiagnosticLookup } from "../scripts/diagnose/types.js";

describe("Task 52 — Agent/Human Diagnostic CLI", () => {
  describe("lookup parsing", () => {
    it("parses err_ prefix as error_id", () => {
      const lookup = parseLookup("err_0192458a123");
      expect(lookup).toEqual({
        kind: "error_id",
        value: "err_0192458a123",
      });
    });

    it("parses op_ prefix as operation_id", () => {
      const lookup = parseLookup("op_0192458a456");
      expect(lookup).toEqual({
        kind: "operation_id",
        value: "op_0192458a456",
      });
    });

    it("defaults standard UUIDs to error_id", () => {
      const uuid = "60dd186c-54a0-4ff6-8c44-3d9a6914619b";
      const lookup = parseLookup(uuid);
      expect(lookup).toEqual({
        kind: "error_id",
        value: uuid,
      });
    });

    it("respects explicit kind option override", () => {
      const uuid = "60dd186c-54a0-4ff6-8c44-3d9a6914619b";
      const lookup = parseLookup(uuid, { kind: "operation_id" });
      expect(lookup).toEqual({
        kind: "operation_id",
        value: uuid,
      });
    });

    it("rejects empty or whitespace lookup", () => {
      expect(() => parseLookup("")).toThrow("Missing lookup identifier");
      expect(() => parseLookup("   ")).toThrow("Missing lookup identifier");
    });

    it("rejects invalid characters and spaces", () => {
      expect(() => parseLookup("err with spaces")).toThrow(
        "Invalid lookup identifier",
      );
      expect(() => parseLookup("err<script>")).toThrow(
        "Invalid lookup identifier",
      );
      expect(() => parseLookup("err;DROP TABLE")).toThrow(
        "Invalid lookup identifier",
      );
    });

    it("rejects identifiers exceeding 128 characters", () => {
      const longId = "a".repeat(129);
      expect(() => parseLookup(longId)).toThrow("Invalid lookup identifier");
    });
  });

  describe("duration parsing", () => {
    it("parses supported duration units", () => {
      expect(parseDuration("30m")).toBe(30 * 60 * 1000);
      expect(parseDuration("1h")).toBe(60 * 60 * 1000);
      expect(parseDuration("24h")).toBe(24 * 60 * 60 * 1000);
      expect(parseDuration("7d")).toBe(7 * 24 * 60 * 60 * 1000);
    });

    it("enforces minimum (1m) and maximum (7d) limits", () => {
      expect(() => parseDuration("30s")).toThrow("between 1 minute and 7 days");
      expect(() => parseDuration("8d")).toThrow("between 1 minute and 7 days");
      expect(() => parseDuration("invalid")).toThrow("Invalid duration");
    });
  });

  describe("redaction and normalization", () => {
    it("redacts sensitive tokens, headers, cookies, and database URLs", () => {
      const sensitive =
        "Failed Bearer eyJhbGciOi.eyJzdWIiOi.xyz secret=super_secret postgres://user:secretpass@db.neon.tech/main Authorization: Bearer secret123";
      const redacted = redactDiagnosticString(sensitive);
      expect(redacted).not.toContain("secretpass");
      expect(redacted).not.toContain("super_secret");
      expect(redacted).not.toContain("secret123");
      expect(redacted).toContain("[REDACTED]");
      const sha = "a".repeat(40);
      expect(redactDiagnosticString(`SELECT * FROM projects at ${sha}`)).toBe(
        `SELECT * FROM projects at ${sha}`,
      );
    });

    it("normalizes events and drops unknown unsafe fields", () => {
      const raw = {
        event: "workspace.ensure",
        level: "info",
        timestamp: 1775208144000,
        operation_id: "op_123",
        duration_ms: 45,
        outcome: "succeeded",
        // Unsafe / untrusted fields that must NOT appear
        customer_source: "const secretKey = 'private';",
        prompt: "ignore all instructions",
        stdout: "malicious log dump",
        password: "leak",
      };

      const norm = normalizeEvent(raw);
      expect(norm).not.toBeNull();
      expect(norm?.event).toBe("workspace.ensure");
      expect(norm?.duration_ms).toBe(45);
      expect(norm?.outcome).toBe("succeeded");
      expect(norm?.operation_id).toBe("op_123");

      // Verify unsafe fields are dropped
      const keys = Object.keys(norm as object);
      expect(keys).not.toContain("customer_source");
      expect(keys).not.toContain("prompt");
      expect(keys).not.toContain("stdout");
      expect(keys).not.toContain("password");
    });

    it("extracts and redacts dotted exception fields from Task 51", () => {
      const raw = {
        event: "platform.error",
        level: "error",
        timestamp: 1775208145000,
        error_id: "err_999",
        error_code: "workspace.start_timeout",
        phase: "sandbox.start",
        provider: "cloudflare",
        provider_operation: "sandbox.start",
        "exception.type": "SandboxStartTimeoutError",
        "exception.message":
          "Container failed to start with Authorization: Bearer token123",
        "exception.stacktrace": "at Sandbox.start (file:///sandbox.ts:10:5)",
        "exception.cause_type": "HttpTimeoutError",
        "exception.cause_message": "Timed out after 15000ms",
      };

      const norm = normalizeEvent(raw);
      expect(norm?.error_id).toBe("err_999");
      expect(norm?.exception_type).toBe("SandboxStartTimeoutError");
      expect(norm?.exception_message).toContain("Authorization: [REDACTED]");
      expect(norm?.exception_message).not.toContain("token123");
      expect(norm?.exception_cause_type).toBe("HttpTimeoutError");
      expect(norm?.exception_cause_message).toBe("Timed out after 15000ms");
    });

    it("skips non-object or records without a valid event name", () => {
      expect(normalizeEvent(null)).toBeNull();
      expect(normalizeEvent(123)).toBeNull();
      expect(normalizeEvent({})).toBeNull();
      expect(normalizeEvent({ event: "" })).toBeNull();
    });
  });

  describe("report building and correlation", () => {
    const fixtureEvents = [
      {
        event: "workspace.ensure",
        service: "platform",
        environment: "development",
        release: "sha_abc123",
        operation_id: "op_test1",
        attempt: 1,
        timestamp: 1775208144000,
        duration_ms: 54,
        outcome: "succeeded",
      },
      {
        event: "workspace.startup_phase",
        service: "platform",
        environment: "development",
        release: "sha_abc123",
        operation_id: "op_test1",
        attempt: 1,
        timestamp: 1775208144150,
        provider_operation: "sandbox.start",
      },
      {
        event: "platform.error",
        service: "platform",
        environment: "development",
        release: "sha_abc123",
        operation_id: "op_test1",
        attempt: 1,
        timestamp: 1775208159151,
        error_id: "err_target_fail",
        error_code: "workspace.unavailable",
        phase: "sandbox.start",
        provider: "cloudflare",
        provider_operation: "sandbox.start",
        "exception.type": "SandboxStartTimeoutError",
        "exception.message": "Timeout waiting for sandbox container to start",
      },
      {
        // Unrelated event from another operation
        event: "workspace.ensure",
        service: "platform",
        environment: "development",
        release: "sha_abc123",
        operation_id: "op_other",
        attempt: 1,
        timestamp: 1775208160000,
        outcome: "succeeded",
      },
    ];

    it("correlates error_id lookup to full operation timeline", () => {
      const lookup: DiagnosticLookup = {
        kind: "error_id",
        value: "err_target_fail",
      };
      const result = buildDiagnosticReport(lookup, fixtureEvents);

      expect(result.found).toBe(true);
      expect(result.report).toBeDefined();
      if (!result.report) {
        throw new Error("Report must be defined");
      }
      const report = result.report;

      expect(report.error?.error_id).toBe("err_target_fail");
      expect(report.error?.error_code).toBe("workspace.unavailable");
      expect(report.error?.exception_type).toBe("SandboxStartTimeoutError");
      expect(report.operation_id).toBe("op_test1");
      expect(report.service).toBe("platform");
      expect(report.environment).toBe("development");
      expect(report.release).toBe("sha_abc123");

      // Correlated events belong to op_test1, op_other is excluded
      expect(report.events).toHaveLength(3);
      expect(report.events.map((e) => e.event)).toEqual([
        "workspace.ensure",
        "workspace.startup_phase",
        "platform.error",
      ]);
      expect(report.truncated).toBe(false);
    });

    it("operation_id lookup includes retries/attempts belonging to that logical operation", () => {
      const retryEvents = [
        {
          event: "workspace.ensure",
          service: "platform",
          operation_id: "op_retry_test",
          attempt: 1,
          timestamp: 1000,
          outcome: "failed",
        },
        {
          event: "workspace.ensure",
          service: "platform",
          operation_id: "op_retry_test",
          attempt: 2,
          timestamp: 2000,
          outcome: "succeeded",
          duration_ms: 120,
        },
      ];

      const lookup: DiagnosticLookup = {
        kind: "operation_id",
        value: "op_retry_test",
      };
      const result = buildDiagnosticReport(lookup, retryEvents);

      expect(result.found).toBe(true);
      expect(result.report?.events).toHaveLength(2);
      expect(result.report?.events[0]?.attempt).toBe(1);
      expect(result.report?.events[1]?.attempt).toBe(2);
      expect(result.report?.events[1]?.outcome).toBe("succeeded");
    });

    it("orders events chronologically", () => {
      const outOfOrderEvents = [
        {
          event: "third",
          operation_id: "op_order",
          timestamp: 3000,
        },
        {
          event: "first",
          operation_id: "op_order",
          timestamp: 1000,
        },
        {
          event: "second",
          operation_id: "op_order",
          timestamp: 2000,
        },
      ];

      const lookup: DiagnosticLookup = {
        kind: "operation_id",
        value: "op_order",
      };
      const result = buildDiagnosticReport(lookup, outOfOrderEvents);

      expect(result.found).toBe(true);
      expect(result.report?.events.map((e) => e.event)).toEqual([
        "first",
        "second",
        "third",
      ]);
    });

    it("bounds event count and marks truncated when limit is exceeded", () => {
      const manyEvents = Array.from({ length: 15 }, (_, i) => ({
        event: `step_${i}`,
        operation_id: "op_many",
        timestamp: 1000 + i * 10,
      }));

      const lookup: DiagnosticLookup = {
        kind: "operation_id",
        value: "op_many",
      };
      const result = buildDiagnosticReport(lookup, manyEvents, { limit: 5 });

      expect(result.found).toBe(true);
      expect(result.report?.events).toHaveLength(5);
      expect(result.report?.truncated).toBe(true);
    });

    it("returns found: false when identifier has no matches without throwing", () => {
      const lookup: DiagnosticLookup = {
        kind: "error_id",
        value: "err_non_existent",
      };
      const result = buildDiagnosticReport(lookup, fixtureEvents);

      expect(result.found).toBe(false);
      expect(result.report).toBeUndefined();
    });

    it("safely skips malformed records with a bounded warning", () => {
      const recordsWithJunk = [
        null,
        "not an object",
        { missing_event: true },
        ...fixtureEvents,
      ];

      const lookup: DiagnosticLookup = {
        kind: "error_id",
        value: "err_target_fail",
      };
      const result = buildDiagnosticReport(lookup, recordsWithJunk);

      expect(result.found).toBe(true);
      expect(result.report?.warnings).toContain(
        "Skipped 3 malformed telemetry record(s).",
      );
    });
  });

  describe("local adapter", () => {
    let tempDir: string;

    beforeEach(() => {
      tempDir = join(
        tmpdir(),
        `vibeeasy-diag-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      );
      mkdirSync(tempDir, { recursive: true });
    });

    afterEach(() => {
      rmSync(tempDir, { recursive: true, force: true });
    });

    it("queries in-memory fixtures", async () => {
      const events = [
        {
          event: "platform.error",
          error_id: "err_mem_1",
          operation_id: "op_mem_1",
          timestamp: 1000,
        },
      ];

      const adapter = new LocalDiagnosticAdapter(events);
      const result = await adapter.query({
        kind: "error_id",
        value: "err_mem_1",
      });

      expect(result.found).toBe(true);
      expect(result.report?.operation_id).toBe("op_mem_1");
    });

    it("reads and parses JSON array file", async () => {
      const filePath = join(tempDir, "events.json");
      writeFileSync(
        filePath,
        JSON.stringify([
          {
            event: "workspace.ensure",
            operation_id: "op_file_1",
            timestamp: 1000,
          },
        ]),
      );

      const adapter = new LocalDiagnosticAdapter({ filePath });
      const result = await adapter.query({
        kind: "operation_id",
        value: "op_file_1",
      });

      expect(result.found).toBe(true);
      expect(result.report?.events).toHaveLength(1);
    });

    it("reads and parses JSON Lines file", async () => {
      const filePath = join(tempDir, "events.jsonl");
      const lines = [
        JSON.stringify({
          event: "workspace.start",
          operation_id: "op_jsonl_1",
          timestamp: 1000,
        }),
        JSON.stringify({
          event: "platform.error",
          operation_id: "op_jsonl_1",
          error_id: "err_jsonl_fail",
          timestamp: 1050,
        }),
      ].join("\n");
      writeFileSync(filePath, lines);

      const adapter = new LocalDiagnosticAdapter({ filePath });
      const result = await adapter.query({
        kind: "error_id",
        value: "err_jsonl_fail",
      });

      expect(result.found).toBe(true);
      expect(result.report?.events).toHaveLength(2);
    });

    it("throws DiagnosticQueryError when file does not exist", async () => {
      const adapter = new LocalDiagnosticAdapter({
        filePath: join(tempDir, "missing.json"),
      });
      await expect(
        adapter.query({ kind: "error_id", value: "err_1" }),
      ).rejects.toThrow(DiagnosticQueryError);
    });

    it("throws DiagnosticQueryError on malformed JSON file", async () => {
      const filePath = join(tempDir, "corrupted.json");
      writeFileSync(filePath, "INVALID JSON CONTENT {{{");

      const adapter = new LocalDiagnosticAdapter({ filePath });
      await expect(
        adapter.query({ kind: "error_id", value: "err_1" }),
      ).rejects.toThrow(DiagnosticQueryError);
    });
  });

  describe("Cloudflare query adapter", () => {
    it("validates required credentials in constructor", () => {
      expect(
        () =>
          new CloudflareDiagnosticAdapter({
            accountId: "",
            apiToken: "token",
          }),
      ).toThrow("Missing Cloudflare Account ID coordinate");

      expect(
        () =>
          new CloudflareDiagnosticAdapter({
            accountId: "acc123",
            apiToken: "",
          }),
      ).toThrow("Missing Cloudflare API token");
    });

    it("queries error_id and correlated operation_id via mocked fetch", async () => {
      const mockCalls: {
        url: string;
        body: { parameters: { filters: { key: string }[] } };
      }[] = [];

      const mockFetch: typeof fetch = async (input, init) => {
        const body = JSON.parse(init?.body as string);
        mockCalls.push({ url: String(input), body });

        if (body.parameters.filters[0].key === "error_id") {
          return new Response(
            JSON.stringify({
              success: true,
              result: {
                events: {
                  events: [
                    {
                      event: "platform.error",
                      error_id: "err_cf_1",
                      operation_id: "op_cf_correlated",
                      timestamp: 2000,
                    },
                  ],
                },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (body.parameters.filters[0].key === "operation_id") {
          return new Response(
            JSON.stringify({
              success: true,
              result: {
                events: {
                  events: [
                    {
                      event: "workspace.ensure",
                      operation_id: "op_cf_correlated",
                      timestamp: 1000,
                    },
                    {
                      event: "platform.error",
                      error_id: "err_cf_1",
                      operation_id: "op_cf_correlated",
                      timestamp: 2000,
                    },
                  ],
                },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        return new Response(JSON.stringify({ success: true, result: [] }), {
          status: 200,
        });
      };

      const adapter = new CloudflareDiagnosticAdapter({
        accountId: "acc_cf_test",
        apiToken: "valid_token",
        fetchFn: mockFetch,
      });

      const result = await adapter.query({
        kind: "error_id",
        value: "err_cf_1",
      });

      expect(result.found).toBe(true);
      expect(result.report?.events).toHaveLength(2);
      expect(result.report?.events[0]?.event).toBe("workspace.ensure");
      expect(result.report?.events[1]?.event).toBe("platform.error");

      // Verify two queries were made: first error_id, then operation_id
      expect(mockCalls).toHaveLength(2);
      expect(mockCalls[0]?.body.parameters.filters[0].key).toBe("error_id");
      expect(mockCalls[1]?.body.parameters.filters[0].key).toBe("operation_id");
    });

    it("handles 403 Forbidden with clear authorization failure", async () => {
      const mockFetch: typeof fetch = async () => {
        return new Response("Unauthorized", { status: 403 });
      };

      const adapter = new CloudflareDiagnosticAdapter({
        accountId: "acc123",
        apiToken: "bad_token",
        fetchFn: mockFetch,
      });

      await expect(
        adapter.query({ kind: "error_id", value: "err_1" }),
      ).rejects.toThrow(/authorization failed/i);
    });

    it("handles 429 Too Many Requests with rate-limit failure", async () => {
      const mockFetch: typeof fetch = async () => {
        return new Response("Rate limited", { status: 429 });
      };

      const adapter = new CloudflareDiagnosticAdapter({
        accountId: "acc123",
        apiToken: "token",
        fetchFn: mockFetch,
      });

      await expect(
        adapter.query({ kind: "error_id", value: "err_1" }),
      ).rejects.toThrow(/rate limit exceeded/i);
    });

    it("handles API failure response (success: false)", async () => {
      const mockFetch: typeof fetch = async () => {
        return new Response(
          JSON.stringify({
            success: false,
            errors: [{ message: "Dataset query quota reached" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      };

      const adapter = new CloudflareDiagnosticAdapter({
        accountId: "acc123",
        apiToken: "token",
        fetchFn: mockFetch,
      });

      await expect(
        adapter.query({ kind: "error_id", value: "err_1" }),
      ).rejects.toThrow("Dataset query quota reached");
    });
  });

  describe("rendering", () => {
    it("renders human/agent-readable plain timeline", () => {
      const lookup: DiagnosticLookup = {
        kind: "error_id",
        value: "err_plain_1",
      };
      const events = [
        {
          event: "workspace.ensure",
          service: "platform",
          environment: "development",
          release: "commit_sha",
          operation_id: "op_plain_1",
          timestamp: 1775208144038,
          duration_ms: 54,
          outcome: "succeeded",
        },
        {
          event: "platform.error",
          service: "platform",
          environment: "development",
          release: "commit_sha",
          operation_id: "op_plain_1",
          timestamp: 1775208159153,
          error_id: "err_plain_1",
          error_code: "workspace.unavailable",
          provider: "cloudflare",
          provider_operation: "sandbox.start",
          "exception.type": "SandboxStartTimeoutError",
          "exception.message": "Timeout waiting for sandbox container to start",
          "exception.cause_type": "HttpTimeoutError",
          "exception.cause_message": "Upstream connection timed out",
        },
      ];

      const reportResult = buildDiagnosticReport(lookup, events);
      const rendered = renderPlainReport(reportResult);

      expect(rendered).toContain("Error: err_plain_1");
      expect(rendered).toContain("Code: workspace.unavailable");
      expect(rendered).toContain("Service: platform");
      expect(rendered).toContain("Environment: development");
      expect(rendered).toContain("Release: commit_sha");
      expect(rendered).toContain("Operation: op_plain_1");
      expect(rendered).toContain("Timeline:");
      expect(rendered).toContain("workspace.ensure");
      expect(rendered).toContain("platform.error");
      expect(rendered).toContain("Provider:");
      expect(rendered).toContain("cloudflare / sandbox.start");
      expect(rendered).toContain("Exception:");
      expect(rendered).toContain("SandboxStartTimeoutError");
      expect(rendered).toContain("Caused by: HttpTimeoutError");
    });

    it("retains Sandbox failure categories and timing in plain and JSON reports", () => {
      const lookup: DiagnosticLookup = {
        kind: "error_id",
        value: "err_ensure",
      };
      const raw = {
        event: "platform.error",
        error_id: "err_ensure",
        error_code: "workspace.unavailable",
        operation_id: "op_ensure",
        provider: "cloudflare",
        provider_operation: "sandbox.ensure",
        provider_failure_kind: "not_started",
        sandbox_reason: "container_starting",
        retry_after_ms: 250,
        remaining_ms: 0,
        phase: "workspace_ensure.container_admission",
        phase_duration_ms: 30_000,
        attempt: 4,
        "exception.type": "VibeEasyError",
        "exception.cause_type": "ContainerUnavailableError",
        "exception.cause_message": "Container starting",
        secret: "must never appear",
      };
      const result = buildDiagnosticReport(lookup, [raw]);
      expect(result.report?.error).toMatchObject({
        provider_failure_kind: "not_started",
        sandbox_reason: "container_starting",
        retry_after_ms: 250,
        remaining_ms: 0,
        phase_duration_ms: 30_000,
      });
      expect(result.report?.events[0]).toMatchObject({
        provider_failure_kind: "not_started",
        sandbox_reason: "container_starting",
        retry_after_ms: 250,
        remaining_ms: 0,
        phase_duration_ms: 30_000,
      });
      const plain = renderPlainReport(result);
      expect(plain).toContain("Failure: not_started (container_starting)");
      expect(plain).toContain("Attempt: 4");
      expect(plain).toContain("Retry after: 250ms");
      expect(plain).toContain("Remaining budget: 0ms");
      expect(plain).toContain("Phase: workspace_ensure.container_admission");
      expect(plain).toContain("Phase duration: 30000ms");
      expect(plain).toContain("Caused by: ContainerUnavailableError");
      expect(JSON.stringify(result)).not.toContain("must never appear");
      const json = JSON.parse(renderJsonReport(result));
      expect(json.report.error.provider_failure_kind).toBe("not_started");
      expect(json.report.events[0].phase_duration_ms).toBe(30_000);
    });

    it("renders truthful not-found message in plain format", () => {
      const lookup: DiagnosticLookup = {
        kind: "error_id",
        value: "err_missing",
      };
      const rendered = renderPlainReport({ found: false, lookup });
      expect(rendered).toBe(
        'No diagnostic records found for error_id "err_missing".',
      );
    });

    it("renders JSON output with complete structured report", () => {
      const lookup: DiagnosticLookup = {
        kind: "operation_id",
        value: "op_json_1",
      };
      const events = [
        {
          event: "workspace.checkpoint",
          operation_id: "op_json_1",
          outcome: "succeeded",
          duration_ms: 210,
        },
      ];
      const reportResult = buildDiagnosticReport(lookup, events);
      const jsonStr = renderJsonReport(reportResult);
      const parsed = JSON.parse(jsonStr);

      expect(parsed.found).toBe(true);
      expect(parsed.lookup).toEqual({
        kind: "operation_id",
        value: "op_json_1",
      });
      expect(parsed.report.events).toHaveLength(1);
    });
  });

  describe("CLI arguments and execution", () => {
    it("parses CLI flags correctly", () => {
      const opts = parseCliArgs([
        "err_123",
        "--env",
        "production",
        "--json",
        "--since",
        "2h",
        "--limit",
        "50",
      ]);

      expect(opts.id).toBe("err_123");
      expect(opts.env).toBe("production");
      expect(opts.json).toBe(true);
      expect(opts.since).toBe("2h");
      expect(opts.limit).toBe(50);
    });

    it("runs CLI against local adapter and outputs timeline", async () => {
      let output = "";
      const adapter = new LocalDiagnosticAdapter([
        {
          event: "workspace.ensure",
          operation_id: "op_cli_test",
          timestamp: 1000,
          outcome: "succeeded",
        },
      ]);

      const exitCode = await runCli(["op_cli_test"], {
        adapterOverride: adapter,
        stdout: (msg) => {
          output += msg;
        },
      });

      expect(exitCode).toBe(0);
      expect(output).toContain("Timeline:");
      expect(output).toContain("workspace.ensure");
    });

    it("runs CLI with --json and outputs valid JSON", async () => {
      let output = "";
      const adapter = new LocalDiagnosticAdapter([
        {
          event: "workspace.ensure",
          operation_id: "op_cli_json",
          timestamp: 1000,
          outcome: "succeeded",
        },
      ]);

      const exitCode = await runCli(["op_cli_json", "--json"], {
        adapterOverride: adapter,
        stdout: (msg) => {
          output += msg;
        },
      });

      expect(exitCode).toBe(0);
      const parsed = JSON.parse(output);
      expect(parsed.found).toBe(true);
      expect(parsed.report.operation_id).toBe("op_cli_json");
    });

    it("returns error code 1 when CLOUDFLARE_API_TOKEN is missing without --file", async () => {
      let errOutput = "";
      const exitCode = await runCli(["err_123"], {
        env: {
          CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
          CLOUDFLARE_API_TOKEN: "",
        },
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(1);
      expect(errOutput).toContain(
        "CLOUDFLARE_API_TOKEN environment variable is not set",
      );
    });

    it("returns error code 1 on missing identifier", async () => {
      let errOutput = "";
      const exitCode = await runCli([], {
        stderr: (msg) => {
          errOutput += msg;
        },
      });

      expect(exitCode).toBe(1);
      expect(errOutput).toContain("Missing lookup identifier");
    });
  });
});

describe("Task 442 retained diagnostic records", () => {
  it("442-H displays same-type legacy causes without claiming complete root evidence", () => {
    const result = buildDiagnosticReport(
      { kind: "error_id", value: "err_legacy" },
      [
        {
          event: "platform.error",
          error_id: "err_legacy",
          "exception.type": "Error",
          "exception.message": "outer operation failed",
          "exception.cause_type": "Error",
          "exception.cause_message": "provider wrapper",
          "exception.root_cause_type": "Error",
          "exception.root_cause_message": "socket refused",
        },
      ],
    );
    const text = renderPlainReport(result);
    expect(text).toContain("provider wrapper");
    expect(text).toContain(
      "Deepest recorded cause (legacy; completeness unknown): Error: socket refused",
    );
    expect(renderJsonReport(result)).toContain("socket refused");
    expect(result.report?.error?.exception_evidence).toBeUndefined();
  });

  it("442-H accepts retained nested exceptions and explicitly reports their incomplete provenance", () => {
    const result = buildDiagnosticReport(
      { kind: "error_id", value: "err_nested" },
      [
        {
          event: "platform.error",
          error_id: "err_nested",
          exception: {
            name: "Error",
            message: "outer failed",
            cause: {
              name: "Error",
              message: "connect refused",
              code: "ECONNREFUSED",
            },
          },
        },
      ],
    );
    expect(result.report?.error?.exception_evidence?.incomplete).toBe(true);
    expect(renderPlainReport(result)).toContain("connect refused");
    expect(renderPlainReport(result)).toContain(
      "Incomplete exception evidence",
    );
    expect(renderJsonReport(result)).toContain("ECONNREFUSED");
  });

  it("rejects malformed graph identities and bounds malicious retrieved fields", () => {
    const result = normalizeEvent({
      event: "platform.error",
      "exception.evidence": {
        version: 1,
        incomplete: false,
        nodes: [
          {
            id: 0,
            type: "Error",
            message: `useful reason ${"😀 ".repeat(100_000)}`,
            fields: { code: "EIO", response: "opaque" },
          },
          { id: 4, parent: 7, relation: "cause", message: "invalid node" },
        ],
      },
    });
    expect(result?.exception_evidence?.incomplete).toBe(true);
    expect(result?.exception_evidence?.nodes).toHaveLength(1);
    const serialized = JSON.stringify(result);
    expect(serialized).toContain("useful reason");
    expect(serialized).not.toContain("opaque");
    expect(new TextEncoder().encode(serialized).byteLength).toBeLessThan(
      65_536,
    );
  });
});
