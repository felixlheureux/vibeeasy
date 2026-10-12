import {
  BrowserClient,
  type BrowserOptions,
  defaultStackParser,
  type ErrorEvent,
  makeFetchTransport,
  Scope,
} from "@sentry/react";
import type { UnexpectedErrorContext } from "./report";

const TYPES = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "SyntaxError",
  "ReferenceError",
]);

/** Keep only compiled first-party asset coordinates, never arbitrary stack URLs/functions. */
function assetUrl(
  value: string | undefined,
  origin: string,
): string | undefined {
  try {
    const url = new URL(value ?? "");
    if (
      url.origin === origin &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      /^\/assets\/[a-zA-Z0-9_.-]+\.js$/.test(url.pathname)
    )
      return url.href;
  } catch {
    /* Untrusted stack coordinate. */
  }
  return undefined;
}

function privateEvent(
  event: ErrorEvent,
  origin: string,
  config: { release: string; environment: string },
): ErrorEvent {
  return {
    type: undefined,
    ...(event.event_id === undefined ? {} : { event_id: event.event_id }),
    ...(event.timestamp === undefined ? {} : { timestamp: event.timestamp }),
    // Relay otherwise derives geo from the connection even with infer_ip=never.
    // An explicitly empty geo prevents that enrichment; it carries no identity.
    user: { geo: {} },
    platform: "javascript",
    level: "error",
    release: config.release,
    environment: config.environment,
    tags: {
      service: "control-panel",
      boundary: event.tags?.boundary === "app" ? "app" : "route",
    },
    exception: {
      values: (event.exception?.values ?? []).slice(0, 1).map((exception) => ({
        type: TYPES.has(exception.type ?? "")
          ? (exception.type ?? "Error")
          : "Error",
        value: "Unexpected control-panel defect",
        mechanism: { type: "generic", handled: true },
        stacktrace: {
          frames: (exception.stacktrace?.frames ?? [])
            .filter((frame) => assetUrl(frame.filename, origin))
            .slice(-60)
            .map((frame) => ({
              filename: assetUrl(frame.filename, origin) ?? "",
              ...(frame.lineno === undefined ? {} : { lineno: frame.lineno }),
              ...(frame.colno === undefined ? {} : { colno: frame.colno }),
              in_app: true,
            })),
        },
      })),
    },
    debug_meta: {
      images: (event.debug_meta?.images ?? [])
        .filter(
          (image) =>
            image.type === "sourcemap" &&
            assetUrl(image.code_file, origin) &&
            /^[0-9a-f-]{36}$/.test(image.debug_id ?? ""),
        )
        .slice(0, 60)
        .map((image) => ({
          type: "sourcemap",
          code_file: assetUrl(image.code_file, origin) ?? "",
          debug_id: image.debug_id,
        })),
    },
  };
}

/** An isolated manual client installs no global handlers, DOM/console/network breadcrumbs or sessions. */
export function createBrowserDefectReporter(
  config: { dsn: string; release: string; environment: string },
  origin: string,
  transport: BrowserOptions["transport"] = makeFetchTransport,
) {
  const client = new BrowserClient({
    ...config,
    stackParser: defaultStackParser,
    transport,
    transportOptions: {
      fetchOptions: { credentials: "omit", referrerPolicy: "no-referrer" },
    },
    integrations: [],
    tracePropagationTargets: [],
    sendClientReports: false,
    maxBreadcrumbs: 0,
    beforeSendLog: () => null,
    beforeSendMetric: () => null,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      frameContextLines: 0,
      databaseQueryData: false,
      queues: false,
      genAI: { inputs: false, outputs: false },
      graphQL: { document: false, variables: false },
    },
    beforeSend: (event) => privateEvent(event, origin, config),
  });
  client.init();
  return {
    report(error: unknown, context: UnexpectedErrorContext) {
      const safe = new Error("Unexpected control-panel defect");
      if (error instanceof Error) {
        safe.name = TYPES.has(error.name) ? error.name : "Error";
        if (error.stack)
          safe.stack = `${safe.name}: ${safe.message}\n${error.stack.slice(0, 16_384).split("\n").slice(1, 61).join("\n")}`;
      }
      const scope = new Scope();
      scope.setClient(client);
      scope.setTag("boundary", context.boundary);
      scope.captureException(safe);
    },
    flush: (timeout: number) => client.flush(timeout),
  };
}
