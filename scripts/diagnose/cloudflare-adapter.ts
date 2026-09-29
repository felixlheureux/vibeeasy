import { DiagnosticQueryError } from "./local-adapter.js";
import { buildDiagnosticReport, redactDiagnosticString } from "./model.js";
import type {
  DiagnosticLookup,
  DiagnosticQueryAdapter,
  DiagnosticQueryOptions,
  DiagnosticQueryResult,
} from "./types.js";

export interface CloudflareAdapterConfig {
  accountId: string;
  apiToken: string;
  serviceName?: string;
  fetchFn?: typeof fetch;
}

const DEFAULT_SINCE_MS = 60 * 60 * 1000; // 1 hour
const ADHOC_QUERY_ID = "vibeeasy-diagnose";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Workers Observability returns each structured console event inside `source`.
 * VibeEasy's diagnostic model expects the structured payload itself, so unwrap
 * the provider envelope while retaining Cloudflare's event timestamp when the
 * application payload does not carry one of its own.
 */
function unwrapTelemetryEvent(value: unknown): unknown {
  if (!isRecord(value)) return value;

  let source: unknown = value.source;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source) as unknown;
    } catch {
      return value;
    }
  }

  if (!isRecord(source)) return value;

  return {
    ...source,
    ...(typeof source.timestamp !== "number" &&
    typeof value.timestamp === "number"
      ? { timestamp: value.timestamp }
      : {}),
  };
}

async function readSafeProviderBody(response: Response): Promise<string> {
  try {
    const raw = await response.text();
    if (!raw) return "";
    return redactDiagnosticString(raw).slice(0, 500);
  } catch {
    return "";
  }
}

export class CloudflareDiagnosticAdapter implements DiagnosticQueryAdapter {
  private readonly accountId: string;
  private readonly apiToken: string;
  private readonly serviceName?: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: CloudflareAdapterConfig) {
    if (!config.accountId?.trim()) {
      throw new DiagnosticQueryError(
        "Missing Cloudflare Account ID coordinate.",
      );
    }
    if (!config.apiToken?.trim()) {
      throw new DiagnosticQueryError(
        "Missing Cloudflare API token. Set CLOUDFLARE_API_TOKEN environment variable.",
      );
    }
    this.accountId = config.accountId.trim();
    this.apiToken = config.apiToken.trim();
    this.serviceName = config.serviceName?.trim();
    this.fetchFn = config.fetchFn ?? fetch;
  }

  private async executeQuery(
    filterKey: string,
    filterValue: string,
    from: number,
    to: number,
    limit: number,
  ): Promise<unknown[]> {
    const url = `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/workers/observability/telemetry/query`;

    const filters: Array<{
      key: string;
      operation: "eq";
      type: "string";
      value: string;
    }> = [
      {
        key: filterKey,
        operation: "eq",
        type: "string",
        value: filterValue,
      },
    ];

    // `$metadata.service` is Cloudflare's indexed Worker script name. Keep the
    // lookup scoped to api-dev/vibeeasy-platform instead of searching every
    // Worker in the account when a canonical service name is available.
    if (this.serviceName) {
      filters.push({
        key: "$metadata.service",
        operation: "eq",
        type: "string",
        value: this.serviceName,
      });
    }

    const body = {
      queryId: ADHOC_QUERY_ID,
      view: "events",
      timeframe: { from, to },
      parameters: {
        filterCombination: "and",
        filters,
      },
      limit,
    };

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new DiagnosticQueryError(
        `Failed to reach Cloudflare Observability API: ${(err as Error).message}`,
        err,
      );
    }

    if (response.status === 401) {
      throw new DiagnosticQueryError(
        "Cloudflare API authentication failed (HTTP 401). Verify CLOUDFLARE_API_TOKEN is valid and has not expired or been revoked.",
      );
    }

    if (response.status === 403) {
      const providerBody = await readSafeProviderBody(response);
      const target = `account ${this.accountId}${this.serviceName ? `, Worker ${this.serviceName}` : ""}`;
      throw new DiagnosticQueryError(
        `Cloudflare API authorization failed (HTTP 403) for ${target}. The Workers Observability telemetry query endpoint currently documents the account-level Workers Observability Write API-token permission. A generic Workers Admin/Workers Scripts permission does not necessarily grant this endpoint. Verify the token is scoped to the selected account and explicitly includes Workers Observability Write.${providerBody ? ` Provider response: ${providerBody}` : ""}`,
      );
    }

    if (response.status === 429) {
      throw new DiagnosticQueryError(
        "Cloudflare API rate limit exceeded (HTTP 429 Too Many Requests).",
      );
    }

    if (!response.ok) {
      const providerBody = await readSafeProviderBody(response);
      throw new DiagnosticQueryError(
        `Cloudflare Observability query was rejected (HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""}).${providerBody ? ` Provider response: ${providerBody}` : ""}`,
      );
    }

    let data: Record<string, unknown> | null = null;
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch (err) {
      throw new DiagnosticQueryError(
        `Failed to parse Cloudflare Observability API response JSON: ${(err as Error).message}`,
        err,
      );
    }

    if (data && typeof data === "object" && data.success === false) {
      const errors = data.errors as { message?: string }[] | undefined;
      const msg =
        Array.isArray(errors) && errors[0]?.message
          ? errors[0].message
          : "Cloudflare API reported an unsuccessful query";
      throw new DiagnosticQueryError(
        `Cloudflare API error: ${redactDiagnosticString(msg)}`,
      );
    }

    const result = data?.result as
      | { events?: { events?: unknown[] } | unknown[] }
      | unknown[]
      | undefined;
    const events = Array.isArray(result)
      ? result
      : result && typeof result === "object" && "events" in result
        ? Array.isArray(result.events)
          ? result.events
          : result.events &&
              typeof result.events === "object" &&
              "events" in result.events &&
              Array.isArray(result.events.events)
            ? result.events.events
            : []
        : [];

    return events.map(unwrapTelemetryEvent);
  }

  async query(
    lookup: DiagnosticLookup,
    options?: DiagnosticQueryOptions,
  ): Promise<DiagnosticQueryResult> {
    const limit = options?.limit ?? 100;
    const sinceMs = options?.sinceMs ?? DEFAULT_SINCE_MS;
    const to = Date.now();
    const from = to - sinceMs;

    const retrievedEvents: unknown[] = [];

    if (lookup.kind === "error_id") {
      // 1. Query for the error record
      const errorEvents = await this.executeQuery(
        "error_id",
        lookup.value,
        from,
        to,
        limit,
      );
      retrievedEvents.push(...errorEvents);

      // Check if any retrieved event contains an operation_id
      let operationId: string | undefined;
      for (const ev of errorEvents) {
        if (typeof ev === "object" && ev !== null) {
          const r = ev as Record<string, unknown>;
          const op = r.operation_id ?? r.operationId;
          if (typeof op === "string" && op) {
            operationId = op;
            break;
          }
        }
      }

      // 2. If operation_id was found, query for the correlated operation timeline
      if (operationId) {
        const opEvents = await this.executeQuery(
          "operation_id",
          operationId,
          from,
          to,
          limit,
        );
        retrievedEvents.push(...opEvents);
      }
    } else {
      // Query by operation_id directly
      const opEvents = await this.executeQuery(
        "operation_id",
        lookup.value,
        from,
        to,
        limit,
      );
      retrievedEvents.push(...opEvents);
    }

    return buildDiagnosticReport(lookup, retrievedEvents, { limit });
  }
}
