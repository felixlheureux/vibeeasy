import {
  diagnosticData,
  OPERATIONAL_ERROR_FIELDS,
  PRIVATE_ERROR_LIMITS,
  type PrivateErrorEvidence,
  type PrivateErrorNode,
  privateDiagnosticText,
  projectPrivateError,
  redactDiagnosticString,
} from "../../apps/platform/src/errors.js";
import type {
  DiagnosticErrorSummary,
  DiagnosticEvent,
  DiagnosticLookup,
  DiagnosticLookupKind,
  DiagnosticQueryResult,
  DiagnosticReport,
} from "./types.js";

const DEFAULT_MAX_EVENTS = 100;
const MAX_MESSAGE_LENGTH = 512;
const MAX_STACK_LENGTH = 4096;

export { redactDiagnosticString } from "../../apps/platform/src/errors.js";

function safeBoundedString(str: string, maxLength: number): string {
  const input =
    str.length > maxLength
      ? `${str.slice(0, maxLength).replace(/\S+$/, "")}... [truncated]`
      : str;
  const redacted = redactDiagnosticString(input);
  if (redacted.length <= maxLength) return redacted;
  return `${redacted.slice(0, maxLength - 16)}... [truncated]`;
}

/** Treat retrieved projections as untrusted, including old or malformed records. */
function parseEvidence(raw: unknown): PrivateErrorEvidence | undefined {
  if (diagnosticData(raw, "version") !== 1) return undefined;
  const input = diagnosticData(raw, "nodes");
  if (!Array.isArray(input)) return undefined;
  let remaining =
    PRIVATE_ERROR_LIMITS.totalBytes - PRIVATE_ERROR_LIMITS.structureBytes;
  let incomplete =
    diagnosticData(raw, "incomplete") !== false ||
    input.length > PRIVATE_ERROR_LIMITS.nodes;
  const text = (value: unknown): string | undefined => {
    if (typeof value !== "string") return undefined;
    const safe = privateDiagnosticText(value, remaining);
    remaining -= safe.bytes;
    if (safe.truncation) incomplete = true;
    return safe.text;
  };
  const nodes: PrivateErrorNode[] = [];
  for (
    let index = 0;
    index < Math.min(input.length, PRIVATE_ERROR_LIMITS.nodes);
    index++
  ) {
    const entry = diagnosticData(input, String(index));
    if (diagnosticData(entry, "id") !== index) {
      incomplete = true;
      break;
    }
    const node: PrivateErrorNode = { id: index };
    const parent = diagnosticData(entry, "parent");
    const relation = diagnosticData(entry, "relation");
    if (
      typeof parent === "number" &&
      Number.isInteger(parent) &&
      parent >= 0 &&
      parent < index &&
      (relation === "cause" || relation === "aggregate")
    ) {
      node.parent = parent;
      node.relation = relation;
    } else if (index > 0) {
      incomplete = true;
      break;
    }
    const childIndex = diagnosticData(entry, "index");
    if (
      typeof childIndex === "number" &&
      Number.isInteger(childIndex) &&
      childIndex >= 0 &&
      childIndex < PRIVATE_ERROR_LIMITS.aggregate
    )
      node.index = childIndex;
    const ref = diagnosticData(entry, "ref");
    if (
      typeof ref === "number" &&
      Number.isInteger(ref) &&
      ref >= 0 &&
      ref < index
    )
      node.ref = ref;
    for (const key of ["type", "message", "stack", "marker"] as const) {
      const value = text(diagnosticData(entry, key));
      if (value !== undefined) node[key] = value;
    }
    if (node.marker) incomplete = true;
    const fields = diagnosticData(entry, "fields");
    const selected: NonNullable<PrivateErrorNode["fields"]> = {};
    for (const key of OPERATIONAL_ERROR_FIELDS) {
      const value = diagnosticData(fields, key);
      if (typeof value === "string")
        selected[key] = text(value) ?? "[unsupported]";
      else if (
        typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value))
      )
        selected[key] = value;
    }
    if (Object.keys(selected).length) node.fields = selected;
    nodes.push(node);
  }
  return nodes.length
    ? { version: 1, nodes, incomplete, omitted: "unselected_payload_fields" }
    : undefined;
}

/**
 * Validate and parse a lookup identifier into a DiagnosticLookup.
 */
export function parseLookup(
  rawInput: string,
  options?: { kind?: DiagnosticLookupKind },
): DiagnosticLookup {
  const trimmed = rawInput?.trim() ?? "";
  if (!trimmed) {
    throw new Error(
      "Missing lookup identifier. Specify an error_id or operation_id.",
    );
  }

  if (trimmed.length > 128 || !/^[a-zA-Z0-9_.:-]+$/.test(trimmed)) {
    throw new Error(
      `Invalid lookup identifier: "${trimmed}". Identifier must match ^[a-zA-Z0-9_.:-]+$ and be at most 128 characters.`,
    );
  }

  if (options?.kind) {
    if (options.kind !== "error_id" && options.kind !== "operation_id") {
      throw new Error(
        `Invalid lookup kind: "${options.kind}". Expected "error_id" or "operation_id".`,
      );
    }
    return { kind: options.kind, value: trimmed };
  }

  if (trimmed.startsWith("err_")) {
    return { kind: "error_id", value: trimmed };
  }

  if (trimmed.startsWith("op_")) {
    return { kind: "operation_id", value: trimmed };
  }

  // Default: UUIDs and generic identifiers default to error_id
  return { kind: "error_id", value: trimmed };
}

function parseTimestamp(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    return val;
  }
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return undefined;
}

function formatTime(timestampMs: number | undefined): string | undefined {
  if (timestampMs === undefined) return undefined;
  const d = new Date(timestampMs);
  const pad = (n: number, z = 2) => String(n).padStart(z, "0");
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`;
}

/**
 * Normalize an arbitrary record into a safe DiagnosticEvent, discarding unknown/unsafe fields.
 */
export function normalizeEvent(raw: unknown): DiagnosticEvent | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }

  const r = raw as Record<string, unknown>;

  const rawEvent = r.event ?? r.$metadata_event;
  if (typeof rawEvent !== "string" || !rawEvent.trim()) {
    return null;
  }
  const event = rawEvent.trim();
  if (event.length > 128 || !/^[a-zA-Z0-9_.:-]+$/.test(event)) {
    return null;
  }

  const timestamp =
    parseTimestamp(r.timestamp) ??
    parseTimestamp(r.time) ??
    parseTimestamp(
      (r.$metadata as Record<string, unknown> | undefined)?.timestamp,
    );

  const levelRaw = r.level;
  const level =
    levelRaw === "info" || levelRaw === "warn" || levelRaw === "error"
      ? levelRaw
      : undefined;

  const outcomeRaw =
    r.outcome ?? (r.$workers as Record<string, unknown> | undefined)?.outcome;
  const outcome =
    outcomeRaw === "succeeded" || outcomeRaw === "ok"
      ? "succeeded"
      : outcomeRaw === "failed" || outcomeRaw === "error"
        ? "failed"
        : outcomeRaw === "unknown"
          ? "unknown"
          : undefined;

  const duration_ms =
    typeof r.duration_ms === "number" && r.duration_ms >= 0
      ? r.duration_ms
      : typeof r.durationMs === "number" && r.durationMs >= 0
        ? r.durationMs
        : typeof (r.$workers as Record<string, unknown> | undefined)
              ?.wallTimeMs === "number"
          ? ((r.$workers as Record<string, unknown>).wallTimeMs as number)
          : undefined;

  const safeStr = (v: unknown): string | undefined => {
    if (
      typeof v === "string" &&
      v.length <= 128 &&
      /^[a-zA-Z0-9_.:/-]+$/.test(v)
    ) {
      return v;
    }
    return undefined;
  };

  const safeRedacted = (
    v: unknown,
    maxLen = MAX_MESSAGE_LENGTH,
  ): string | undefined => {
    if (typeof v === "string" && v.trim()) {
      return safeBoundedString(v, maxLen);
    }
    return undefined;
  };

  const error_code = safeStr(r.error_code ?? r.errorCode);
  const attempt =
    typeof r.attempt === "number" &&
    Number.isInteger(r.attempt) &&
    r.attempt > 0
      ? r.attempt
      : undefined;

  const provider = safeStr(r.provider);
  const provider_operation = safeStr(
    r.provider_operation ?? r.providerOperation,
  );
  const provider_request_id = safeStr(
    r.provider_request_id ?? r.providerRequestId,
  );
  const provider_failure_kind = [
    "not_started",
    "outcome_unknown",
    "stale_runtime",
    "other",
  ].includes(String(r.provider_failure_kind))
    ? String(r.provider_failure_kind)
    : undefined;
  const sandbox_reason = [
    "container_starting",
    "container_unhealthy",
    "container_replaced",
    "rpc_upgrade_failed",
  ].includes(String(r.sandbox_reason))
    ? String(r.sandbox_reason)
    : undefined;
  const safeMilliseconds = (value: unknown, max?: number) =>
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    (max === undefined || value <= max)
      ? value
      : undefined;
  const retry_after_ms = safeMilliseconds(r.retry_after_ms, 300_000);
  const remaining_ms = safeMilliseconds(r.remaining_ms);
  const phase_duration_ms = safeMilliseconds(r.phase_duration_ms);
  const operation_id = safeStr(r.operation_id ?? r.operationId);
  const error_id = safeStr(r.error_id ?? r.errorId);
  const project_id = safeStr(r.project_id ?? r.projectId);
  const workspace_id = safeStr(r.workspace_id ?? r.workspaceId);
  const deployment_id = safeStr(r.deployment_id ?? r.deploymentId);
  const phase = safeStr(r.phase);
  const executable = safeStr(r.executable);
  const exit_code =
    typeof r.exit_code === "number" && Number.isInteger(r.exit_code)
      ? r.exit_code
      : undefined;

  let exception_evidence = parseEvidence(
    r["exception.evidence"] ??
      r.exception_evidence ??
      diagnosticData(r.exception, "evidence"),
  );
  if (
    !exception_evidence &&
    typeof diagnosticData(r.exception, "message") === "string"
  ) {
    exception_evidence = projectPrivateError(r.exception).evidence;
    // A retained nested copy cannot prove that earlier capture retained everything.
    exception_evidence.incomplete = true;
  }

  // Safe exception fields
  const exception_type = safeStr(
    r["exception.type"] ??
      r.exception_type ??
      r.exceptionType ??
      diagnosticData(r.exception, "type") ??
      exception_evidence?.nodes[0]?.type,
  );
  const exception_message = safeRedacted(
    r["exception.message"] ??
      r.exception_message ??
      r.exceptionMessage ??
      diagnosticData(r.exception, "message") ??
      exception_evidence?.nodes[0]?.message,
    MAX_MESSAGE_LENGTH,
  );
  const exception_stacktrace = safeRedacted(
    r["exception.stacktrace"] ??
      r.exception_stacktrace ??
      r.exceptionStacktrace ??
      diagnosticData(r.exception, "stacktrace") ??
      exception_evidence?.nodes[0]?.stack,
    MAX_STACK_LENGTH,
  );
  const exception_cause_type = safeStr(
    r["exception.cause_type"] ??
      r.exception_cause_type ??
      r.exceptionCauseType ??
      diagnosticData(r.exception, "cause_type"),
  );
  const exception_cause_message = safeRedacted(
    r["exception.cause_message"] ??
      r.exception_cause_message ??
      r.exceptionCauseMessage ??
      diagnosticData(r.exception, "cause_message"),
    MAX_MESSAGE_LENGTH,
  );
  const exception_root_cause_type = safeStr(
    r["exception.root_cause_type"] ??
      r.exception_root_cause_type ??
      r.exceptionRootCauseType ??
      diagnosticData(r.exception, "root_cause_type"),
  );
  const exception_root_cause_message = safeRedacted(
    r["exception.root_cause_message"] ??
      r.exception_root_cause_message ??
      r.exceptionRootCauseMessage ??
      diagnosticData(r.exception, "root_cause_message"),
    MAX_MESSAGE_LENGTH,
  );

  return {
    timestamp,
    timeFormatted: formatTime(timestamp),
    event,
    level,
    outcome,
    duration_ms,
    error_code,
    attempt,
    provider,
    provider_operation,
    provider_request_id,
    provider_failure_kind,
    sandbox_reason,
    retry_after_ms,
    remaining_ms,
    phase_duration_ms,
    operation_id,
    error_id,
    project_id,
    workspace_id,
    deployment_id,
    phase,
    exit_code,
    executable,
    exception_evidence,
    exception_type,
    exception_message,
    exception_stacktrace,
    exception_cause_type,
    exception_cause_message,
    exception_root_cause_type,
    exception_root_cause_message,
  };
}

/**
 * Construct a DiagnosticReport from raw telemetry events for a given lookup.
 */
export function buildDiagnosticReport(
  lookup: DiagnosticLookup,
  rawRecords: unknown[],
  options?: { limit?: number },
): DiagnosticQueryResult {
  const limit = options?.limit ?? DEFAULT_MAX_EVENTS;
  const warnings: string[] = [];

  let malformedCount = 0;
  const parsedEvents: {
    event: DiagnosticEvent;
    raw: Record<string, unknown>;
  }[] = [];

  for (const raw of rawRecords) {
    if (typeof raw !== "object" || raw === null) {
      malformedCount++;
      continue;
    }
    const norm = normalizeEvent(raw);
    if (!norm) {
      malformedCount++;
      continue;
    }
    parsedEvents.push({ event: norm, raw: raw as Record<string, unknown> });
  }

  if (malformedCount > 0) {
    warnings.push(`Skipped ${malformedCount} malformed telemetry record(s).`);
  }

  const matchedEvents: DiagnosticEvent[] = [];
  let errorSummary: DiagnosticErrorSummary | undefined;
  let resolvedOperationId: string | undefined;
  let service: string | undefined;
  let environment: string | undefined;
  let release: string | undefined;

  const extractServiceInfo = (raw: Record<string, unknown>) => {
    if (!service && typeof raw.service === "string") service = raw.service;
    if (!environment && typeof raw.environment === "string")
      environment = raw.environment;
    if (!release && typeof raw.release === "string") release = raw.release;
  };

  if (lookup.kind === "error_id") {
    // 1. Locate the error event
    let targetErrorItem:
      | { event: DiagnosticEvent; raw: Record<string, unknown> }
      | undefined;
    for (const item of parsedEvents) {
      if (item.event.error_id === lookup.value) {
        targetErrorItem = item;
        break;
      }
    }

    if (!targetErrorItem) {
      return {
        found: false,
        lookup,
        warning: warnings.join("; ") || undefined,
      };
    }

    resolvedOperationId = targetErrorItem.event.operation_id;
    extractServiceInfo(targetErrorItem.raw);

    errorSummary = {
      error_id: lookup.value,
      error_code: targetErrorItem.event.error_code,
      phase: targetErrorItem.event.phase,
      provider: targetErrorItem.event.provider,
      provider_operation: targetErrorItem.event.provider_operation,
      provider_request_id: targetErrorItem.event.provider_request_id,
      provider_failure_kind: targetErrorItem.event.provider_failure_kind,
      sandbox_reason: targetErrorItem.event.sandbox_reason,
      retry_after_ms: targetErrorItem.event.retry_after_ms,
      remaining_ms: targetErrorItem.event.remaining_ms,
      phase_duration_ms: targetErrorItem.event.phase_duration_ms,
      attempt: targetErrorItem.event.attempt,
      exception_evidence: targetErrorItem.event.exception_evidence,
      exception_type: targetErrorItem.event.exception_type,
      exception_message: targetErrorItem.event.exception_message,
      exception_stacktrace: targetErrorItem.event.exception_stacktrace,
      exception_cause_type: targetErrorItem.event.exception_cause_type,
      exception_cause_message: targetErrorItem.event.exception_cause_message,
      exception_root_cause_type:
        targetErrorItem.event.exception_root_cause_type,
      exception_root_cause_message:
        targetErrorItem.event.exception_root_cause_message,
    };

    // 2. Correlate all events sharing this operation_id (or this error_id)
    for (const item of parsedEvents) {
      extractServiceInfo(item.raw);
      if (
        (resolvedOperationId &&
          item.event.operation_id === resolvedOperationId) ||
        item.event.error_id === lookup.value
      ) {
        matchedEvents.push(item.event);
      }
    }
  } else {
    // lookup.kind === "operation_id"
    resolvedOperationId = lookup.value;

    for (const item of parsedEvents) {
      if (item.event.operation_id === lookup.value) {
        matchedEvents.push(item.event);
        extractServiceInfo(item.raw);

        // Check if this event carries error information
        if (
          item.event.event === "platform.error" ||
          item.event.error_id ||
          item.event.outcome === "failed"
        ) {
          if (!errorSummary || item.event.event === "platform.error") {
            errorSummary = {
              error_id: item.event.error_id ?? "unknown",
              error_code: item.event.error_code,
              phase: item.event.phase,
              provider: item.event.provider,
              provider_operation: item.event.provider_operation,
              provider_request_id: item.event.provider_request_id,
              provider_failure_kind: item.event.provider_failure_kind,
              sandbox_reason: item.event.sandbox_reason,
              retry_after_ms: item.event.retry_after_ms,
              remaining_ms: item.event.remaining_ms,
              phase_duration_ms: item.event.phase_duration_ms,
              attempt: item.event.attempt,
              exception_evidence: item.event.exception_evidence,
              exception_type: item.event.exception_type,
              exception_message: item.event.exception_message,
              exception_stacktrace: item.event.exception_stacktrace,
              exception_cause_type: item.event.exception_cause_type,
              exception_cause_message: item.event.exception_cause_message,
              exception_root_cause_type: item.event.exception_root_cause_type,
              exception_root_cause_message:
                item.event.exception_root_cause_message,
            };
          }
        }
      }
    }

    if (matchedEvents.length === 0) {
      return {
        found: false,
        lookup,
        warning: warnings.join("; ") || undefined,
      };
    }
  }

  // Deduplicate matched events by signature
  const seen = new Set<string>();
  const uniqueEvents: DiagnosticEvent[] = [];
  for (const ev of matchedEvents) {
    const sig = `${ev.timestamp ?? 0}:${ev.event}:${ev.attempt ?? 1}:${ev.error_id ?? ""}:${ev.operation_id ?? ""}:${ev.duration_ms ?? ""}:${ev.phase ?? ""}:${ev.error_code ?? ""}`;
    if (!seen.has(sig)) {
      seen.add(sig);
      uniqueEvents.push(ev);
    }
  }

  // Chronological sort
  uniqueEvents.sort((a, b) => {
    const timeA = a.timestamp ?? 0;
    const timeB = b.timestamp ?? 0;
    if (timeA !== timeB) return timeA - timeB;
    return (a.attempt ?? 1) - (b.attempt ?? 1);
  });

  const truncated = uniqueEvents.length > limit;
  const boundedEvents = truncated ? uniqueEvents.slice(0, limit) : uniqueEvents;

  const report: DiagnosticReport = {
    lookup,
    ...(errorSummary ? { error: errorSummary } : {}),
    ...(resolvedOperationId ? { operation_id: resolvedOperationId } : {}),
    ...(service ? { service } : {}),
    ...(environment ? { environment } : {}),
    ...(release ? { release } : {}),
    events: boundedEvents,
    truncated,
    ...(warnings.length > 0 ? { warnings } : {}),
  };

  return {
    found: true,
    lookup,
    report,
    warning: warnings.join("; ") || undefined,
  };
}
