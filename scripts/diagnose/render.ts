import type {
  DiagnosticEvent,
  DiagnosticLookup,
  DiagnosticQueryResult,
  DiagnosticReport,
} from "./types.js";

function formatDuration(ms: number | undefined): string {
  if (ms === undefined) return "";
  return `${ms}ms`;
}

function formatTimelineEvent(ev: DiagnosticEvent): string {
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
  } else if (ev.exit_code !== undefined) {
    extra = ` exit:${ev.exit_code}`;
  }

  return `${time} ${eventCol} ${outcomeCol} ${durationCol}${extra}`.trimEnd();
}

/**
 * Render a concise, human- and agent-friendly plain text timeline.
 */
export function renderPlainReport(
  result: DiagnosticQueryResult,
  fallbackLookup?: DiagnosticLookup,
): string {
  const lookup = result.lookup ?? fallbackLookup;
  if (!result.found || !result.report) {
    const lines = [
      `No diagnostic records found for ${lookup?.kind ?? "lookup"} "${lookup?.value ?? "unknown"}".`,
    ];
    if (result.warning) {
      lines.push(`Warning: ${result.warning}`);
    }
    return lines.join("\n");
  }

  const report: DiagnosticReport = result.report;
  const lines: string[] = [];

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
      `Failure: ${report.error.provider_failure_kind}${report.error.sandbox_reason ? ` (${report.error.sandbox_reason})` : ""}`,
    );
  }
  if (report.error?.attempt !== undefined)
    lines.push(`Attempt: ${report.error.attempt}`);
  if (report.error?.retry_after_ms !== undefined)
    lines.push(`Retry after: ${report.error.retry_after_ms}ms`);
  if (report.error?.remaining_ms !== undefined)
    lines.push(`Remaining budget: ${report.error.remaining_ms}ms`);
  if (report.error?.phase) lines.push(`Phase: ${report.error.phase}`);
  if (report.error?.phase_duration_ms !== undefined)
    lines.push(`Phase duration: ${report.error.phase_duration_ms}ms`);

  if (report.error?.exception_type || report.error?.exception_message) {
    lines.push("");
    lines.push("Exception:");
    lines.push(report.error.exception_type ?? "Error");
    if (report.error.exception_message) {
      lines.push(report.error.exception_message);
    }
    if (report.error.exception_evidence) {
      const evidence = report.error.exception_evidence;
      for (const node of evidence.nodes) {
        const edge =
          node.parent === undefined
            ? `Exception #${node.id}`
            : `${node.relation === "aggregate" ? `Aggregate[${node.index ?? "?"}]` : "Cause"} #${node.id} (parent #${node.parent})`;
        lines.push(
          `${edge}: ${node.type ?? "unavailable"}${node.message ? `: ${node.message}` : ""}${node.marker ? ` [${node.marker}${node.ref !== undefined ? ` → #${node.ref}` : ""}]` : ""}`,
        );
        if (node.fields) lines.push(`  ${JSON.stringify(node.fields)}`);
        if (node.stack) lines.push(node.stack);
      }
      if (evidence.incomplete)
        lines.push(
          "[Incomplete exception evidence; deepest retained causes only]",
        );
    } else if (report.error.exception_cause_type) {
      const causeMsg = report.error.exception_cause_message
        ? `: ${report.error.exception_cause_message}`
        : "";
      lines.push(`Caused by: ${report.error.exception_cause_type}${causeMsg}`);
    }
    if (
      !report.error.exception_evidence &&
      report.error.exception_root_cause_type
    ) {
      const rootMsg = report.error.exception_root_cause_message
        ? `: ${report.error.exception_root_cause_message}`
        : "";
      lines.push(
        `Deepest recorded cause (legacy; completeness unknown): ${report.error.exception_root_cause_type}${rootMsg}`,
      );
    }
  }

  if (report.truncated) {
    lines.push("");
    lines.push(
      `[Warning: timeline truncated at ${report.events.length} events]`,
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

/**
 * Render machine-readable JSON output for automated agent parsing.
 */
export function renderJsonReport(
  result: DiagnosticQueryResult,
  fallbackLookup?: DiagnosticLookup,
): string {
  const lookup = result.lookup ?? fallbackLookup;
  return JSON.stringify(
    {
      found: result.found,
      lookup,
      ...(result.report ? { report: result.report } : {}),
      ...(result.warning ? { warning: result.warning } : {}),
    },
    null,
    2,
  );
}
