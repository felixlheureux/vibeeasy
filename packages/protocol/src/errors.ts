/** Public error semantics shared by every VibeEasy transport. Messages are not contracts. */
export type Retry =
  | "never"
  | "safe"
  | "backoff"
  | "inspect_first"
  | "after_user_action";
export type Reporting = "expected" | "reportable";

export const errors = {
  "auth.required": {
    title: "Authentication required",
    detail: "Sign in is required.",
    status: 401,
    retry: "after_user_action",
    reporting: "expected",
  },
  "auth.insufficient_scope": {
    title: "Insufficient permission",
    detail: "Authorize the required access and try again.",
    status: 403,
    retry: "after_user_action",
    reporting: "expected",
  },
  "request.invalid_id": {
    title: "Invalid ID",
    detail: "The resource ID is invalid.",
    status: 400,
    retry: "never",
    reporting: "expected",
  },
  "request.validation_failed": {
    title: "Invalid request",
    detail: "Check the request fields and try again.",
    status: 400,
    retry: "never",
    reporting: "expected",
  },
  "request.not_found": {
    title: "Route not found",
    detail: "The requested route does not exist.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "request.idempotency_conflict": {
    title: "Idempotency conflict",
    detail: "This idempotency key was used for another request.",
    status: 409,
    retry: "never",
    reporting: "expected",
  },
  "app.not_found": {
    title: "App not found",
    detail: "App not found.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "app.slug_conflict": {
    title: "App name in use",
    detail: "An app with this name already exists.",
    status: 409,
    retry: "after_user_action",
    reporting: "expected",
  },
  "app.provisioning": {
    title: "App source not ready",
    detail: "App source is not ready yet.",
    status: 409,
    retry: "backoff",
    reporting: "expected",
  },
  "workspace.not_found": {
    title: "Workspace not found",
    detail: "Workspace not found.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "workspace.unavailable": {
    title: "Workspace unavailable",
    detail: "The workspace is temporarily unavailable.",
    status: 503,
    retry: "backoff",
    reporting: "reportable",
  },
  "auth.unavailable": {
    title: "Authentication unavailable",
    detail: "The authentication service is temporarily unavailable.",
    status: 503,
    retry: "backoff",
    reporting: "reportable",
  },
  "execution.failed": {
    title: "Command failed",
    detail: "The command did not complete successfully.",
    status: 422,
    retry: "inspect_first",
    reporting: "expected",
  },
  "execution.outcome_unknown": {
    title: "Command outcome unknown",
    detail:
      "The command may have run. Inspect workspace state before retrying side-effectful work.",
    status: 504,
    retry: "inspect_first",
    reporting: "expected",
  },
  "source.unavailable": {
    title: "Source unavailable",
    detail: "App source is temporarily unavailable.",
    status: 503,
    retry: "backoff",
    reporting: "reportable",
  },
  "preview.unavailable": {
    title: "Preview unavailable",
    detail: "The preview is temporarily unavailable.",
    status: 503,
    retry: "backoff",
    reporting: "expected",
  },
  "preview.not_found": {
    title: "Preview not found",
    detail: "Preview not found.",
    status: 404,
    retry: "never",
    reporting: "expected",
  },
  "deployment.failed": {
    title: "Deployment failed",
    detail: "The deployment could not be completed.",
    status: 500,
    retry: "inspect_first",
    reporting: "reportable",
  },
  "provider.rate_limited": {
    title: "Temporarily limited",
    detail: "The service is temporarily busy. Try again later.",
    status: 503,
    retry: "backoff",
    reporting: "expected",
  },
  "internal.unexpected": {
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
  }
>;

export type ErrorCode = keyof typeof errors;

/**
 * Error-code-specific safe structured details allowed to cross the public wire.
 * Unconstrained Record<string, unknown> or provider error dumps are forbidden.
 */
export interface ErrorSafeDetailsMap {
  "app.slug_conflict": {
    readonly existing_app_id?: string;
    readonly slug?: string;
  };
  "request.invalid_id": {
    readonly expected_prefix?: string;
  };
  "request.validation_failed": {
    readonly fields?: readonly string[];
  };
  "execution.failed": {
    readonly exit_code?: number;
  };
}

export type SafeErrorDetails<C extends ErrorCode> =
  C extends keyof ErrorSafeDetailsMap ? ErrorSafeDetailsMap[C] : never;
