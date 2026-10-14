import {
  type CloudflareOptions,
  captureException,
  type ErrorEvent,
  linkedErrorsIntegration,
  setAsyncLocalStorageAsyncContextStrategy,
} from "@sentry/cloudflare";
import { wrapRequestHandler } from "@sentry/cloudflare/request";

import {
  diagnosticData,
  OPERATIONAL_ERROR_FIELDS,
  privateDiagnosticText,
  projectPrivateError,
} from "./errors.js";

// AsyncLocalStorage isolates concurrent captures; no global request data/client cache.
setAsyncLocalStorageAsyncContextStrategy();

type DefectEnvironment = {
  SENTRY_PLATFORM_DSN?: string;
  VIBEEASY_ENVIRONMENT?: string;
  VIBEEASY_RELEASE?: string;
};
type Lifetime = Pick<ExecutionContext, "waitUntil">;
const TAGS = new Set([
  "service",
  "error_id",
  "error_code",
  "request_id",
  "operation_id",
  "trace_id",
  "project_id",
  "deployment_id",
  "provider",
  "provider_operation",
  "provider_request_id",
  "origin_error_id",
  "phase",
  "category",
  "diagnostic_incomplete",
]);
// Local outbound serializer bounds, not product/runtime tuning.
const MAX_EXCEPTIONS = 32;
/** Flat selected evidence survives the SDK's existing normalization depth. */
function failureContext(
  nodes: unknown,
): Record<string, string | number | boolean> {
  const fields: Record<string, string | number | boolean> = {};
  if (!Array.isArray(nodes)) return fields;
  for (let index = 0; index < Math.min(nodes.length, MAX_EXCEPTIONS); index++) {
    const node = diagnosticData(nodes, String(index));
    for (const key of OPERATIONAL_ERROR_FIELDS) {
      const value = diagnosticData(diagnosticData(node, "fields"), key);
      if (typeof value === "string")
        fields[`node_${index}_${key}`] = privateDiagnosticText(value, 512).text;
      else if (
        typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value))
      )
        fields[`node_${index}_${key}`] = value;
    }
    for (const key of [
      "id",
      "parent",
      "index",
      "relation",
      "marker",
    ] as const) {
      const value = diagnosticData(node, key);
      if (typeof value === "string")
        fields[`node_${index}_${key}`] = privateDiagnosticText(value, 128).text;
      else if (typeof value === "number" && Number.isFinite(value))
        fields[`node_${index}_${key}`] = value;
    }
  }
  return fields;
}

/** Reconstruct the outbound event, rather than trying to enumerate every SDK/request field to remove. */
export function platformDefectEvent(event: ErrorEvent): ErrorEvent {
  // Reserve structure space; charge escaped UTF-8 text across every node/frame.
  let remaining = 40_960;
  const text = (value: string | undefined, limit = 512) => {
    if (value === undefined) return undefined;
    const result = privateDiagnosticText(value, Math.min(limit, remaining));
    remaining = Math.max(0, remaining - result.bytes);
    return result.text;
  };
  const frameLimit = Math.max(
    1,
    Math.floor(60 / (event.exception?.values?.length || 1)),
  );
  const tags: Record<string, string> = {};
  for (const [key, value] of Object.entries(event.tags ?? {}))
    if (
      TAGS.has(key) &&
      typeof value === "string" &&
      value.length <= 128 &&
      /^[a-zA-Z0-9_.:-]+$/.test(value)
    )
      tags[key] = value;
  const safe: ErrorEvent = {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: "javascript",
    level: event.level === "warning" ? "warning" : "error",
    release: event.release,
    environment: event.environment,
    // Relay's connection IP identifies SDK delivery, not the original client.
    sdk: { settings: { infer_ip: "never" } },
    user: { geo: {} },
    tags,
    exception: {
      // The bounded input copy caps SDK traversal; retain the entire linked graph.
      values: event.exception?.values
        ?.slice(-MAX_EXCEPTIONS)
        .map((exception) => ({
          type: text(exception.type, 128),
          value: text(exception.value),
          mechanism: exception.mechanism
            ? {
                type: text(exception.mechanism.type, 128) ?? "generic",
                handled: exception.mechanism.handled,
                exception_id: exception.mechanism.exception_id,
                parent_id: exception.mechanism.parent_id,
                source: text(exception.mechanism.source, 128),
                is_exception_group: exception.mechanism.is_exception_group,
              }
            : undefined,
          stacktrace: {
            frames: exception.stacktrace?.frames
              ?.filter(
                (frame) => frame.filename?.split("/").at(-1) === "index.js",
              )
              .slice(-frameLimit)
              .map((frame) => ({
                filename: "index.js",
                lineno: frame.lineno,
                colno: frame.colno,
                function: text(frame.function, 256),
                module: text(frame.module, 256),
                in_app: true,
              })),
          },
        })),
    },
    debug_meta: {
      images: event.debug_meta?.images
        ?.filter(
          (image) =>
            image.type === "sourcemap" &&
            image.code_file?.split("/").at(-1) === "index.js" &&
            /^[0-9a-f-]{36}$/.test(image.debug_id ?? ""),
        )
        .slice(0, 1)
        .map((image) => ({
          type: "sourcemap",
          code_file: "index.js",
          debug_id: image.debug_id,
        })),
    },
  };
  const failure: Record<string, string | number | boolean> = {};
  for (let index = 0; index < MAX_EXCEPTIONS; index++) {
    for (const key of [
      ...OPERATIONAL_ERROR_FIELDS,
      "id",
      "parent",
      "index",
      "relation",
      "marker",
    ]) {
      const field = `node_${index}_${key}`;
      const value = diagnosticData(event.contexts?.failure, field);
      if (typeof value === "string") failure[field] = text(value) ?? "";
      else if (
        typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value))
      )
        failure[field] = value;
    }
  }
  if (Object.keys(failure).length) safe.contexts = { failure };
  // Selected structures are already bounded; protect the final escaped envelope
  // budget as well, prioritizing the exception over optional provider context.
  if (new TextEncoder().encode(JSON.stringify(safe)).length > 65_536) {
    delete safe.contexts;
    tags.diagnostic_incomplete = "true";
  }
  return safe;
}

/** One private, credential-free SDK invocation per captured defect. No automatic product handler capture or instrumentation. */
export function platformDefectCapture(
  env: DefectEnvironment | undefined,
  lifetime?: Lifetime,
  transport?: CloudflareOptions["transport"],
  deliveryFailure: (fields: Record<string, unknown>) => void = (fields) =>
    console.warn(fields),
) {
  return (exception: Error, fields: Record<string, unknown>) => {
    if (!env?.SENTRY_PLATFORM_DSN || !lifetime) return;
    let reported = false;
    const failed = () => {
      if (reported) return;
      reported = true;
      try {
        deliveryFailure({
          event: "telemetry.delivery_failed",
          service: "platform",
          sink: "sentry",
          status: "sink_failed",
          ...(typeof fields.error_id === "string" &&
          /^[a-zA-Z0-9_.:-]{1,128}$/.test(fields.error_id)
            ? { error_id: fields.error_id }
            : {}),
        });
      } catch {
        /* Independent fallback cannot replace the product failure. */
      }
    };
    const pending: Promise<unknown>[] = [];
    const work = wrapRequestHandler(
      {
        request: new Request("https://vibeeasy.invalid/defect"),
        context: {
          waitUntil: (promise) => {
            pending.push(promise);
          },
          passThroughOnException: () => {},
        },
        captureErrors: false,
        options: {
          dsn: env.SENTRY_PLATFORM_DSN,
          release: env.VIBEEASY_RELEASE ?? "local",
          environment: env.VIBEEASY_ENVIRONMENT ?? "local",
          cacheClient: false,
          defaultIntegrations: false,
          integrations: [
            linkedErrorsIntegration({ limit: MAX_EXCEPTIONS - 1 }),
          ],
          maxValueLength: 512,
          tracesSampleRate: undefined,
          beforeSendLog: () => null,
          beforeSendMetric: () => null,
          sendClientReports: false,
          maxBreadcrumbs: 0,
          dataCollection: {
            userInfo: false,
            httpBodies: [],
            cookies: false,
            httpHeaders: false,
            urlQueryParams: false,
            stackFrameVariables: false,
            frameContextLines: 0,
            databaseQueryData: false,
            queues: false,
            genAI: { inputs: false, outputs: false },
            graphQL: { document: false, variables: false },
          },
          beforeSend: platformDefectEvent,
          // Default Cloudflare transport defers fetch until flush and swallows
          // rejection internally. Observe that seam without replacing its buffer.
          transportOptions: {
            fetch: async (...args) => {
              try {
                const response = await fetch(...args);
                if (!response.ok) failed();
                return response;
              } catch (error) {
                failed();
                throw error;
              }
            },
          },
          ...(transport
            ? {
                transport: (options) => {
                  const actual = transport(options);
                  return {
                    send: async (envelope) => {
                      try {
                        const result = await actual.send(envelope);
                        if (
                          result.statusCode !== undefined &&
                          (result.statusCode < 200 || result.statusCode >= 300)
                        )
                          failed();
                        return result;
                      } catch (error) {
                        failed();
                        throw error;
                      }
                    },
                    flush: async (timeout) => {
                      try {
                        const result = await actual.flush(timeout);
                        if (!result) failed();
                        return result;
                      } catch (error) {
                        failed();
                        throw error;
                      }
                    },
                  };
                },
              }
            : {}),
        },
      },
      async () => {
        const tags: Record<string, string> = { service: "platform" };
        for (const [key, value] of Object.entries(fields))
          if (TAGS.has(key) && typeof value === "string") tags[key] = value;
        const projected = projectPrivateError(exception);
        if (
          projected.evidence.incomplete ||
          fields.diagnostic_incomplete === "true"
        ) {
          tags.diagnostic_incomplete = "true";
          projected.exception.message += " [diagnostic_graph_incomplete]";
        }
        captureException(projected.exception, {
          tags,
          contexts: {
            failure: failureContext(
              diagnosticData(fields["exception.evidence"], "nodes") ??
                projected.evidence.nodes,
            ),
          },
          level: fields.category === "operational" ? "warning" : "error",
        });
        return new Response(null, { status: 204 });
      },
    )
      .then(async () => {
        await Promise.all(pending);
      })
      .catch(failed);
    try {
      lifetime.waitUntil(work);
    } catch {
      failed();
    }
  };
}
