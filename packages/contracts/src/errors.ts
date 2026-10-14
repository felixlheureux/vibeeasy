import * as z from "zod";

/** Public error semantics shared by every VibeEasy transport. Messages are not contracts. */
export const RetrySchema = z.enum([
  "never",
  "safe",
  "backoff",
  "inspect_first",
  "after_user_action",
]);
export type Retry = z.infer<typeof RetrySchema>;

export const ReportingSchema = z.enum(["expected", "reportable"]);
export type Reporting = z.infer<typeof ReportingSchema>;

/** Whether constructing this semantic error must retain an underlying failure. */
export const CausePolicySchema = z.enum(["required", "optional", "forbidden"]);
export type CausePolicy = z.infer<typeof CausePolicySchema>;

export const NextActionSchema = z.enum([
  "authenticate",
  "reauthorize",
  "correct_request",
  "choose_different_name",
  "use_existing_project",
  "retry_with_backoff",
  "inspect_workspace_before_retry",
  "inspect_source_before_retry",
  "ensure_workspace",
  "enable_project_database",
  "open_dashboard",
]);
export type NextAction = z.infer<typeof NextActionSchema>;

export const errors = {
  "auth.required": {
    cause: "forbidden",
    title: "Authentication required",
    detail: "Sign in is required.",
    status: 401,
    retry: "after_user_action",
    reporting: "expected",
    next_action: "authenticate",
  },
  "auth.insufficient_scope": {
    cause: "forbidden",
    title: "Insufficient permission",
    detail: "Authorize the required access and try again.",
    status: 403,
    retry: "after_user_action",
    reporting: "expected",
    next_action: "reauthorize",
  },
  "request.invalid_id": {
    cause: "optional",
    title: "Invalid ID",
    detail: "The resource ID is invalid.",
    status: 400,
    retry: "never",
    reporting: "expected",
    next_action: "correct_request",
  },
  "request.validation_failed": {
    cause: "optional",
    title: "Invalid request",
    detail: "Check the request fields and try again.",
    status: 400,
    retry: "never",
    reporting: "expected",
    next_action: "correct_request",
  },
  "request.not_found": {
    cause: "forbidden",
    title: "Route not found",
    detail: "The requested route does not exist.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "request.idempotency_conflict": {
    cause: "forbidden",
    title: "Idempotency conflict",
    detail: "This idempotency key was used for another request.",
    status: 409,
    retry: "never",
    reporting: "expected",
  },
  "project.not_found": {
    cause: "forbidden",
    title: "Project not found",
    detail: "Project not found.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "project.slug_conflict": {
    cause: "forbidden",
    title: "Project name in use",
    detail: "A project with this name already exists.",
    status: 409,
    retry: "after_user_action",
    reporting: "expected",
    next_action: "choose_different_name",
  },
  "project.quota_exceeded": {
    cause: "forbidden",
    title: "Project limit reached",
    detail:
      "The workspace has reached its project limit. Use an existing project; archiving does not free capacity.",
    status: 409,
    retry: "after_user_action",
    reporting: "expected",
    next_action: "use_existing_project",
  },
  "project.archived": {
    cause: "forbidden",
    title: "Project is archived",
    detail:
      "This project is archived and must be reopened before performing this action.",
    status: 409,
    retry: "after_user_action",
    reporting: "expected",
  },
  "project.entitlement_required": {
    cause: "forbidden",
    title: "Feature not included",
    detail:
      "This starter or capability is not included for this workspace. Review availability in the VibeEasy dashboard. An agent cannot purchase or upgrade access.",
    status: 403,
    retry: "after_user_action",
    reporting: "expected",
    next_action: "open_dashboard",
  },
  "project.entitlement_unknown": {
    cause: "forbidden",
    title: "Feature access unconfirmed",
    detail:
      "Current access to this starter or capability could not be confirmed. Check the VibeEasy dashboard before requesting new access. An agent cannot purchase or upgrade access. Existing Projects and data are preserved.",
    status: 403,
    retry: "after_user_action",
    reporting: "expected",
    next_action: "open_dashboard",
  },
  "project.database_not_enabled": {
    cause: "forbidden",
    title: "Project database is not enabled",
    detail:
      "Call projects.database.enable with project_id before using database-backed source. Enablement changes permission only, not source. If this Project contains docs/database.md, read it before adding the DB binding, schema and migrations.",
    status: 409,
    retry: "after_user_action",
    reporting: "expected",
    next_action: "enable_project_database",
  },
  "project.provisioning": {
    cause: "forbidden",
    title: "Project source not ready",
    detail: "Project source is not ready yet.",
    status: 409,
    retry: "backoff",
    reporting: "expected",
    next_action: "retry_with_backoff",
  },
  "workspace.not_found": {
    cause: "forbidden",
    title: "Workspace not found",
    detail: "Workspace not found.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "workspace.corrupt_state": {
    cause: "forbidden",
    title: "Workspace corrupt state",
    detail: "Multiple personal workspaces detected for user.",
    status: 500,
    retry: "never",
    reporting: "reportable",
  },
  "admission.not_found": {
    cause: "forbidden",
    title: "Admission required",
    detail: "Closed-beta admission is required.",
    status: 403,
    retry: "after_user_action",
    reporting: "expected",
    next_action: "authenticate",
  },
  "admission.revoked": {
    cause: "forbidden",
    title: "Admission revoked",
    detail: "Closed-beta admission has been revoked.",
    status: 403,
    retry: "after_user_action",
    reporting: "expected",
  },
  "admission.expired": {
    cause: "forbidden",
    title: "Admission expired",
    detail: "Closed-beta admission has expired.",
    status: 403,
    retry: "after_user_action",
    reporting: "expected",
  },
  "admission.already_consumed": {
    cause: "forbidden",
    title: "Admission already used",
    detail: "Closed-beta admission has already been claimed.",
    status: 403,
    retry: "after_user_action",
    reporting: "expected",
  },
  "workspace.file_not_found": {
    cause: "forbidden",
    title: "File not found",
    detail: "The requested file does not exist in this Project's source.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "workspace.unavailable": {
    cause: "required",
    title: "Workspace unavailable",
    detail: "The workspace is temporarily unavailable.",
    status: 503,
    retry: "backoff",
    reporting: "reportable",
    next_action: "retry_with_backoff",
  },
  "workspace.checkpoint_runtime_unavailable": {
    cause: "required",
    title: "Checkpoint saved; workspace unavailable",
    detail:
      "The checkpoint is durable, but the development server could not restart. Call workspace.ensure with start_development_process: true to recover application readiness.",
    status: 503,
    retry: "after_user_action",
    reporting: "reportable",
    next_action: "ensure_workspace",
  },
  "workspace.checkpoint_completion_unknown": {
    cause: "required",
    title: "Checkpoint saved; workspace completion unknown",
    detail:
      "The checkpoint is durable, but Working source coverage or coordination cleanup is unconfirmed. Inspect workspace and release state before further work; do not repeat the save blindly.",
    status: 504,
    retry: "inspect_first",
    reporting: "reportable",
    next_action: "inspect_workspace_before_retry",
  },
  "workspace.snapshot_unsupported": {
    cause: "required",
    title: "Development database snapshot unsupported",
    detail:
      "The development database contains a virtual table. Remove virtual tables before checkpointing this Project.",
    status: 409,
    retry: "after_user_action",
    reporting: "expected",
  },
  "workspace.outcome_unknown": {
    cause: "required",
    title: "Workspace outcome unknown",
    detail:
      "Workspace preparation may have completed. Inspect workspace state before retrying.",
    status: 504,
    retry: "inspect_first",
    reporting: "reportable",
    next_action: "inspect_workspace_before_retry",
  },
  "workspace.source_continuity_unknown": {
    cause: "required",
    title: "Working source requires inspection",
    detail:
      "The current Working files cannot be verified as a continuation of your latest work. Previously saved checkpoints have not been changed. Ask the operator to inspect the saved source and recovery evidence before saving or releasing again; do not retry this save automatically.",
    status: 409,
    retry: "inspect_first",
    reporting: "expected",
    next_action: "inspect_workspace_before_retry",
  },
  "workspace.recovery_required": {
    cause: "required",
    title: "Workspace recovery requires inspection",
    detail:
      "Working files have been left untouched and further workspace operations are fenced. Ask the operator to inspect recovery evidence before resuming or explicitly resetting this Project. Do not retry edits or checkpoint an older recovered tree.",
    status: 409,
    retry: "inspect_first",
    reporting: "expected",
    next_action: "inspect_workspace_before_retry",
  },
  "auth.unavailable": {
    cause: "required",
    title: "Authentication unavailable",
    detail: "The authentication service is temporarily unavailable.",
    status: 503,
    retry: "backoff",
    reporting: "reportable",
    next_action: "retry_with_backoff",
  },
  "auth.outcome_unknown": {
    cause: "required",
    title: "Account security outcome unknown",
    detail:
      "The account security change could not be confirmed. Check your session before taking further action; do not blindly repeat a password change.",
    status: 503,
    retry: "inspect_first",
    reporting: "reportable",
  },
  "execution.failed": {
    cause: "forbidden",
    title: "Command failed",
    detail: "The command did not complete successfully.",
    status: 422,
    retry: "inspect_first",
    reporting: "expected",
  },
  "execution.outcome_unknown": {
    cause: "required",
    title: "Command outcome unknown",
    detail:
      "The command may have run. Inspect workspace state before retrying side-effectful work.",
    status: 504,
    retry: "inspect_first",
    reporting: "expected",
    next_action: "inspect_workspace_before_retry",
  },
  "edit.context_not_found": {
    cause: "forbidden",
    title: "Edit context not found",
    detail: "The expected text was not found in the file.",
    status: 409,
    retry: "inspect_first",
    reporting: "expected",
    next_action: "inspect_source_before_retry",
  },
  "edit.context_ambiguous": {
    cause: "forbidden",
    title: "Edit context ambiguous",
    detail: "The expected text matched multiple locations.",
    status: 409,
    retry: "inspect_first",
    reporting: "expected",
    next_action: "inspect_source_before_retry",
  },
  "source.checkpoint_not_available": {
    cause: "forbidden",
    title: "No saved checkpoint",
    detail: "This Project has no finalized source checkpoint to download.",
    status: 409,
    retry: "after_user_action",
    reporting: "expected",
  },
  "source.archive_too_large": {
    cause: "forbidden",
    title: "Source archive too large",
    detail: "The saved source archive exceeds the download limit.",
    status: 413,
    retry: "never",
    reporting: "expected",
  },
  "source.unavailable": {
    cause: "required",
    title: "Source unavailable",
    detail: "App source is temporarily unavailable.",
    status: 503,
    retry: "backoff",
    reporting: "reportable",
    next_action: "retry_with_backoff",
  },
  "preview.unavailable": {
    cause: "required",
    title: "Preview unavailable",
    detail: "The preview is temporarily unavailable.",
    status: 503,
    retry: "backoff",
    reporting: "expected",
    next_action: "retry_with_backoff",
  },
  "preview.not_found": {
    cause: "forbidden",
    title: "Preview not found",
    detail: "Preview not found.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "deployment.not_found": {
    cause: "forbidden",
    title: "Deployment not found",
    detail: "Deployment not found in this Project.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "deployment.failed": {
    cause: "required",
    title: "Deployment failed",
    detail: "The deployment could not be completed.",
    status: 500,
    retry: "inspect_first",
    reporting: "reportable",
  },
  "deployment.retry_not_allowed": {
    cause: "forbidden",
    title: "Deployment retry unavailable",
    detail:
      "This release cannot safely retry. Inspect its state; superseded or cancelled releases require a new checkpoint.",
    status: 409,
    retry: "never",
    reporting: "expected",
  },
  "deployment.outcome_unknown": {
    cause: "optional",
    title: "Deployment outcome unknown",
    detail:
      "Inspect this release before retrying. Unresolved effects cannot be repeated.",
    status: 409,
    retry: "inspect_first",
    reporting: "expected",
  },
  "deployment.execution_unavailable": {
    cause: "required",
    title: "Deployment execution unavailable",
    detail:
      "The retained execution could not be inspected. Retry requires its history; an expired execution requires a new checkpoint.",
    status: 409,
    retry: "after_user_action",
    reporting: "expected",
  },
  "provider.rate_limited": {
    cause: "required",
    title: "Temporarily limited",
    detail: "The service is temporarily busy. Try again later.",
    status: 503,
    retry: "backoff",
    reporting: "expected",
    next_action: "retry_with_backoff",
  },
  "internal.unexpected": {
    cause: "required",
    title: "Unexpected error",
    detail: "An internal error occurred.",
    status: 500,
    retry: "inspect_first",
    reporting: "reportable",
  },
} as const satisfies Record<
  string,
  {
    title: string;
    detail: string;
    status: number;
    retry: Retry;
    reporting: Reporting;
    cause: CausePolicy;
    next_action?: NextAction;
  }
>;

export type ErrorCode = keyof typeof errors;

/** Operator policy is independent of public HTTP/retry/expected classification. */
export function operatorReporting(
  code: ErrorCode,
): "quiet" | "operational" | "defect" {
  switch (code) {
    case "workspace.source_continuity_unknown":
    case "workspace.recovery_required":
      return "defect";
    case "execution.outcome_unknown":
    case "preview.unavailable":
    case "deployment.execution_unavailable":
    case "deployment.outcome_unknown":
    case "provider.rate_limited":
      return "operational";
    default:
      return errors[code].reporting === "reportable" ? "defect" : "quiet";
  }
}

export const ErrorCodeSchema = z.enum(
  Object.keys(errors) as [ErrorCode, ...ErrorCode[]],
);

export const ErrorDefinitionSchema = z.object({
  title: z.string().min(1),
  detail: z.string().min(1),
  status: z.number().int().min(400).max(599),
  retry: RetrySchema,
  reporting: ReportingSchema,
  cause: CausePolicySchema,
  next_action: NextActionSchema.optional(),
});
export type ErrorDefinition = z.infer<typeof ErrorDefinitionSchema>;

/**
 * Error-code-specific safe structured details allowed to cross the public wire.
 * Unconstrained Record<string, unknown> or provider error dumps are forbidden.
 */
export const ProjectSlugConflictDetailsSchema = z
  .object({
    existing_project_id: z.string().optional(),
    slug: z.string().optional(),
  })
  .strict();

export const RequestInvalidIdDetailsSchema = z
  .object({
    expected_prefix: z.string().optional(),
  })
  .strict();

export const RequestValidationFailedDetailsSchema = z
  .object({
    fields: z.array(z.string()).readonly().optional(),
  })
  .strict();

export const ExecutionFailedDetailsSchema = z
  .object({
    exit_code: z.number().int().optional(),
  })
  .strict();

export const EditContextNotFoundDetailsSchema = z
  .object({
    path: z.string().optional(),
  })
  .strict();

export const EditContextAmbiguousDetailsSchema = z
  .object({
    path: z.string().optional(),
    match_count: z.number().int().min(2).optional(),
  })
  .strict();

export const ProjectQuotaExceededDetailsSchema = z
  .object({
    limit: z.number().int().positive(),
  })
  .strict();

export const ProviderRateLimitedDetailsSchema = z
  .object({ retry_after_ms: z.number().int().nonnegative().max(300_000) })
  .strict();

export const SafeErrorDetailsSchema = z.union([
  ProjectQuotaExceededDetailsSchema,
  ProviderRateLimitedDetailsSchema,
  ProjectSlugConflictDetailsSchema,
  RequestInvalidIdDetailsSchema,
  RequestValidationFailedDetailsSchema,
  ExecutionFailedDetailsSchema,
  EditContextNotFoundDetailsSchema,
  EditContextAmbiguousDetailsSchema,
]);

export type SafeErrorDetailsPayload = z.infer<typeof SafeErrorDetailsSchema>;

export interface ErrorSafeDetailsMap {
  "provider.rate_limited": z.infer<typeof ProviderRateLimitedDetailsSchema>;
  "project.quota_exceeded": z.infer<typeof ProjectQuotaExceededDetailsSchema>;
  "project.slug_conflict": z.infer<typeof ProjectSlugConflictDetailsSchema>;
  "request.invalid_id": z.infer<typeof RequestInvalidIdDetailsSchema>;
  "request.validation_failed": z.infer<
    typeof RequestValidationFailedDetailsSchema
  >;
  "execution.failed": z.infer<typeof ExecutionFailedDetailsSchema>;
  "edit.context_not_found": z.infer<typeof EditContextNotFoundDetailsSchema>;
  "edit.context_ambiguous": z.infer<typeof EditContextAmbiguousDetailsSchema>;
}

export const ErrorSafeDetailsSchemas = {
  "provider.rate_limited": ProviderRateLimitedDetailsSchema,
  "project.quota_exceeded": ProjectQuotaExceededDetailsSchema,
  "project.slug_conflict": ProjectSlugConflictDetailsSchema,
  "request.invalid_id": RequestInvalidIdDetailsSchema,
  "request.validation_failed": RequestValidationFailedDetailsSchema,
  "execution.failed": ExecutionFailedDetailsSchema,
  "edit.context_not_found": EditContextNotFoundDetailsSchema,
  "edit.context_ambiguous": EditContextAmbiguousDetailsSchema,
} as const;

export type SafeErrorDetails<C extends ErrorCode> =
  C extends keyof ErrorSafeDetailsMap ? ErrorSafeDetailsMap[C] : never;

/**
 * Public error envelope schema. Shared by REST and MCP transports.
 */
export const PUBLIC_ERROR_EXPLANATION_LIMITS = {
  messageBytes: 512,
  labelBytes: 96,
  causes: 4,
  depth: 8,
  nodes: 16,
  aggregate: 4,
  totalBytes: 4096,
} as const;

const boundedErrorText = (bytes: number) =>
  z
    .string()
    .min(1)
    .max(bytes)
    .refine(
      (value) =>
        new TextEncoder().encode(JSON.stringify(value)).byteLength <= bytes,
      "Error explanation exceeds its UTF-8 byte bound",
    );

export const PublicErrorExplanationSchema = z
  .object({
    phase: boundedErrorText(
      PUBLIC_ERROR_EXPLANATION_LIMITS.labelBytes,
    ).optional(),
    causes: z
      .array(
        z
          .object({
            message: boundedErrorText(
              PUBLIC_ERROR_EXPLANATION_LIMITS.messageBytes,
            ),
            code: boundedErrorText(
              PUBLIC_ERROR_EXPLANATION_LIMITS.labelBytes,
            ).optional(),
            status: z.number().int().min(100).max(599).optional(),
            exit_code: z.number().int().optional(),
          })
          .strict(),
      )
      .max(PUBLIC_ERROR_EXPLANATION_LIMITS.causes),
    incomplete: z.boolean(),
  })
  .strict()
  .refine(
    (value) =>
      new TextEncoder().encode(JSON.stringify(value)).byteLength <=
      PUBLIC_ERROR_EXPLANATION_LIMITS.totalBytes,
    "Error explanation exceeds its total byte bound",
  );
export type PublicErrorExplanation = z.infer<
  typeof PublicErrorExplanationSchema
>;

export const PublicErrorSchema = z
  .object({
    code: ErrorCodeSchema,
    title: z.string().min(1),
    detail: z.string().min(1),
    retry: RetrySchema,
    next_action: NextActionSchema.optional(),
    details: SafeErrorDetailsSchema.optional(),
    error_id: z.string().min(1).optional(),
    operation_id: z.string().min(1).optional(),
    request_id: z.string().min(1).optional(),
    explanation: PublicErrorExplanationSchema.optional(),
  })
  .strict();
export type PublicError = z.infer<typeof PublicErrorSchema>;

/**
 * RFC 7807 problem details schema for REST transport.
 */
export const ProblemDetailsSchema = z
  .object({
    type: z.string().min(1),
    status: z.number().int().min(400).max(599),
    code: ErrorCodeSchema,
    title: z.string().min(1),
    detail: z.string().min(1),
    retry: RetrySchema,
    next_action: NextActionSchema.optional(),
    details: SafeErrorDetailsSchema.optional(),
    error_id: z.string().min(1).optional(),
    operation_id: z.string().min(1).optional(),
    request_id: z.string().min(1).optional(),
    explanation: PublicErrorExplanationSchema.optional(),
  })
  .strict();
export type ProblemDetails = z.infer<typeof ProblemDetailsSchema>;

export function validateErrorRegistry(): void {
  for (const [code, definition] of Object.entries(errors)) {
    ErrorCodeSchema.parse(code);
    ErrorDefinitionSchema.parse(definition);
  }
}
