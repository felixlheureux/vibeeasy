import {
  type CloudflareOptions,
  captureException,
  type ErrorEvent,
  linkedErrorsIntegration,
  setAsyncLocalStorageAsyncContextStrategy,
} from "@sentry/cloudflare";
import { wrapRequestHandler } from "@sentry/cloudflare/request";

import { authDiagnosticException, authDiagnosticText } from "./diagnostics.js";

// AsyncLocalStorage isolates concurrent captures; no global request data/client cache.
setAsyncLocalStorageAsyncContextStrategy();

type DefectEnvironment = {
  SENTRY_AUTH_DSN?: string;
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
  "reason",
  "oauth_category",
  "provider_status",
  "provider_code",
]);
// Local outbound serializer bounds, not product/runtime tuning.
const MAX_EXCEPTIONS = 32;
/** Reconstruct the outbound event, rather than trying to enumerate every SDK/request field to remove. */
export function authDefectEvent(event: ErrorEvent): ErrorEvent {
  let remaining = 40_960;
  const text = (value: string | undefined, limit = 512) => {
    if (value === undefined) return undefined;
    const safe = authDiagnosticText(value, Math.min(limit, remaining));
    remaining = Math.max(0, remaining - safe.bytes);
    return safe.text;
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
  return {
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
                (frame) =>
                  frame.filename?.split("/").at(-1) === "entrypoint.js",
              )
              .slice(-frameLimit)
              .map((frame) => ({
                filename: "entrypoint.js",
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
            image.code_file?.split("/").at(-1) === "entrypoint.js" &&
            /^[0-9a-f-]{36}$/.test(image.debug_id ?? ""),
        )
        .slice(0, 1)
        .map((image) => ({
          type: "sourcemap",
          code_file: "entrypoint.js",
          debug_id: image.debug_id,
        })),
    },
  };
}

/** One private, credential-free SDK invocation per captured defect. No automatic product handler capture or instrumentation. */
export function authDefectCapture(
  env: DefectEnvironment | undefined,
  lifetime?: Lifetime,
  transport?: CloudflareOptions["transport"],
  deliveryFailure: (fields: Record<string, unknown>) => void = (fields) =>
    console.warn(fields),
) {
  return (exception: unknown, fields: Record<string, unknown>) => {
    if (!env?.SENTRY_AUTH_DSN || !lifetime) return false;
    const errorId =
      typeof fields.error_id === "string" &&
      /^[a-zA-Z0-9_.:-]{1,128}$/.test(fields.error_id)
        ? fields.error_id
        : crypto.randomUUID();
    let reported = false;
    const failed = () => {
      if (reported) return;
      reported = true;
      try {
        deliveryFailure({
          event: "telemetry.delivery_failed",
          service: "auth",
          sink: "sentry",
          status: "sink_failed",
          error_id: errorId,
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
          dsn: env.SENTRY_AUTH_DSN,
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
          beforeSend: authDefectEvent,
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
        const tags: Record<string, string> = {
          service: "auth",
          error_id: errorId,
        };
        for (const [key, value] of Object.entries(fields))
          if (TAGS.has(key) && typeof value === "string") tags[key] = value;
        captureException(authDiagnosticException(exception), {
          tags,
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
      return true;
    } catch {
      failed();
      return false;
    }
  };
}
