import { ProblemDetailsSchema, PublicErrorSchema } from "@vibeeasy/protocol";
import { describe, expect, it } from "vitest";
import {
  mcpToolError,
  normalizeError,
  publicError,
  restError,
  VibeEasyError,
} from "./errors.js";

describe("error adapters", () => {
  it("preserves code, retry, and next_action across REST and MCP", async () => {
    const error = new VibeEasyError("app.provisioning");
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
      code: "app.provisioning",
      retry: "backoff",
      next_action: "retry_with_backoff",
      error_id: "req_public",
      operation_id: "op_123",
      title: mcp.title,
      detail: mcp.detail,
    });
    expect(mcp).toMatchObject({
      code: "app.provisioning",
      retry: "backoff",
      next_action: "retry_with_backoff",
      error_id: "req_public",
      operation_id: "op_123",
    });
    expect(rest.status).toBe(409);
    expect(rest.type).toBe("https://vibeeasy.dev/problems/app.provisioning");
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
      new VibeEasyError("execution.outcome_unknown"),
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
    const internalCause = new Error("internal postgres unique violation 23505");
    const error = new VibeEasyError("app.slug_conflict", {
      cause: internalCause,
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
});
