import { describe, expect, it } from "vitest";
import {
  CausePolicySchema,
  ErrorCodeSchema,
  ErrorDefinitionSchema,
  errors,
  NextActionSchema,
  ProblemDetailsSchema,
  PUBLIC_ERROR_EXPLANATION_LIMITS,
  PublicErrorExplanationSchema,
  PublicErrorSchema,
  RetrySchema,
  SafeErrorDetailsSchema,
  validateErrorRegistry,
} from "../src/index.js";

describe("public error registry and schemas", () => {
  it("validates bounded optional explanation and old/new JSON wire envelopes independently", () => {
    const old = {
      code: "workspace.outcome_unknown",
      title: "Unknown",
      detail: "Inspect first",
      retry: "inspect_first",
    };
    expect(PublicErrorSchema.parse(JSON.parse(JSON.stringify(old)))).toEqual(
      old,
    );
    const explanation = {
      phase: "native.supervisor.launch",
      causes: [
        {
          message: "Connection refused",
          code: "ECONNREFUSED",
          status: 503,
          exit_code: 1,
        },
      ],
      incomplete: false,
    };
    expect(
      PublicErrorSchema.parse(
        JSON.parse(JSON.stringify({ ...old, explanation })),
      ),
    ).toHaveProperty("explanation", explanation);
    expect(
      ProblemDetailsSchema.safeParse({
        ...old,
        type: "https://vibeeasy.dev/problems/workspace.outcome_unknown",
        status: 504,
        explanation,
      }).success,
    ).toBe(true);
    for (const invalid of [
      { ...explanation, stack: "private" },
      {
        ...explanation,
        causes: [
          {
            message: "😀".repeat(
              PUBLIC_ERROR_EXPLANATION_LIMITS.messageBytes / 2,
            ),
          },
        ],
      },
      {
        ...explanation,
        causes: Array.from(
          { length: PUBLIC_ERROR_EXPLANATION_LIMITS.causes + 1 },
          () => ({ message: "failed" }),
        ),
      },
      {
        ...explanation,
        causes: [{ message: "failed", request_id: "private-provider-id" }],
      },
    ])
      expect(PublicErrorExplanationSchema.safeParse(invalid).success).toBe(
        false,
      );
  });
  it("distinguishes uncertain Working continuity from an already durable save", () => {
    expect(errors["workspace.source_continuity_unknown"]).toMatchObject({
      status: 409,
      retry: "inspect_first",
      reporting: "expected",
    });
    expect(errors["workspace.source_continuity_unknown"].detail).toContain(
      "Previously saved checkpoints have not been changed",
    );
    expect(errors["workspace.checkpoint_completion_unknown"].detail).toContain(
      "checkpoint is durable",
    );
  });
  it("retires remote browser errors while retaining preview recovery", () => {
    for (const code of [
      "browser.unavailable",
      "browser.session_not_found",
      "browser.target_not_found",
      "browser.quota_exceeded",
      "browser.target_ambiguous",
      "browser.navigation_blocked",
      "browser.outcome_unknown",
    ])
      expect(ErrorCodeSchema.safeParse(code).success).toBe(false);
    expect(errors["preview.unavailable"]).toMatchObject({
      retry: "backoff",
      next_action: "retry_with_backoff",
    });
  });
  it("guides database enablement and conditional recipe discovery without changing retry semantics", () => {
    const definition = errors["project.database_not_enabled"];
    expect(definition).toMatchObject({
      status: 409,
      retry: "after_user_action",
      next_action: "enable_project_database",
    });
    expect(definition.detail).toContain("projects.database.enable");
    expect(definition.detail).toContain("permission only, not source");
    expect(definition.detail).toContain(
      "If this Project contains docs/database.md, read it before",
    );
  });

  it("has one complete definition per code", () => {
    const codes = Object.keys(errors);
    expect(new Set(codes).size).toBe(codes.length);
    for (const [code, definition] of Object.entries(errors)) {
      expect(code).toMatch(/^[a-z]+\.[a-z_]+$/);
      expect(definition.title).toBeTruthy();
      expect(definition.detail).toBeTruthy();
      expect(definition.status).toBeGreaterThanOrEqual(400);
      expect(definition.status).toBeLessThan(600);
    }
  });

  it("passes runtime validation for all registry entries", () => {
    expect(() => validateErrorRegistry()).not.toThrow();

    for (const [code, definition] of Object.entries(errors)) {
      expect(ErrorCodeSchema.safeParse(code).success).toBe(true);
      expect(ErrorDefinitionSchema.safeParse(definition).success).toBe(true);
    }
  });

  it("requires an explicit cause policy for every error", () => {
    for (const definition of Object.values(errors)) {
      expect(CausePolicySchema.safeParse(definition.cause).success).toBe(true);
    }
    expect(
      ErrorDefinitionSchema.safeParse({
        title: "Missing cause policy",
        detail: "Missing cause policy",
        status: 500,
        retry: "never",
        reporting: "reportable",
      }).success,
    ).toBe(false);
  });

  it("accepts all registered ErrorCodes and rejects invalid error codes", () => {
    for (const code of Object.keys(errors)) {
      expect(ErrorCodeSchema.safeParse(code).success).toBe(true);
    }
    expect(ErrorCodeSchema.safeParse("not.a.real.code").success).toBe(false);
    expect(ErrorCodeSchema.safeParse("unknown").success).toBe(false);
    expect(ErrorCodeSchema.safeParse("").success).toBe(false);
  });

  it("rejects invalid retry values", () => {
    expect(RetrySchema.safeParse("never").success).toBe(true);
    expect(RetrySchema.safeParse("safe").success).toBe(true);
    expect(RetrySchema.safeParse("backoff").success).toBe(true);
    expect(RetrySchema.safeParse("inspect_first").success).toBe(true);
    expect(RetrySchema.safeParse("after_user_action").success).toBe(true);

    expect(RetrySchema.safeParse("always").success).toBe(false);
    expect(RetrySchema.safeParse("exponential").success).toBe(false);
    expect(RetrySchema.safeParse("").success).toBe(false);
  });

  it("rejects invalid next_action values", () => {
    expect(NextActionSchema.safeParse("authenticate").success).toBe(true);
    expect(NextActionSchema.safeParse("reauthorize").success).toBe(true);
    expect(NextActionSchema.safeParse("correct_request").success).toBe(true);
    expect(NextActionSchema.safeParse("choose_different_name").success).toBe(
      true,
    );
    expect(NextActionSchema.safeParse("retry_with_backoff").success).toBe(true);
    expect(NextActionSchema.safeParse("ensure_workspace").success).toBe(true);
    expect(
      NextActionSchema.safeParse("inspect_workspace_before_retry").success,
    ).toBe(true);

    expect(NextActionSchema.safeParse("contact_support").success).toBe(false);
    expect(NextActionSchema.safeParse("retry_now").success).toBe(false);
    expect(NextActionSchema.safeParse("").success).toBe(false);
  });

  it("preserves inspect_first and inspect_workspace_before_retry for execution.outcome_unknown", () => {
    const outcomeUnknown = errors["execution.outcome_unknown"];
    expect(outcomeUnknown.retry).toBe("inspect_first");
    expect(outcomeUnknown.next_action).toBe("inspect_workspace_before_retry");
    expect(outcomeUnknown.status).toBe(504);
  });

  it("distinguishes cold workspace admission from an unknown ensure outcome", () => {
    expect(errors["workspace.unavailable"]).toMatchObject({
      status: 503,
      retry: "backoff",
      next_action: "retry_with_backoff",
    });
    expect(errors["workspace.outcome_unknown"]).toMatchObject({
      status: 504,
      retry: "inspect_first",
      next_action: "inspect_workspace_before_retry",
    });
  });

  it("validates PublicErrorSchema for valid envelopes and rejects unknown fields", () => {
    const validPublicError = {
      code: "project.slug_conflict",
      title: "Project name in use",
      detail: "A project with this name already exists.",
      retry: "after_user_action",
      next_action: "choose_different_name",
      details: { slug: "test-project" },
      error_id: "err_123",
      operation_id: "op_456",
    };
    expect(PublicErrorSchema.safeParse(validPublicError).success).toBe(true);

    // Rejects forbidden root fields (e.g. cause, stack, internal_id)
    const withForbiddenCause = {
      ...validPublicError,
      cause: "internal database connection error",
    };
    expect(PublicErrorSchema.safeParse(withForbiddenCause).success).toBe(false);

    // Rejects unknown error codes
    const withInvalidCode = {
      ...validPublicError,
      code: "invalid.code",
    };
    expect(PublicErrorSchema.safeParse(withInvalidCode).success).toBe(false);
  });

  it("validates ProblemDetailsSchema for RFC 7807 responses and rejects invalid status/fields", () => {
    const validProblemDetails = {
      type: "https://vibeeasy.dev/problems/project.slug_conflict",
      status: 409,
      code: "project.slug_conflict",
      title: "Project name in use",
      detail: "A project with this name already exists.",
      retry: "after_user_action",
      next_action: "choose_different_name",
    };
    expect(ProblemDetailsSchema.safeParse(validProblemDetails).success).toBe(
      true,
    );

    // Rejects status out of 400-599 range
    expect(
      ProblemDetailsSchema.safeParse({ ...validProblemDetails, status: 200 })
        .success,
    ).toBe(false);
    expect(
      ProblemDetailsSchema.safeParse({ ...validProblemDetails, status: 600 })
        .success,
    ).toBe(false);

    // Rejects unknown fields
    expect(
      ProblemDetailsSchema.safeParse({
        ...validProblemDetails,
        internal_secret: "leak",
      }).success,
    ).toBe(false);
  });

  it("strictly validates safe error details and forbids unconstrained properties", () => {
    expect(
      SafeErrorDetailsSchema.safeParse({
        slug: "project-1",
        existing_project_id: "prj_1",
      }).success,
    ).toBe(true);
    expect(
      SafeErrorDetailsSchema.safeParse({ expected_prefix: "prj_" }).success,
    ).toBe(true);
    expect(
      SafeErrorDetailsSchema.safeParse({ fields: ["name", "slug"] }).success,
    ).toBe(true);
    expect(SafeErrorDetailsSchema.safeParse({ exit_code: 1 }).success).toBe(
      true,
    );
    expect(
      SafeErrorDetailsSchema.safeParse({ path: "src/index.ts" }).success,
    ).toBe(true);
    expect(
      SafeErrorDetailsSchema.safeParse({
        path: "src/index.ts",
        match_count: 3,
      }).success,
    ).toBe(true);

    // Forbids unconstrained fields like raw sql, stack, or unknown keys
    expect(
      SafeErrorDetailsSchema.safeParse({
        slug: "project-1",
        sql: "SELECT * FROM users",
      }).success,
    ).toBe(false);
    expect(
      SafeErrorDetailsSchema.safeParse({
        path: "src/index.ts",
        raw_code: "foo",
      }).success,
    ).toBe(false);
  });

  it("configures edit conflict errors with inspect_source_before_retry", () => {
    const notFound = errors["edit.context_not_found"];
    expect(notFound.status).toBe(409);
    expect(notFound.retry).toBe("inspect_first");
    expect(notFound.next_action).toBe("inspect_source_before_retry");

    const ambiguous = errors["edit.context_ambiguous"];
    expect(ambiguous.status).toBe(409);
    expect(ambiguous.retry).toBe("inspect_first");
    expect(ambiguous.next_action).toBe("inspect_source_before_retry");
  });
});
