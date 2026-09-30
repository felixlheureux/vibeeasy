#!/usr/bin/env node

// scripts/diagnose.ts
import { ensureDopplerEnvironment } from "@vibeeasy/config";

// scripts/diagnose/cli.ts
import { getEnvironmentConfig, requiredCoordinate } from "@vibeeasy/config";

// scripts/diagnose/local-adapter.ts
import { existsSync, readFileSync } from "node:fs";

// scripts/diagnose/model.ts
var DEFAULT_MAX_EVENTS = 100;
var MAX_MESSAGE_LENGTH = 512;
var MAX_STACK_LENGTH = 4096;
function redactDiagnosticString(raw) {
  if (typeof raw !== "string") return "";
  let redacted = raw;
  redacted = redacted.replace(
    /bearer\s+[a-zA-Z0-9_.-]+/gi,
    "Bearer [REDACTED]"
  );
  redacted = redacted.replace(/basic\s+[a-zA-Z0-9+/=]+/gi, "Basic [REDACTED]");
  redacted = redacted.replace(
    /\beyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g,
    "[REDACTED_JWT]"
  );
  redacted = redacted.replace(
    /\b(?:gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9]{20,})\b/g,
    "[REDACTED_TOKEN]"
  );
  redacted = redacted.replace(
    /([a-zA-Z]+:\/\/[^/:]+:)[^@/]+(@)/g,
    "$1[REDACTED]$2"
  );
  redacted = redacted.replace(
    /(?:password|secret|token|api_key|apikey|private_key|client_secret|access_token|refresh_token|auth_token)\s*[:=]\s*['"]?[^\s,'"]+['"]?/gi,
    (match) => {
      const parts = match.split(/[:=]/);
      return `${parts[0]}=[REDACTED]`;
    }
  );
  redacted = redacted.replace(
    /(?:cookie|session)\s*[:=]\s*['"]?[^\s,;'"]+['"]?/gi,
    (match) => {
      const parts = match.split(/[:=]/);
      return `${parts[0]}=[REDACTED]`;
    }
  );
  redacted = redacted.replace(
    /authorization\s*:\s*[^\r\n,;]+/gi,
    "Authorization: [REDACTED]"
  );
  return redacted;
}
function safeBoundedString(str, maxLength) {
  const redacted = redactDiagnosticString(str.trim());
  if (redacted.length <= maxLength) return redacted;
  return `${redacted.slice(0, maxLength - 16)}... [truncated]`;
}
function parseLookup(rawInput, options) {
  const trimmed = rawInput?.trim() ?? "";
  if (!trimmed) {
    throw new Error(
      "Missing lookup identifier. Specify an error_id or operation_id."
    );
  }
  if (trimmed.length > 128 || !/^[a-zA-Z0-9_.:-]+$/.test(trimmed)) {
    throw new Error(
      `Invalid lookup identifier: "${trimmed}". Identifier must match ^[a-zA-Z0-9_.:-]+$ and be at most 128 characters.`
    );
  }
  if (options?.kind) {
    if (options.kind !== "error_id" && options.kind !== "operation_id") {
      throw new Error(
        `Invalid lookup kind: "${options.kind}". Expected "error_id" or "operation_id".`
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
  return { kind: "error_id", value: trimmed };
}
function parseTimestamp(val) {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    return val;
  }
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return void 0;
}
function formatTime(timestampMs) {
  if (timestampMs === void 0) return void 0;
  const d = new Date(timestampMs);
  const pad = (n, z = 2) => String(n).padStart(z, "0");
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`;
}
function normalizeEvent(raw) {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const r = raw;
  const rawEvent = r.event ?? r.$metadata_event;
  if (typeof rawEvent !== "string" || !rawEvent.trim()) {
    return null;
  }
  const event = rawEvent.trim();
  if (event.length > 128 || !/^[a-zA-Z0-9_.:-]+$/.test(event)) {
    return null;
  }
  const timestamp = parseTimestamp(r.timestamp) ?? parseTimestamp(r.time) ?? parseTimestamp(
    r.$metadata?.timestamp
  );
  const levelRaw = r.level;
  const level = levelRaw === "info" || levelRaw === "warn" || levelRaw === "error" ? levelRaw : void 0;
  const outcomeRaw = r.outcome ?? r.$workers?.outcome;
  const outcome = outcomeRaw === "succeeded" || outcomeRaw === "ok" ? "succeeded" : outcomeRaw === "failed" || outcomeRaw === "error" ? "failed" : outcomeRaw === "unknown" ? "unknown" : void 0;
  const duration_ms = typeof r.duration_ms === "number" && r.duration_ms >= 0 ? r.duration_ms : typeof r.durationMs === "number" && r.durationMs >= 0 ? r.durationMs : typeof r.$workers?.wallTimeMs === "number" ? r.$workers.wallTimeMs : void 0;
  const safeStr = (v) => {
    if (typeof v === "string" && v.length <= 128 && /^[a-zA-Z0-9_.:/-]+$/.test(v)) {
      return v;
    }
    return void 0;
  };
  const safeRedacted = (v, maxLen = MAX_MESSAGE_LENGTH) => {
    if (typeof v === "string" && v.trim()) {
      return safeBoundedString(v, maxLen);
    }
    return void 0;
  };
  const error_code = safeStr(r.error_code ?? r.errorCode);
  const attempt = typeof r.attempt === "number" && Number.isInteger(r.attempt) && r.attempt > 0 ? r.attempt : void 0;
  const provider = safeStr(r.provider);
  const provider_operation = safeStr(
    r.provider_operation ?? r.providerOperation
  );
  const provider_request_id = safeStr(
    r.provider_request_id ?? r.providerRequestId
  );
  const provider_failure_kind = [
    "not_started",
    "outcome_unknown",
    "stale_runtime",
    "other"
  ].includes(String(r.provider_failure_kind)) ? String(r.provider_failure_kind) : void 0;
  const sandbox_reason = [
    "container_starting",
    "container_unhealthy",
    "container_replaced",
    "rpc_upgrade_failed"
  ].includes(String(r.sandbox_reason)) ? String(r.sandbox_reason) : void 0;
  const safeMilliseconds = (value, max) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && (max === void 0 || value <= max) ? value : void 0;
  const retry_after_ms = safeMilliseconds(r.retry_after_ms, 3e5);
  const remaining_ms = safeMilliseconds(r.remaining_ms);
  const phase_duration_ms = safeMilliseconds(r.phase_duration_ms);
  const operation_id = safeStr(r.operation_id ?? r.operationId);
  const error_id = safeStr(r.error_id ?? r.errorId);
  const project_id = safeStr(r.project_id ?? r.projectId);
  const workspace_id = safeStr(r.workspace_id ?? r.workspaceId);
  const deployment_id = safeStr(r.deployment_id ?? r.deploymentId);
  const phase = safeStr(r.phase);
  const executable = safeStr(r.executable);
  const exit_code = typeof r.exit_code === "number" && Number.isInteger(r.exit_code) ? r.exit_code : void 0;
  const exception_type = safeStr(
    r["exception.type"] ?? r.exception_type ?? r.exceptionType
  );
  const exception_message = safeRedacted(
    r["exception.message"] ?? r.exception_message ?? r.exceptionMessage,
    MAX_MESSAGE_LENGTH
  );
  const exception_stacktrace = safeRedacted(
    r["exception.stacktrace"] ?? r.exception_stacktrace ?? r.exceptionStacktrace,
    MAX_STACK_LENGTH
  );
  const exception_cause_type = safeStr(
    r["exception.cause_type"] ?? r.exception_cause_type ?? r.exceptionCauseType
  );
  const exception_cause_message = safeRedacted(
    r["exception.cause_message"] ?? r.exception_cause_message ?? r.exceptionCauseMessage,
    MAX_MESSAGE_LENGTH
  );
  const exception_root_cause_type = safeStr(
    r["exception.root_cause_type"] ?? r.exception_root_cause_type ?? r.exceptionRootCauseType
  );
  const exception_root_cause_message = safeRedacted(
    r["exception.root_cause_message"] ?? r.exception_root_cause_message ?? r.exceptionRootCauseMessage,
    MAX_MESSAGE_LENGTH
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
    exception_type,
    exception_message,
    exception_stacktrace,
    exception_cause_type,
    exception_cause_message,
    exception_root_cause_type,
    exception_root_cause_message
  };
}
function buildDiagnosticReport(lookup, rawRecords, options) {
  const limit = options?.limit ?? DEFAULT_MAX_EVENTS;
  const warnings = [];
  let malformedCount = 0;
  const parsedEvents = [];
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
    parsedEvents.push({ event: norm, raw });
  }
  if (malformedCount > 0) {
    warnings.push(`Skipped ${malformedCount} malformed telemetry record(s).`);
  }
  const matchedEvents = [];
  let errorSummary;
  let resolvedOperationId;
  let service;
  let environment;
  let release;
  const extractServiceInfo = (raw) => {
    if (!service && typeof raw.service === "string") service = raw.service;
    if (!environment && typeof raw.environment === "string")
      environment = raw.environment;
    if (!release && typeof raw.release === "string") release = raw.release;
  };
  if (lookup.kind === "error_id") {
    let targetErrorItem;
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
        warning: warnings.join("; ") || void 0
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
      exception_type: targetErrorItem.event.exception_type,
      exception_message: targetErrorItem.event.exception_message,
      exception_stacktrace: targetErrorItem.event.exception_stacktrace,
      exception_cause_type: targetErrorItem.event.exception_cause_type,
      exception_cause_message: targetErrorItem.event.exception_cause_message,
      exception_root_cause_type: targetErrorItem.event.exception_root_cause_type,
      exception_root_cause_message: targetErrorItem.event.exception_root_cause_message
    };
    for (const item of parsedEvents) {
      extractServiceInfo(item.raw);
      if (resolvedOperationId && item.event.operation_id === resolvedOperationId || item.event.error_id === lookup.value) {
        matchedEvents.push(item.event);
      }
    }
  } else {
    resolvedOperationId = lookup.value;
    for (const item of parsedEvents) {
      if (item.event.operation_id === lookup.value) {
        matchedEvents.push(item.event);
        extractServiceInfo(item.raw);
        if (item.event.event === "platform.error" || item.event.error_id || item.event.outcome === "failed") {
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
              exception_type: item.event.exception_type,
              exception_message: item.event.exception_message,
              exception_stacktrace: item.event.exception_stacktrace,
              exception_cause_type: item.event.exception_cause_type,
              exception_cause_message: item.event.exception_cause_message,
              exception_root_cause_type: item.event.exception_root_cause_type,
              exception_root_cause_message: item.event.exception_root_cause_message
            };
          }
        }
      }
    }
    if (matchedEvents.length === 0) {
      return {
        found: false,
        lookup,
        warning: warnings.join("; ") || void 0
      };
    }
  }
  const seen = /* @__PURE__ */ new Set();
  const uniqueEvents = [];
  for (const ev of matchedEvents) {
    const sig = `${ev.timestamp ?? 0}:${ev.event}:${ev.attempt ?? 1}:${ev.error_id ?? ""}:${ev.operation_id ?? ""}:${ev.duration_ms ?? ""}:${ev.phase ?? ""}:${ev.error_code ?? ""}`;
    if (!seen.has(sig)) {
      seen.add(sig);
      uniqueEvents.push(ev);
    }
  }
  uniqueEvents.sort((a, b) => {
    const timeA = a.timestamp ?? 0;
    const timeB = b.timestamp ?? 0;
    if (timeA !== timeB) return timeA - timeB;
    return (a.attempt ?? 1) - (b.attempt ?? 1);
  });
  const truncated = uniqueEvents.length > limit;
  const boundedEvents = truncated ? uniqueEvents.slice(0, limit) : uniqueEvents;
  const report = {
    lookup,
    ...errorSummary ? { error: errorSummary } : {},
    ...resolvedOperationId ? { operation_id: resolvedOperationId } : {},
    ...service ? { service } : {},
    ...environment ? { environment } : {},
    ...release ? { release } : {},
    events: boundedEvents,
    truncated,
    ...warnings.length > 0 ? { warnings } : {}
  };
  return {
    found: true,
    lookup,
    report,
    warning: warnings.join("; ") || void 0
  };
}

// scripts/diagnose/local-adapter.ts
var DiagnosticQueryError = class extends Error {
  constructor(message, cause) {
    super(message);
    this.cause = cause;
    this.name = "DiagnosticQueryError";
  }
  cause;
};
var LocalDiagnosticAdapter = class {
  inMemoryEvents;
  filePath;
  constructor(options) {
    if (Array.isArray(options)) {
      this.inMemoryEvents = options;
    } else {
      this.inMemoryEvents = options.events;
      this.filePath = options.filePath;
    }
  }
  async query(lookup, options) {
    let records = [];
    if (this.inMemoryEvents) {
      records = this.inMemoryEvents;
    } else if (this.filePath) {
      if (!existsSync(this.filePath)) {
        throw new DiagnosticQueryError(
          `Log file not found: "${this.filePath}"`
        );
      }
      let content;
      try {
        content = readFileSync(this.filePath, "utf8");
      } catch (err) {
        throw new DiagnosticQueryError(
          `Failed to read log file "${this.filePath}": ${err.message}`,
          err
        );
      }
      const trimmed = content.trim();
      if (!trimmed) {
        return { found: false, lookup, warning: "Log file is empty." };
      }
      if (this.filePath.endsWith(".jsonl") || !trimmed.startsWith("[")) {
        const lines = trimmed.split("\n");
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i]?.trim();
          if (!line) continue;
          try {
            records.push(JSON.parse(line));
          } catch (err) {
            throw new DiagnosticQueryError(
              `Malformed JSON line at line ${i + 1} in "${this.filePath}": ${err.message}`,
              err
            );
          }
        }
      } else {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            records = parsed;
          } else if (typeof parsed === "object" && parsed !== null) {
            records = [parsed];
          } else {
            throw new Error("Expected JSON object or array of objects.");
          }
        } catch (err) {
          throw new DiagnosticQueryError(
            `Malformed JSON in "${this.filePath}": ${err.message}`,
            err
          );
        }
      }
    }
    return buildDiagnosticReport(lookup, records, { limit: options?.limit });
  }
};

// scripts/diagnose/cloudflare-adapter.ts
var DEFAULT_SINCE_MS = 60 * 60 * 1e3;
var ADHOC_QUERY_ID = "vibeeasy-diagnose";
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function unwrapTelemetryEvent(value) {
  if (!isRecord(value)) return value;
  let source = value.source;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source);
    } catch {
      return value;
    }
  }
  if (!isRecord(source)) return value;
  return {
    ...source,
    ...typeof source.timestamp !== "number" && typeof value.timestamp === "number" ? { timestamp: value.timestamp } : {}
  };
}
async function readSafeProviderBody(response) {
  try {
    const raw = await response.text();
    if (!raw) return "";
    return redactDiagnosticString(raw).slice(0, 500);
  } catch {
    return "";
  }
}
var CloudflareDiagnosticAdapter = class {
  accountId;
  apiToken;
  serviceName;
  fetchFn;
  constructor(config) {
    if (!config.accountId?.trim()) {
      throw new DiagnosticQueryError(
        "Missing Cloudflare Account ID coordinate."
      );
    }
    if (!config.apiToken?.trim()) {
      throw new DiagnosticQueryError(
        "Missing Cloudflare API token. Set CLOUDFLARE_API_TOKEN environment variable."
      );
    }
    this.accountId = config.accountId.trim();
    this.apiToken = config.apiToken.trim();
    this.serviceName = config.serviceName?.trim();
    this.fetchFn = config.fetchFn ?? fetch;
  }
  async executeQuery(filterKey, filterValue, from, to, limit) {
    const url = `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/workers/observability/telemetry/query`;
    const filters = [
      {
        key: filterKey,
        operation: "eq",
        type: "string",
        value: filterValue
      }
    ];
    if (this.serviceName) {
      filters.push({
        key: "$metadata.service",
        operation: "eq",
        type: "string",
        value: this.serviceName
      });
    }
    const body = {
      queryId: ADHOC_QUERY_ID,
      view: "events",
      timeframe: { from, to },
      parameters: {
        filterCombination: "and",
        filters
      },
      limit
    };
    let response;
    try {
      response = await this.fetchFn(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });
    } catch (err) {
      throw new DiagnosticQueryError(
        `Failed to reach Cloudflare Observability API: ${err.message}`,
        err
      );
    }
    if (response.status === 401) {
      throw new DiagnosticQueryError(
        "Cloudflare API authentication failed (HTTP 401). Verify CLOUDFLARE_API_TOKEN is valid and has not expired or been revoked."
      );
    }
    if (response.status === 403) {
      const providerBody = await readSafeProviderBody(response);
      const target = `account ${this.accountId}${this.serviceName ? `, Worker ${this.serviceName}` : ""}`;
      throw new DiagnosticQueryError(
        `Cloudflare API authorization failed (HTTP 403) for ${target}. The Workers Observability telemetry query endpoint currently documents the account-level Workers Observability Write API-token permission. A generic Workers Admin/Workers Scripts permission does not necessarily grant this endpoint. Verify the token is scoped to the selected account and explicitly includes Workers Observability Write.${providerBody ? ` Provider response: ${providerBody}` : ""}`
      );
    }
    if (response.status === 429) {
      throw new DiagnosticQueryError(
        "Cloudflare API rate limit exceeded (HTTP 429 Too Many Requests)."
      );
    }
    if (!response.ok) {
      const providerBody = await readSafeProviderBody(response);
      throw new DiagnosticQueryError(
        `Cloudflare Observability query was rejected (HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""}).${providerBody ? ` Provider response: ${providerBody}` : ""}`
      );
    }
    let data = null;
    try {
      data = await response.json();
    } catch (err) {
      throw new DiagnosticQueryError(
        `Failed to parse Cloudflare Observability API response JSON: ${err.message}`,
        err
      );
    }
    if (data && typeof data === "object" && data.success === false) {
      const errors = data.errors;
      const msg = Array.isArray(errors) && errors[0]?.message ? errors[0].message : "Cloudflare API reported an unsuccessful query";
      throw new DiagnosticQueryError(
        `Cloudflare API error: ${redactDiagnosticString(msg)}`
      );
    }
    const result = data?.result;
    const events = Array.isArray(result) ? result : result && typeof result === "object" && "events" in result ? Array.isArray(result.events) ? result.events : result.events && typeof result.events === "object" && "events" in result.events && Array.isArray(result.events.events) ? result.events.events : [] : [];
    return events.map(unwrapTelemetryEvent);
  }
  async query(lookup, options) {
    const limit = options?.limit ?? 100;
    const sinceMs = options?.sinceMs ?? DEFAULT_SINCE_MS;
    const to = Date.now();
    const from = to - sinceMs;
    const retrievedEvents = [];
    if (lookup.kind === "error_id") {
      const errorEvents = await this.executeQuery(
        "error_id",
        lookup.value,
        from,
        to,
        limit
      );
      retrievedEvents.push(...errorEvents);
      let operationId;
      for (const ev of errorEvents) {
        if (typeof ev === "object" && ev !== null) {
          const r = ev;
          const op = r.operation_id ?? r.operationId;
          if (typeof op === "string" && op) {
            operationId = op;
            break;
          }
        }
      }
      if (operationId) {
        const opEvents = await this.executeQuery(
          "operation_id",
          operationId,
          from,
          to,
          limit
        );
        retrievedEvents.push(...opEvents);
      }
    } else {
      const opEvents = await this.executeQuery(
        "operation_id",
        lookup.value,
        from,
        to,
        limit
      );
      retrievedEvents.push(...opEvents);
    }
    return buildDiagnosticReport(lookup, retrievedEvents, { limit });
  }
};

// scripts/diagnose/render.ts
function formatDuration(ms) {
  if (ms === void 0) return "";
  return `${ms}ms`;
}
function formatTimelineEvent(ev) {
  const time = (ev.timeFormatted ?? "").padEnd(12, " ");
  let name = ev.event;
  if (ev.attempt && ev.attempt > 1) {
    name += ` (att ${ev.attempt})`;
  }
  const eventCol = name.padEnd(28, " ");
  const outcomeCol = (ev.outcome ?? "").padEnd(11, " ");
  const durationCol = formatDuration(ev.duration_ms).padStart(8, " ");
  let extra = "";
  if (ev.error_code && ev.outcome === "failed") {
    extra = ` [${ev.error_code}]`;
  } else if (ev.error_id) {
    extra = ` ${ev.error_id}`;
  } else if (ev.exit_code !== void 0) {
    extra = ` exit:${ev.exit_code}`;
  }
  return `${time} ${eventCol} ${outcomeCol} ${durationCol}${extra}`.trimEnd();
}
function renderPlainReport(result, fallbackLookup) {
  const lookup = result.lookup ?? fallbackLookup;
  if (!result.found || !result.report) {
    const lines2 = [
      `No diagnostic records found for ${lookup?.kind ?? "lookup"} "${lookup?.value ?? "unknown"}".`
    ];
    if (result.warning) {
      lines2.push(`Warning: ${result.warning}`);
    }
    return lines2.join("\n");
  }
  const report = result.report;
  const lines = [];
  if (report.error) {
    lines.push(`Error: ${report.error.error_id}`);
    if (report.error.error_code) {
      lines.push(`Code: ${report.error.error_code}`);
    }
  }
  if (report.service) {
    lines.push(`Service: ${report.service}`);
  }
  if (report.environment) {
    lines.push(`Environment: ${report.environment}`);
  }
  if (report.release) {
    lines.push(`Release: ${report.release}`);
  }
  if (report.operation_id) {
    lines.push(`Operation: ${report.operation_id}`);
  }
  lines.push("");
  lines.push("Timeline:");
  if (report.events.length === 0) {
    lines.push("  (no events recorded)");
  } else {
    for (const ev of report.events) {
      lines.push(formatTimelineEvent(ev));
    }
  }
  if (report.error?.provider || report.error?.provider_operation) {
    lines.push("");
    lines.push("Provider:");
    const prov = report.error.provider ?? "unknown";
    const op = report.error.provider_operation ?? "unknown";
    lines.push(`${prov} / ${op}`);
    if (report.error.provider_request_id) {
      lines.push(`Request ID: ${report.error.provider_request_id}`);
    }
  }
  if (report.error?.provider_failure_kind) {
    lines.push(
      `Failure: ${report.error.provider_failure_kind}${report.error.sandbox_reason ? ` (${report.error.sandbox_reason})` : ""}`
    );
  }
  if (report.error?.attempt !== void 0)
    lines.push(`Attempt: ${report.error.attempt}`);
  if (report.error?.retry_after_ms !== void 0)
    lines.push(`Retry after: ${report.error.retry_after_ms}ms`);
  if (report.error?.remaining_ms !== void 0)
    lines.push(`Remaining budget: ${report.error.remaining_ms}ms`);
  if (report.error?.phase) lines.push(`Phase: ${report.error.phase}`);
  if (report.error?.phase_duration_ms !== void 0)
    lines.push(`Phase duration: ${report.error.phase_duration_ms}ms`);
  if (report.error?.exception_type || report.error?.exception_message) {
    lines.push("");
    lines.push("Exception:");
    lines.push(report.error.exception_type ?? "Error");
    if (report.error.exception_message) {
      lines.push(report.error.exception_message);
    }
    if (report.error.exception_cause_type) {
      const causeMsg = report.error.exception_cause_message ? `: ${report.error.exception_cause_message}` : "";
      lines.push(`Caused by: ${report.error.exception_cause_type}${causeMsg}`);
    }
    if (report.error.exception_root_cause_type && report.error.exception_root_cause_type !== report.error.exception_cause_type) {
      const rootMsg = report.error.exception_root_cause_message ? `: ${report.error.exception_root_cause_message}` : "";
      lines.push(
        `Root cause: ${report.error.exception_root_cause_type}${rootMsg}`
      );
    }
  }
  if (report.truncated) {
    lines.push("");
    lines.push(
      `[Warning: timeline truncated at ${report.events.length} events]`
    );
  }
  if (report.warnings && report.warnings.length > 0) {
    lines.push("");
    for (const w of report.warnings) {
      lines.push(`[Warning: ${w}]`);
    }
  }
  return lines.join("\n");
}
function renderJsonReport(result, fallbackLookup) {
  const lookup = result.lookup ?? fallbackLookup;
  return JSON.stringify(
    {
      found: result.found,
      lookup,
      ...result.report ? { report: result.report } : {},
      ...result.warning ? { warning: result.warning } : {}
    },
    null,
    2
  );
}

// scripts/diagnose/cli.ts
function resolveRemoteDiagnosticTarget(envName, processEnv) {
  const envConfig = getEnvironmentConfig(envName);
  return {
    accountId: requiredCoordinate(
      processEnv,
      "CLOUDFLARE_ACCOUNT_ID",
      /^[0-9a-f]{32}$/i
    ),
    apiToken: processEnv.CLOUDFLARE_API_TOKEN,
    serviceName: envConfig.platformServiceName
  };
}
function parseDuration(val) {
  const match = val.trim().match(/^(\d+)([smhd])?$/i);
  const rawNum = match?.[1];
  if (!match || !rawNum) {
    throw new Error(
      `Invalid duration "${val}". Expected format like "30m", "1h", "24h", or "7d".`
    );
  }
  const num = parseInt(rawNum, 10);
  const unit = (match[2] ?? "m").toLowerCase();
  let ms = num * 60 * 1e3;
  if (unit === "s") ms = num * 1e3;
  else if (unit === "m") ms = num * 60 * 1e3;
  else if (unit === "h") ms = num * 60 * 60 * 1e3;
  else if (unit === "d") ms = num * 24 * 60 * 60 * 1e3;
  const MIN_MS = 60 * 1e3;
  const MAX_MS = 7 * 24 * 60 * 60 * 1e3;
  if (ms < MIN_MS || ms > MAX_MS) {
    throw new Error(
      `Duration must be between 1 minute and 7 days. Received ${val}.`
    );
  }
  return ms;
}
function parseCliArgs(args) {
  const options = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) continue;
    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--env" && i + 1 < args.length) {
      options.env = args[++i];
    } else if (arg === "--since" && i + 1 < args.length) {
      options.since = args[++i];
    } else if (arg === "--file" && i + 1 < args.length) {
      options.file = args[++i];
    } else if ((arg === "--kind" || arg === "--type") && i + 1 < args.length) {
      const k = args[++i];
      if (k === "error_id" || k === "operation_id") {
        options.kind = k;
      } else {
        throw new Error(
          `Invalid --kind "${k}". Expected "error_id" or "operation_id".`
        );
      }
    } else if (arg === "--limit" && i + 1 < args.length) {
      const limitVal = args[++i];
      const parsedLimit = limitVal ? parseInt(limitVal, 10) : Number.NaN;
      if (Number.isNaN(parsedLimit) || parsedLimit <= 0) {
        throw new Error("Invalid --limit. Expected a positive integer.");
      }
      options.limit = Math.min(parsedLimit, 200);
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    } else {
      throw new Error(`Unknown option: "${arg}". Use --help for usage.`);
    }
  }
  if (positional.length > 0) {
    options.id = positional[0];
  }
  return options;
}
function printHelp() {
  console.log(`
VibeEasy Diagnostic CLI \u2014 Retrieve correlated timeline for an error or operation

Usage:
  corepack pnpm diagnose <error_id|operation_id> [options]

Options:
  --env <name>       Environment to query: development, production, local (default: development)
  --since <duration> Time window to search: e.g. 30m, 1h, 24h, 7d (default: 1h)
  --file <path>      Query a local log capture file (.json or .jsonl) instead of remote
  --kind <kind>      Explicitly specify identifier type: error_id or operation_id
  --limit <number>   Maximum number of events to return (default: 100, max: 200)
  --json             Render machine-readable JSON output
  -h, --help         Show this help message

Examples:
  corepack pnpm diagnose err_0192458a...
  corepack pnpm diagnose 60dd186c-54a0-4ff6-8c44-3d9a6914619b
  corepack pnpm diagnose op_0192458a... --env production --since 2h
  corepack pnpm diagnose err_123 --file ./logs/dev.jsonl --json
`);
}
async function runCli(args, options) {
  const stdout = options?.stdout ?? console.log;
  const stderr = options?.stderr ?? console.error;
  const processEnv = options?.env ?? process.env;
  let cliOpts;
  try {
    cliOpts = parseCliArgs(args);
  } catch (err) {
    stderr(`Usage error: ${err.message}`);
    return 1;
  }
  if (cliOpts.help) {
    printHelp();
    return 0;
  }
  if (!cliOpts.id) {
    stderr(
      "Usage error: Missing lookup identifier. Specify an error_id or operation_id. Use --help for options."
    );
    return 1;
  }
  let lookup;
  try {
    lookup = parseLookup(cliOpts.id, { kind: cliOpts.kind });
  } catch (err) {
    stderr(`Usage error: ${err.message}`);
    return 1;
  }
  let sinceMs;
  if (cliOpts.since) {
    try {
      sinceMs = parseDuration(cliOpts.since);
    } catch (err) {
      stderr(`Usage error: ${err.message}`);
      return 1;
    }
  }
  let adapter;
  if (options?.adapterOverride) {
    adapter = options.adapterOverride;
  } else if (cliOpts.file) {
    adapter = new LocalDiagnosticAdapter({ filePath: cliOpts.file });
  } else {
    const envName = cliOpts.env ?? "development";
    let target;
    try {
      target = resolveRemoteDiagnosticTarget(envName, processEnv);
    } catch (err) {
      stderr(`Configuration error: ${err.message}`);
      return 1;
    }
    if (!target.apiToken?.trim()) {
      stderr(
        `Configuration error: CLOUDFLARE_API_TOKEN environment variable is not set. To query remote telemetry for ${envName}, set CLOUDFLARE_API_TOKEN (or pass --file <path> to query a local log capture).`
      );
      return 1;
    }
    try {
      adapter = new CloudflareDiagnosticAdapter({
        accountId: target.accountId,
        apiToken: target.apiToken,
        serviceName: target.serviceName
      });
    } catch (err) {
      stderr(`Configuration error: ${err.message}`);
      return 1;
    }
  }
  try {
    const result = await adapter.query(lookup, {
      sinceMs,
      limit: cliOpts.limit
    });
    if (cliOpts.json) {
      stdout(renderJsonReport(result, lookup));
    } else {
      stdout(renderPlainReport(result, lookup));
    }
    return 0;
  } catch (err) {
    if (cliOpts.json) {
      stdout(
        JSON.stringify(
          {
            error: err.message,
            lookup
          },
          null,
          2
        )
      );
    } else {
      stderr(`Query error: ${err.message}`);
    }
    return 1;
  }
}

// scripts/diagnose.ts
var rawArgs = process.argv.slice(2);
try {
  const parsed = parseCliArgs(rawArgs);
  if (!parsed.file && !parsed.help && parsed.id && !process.env.CLOUDFLARE_API_TOKEN) {
    const environment = parsed.env ?? "development";
    ensureDopplerEnvironment({
      environment,
      scriptPath: "scripts/diagnose.ts",
      args: rawArgs,
      preferOps: true
    });
  }
} catch {
}
var code = await runCli(rawArgs);
process.exit(code);
