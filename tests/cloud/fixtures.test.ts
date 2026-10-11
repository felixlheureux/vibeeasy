import { describe, expect, it, vi } from "vitest";
import {
  boundLogTail,
  type CloudResourceOwnership,
  cleanupCloudResources,
  formatDiagnosticBlock,
  redactSecrets,
} from "./fixtures.js";

function resources(order: string[]): CloudResourceOwnership {
  const step = (name: string) =>
    vi.fn(async () => {
      order.push(name);
    });
  return {
    browser: { close: step("browser") },
    client: { close: step("client") },
    cloudflare: { cleanup: step("compute") },
    postgres: { cleanup: step("rows"), close: step("database") },
    projectId: "project-internal",
    workspaceId: "workspace-internal",
    userEmail: "fixture@example.invalid",
  };
}

describe("secret redaction utility", () => {
  it("redacts signed preview navigation and reserved cookies from failure evidence", () => {
    const input =
      "goto https://prj-example.preview.vibeeasy.dev/s/v2.private-token Cookie: __Host-ve_preview=v2.cookie-token; theme=dark";
    const redacted = redactSecrets(input);
    expect(redacted).not.toContain("private-token");
    expect(redacted).not.toContain("cookie-token");
    expect(redacted).toContain("theme=dark");
  });
  it("redacts GitHub personal access tokens, app tokens, and fine-grained PATs", () => {
    const input =
      "Auth failed with ghp_123456789012345678901234567890123456 and fine-grained github_pat_11AAAAAAA0123456789012_abcdef1234567890";
    const redacted = redactSecrets(input);
    expect(redacted).not.toContain("ghp_123456789012345678901234567890123456");
    expect(redacted).not.toContain(
      "github_pat_11AAAAAAA0123456789012_abcdef1234567890",
    );
    expect(redacted).toBe(
      "Auth failed with [REDACTED] and fine-grained [REDACTED]",
    );
  });

  it("redacts Cloudflare tokens and Bearer authorization tokens", () => {
    const input =
      "Request headers: { Authorization: 'Bearer cf_secret_token_1234567890123456' } and token cf_abc1234567890123456";
    const redacted = redactSecrets(input);
    expect(redacted).not.toContain("cf_secret_token_1234567890123456");
    expect(redacted).not.toContain("cf_abc1234567890123456");
    expect(redacted).toContain("Authorization: [REDACTED]");
    expect(redacted).toContain("[REDACTED]");
  });

  it("redacts database credentials in connection strings while preserving database name", () => {
    const input =
      "Postgres failed to connect to postgresql://vibeeasy:super_secret_password_123@ep-cool-db.us-east-1.neon.tech:5432/vibeeasy?sslmode=require";
    const redacted = redactSecrets(input);
    expect(redacted).not.toContain("super_secret_password_123");
    expect(redacted).toBe(
      "Postgres failed to connect to postgresql://vibeeasy:[REDACTED]@ep-cool-db.us-east-1.neon.tech:5432/vibeeasy?sslmode=require",
    );
  });

  it("redacts PEM private keys completely", () => {
    const key = [
      "-----BEGIN RSA PRIVATE KEY-----",
      "MIIEowIBAAKCAQEA0r1m5n6p7q8r9s0t1u2v3w4x5y6z7a8b9c0d1e2f3g4h5i6j",
      "k7l8m9n0o1p2q3r4s5t6u7v8w9x0y1z2a3b4c5d6e7f8g9h0i1j2k3l4m5n6o7p8",
      "-----END RSA PRIVATE KEY-----",
    ].join("\n");
    const input = `Configured GitHub App with key:\n${key}\nReady.`;
    const redacted = redactSecrets(input);
    expect(redacted).not.toContain("MIIEowIBAAKCAQEA");
    expect(redacted).toBe(
      "Configured GitHub App with key:\n[REDACTED_PRIVATE_KEY]\nReady.",
    );
  });

  it("redacts session cookies and authorization tokens in cookies", () => {
    const input =
      "Cookie: better-auth.session_token=secret_session_token_xyz987; theme=dark; session=sensitive_cookie_value";
    const redacted = redactSecrets(input);
    expect(redacted).not.toContain("secret_session_token_xyz987");
    expect(redacted).not.toContain("sensitive_cookie_value");
    expect(redacted).toBe(
      "Cookie: better-auth.session_token=[REDACTED]; theme=dark; session=[REDACTED]",
    );
  });

  it("redacts sensitive fields in JSON objects and query parameters", () => {
    const json = JSON.stringify({
      apiKey: "secret-key-12345",
      password: "my-password",
      client_secret: "super-client-secret",
      name: "safe-app-name",
    });
    const url =
      "https://vibeeasy.test/callback?code=sensitive_code_123&code_verifier=secret_verifier";
    const redactedJson = redactSecrets(json);
    const redactedUrl = redactSecrets(url);

    expect(redactedJson).not.toContain("secret-key-12345");
    expect(redactedJson).not.toContain("my-password");
    expect(redactedJson).not.toContain("super-client-secret");
    expect(redactedJson).toContain('"name":"safe-app-name"');

    expect(redactedUrl).not.toContain("sensitive_code_123");
    expect(redactedUrl).not.toContain("secret_verifier");
    expect(redactedUrl).toBe(
      "https://vibeeasy.test/callback?code=[REDACTED]&code_verifier=[REDACTED]",
    );
  });

  it("redacts custom literal secrets provided via configuration", () => {
    const customSecret = "custom-ultra-secret-value-xyz";
    const input = `Error output containing ${customSecret} in stack trace`;
    const redacted = redactSecrets(input, [customSecret]);
    expect(redacted).not.toContain(customSecret);
    expect(redacted).toBe("Error output containing [REDACTED] in stack trace");
  });

  it("preserves git commit SHAs, UUIDs, and public IDs", () => {
    const commitSha = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
    const uuid = "019318b8-6789-7000-8000-123456789abc";
    const publicId = "app_019318b8678970008000123456789abc";
    const input = `Checkpoint commit ${commitSha} created for app ${publicId} (internal ${uuid})`;
    const redacted = redactSecrets(input);
    expect(redacted).toBe(input);
  });
});

describe("log tail bounding utility", () => {
  it("bounds output by max lines and bytes", () => {
    const manyLines = Array.from(
      { length: 100 },
      (_, i) => `log line ${i + 1}`,
    ).join("\n");
    const bounded = boundLogTail(manyLines, 10, 500);
    const lines = bounded.split("\n");
    expect(bounded).toContain("log line 100");
    expect(bounded).not.toContain("log line 1\n");
    expect(bounded).toContain("truncated");
    expect(lines.length).toBeLessThanOrEqual(12); // truncation marker + 10 lines
  });
});

describe("diagnostic block formatter", () => {
  it("formats structured diagnostic block with all metadata and cleanup stages", () => {
    const formatted = formatDiagnosticBlock({
      capturedAt: "2026-09-23T20:00:00.000Z",
      runId: "cloud-abc12345",
      environment: "test",
      contractVersion: 1,
      release: "test-rel",
      error: {
        name: "TestError",
        message: "Failure with ghp_123456789012345678901234567890123456",
        status: 502,
        requestId: "req_xyz",
        operationId: "op_abc",
        errorId: "err_def",
      },
      resources: {
        projectId: "project-test-id",
        workspaceId: "wsp-test-id",
        userEmail: "test@example.invalid",
        placementObservation: '{"durableObjectId":"do-1","state":"running"}',
      },
      workspace: {
        status: "ready",
        logsTail: "log line 1\nlog line 2",
      },
      cleanup: {
        browser: "succeeded",
        compute: "failed",
      },
    });

    expect(formatted).toContain("VIBEEASY CLOUD FAILURE DIAGNOSTICS");
    expect(formatted).toContain("Run ID:             cloud-abc12345");
    expect(formatted).toContain("Contract v1");
    expect(formatted).toContain("Status:             502");
    expect(formatted).toContain("Request ID:         req_xyz");
    expect(formatted).toContain("browser             : succeeded");
    expect(formatted).toContain("compute             : failed");
    expect(formatted).not.toContain("ghp_123456789012345678901234567890123456");
    expect(formatted).toContain("[REDACTED]");
  });
});

describe("cloud fixture ownership and failure diagnostics", () => {
  it("signs out its dashboard session before client/provider/row cleanup", async () => {
    const order: string[] = [];
    const owned = resources(order);
    owned.dashboardPreview = {
      close: async () => {
        order.push("dashboard");
      },
    };
    await cleanupCloudResources(owned);
    expect(order).toEqual([
      "browser",
      "dashboard",
      "client",
      "compute",
      "rows",
      "database",
    ]);
  });
  it("cleans resources in dependency order after partial setup", async () => {
    const order: string[] = [];
    const owned = resources(order);
    owned.client = undefined;
    await cleanupCloudResources(owned);
    expect(order).toEqual(["browser", "compute", "rows", "database"]);
  });

  it("reports cleanup failure without erasing the primary failure", async () => {
    const owned = resources([]);
    owned.cloudflare.cleanup = vi.fn(async () => {
      throw new Error("compute cleanup failed");
    });
    const primary = new Error("product failed");
    const rejected = cleanupCloudResources(owned, primary, {
      logger: () => {}, // Suppress console output for test
    });
    await expect(rejected).rejects.toBeInstanceOf(AggregateError);
    await expect(rejected).rejects.toMatchObject({
      errors: [
        primary,
        expect.objectContaining({ message: "compute cleanup failed" }),
      ],
    });
  });

  it("captures actionable diagnostics and outputs them BEFORE any teardown step executes", async () => {
    const events: string[] = [];
    const step = (name: string) =>
      vi.fn(async () => {
        events.push(name);
      });

    let loggedDiagnostic = "";
    const logger = vi.fn((msg: string) => {
      events.push("diagnostic_logged");
      loggedDiagnostic = msg;
    });

    const owned: CloudResourceOwnership = {
      browser: { close: step("browser_closed") },
      client: { close: step("client_closed") },
      cloudflare: { cleanup: step("cloudflare_cleaned") },
      postgres: {
        cleanup: step("postgres_cleaned"),
        close: step("postgres_closed"),
      },
      projectId: "project-internal-12345",
      workspaceId: "workspace-internal-67890",
      userEmail: "developer@example.invalid",
      runId: "cloud-test-run-123",
      captureDiagnostics: async () => {
        events.push("diagnostic_captured");
        return {
          workspace: {
            status: "ready",
            logsTail:
              "Server running at http://localhost:5173 with token ghp_secret123456789012345678901234567890",
          },
        };
      },
    };

    const primaryError = Object.assign(
      new Error(
        "MCP call failed with code 500 and secret cf_secret_token_1234567890123456",
      ),
      {
        status: 500,
        requestId: "req_019318b8",
        operationId: "op_test_999",
        errorId: "err_failed_step",
      },
    );

    await cleanupCloudResources(owned, primaryError, { logger });

    // Assert ordering: diagnostic capture & logging MUST happen before any cleanup step
    expect(events[0]).toBe("diagnostic_captured");
    expect(events[1]).toBe("diagnostic_logged");
    expect(events.slice(2)).toEqual([
      "browser_closed",
      "client_closed",
      "cloudflare_cleaned",
      "postgres_cleaned",
      "postgres_closed",
    ]);

    // Assert diagnostic block contents
    expect(loggedDiagnostic).toContain("VIBEEASY CLOUD FAILURE DIAGNOSTICS");
    expect(loggedDiagnostic).toContain("project-internal-12345");
    expect(loggedDiagnostic).toContain("workspace-internal-67890");
    expect(loggedDiagnostic).toContain("developer@example.invalid");
    expect(loggedDiagnostic).toContain("cloud-test-run-123");
    expect(loggedDiagnostic).toContain("Status:             500");
    expect(loggedDiagnostic).toContain("Request ID:         req_019318b8");
    expect(loggedDiagnostic).toContain("Operation ID:       op_test_999");
    expect(loggedDiagnostic).toContain("Error ID:           err_failed_step");
    expect(loggedDiagnostic).toContain("Workspace Status:   ready");

    // Assert ALL secrets in primary error and logs tail were redacted
    expect(loggedDiagnostic).not.toContain("cf_secret_token_1234567890123456");
    expect(loggedDiagnostic).not.toContain(
      "ghp_secret123456789012345678901234567890",
    );
    expect(loggedDiagnostic).toContain("[REDACTED]");
  });

  it("proceeds with complete teardown even if diagnostic collection throws an error", async () => {
    const cleaned: string[] = [];
    const step = (name: string) =>
      vi.fn(async () => {
        cleaned.push(name);
      });

    const loggedErrors: string[] = [];
    const logger = (msg: string) => {
      loggedErrors.push(msg);
    };

    const owned: CloudResourceOwnership = {
      browser: { close: step("browser") },
      client: { close: step("client") },
      cloudflare: { cleanup: step("compute") },
      postgres: { cleanup: step("rows"), close: step("database") },
      projectId: "project-internal",
      workspaceId: "workspace-internal",
      userEmail: "fixture@example.invalid",
      captureDiagnostics: async () => {
        throw new Error("Diagnostic inspection internal crash");
      },
    };

    const primary = new Error("primary failure");
    await cleanupCloudResources(owned, primary, { logger });

    // Verify all teardown steps still ran
    expect(cleaned).toEqual([
      "browser",
      "client",
      "compute",
      "rows",
      "database",
    ]);
    // Verify diagnostic failure was safely logged without masking or stopping teardown
    expect(
      loggedErrors.some((msg) =>
        msg.includes("Diagnostic capture hook failed"),
      ),
    ).toBe(true);
  });
});
