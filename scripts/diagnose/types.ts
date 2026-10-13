import type { PrivateErrorEvidence } from "../../apps/platform/src/errors.js";

export type DiagnosticLookupKind = "error_id" | "operation_id";

export interface DiagnosticLookup {
  kind: DiagnosticLookupKind;
  value: string;
}

export interface DiagnosticEvent {
  timestamp?: number;
  timeFormatted?: string;
  event: string;
  level?: "info" | "warn" | "error";
  outcome?: "succeeded" | "failed" | "unknown";
  duration_ms?: number;
  error_code?: string;
  attempt?: number;
  provider?: string;
  provider_operation?: string;
  provider_request_id?: string;
  provider_failure_kind?: string;
  sandbox_reason?: string;
  retry_after_ms?: number;
  remaining_ms?: number;
  phase_duration_ms?: number;
  operation_id?: string;
  error_id?: string;
  project_id?: string;
  workspace_id?: string;
  deployment_id?: string;
  phase?: string;
  exit_code?: number;
  executable?: string;
  // Safe diagnostic exception data
  exception_evidence?: PrivateErrorEvidence;
  exception_type?: string;
  exception_message?: string;
  exception_stacktrace?: string;
  exception_cause_type?: string;
  exception_cause_message?: string;
  exception_root_cause_type?: string;
  exception_root_cause_message?: string;
}

export interface DiagnosticErrorSummary {
  error_id: string;
  error_code?: string;
  phase?: string;
  provider?: string;
  provider_operation?: string;
  provider_request_id?: string;
  provider_failure_kind?: string;
  sandbox_reason?: string;
  retry_after_ms?: number;
  remaining_ms?: number;
  phase_duration_ms?: number;
  attempt?: number;
  exception_evidence?: PrivateErrorEvidence;
  exception_type?: string;
  exception_message?: string;
  exception_stacktrace?: string;
  exception_cause_type?: string;
  exception_cause_message?: string;
  exception_root_cause_type?: string;
  exception_root_cause_message?: string;
}

export interface DiagnosticReport {
  lookup: DiagnosticLookup;
  error?: DiagnosticErrorSummary;
  operation_id?: string;
  service?: string;
  environment?: string;
  release?: string;
  events: DiagnosticEvent[];
  truncated: boolean;
  warnings?: string[];
}

export interface DiagnosticQueryResult {
  found: boolean;
  lookup: DiagnosticLookup;
  report?: DiagnosticReport;
  warning?: string;
}

export interface DiagnosticQueryOptions {
  sinceMs?: number;
  limit?: number;
  service?: string;
  environment?: string;
}

export interface DiagnosticQueryAdapter {
  query(
    lookup: DiagnosticLookup,
    options?: DiagnosticQueryOptions,
  ): Promise<DiagnosticQueryResult>;
}
