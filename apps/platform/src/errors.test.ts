import {
  ProblemDetailsSchema,
  PUBLIC_ERROR_EXPLANATION_LIMITS,
  PublicErrorSchema,
} from "@vibeeasy/contracts";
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
  it.each(["workspace.unavailable", "project.not_found"] as const)(
    "shares safe %s semantics across REST, MCP and foreign coded errors",
    async (code) => {
      const error =
        code === "workspace.unavailable"
          ? new VibeEasyError(code, {
              cause: new Error(
                "Connection closed at https://preview.internal/s/private-cookie (01933f7b-687e-7c59-a29d-54188078f111)",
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
        publicError(normalizeError({ code, body: "private-provider-id" })).code,
      ).toBe(code);
      expect(JSON.stringify(rest)).not.toMatch(
        /private-provider-id|preview.internal|private-cookie|01933f7b|"stack"|"cause"/,
      );
      if (code === "workspace.unavailable")
        expect(rest.explanation?.phase).toBe("connect");
    },
  );
  it.each([
    "workspace.outcome_unknown",
    "workspace.checkpoint_completion_unknown",
  ] as const)(
    "shares safe inspect-first completion semantics across transports: %s",
    async (code) => {
      const error = new VibeEasyError(code, {
        cause: new Error(
          "Connection closed token=private-lease-token at https://provider.internal/provider-id",
        ),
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
        /private-lease-token|provider-id|lease_completion_unknown|"cause"|"stack"/,
      );
      if (code === "workspace.checkpoint_completion_unknown")
        expect(mcp.detail).toContain("checkpoint is durable");
    },
  );
  it("enforces catalog cause policy at type and runtime boundaries", () => {
    const compileOnly = () => {
      // @ts-expect-error Operational wrappers require an explicit cause.
      new VibeEasyError("workspace.unavailable");
      // @ts-expect-error Domain conditions cannot carry provider causes.
      new VibeEasyError("project.not_found", { cause: new Error() });
    };
    expect(compileOnly).toBeTypeOf("function");

    expect(
      () =>
        new VibeEasyError("workspace.unavailable", {} as { cause: unknown }),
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

  it("publicError, restError, and mcpToolError expose selected explanations while keeping provider context and stacks private", async () => {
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
      expect(serialized.explanation).toMatchObject({
        phase: "workspace_ensure",
        causes: [{ message: "internal provider failure details" }],
      });
      expect(text).not.toContain("stack");
      expect(text).not.toContain("exception");
    }
  });

  it("retains native reason, supported status/code/exit and correlation across both transports", async () => {
    const cause = Object.assign(
      new Error(
        "Native execution refused: connection closed token=CANARY request_id=PRIVATE_REQUEST",
      ),
      { code: "EPIPE", status: 503, exit_code: 7 },
    );
    const error = new VibeEasyError("execution.outcome_unknown", {
      cause,
      diagnostic: {
        phase: "native.supervisor.launch",
        provider_request_id: "PRIVATE_REQUEST",
      },
    });
    const body = publicError(error, "err_real", "operation-real", "req_real");
    expect(body).toMatchObject({
      code: "execution.outcome_unknown",
      retry: "inspect_first",
      next_action: "inspect_workspace_before_retry",
      error_id: "err_real",
      operation_id: "operation-real",
      request_id: "req_real",
      explanation: {
        phase: "native.supervisor.launch",
        causes: [
          {
            message:
              "Native execution refused: connection closed token=[REDACTED] request_id=[internal identifier]",
            code: "EPIPE",
            status: 503,
            exit_code: 7,
          },
        ],
        incomplete: false,
      },
    });
    expect(body).not.toHaveProperty("job_id");
    expect(JSON.stringify(body)).not.toMatch(/CANARY|PRIVATE_REQUEST|"stack"/);
    const {
      type: _type,
      status: _status,
      ...rest
    } = ProblemDetailsSchema.parse(
      await restError(error, "err_real", "operation-real", "req_real").json(),
    );
    expect(rest).toEqual(body);
    expect(
      JSON.parse(
        mcpToolError(error, "err_real", "operation-real", "req_real").content[0]
          ?.text ?? "null",
      ),
    ).toEqual(body);
    expect(error.cause).toBe(cause);
    expect(cause.message).toContain("CANARY");
  });

  it("selects recognized startup source failure without exposing output, source snippets or provider identity", () => {
    const error = new VibeEasyError("workspace.unavailable", {
      cause: new Error("Development process exited"),
      diagnostic: {
        phase: "startup.readiness",
        startup_failure_reason:
          "Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/workspace/project/src/missing.ts'",
        provider_request_id: "private",
      },
    });
    expect(publicError(error).explanation).toMatchObject({
      phase: "startup.readiness",
      causes: [
        {
          message:
            "Error [ERR_MODULE_NOT_FOUND]: Cannot find module 'src/missing.ts'",
        },
        { message: "Development process exited" },
      ],
    });
  });

  it("retains source fence and semantic unknown recovery through nested wrappers", () => {
    const disconnect = new Error("Provider connection closed after admission");
    const inner = new VibeEasyError("workspace.outcome_unknown", {
      cause: disconnect,
    });
    const fence = new VibeEasyError("workspace.source_continuity_unknown", {
      cause: inner,
      diagnostic: { phase: "source.continuity" },
    });
    const body = publicError(fence);
    expect(body).toMatchObject({
      code: fence.code,
      retry: "inspect_first",
      next_action: fence.definition.next_action,
      explanation: {
        causes: [
          {
            message: expect.stringContaining(
              "continuation of your latest work",
            ),
          },
          { message: expect.stringContaining("Ownership or completion") },
          { message: disconnect.message },
        ],
      },
    });
    expect(JSON.stringify(body)).not.toMatch(
      /force.save|reset|job_id|completion_time/,
    );
  });

  it.each([
    [
      "workspace.recovery_required",
      "source_preserving_recovery_blocked",
      "source-preserving recovery barrier",
    ],
    [
      "workspace.checkpoint_completion_unknown",
      "project_lease_completion_unconfirmed",
      "checkpoint is durable",
    ],
    [
      "workspace.source_continuity_unknown",
      "source_continuity_unverified",
      "continuation of your latest work",
    ],
    [
      "workspace.outcome_unknown",
      "project_operation_ownership_lost",
      "Ownership or completion",
    ],
  ] as const)(
    "explains typed %s state in REST/MCP without trusting its code-only cause",
    async (code, reason, expected) => {
      const original = new Error(reason);
      const error = new VibeEasyError(code, {
        cause: original,
        diagnostic: { phase: "lease_completion" },
      });
      const rest = ProblemDetailsSchema.parse(
        await restError(
          error,
          "err_owned",
          "operation-owned",
          "req_owned",
        ).json(),
      );
      const mcp = PublicErrorSchema.parse(
        JSON.parse(
          mcpToolError(error, "err_owned", "operation-owned", "req_owned")
            .content[0]?.text ?? "null",
        ),
      );
      expect(mcp.explanation?.causes[0]?.message).toContain(expected);
      expect(rest.explanation).toEqual(mcp.explanation);
      expect(mcp).toMatchObject({
        code,
        retry: "inspect_first",
        next_action: "inspect_workspace_before_retry",
        explanation: { phase: "lease_completion" },
      });
      expect(JSON.stringify(mcp)).not.toContain(reason);
      expect(error.cause).toBe(original);
      expect(original.message).toBe(reason);
    },
  );

  it("does not select owned state from a spoofed provider message, code or class name", () => {
    for (const provider of [
      new Error("source_preserving_recovery_blocked"),
      Object.assign(new Error("source_preserving_recovery_blocked"), {
        code: "workspace.recovery_required",
        name: "VibeEasyError",
      }),
      {
        message: "source_preserving_recovery_blocked",
        code: "workspace.recovery_required",
        name: "VibeEasyError",
      },
    ]) {
      const error = new VibeEasyError("workspace.unavailable", {
        cause: provider,
      });
      const result = publicError(error);
      expect(result.code).toBe("workspace.unavailable");
      expect(result.retry).toBe(error.definition.retry);
      expect(JSON.stringify(result.explanation)).not.toMatch(
        /source_preserving_recovery_blocked|source-preserving recovery barrier/,
      );
      expect(
        JSON.stringify(publicError(provider).explanation ?? null),
      ).not.toContain("source-preserving recovery barrier");
    }
  });

  it("keeps typed explanation and useful bounded same-type cause while omitting secret and oversized evidence", () => {
    const error = new VibeEasyError("workspace.recovery_required", {
      cause: new Error("source_preserving_recovery_blocked", {
        cause: new Error(
          `Native barrier connection refused token=CANARY ${"界".repeat(PUBLIC_ERROR_EXPLANATION_LIMITS.totalBytes * 2)}`,
        ),
      }),
      diagnostic: { phase: "source.recovery" },
    });
    const result = PublicErrorSchema.parse(publicError(error));
    expect(result.explanation?.causes[0]?.message).toContain(
      "source-preserving recovery barrier",
    );
    expect(result.explanation?.causes[1]?.message).toContain(
      "Native barrier connection refused",
    );
    expect(result.explanation?.incomplete).toBe(true);
    expect(JSON.stringify(result)).not.toContain("CANARY");
  });

  it("keeps denials opaque and drops SQL, dumps, getters and internal absolute locations", () => {
    const cause = Object.assign(
      new Error("Failed query: SELECT secret FROM users"),
      { code: "23505", body: "RAW_BODY", requestId: "PRIVATE_ID" },
    );
    const denial = new VibeEasyError("auth.insufficient_scope");
    enrichError(denial, { phase: "another_project" });
    Object.defineProperty(denial, "cause", { value: cause });
    expect(publicError(denial)).not.toHaveProperty("explanation");
    const runtime = new VibeEasyError("workspace.unavailable", {
      cause: new AggregateError(
        [
          cause,
          new Error('Response body: {"secret":"CANARY"}'),
          new Error("Cannot read /etc/private/config"),
          Object.defineProperty({}, "message", {
            get() {
              throw new Error("getter executed");
            },
          }),
        ],
        "Native observation failed",
      ),
    });
    const result = publicError(runtime);
    expect(JSON.stringify(result)).not.toMatch(
      /SELECT|RAW_BODY|PRIVATE_ID|CANARY|\/etc|getter executed/,
    );
    expect(result.explanation).toMatchObject({
      incomplete: true,
      causes: [
        { message: "Native observation failed" },
        { message: "Cannot read [internal path]" },
      ],
    });
  });

  it("bounds escaped UTF-8, graph traversal and truncation without inventing evidence", () => {
    const cause = new Error(`Failure ${"😀 ".repeat(2000)}`);
    cause.cause = cause;
    const error = new VibeEasyError("workspace.unavailable", { cause });
    const explanation = publicError(error).explanation;
    expect(explanation?.incomplete).toBe(true);
    expect(
      new TextEncoder().encode(JSON.stringify(explanation)).byteLength,
    ).toBeLessThanOrEqual(PUBLIC_ERROR_EXPLANATION_LIMITS.totalBytes);
    for (const node of explanation?.causes ?? [])
      expect(
        new TextEncoder().encode(JSON.stringify(node.message)).byteLength,
      ).toBeLessThanOrEqual(PUBLIC_ERROR_EXPLANATION_LIMITS.messageBytes);
    let nested: Error = new Error("Deepest not retained");
    for (let depth = 0; depth < 20; depth++)
      nested = new Error(`Failure at level ${depth}`, { cause: nested });
    expect(
      publicError(new VibeEasyError("workspace.unavailable", { cause: nested }))
        .explanation,
    ).toMatchObject({ incomplete: true });
    expect(
      publicError(new VibeEasyError("workspace.unavailable", { cause: {} }))
        .explanation,
    ).toBeUndefined();
    const aggregate = publicError(
      new VibeEasyError("workspace.unavailable", {
        cause: new AggregateError(
          Array.from(
            { length: 20 },
            (_, index) => new Error(`Native failure ${index}`),
          ),
          "Multiple native failures",
        ),
      }),
    );
    expect(aggregate.explanation?.incomplete).toBe(true);
    expect(aggregate.explanation?.causes).toHaveLength(
      PUBLIC_ERROR_EXPLANATION_LIMITS.causes,
    );
  });

  it("retains compatible foreign coded records and approved details without traversing unsupported payloads or getters", () => {
    const foreign = {
      code: "execution.failed",
      message: "Native command launch failed",
      details: { exit_code: 9 },
      status: 502,
      cause: { message: "Cannot execute binary", code: "ENOENT" },
    };
    expect(publicError(foreign)).toMatchObject({
      code: "execution.failed",
      details: { exit_code: 9 },
      explanation: {
        causes: [
          { message: foreign.message, code: foreign.code, status: 502 },
          { message: "Cannot execute binary", code: "ENOENT" },
        ],
      },
    });
    const projected = publicError({
      ...foreign,
      details: { exit_code: 9, raw: "secret" },
    });
    expect(projected.details).toEqual({ exit_code: 9 });
    expect(JSON.stringify(projected)).not.toContain("secret");
    let getterCalls = 0;
    expect(
      publicError({
        ...foreign,
        details: Object.defineProperty({}, "exit_code", {
          get() {
            getterCalls++;
            throw new Error("Untrusted getter");
          },
        }),
      }),
    ).not.toHaveProperty("details");
    expect(getterCalls).toBe(0);
  });
});
