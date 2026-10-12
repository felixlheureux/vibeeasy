import {
  type CloudflareOptions,
  captureException,
  type ErrorEvent,
  linkedErrorsIntegration,
  setAsyncLocalStorageAsyncContextStrategy,
} from "@sentry/cloudflare";
import { wrapRequestHandler } from "@sentry/cloudflare/request";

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
]);
const TYPES = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "SyntaxError",
  "ReferenceError",
  "VibeEasyError",
]);

/** Messages can contain customer data without recognizable secret syntax. Keep them in native private diagnostics. */
function defectException(error: Error, depth = 0): Error {
  const cause =
    depth < 7 && error.cause instanceof Error
      ? defectException(error.cause, depth + 1)
      : undefined;
  const safe = new Error(
    "Unexpected platform defect",
    cause ? { cause } : undefined,
  );
  safe.name = TYPES.has(error.name) ? error.name : "Error";
  if (error.stack)
    safe.stack = `${safe.name}: ${safe.message}\n${error.stack.slice(0, 16_384).split("\n").slice(1, 61).join("\n")}`;
  return safe;
}

/** Reconstruct the outbound event, rather than trying to enumerate every SDK/request field to remove. */
export function platformDefectEvent(event: ErrorEvent): ErrorEvent {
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
    level: "error",
    release: event.release,
    environment: event.environment,
    tags,
    exception: {
      values: event.exception?.values?.slice(0, 8).map((exception) => ({
        type: TYPES.has(exception.type ?? "") ? exception.type : "Error",
        value: "Unexpected platform defect",
        stacktrace: {
          frames: exception.stacktrace?.frames
            ?.filter(
              (frame) => frame.filename?.split("/").at(-1) === "index.js",
            )
            .slice(-60)
            .map((frame) => ({
              filename: "index.js",
              lineno: frame.lineno,
              colno: frame.colno,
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
        .map((image) => ({
          type: "sourcemap",
          code_file: "index.js",
          debug_id: image.debug_id,
        })),
    },
  };
}

/** One private, credential-free SDK invocation per captured defect. No automatic product handler capture or instrumentation. */
export function platformDefectCapture(
  env: DefectEnvironment | undefined,
  lifetime?: Lifetime,
  transport?: CloudflareOptions["transport"],
) {
  return (exception: Error, fields: Record<string, unknown>) => {
    if (!env?.SENTRY_PLATFORM_DSN || !lifetime) return;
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
          integrations: [linkedErrorsIntegration({ limit: 7 })],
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
          ...(transport ? { transport } : {}),
        },
      },
      async () => {
        const tags: Record<string, string> = { service: "platform" };
        for (const [key, value] of Object.entries(fields))
          if (TAGS.has(key) && typeof value === "string") tags[key] = value;
        captureException(defectException(exception), { tags });
        return new Response(null, { status: 204 });
      },
    )
      .then(async () => {
        await Promise.all(pending);
      })
      .catch(() => {});
    lifetime.waitUntil(work);
  };
}
