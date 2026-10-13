import { ProblemDetailsSchema, PublicErrorSchema } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import {
  enrichError,
  getDiagnosticContext,
  mcpToolError,
  normalizeError,
  publicError,
  redactDiagnosticString,
  restError,
  VibeEasyError,
} from "./errors.js";

describe("error adapters", () => {
  it.each(["workspace.unavailable", "preview.not_found"] as const)(
    "shares safe %s semantics across REST, MCP and foreign coded errors",
    async (code) => {
      const error =
        code === "workspace.unavailable"
          ? new VibeEasyError(code, {
              cause: new Error(
                "private-provider-id https://preview.internal/s/private-cookie",
              ),
              diagnostic: { phase: "connect" },
            })
          : new VibeEasyError(code);
      const response = restError(error, "err_workspace");
      expect(response.headers.get("Content-Type")).toBe(
        "application/problem+json",
      );
      const rest = ProblemDetailsSchema.parse(await response.json());
      const mcp = PublicErrorSchema.parse(
        JSON.parse(
          mcpToolError(error, "err_workspace").content[0]?.text ?? "null",
        ),
      );
      const { type, status, ...restPublic } = rest;
      expect(restPublic).toEqual(mcp);
      expect(status).toBe(error.status);
      expect(type).toBe(`https://vibeeasy.dev/problems/${code}`);
      expect(
        publicError(normalizeError({ code, body: "private-provider-id" })),
      ).toEqual(publicError(error));
      expect(JSON.stringify(rest)).not.toMatch(
        /private-provider-id|preview.internal|private-cookie|connect|stack|cause/,
      );
    },
  );
  it.each([
    "workspace.outcome_unknown",
    "workspace.checkpoint_completion_unknown",
  ] as const)(
    "shares safe inspect-first completion semantics across transports: %s",
    async (code) => {
      const error = new VibeEasyError(code, {
        cause: new Error("private-lease-token provider-id"),
        diagnostic: { reconciliation_status: "lease_completion_unknown" },
      });
      const rest = ProblemDetailsSchema.parse(await restError(error).json());
      const mcp = PublicErrorSchema.parse(
        JSON.parse(mcpToolError(error).content[0]?.text ?? "null"),
      );
      const { type, status, ...restPublic } = rest;
      expect(restPublic).toEqual(mcp);
      expect(status).toBe(504);
      expect(type).toBe(`https://vibeeasy.dev/problems/${code}`);
      expect(mcp).toMatchObject({
        retry: "inspect_first",
        next_action: "inspect_workspace_before_retry",
      });
      expect(JSON.stringify(mcp)).not.toMatch(
        /private-lease-token|provider-id|lease_completion_unknown|cause|stack/,
      );
      if (code === "workspace.checkpoint_completion_unknown")
        expect(mcp.detail).toContain("checkpoint is durable");
    },
  );
  it("enforces catalog cause policy at type and runtime boundaries", () => {
    const compileOnly = () => {
      // @ts-expect-error Operational wrappers require an explicit cause.
      new VibeEasyError("preview.unavailable");
      // @ts-expect-error Domain conditions cannot carry provider causes.
      new VibeEasyError("project.not_found", { cause: new Error() });
    };
    expect(compileOnly).toBeTypeOf("function");

    expect(
      () => new VibeEasyError("preview.unavailable", {} as { cause: unknown }),
    ).toThrow("error_cause_required");
    expect(
      () =>
        new VibeEasyError("project.not_found", {
          cause: new Error(),
        } as never),
    ).toThrow("error_cause_forbidden");

    const root = new Error("provider_failed");
    const wrapped = normalizeError(root);
    expect(wrapped.code).toBe("internal.unexpected");
    expect(wrapped.cause).toBe(root);
  });
  it("preserves code, retry, and next_action across REST and MCP", async () => {
    const error = new VibeEasyError("project.provisioning");
    const rest = (await restError(
      error,
      "req_public",
      "op_123",
    ).json()) as Record<string, unknown>;
    const mcp = JSON.parse(
      mcpToolError(error, "req_public", "op_123").content[0]?.text ?? "null",
    ) as Record<string, unknown>;

    // Both envelopes strictly parse with canonical protocol schemas
    expect(() => ProblemDetailsSchema.parse(rest)).not.toThrow();
    expect(() => PublicErrorSchema.parse(mcp)).not.toThrow();

    expect(rest).toMatchObject({
      code: "project.provisioning",
      retry: "backoff",
      next_action: "retry_with_backoff",
      error_id: "req_public",
      operation_id: "op_123",
      title: mcp.title,
      detail: mcp.detail,
    });
    expect(mcp).toMatchObject({
      code: "project.provisioning",
      retry: "backoff",
      next_action: "retry_with_backoff",
      error_id: "req_public",
      operation_id: "op_123",
    });
    expect(rest.status).toBe(409);
    expect(rest.type).toBe(
      "https://vibeeasy.dev/problems/project.provisioning",
    );
  });

  it("hides unknown causes and provider payloads", async () => {
    const secret = "super-secret-provider-token";
    const unknownResponse = await restError(new Error(secret));
    const unknownJson = (await unknownResponse.json()) as Record<
      string,
      unknown
    >;

    expect(unknownResponse.status).toBe(500);
    expect(unknownJson.code).toBe("internal.unexpected");
    expect(JSON.stringify(unknownJson)).not.toContain(secret);
    expect(() => ProblemDetailsSchema.parse(unknownJson)).not.toThrow();

    const limitedMcp = mcpToolError({ status: 429, body: secret });
    const limitedText = limitedMcp.content[0]?.text ?? "";
    expect(limitedText).toContain("provider.rate_limited");
    expect(limitedText).not.toContain(secret);
    expect(() =>
      PublicErrorSchema.parse(JSON.parse(limitedText)),
    ).not.toThrow();
  });

  it("distinguishes unknown execution outcome from known failure and provides recovery action", async () => {
    const unknown = normalizeError(
      new VibeEasyError("execution.outcome_unknown", {
        cause: new Error("command_timeout"),
      }),
    );
    const failed = normalizeError(new VibeEasyError("execution.failed"));

    expect(unknown.code).not.toBe(failed.code);
    expect(unknown.definition.retry).toBe("inspect_first");
    expect(unknown.definition.next_action).toBe(
      "inspect_workspace_before_retry",
    );

    const mcp = JSON.parse(
      mcpToolError(unknown).content[0]?.text ?? "null",
    ) as Record<string, unknown>;
    expect(mcp.code).toBe("execution.outcome_unknown");
    expect(mcp.retry).toBe("inspect_first");
    expect(mcp.next_action).toBe("inspect_workspace_before_retry");
    expect(() => PublicErrorSchema.parse(mcp)).not.toThrow();
  });

  it("exposes typed safe error details while keeping cause internal", async () => {
    const error = new VibeEasyError("project.slug_conflict", {
      details: { slug: "duplicate-app" },
    });
    const rest = (await restError(error).json()) as {
      details?: { slug?: string };
      next_action?: string;
      cause?: unknown;
    };
    const mcp = JSON.parse(mcpToolError(error).content[0]?.text ?? "null") as {
      details?: { slug?: string };
      next_action?: string;
      cause?: unknown;
    };

    expect(rest.details).toEqual({ slug: "duplicate-app" });
    expect(mcp.details).toEqual({ slug: "duplicate-app" });
    expect(rest.next_action).toBe("choose_different_name");
    expect(mcp.next_action).toBe("choose_different_name");

    expect(JSON.stringify(rest)).not.toContain(
      "internal postgres unique violation",
    );
    expect(JSON.stringify(mcp)).not.toContain(
      "internal postgres unique violation",
    );

    expect(() => ProblemDetailsSchema.parse(rest)).not.toThrow();
    expect(() => PublicErrorSchema.parse(mcp)).not.toThrow();
  });

  it("enforces schema validation on serialized public errors", () => {
    // Calling publicError validates with PublicErrorSchema
    const valid = publicError(new VibeEasyError("auth.required"), "err_1");
    expect(valid.code).toBe("auth.required");
    expect(valid.next_action).toBe("authenticate");
    expect(valid.retry).toBe("after_user_action");

    // Invalid error code or structure would be caught by schema parse
    expect(() =>
      PublicErrorSchema.parse({
        code: "invalid.code",
        title: "Test",
        detail: "Test",
        retry: "never",
      }),
    ).toThrow();
  });

  it("enrichError omits unknown fields without losing useful context", () => {
    const error = new Error("provider failed");
    enrichError(error, {
      provider: "cloudflare new/value",
      request_body: "customer source",
      auth_token: "secret-token",
    } as never);
    expect(getDiagnosticContext(error)).toEqual({
      provider: "cloudflare new/value",
    });
  });

  it("enrichError preserves error identity, merges fields, and resolves via cause", () => {
    const baseError = new Error("connection failure");
    const enriched = enrichError(baseError, {
      provider: "cloudflare",
      phase: "connect",
    });
    expect(enriched).toBe(baseError);

    // Merges subsequent enrichment
    enrichError(baseError, {
      provider_operation: "sandbox.start",
      attempt: 1,
    });

    const context = getDiagnosticContext(baseError);
    expect(context).toMatchObject({
      provider: "cloudflare",
      phase: "connect",
      provider_operation: "sandbox.start",
      attempt: 1,
    });

    // Wrapping error resolves cause's diagnostic context
    const wrapping = new VibeEasyError("workspace.unavailable", {
      cause: baseError,
    });
    expect(getDiagnosticContext(wrapping)).toMatchObject({
      provider: "cloudflare",
      provider_operation: "sandbox.start",
    });
  });

  it("redactDiagnosticString redacts credentials while preserving useful diagnostics", () => {
    expect(redactDiagnosticString("Authorization: Bearer secret-12345")).toBe(
      "Authorization: [REDACTED]",
    );
    expect(
      redactDiagnosticString("token=ghp_123456789012345678901234567890"),
    ).toBe("token=[REDACTED]");
    expect(
      redactDiagnosticString(
        "failed jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.doNotLeakThisSignature",
      ),
    ).toContain("[REDACTED_JWT]");
    expect(
      redactDiagnosticString(
        "connecting to postgres://admin:supersecret@db.internal:5432/main",
      ),
    ).toContain("postgres://admin:[REDACTED]@db.internal:5432/main");
    expect(
      redactDiagnosticString(
        "query failed: select * from users where password = 'xyz'",
      ),
    ).toContain("select * from users where password =[REDACTED]");
    expect(redactDiagnosticString("secret in exception")).toBe(
      "secret in exception",
    );
    const sha = "a".repeat(40);
    expect(redactDiagnosticString(`commit ${sha}`)).toContain(sha);
  });

  it("publicError, restError, and mcpToolError never leak diagnostic context or stack trace", async () => {
    const internalErr = new Error("internal provider failure details");
    const error = new VibeEasyError("workspace.unavailable", {
      cause: internalErr,
      diagnostic: {
        provider: "cloudflare",
        provider_operation: "sandbox.ensure",
        phase: "workspace_ensure",
      },
    });

    const publicEnvelope = publicError(error, "err_123", "op_456");
    const rest = await restError(error, "err_123", "op_456").json();
    const mcp = JSON.parse(
      mcpToolError(error, "err_123", "op_456").content[0]?.text ?? "null",
    );

    for (const serialized of [publicEnvelope, rest, mcp]) {
      const text = JSON.stringify(serialized);
      expect(text).not.toContain("cloudflare");
      expect(text).not.toContain("sandbox.ensure");
      expect(text).not.toContain("workspace_ensure");
      expect(text).not.toContain("internal provider failure details");
      expect(text).not.toContain("stack");
      expect(text).not.toContain("exception");
    }
  });
});
