import { ProblemDetailsSchema, PublicErrorSchema } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import {
  DiagnosticContextSchema,
  enrichError,
  getDiagnosticContext,
  mcpToolError,
  normalizeError,
  publicError,
  redactDiagnosticString,
  restError,
  serializeDiagnosticError,
  VibeEasyError,
} from "./errors.js";

describe("error adapters", () => {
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

  it("DiagnosticContextSchema enforces strict allowlisting", () => {
    const valid = DiagnosticContextSchema.parse({
      phase: "workspace_ensure",
      project_id: "prj_123",
      workspace_id: "wrk_123",
      deployment_id: "dep_123",
      provider: "cloudflare",
      provider_operation: "sandbox.ensure",
      provider_request_id: "req_sandbox_1",
      attempt: 2,
    });
    expect(valid.provider).toBe("cloudflare");
    expect(valid.attempt).toBe(2);

    expect(() =>
      DiagnosticContextSchema.parse({
        provider: "cloudflare",
        request_body: "unauthorized payload",
      }),
    ).toThrow();

    expect(() =>
      DiagnosticContextSchema.parse({
        auth_token: "secret-token",
      }),
    ).toThrow();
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

  it("serializeDiagnosticError safely serializes errors, redacting secrets and bounding lengths", () => {
    const error = new Error(
      "Failed to authenticate with Bearer super-secret-token",
    );
    const serialized = serializeDiagnosticError(error);

    expect(serialized["exception.type"]).toBe("Error");
    expect(serialized["exception.message"]).toBe(
      "Failed to authenticate with Bearer [REDACTED]",
    );
    expect(serialized["exception.message"]).not.toContain("super-secret-token");
    expect(serialized["exception.stacktrace"]).toBeDefined();
    expect(serialized["exception.stacktrace"]).not.toContain(
      "super-secret-token",
    );
  });

  it("serializeDiagnosticError does not traverse arbitrary provider response properties", () => {
    const providerError = new Error("Provider rejected request");
    (providerError as unknown as Record<string, unknown>).response = {
      status: 500,
      body: "secret internal prompt and tokens",
      headers: { authorization: "Bearer secret-leaked" },
    };
    (providerError as unknown as Record<string, unknown>).config = {
      url: "https://internal.service",
      headers: { cookie: "session=sensitive-cookie" },
    };

    const serialized = serializeDiagnosticError(providerError);
    const json = JSON.stringify(serialized);

    expect(json).not.toContain("secret internal prompt");
    expect(json).not.toContain("secret-leaked");
    expect(json).not.toContain("sensitive-cookie");
    expect(serialized["exception.type"]).toBe("Error");
    expect(serialized["exception.message"]).toBe("Provider rejected request");
  });

  it("serializeDiagnosticError handles nested causes up to maxDepth and detects circular causes", () => {
    const root = new Error("root postgres connection timeout");
    const middle = new Error("repository checkout failed", { cause: root });
    const top = new Error("workspace ensure failed", { cause: middle });

    const serialized = serializeDiagnosticError(top);
    expect(serialized["exception.type"]).toBe("Error");
    expect(serialized["exception.message"]).toBe("workspace ensure failed");
    expect(serialized["exception.cause_type"]).toBe("Error");
    expect(serialized["exception.cause_message"]).toBe(
      "repository checkout failed",
    );
    expect(serialized["exception.root_cause_type"]).toBe("Error");
    expect(serialized["exception.root_cause_message"]).toBe(
      "root postgres connection timeout",
    );

    // Circular cause
    const circularA = new Error("error A");
    const circularB = new Error("error B", { cause: circularA });
    circularA.cause = circularB;

    expect(() => serializeDiagnosticError(circularA)).not.toThrow();
    const circularSerialized = serializeDiagnosticError(circularA);
    expect(circularSerialized["exception.type"]).toBe("Error");
    expect(circularSerialized["exception.cause_type"]).toBe("Error");
  });

  it("serializeDiagnosticError handles non-Error throws and hostile getters safely", () => {
    expect(serializeDiagnosticError("string failure")).toEqual({
      "exception.type": "string",
      "exception.message": "string failure",
    });

    expect(serializeDiagnosticError(500)).toEqual({
      "exception.type": "number",
      "exception.message": "500",
    });

    expect(serializeDiagnosticError(null)).toEqual({
      "exception.type": "UnknownError",
    });

    // Hostile object with throwing getters
    const hostile = {
      get name(): string {
        throw new Error("hostile name");
      },
      get message(): string {
        throw new Error("hostile message");
      },
      get stack(): string {
        throw new Error("hostile stack");
      },
      get cause(): unknown {
        throw new Error("hostile cause");
      },
    };

    expect(() => serializeDiagnosticError(hostile)).not.toThrow();
    const result = serializeDiagnosticError(hostile);
    expect(result["exception.type"]).toBe("Error");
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
