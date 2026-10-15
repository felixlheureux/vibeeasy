import {
  BrowserClient,
  type BrowserOptions,
  defaultStackParser,
  type ErrorEvent,
  linkedErrorsIntegration,
  makeFetchTransport,
  Scope,
} from "@sentry/react";
import { ZodError } from "zod";
import { ContractFailure, clientContractDefect } from "@/lib/api/client";
import type { UnexpectedErrorContext } from "./report";

// Local serializer safeguards, not product quotas or environment configuration.
const LIMITS = { nodes: 32, depth: 8, aggregate: 8, input: 16_384, frames: 60 };

/** Exception text only: never inspect forms, DOM, requests or arbitrary object fields. */
function text(value: string, limit = 512): string {
  const input =
    value.length > LIMITS.input
      ? `${value.slice(0, LIMITS.input).replace(/\S+$/, "")} [text_truncated]`
      : value;
  const redacted = input
    .replace(
      /-----BEGIN (?:[A-Z ]* )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z ]* )?PRIVATE KEY-----|$)/g,
      "[REDACTED_PRIVATE_KEY]",
    )
    .replace(/\b(?:https?|postgres(?:ql)?):\/\/[^\s<>"']+/gi, (raw) => {
      try {
        const url = new URL(raw);
        // Preview capabilities may also live in paths. Retain only the public origin.
        return url.origin === "null" ? "[REDACTED_URL]" : url.origin;
      } catch {
        return "[REDACTED_URL]";
      }
    })
    .replace(
      /(?:authorization|cookie|set-cookie)\s*:\s*[^\r\n]+/gi,
      "[REDACTED_HEADER]",
    )
    .replace(/\b(?:Bearer|Basic)\s+[a-zA-Z0-9_./+=-]+/gi, "[REDACTED_AUTH]")
    .replace(
      /\beyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g,
      "[REDACTED_JWT]",
    )
    .replace(
      /\b(?:gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9]{20,})\b/g,
      "[REDACTED_TOKEN]",
    )
    .replace(
      /\b([a-zA-Z0-9_-]*(?:password|secret|token|api_?key|credential|session|cookie)[a-zA-Z0-9_-]*)\s*[:=]\s*(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s,;]+)/gi,
      "$1=[REDACTED]",
    );
  const encoder = new TextEncoder();
  let low = 0,
    high = redacted.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (encoder.encode(JSON.stringify(redacted.slice(0, mid))).length <= limit)
      low = mid;
    else high = mid - 1;
  }
  if (low > 0 && /[\uD800-\uDBFF]/.test(redacted[low - 1] ?? "")) low--;
  if (low === redacted.length) return redacted;
  low = Math.max(0, low - 20);
  if (low > 0 && /[\uD800-\uDBFF]/.test(redacted[low - 1] ?? "")) low--;
  return `${redacted.slice(0, low)} [text_truncated]`;
}

/** Read data descriptors without executing application-defined getters. */
function data(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  try {
    for (let current = value, depth = 0; current && depth < 4; depth++) {
      const descriptor = Object.getOwnPropertyDescriptor(current, key);
      if (descriptor)
        return "value" in descriptor ? descriptor.value : undefined;
      current = Object.getPrototypeOf(current);
    }
  } catch {
    /* Hostile descriptor/prototype. */
  }
  return undefined;
}

// V8/Node 24 may retain a native lazy accessor even after assigning stack.
const nativeStackGetter = Object.getOwnPropertyDescriptor(
  new Error(),
  "stack",
)?.get;
function stackData(value: unknown): unknown {
  const stack = data(value, "stack");
  if (stack !== undefined) return stack;
  if (!(value instanceof Error) || !nativeStackGetter) return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, "stack");
    if (
      descriptor?.get !== nativeStackGetter ||
      typeof data(value, "name") !== "string" ||
      typeof data(value, "message") !== "string"
    )
      return undefined;
    return nativeStackGetter.call(value);
  } catch {
    return undefined;
  }
}

/** Bound work before SDK LinkedErrors traversal; copy only evidence, never mutate the caught object. */
function exceptionCopy(
  value: unknown,
  origin: string,
): { error: Error; incomplete: boolean } {
  let nodes = 0;
  let incomplete = false;
  const seen = new WeakSet<object>();
  const marker = (reason: string) => {
    incomplete = true;
    const error = new Error(`[diagnostic_graph_incomplete: ${reason}]`);
    error.name = "DiagnosticTruncation";
    error.stack = "";
    nodes++;
    return error;
  };
  const visit = (
    value: unknown,
    depth: number,
    decoderCause = false,
  ): Error => {
    if (nodes >= LIMITS.nodes - 1) return marker("node_limit");
    if (depth >= LIMITS.depth) return marker("depth_limit");
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) return marker("shared_or_cycle");
      seen.add(value);
    }
    nodes++;
    const message = typeof value === "string" ? value : data(value, "message");
    const error = new Error(
      value instanceof ZodError
        ? "Server output failed schema validation"
        : decoderCause && value instanceof SyntaxError
          ? "Response JSON could not be decoded"
          : value instanceof ContractFailure
            ? text(
                `${message}: ${value.context.stage}${value.context.issues?.map((issue) => ` ${issue.code} at ${issue.path || "root"}`).join("") ?? ""}`,
              )
            : typeof message === "string"
              ? text(message)
              : "[unsupported_exception_message]",
    );
    const name = data(value, "name");
    error.name = typeof name === "string" ? text(name, 128) : "Error";
    const stack = stackData(value);
    const frames =
      typeof stack === "string"
        ? defaultStackParser(stack.slice(0, LIMITS.input), 1)
        : [];
    error.stack = `${error.name}: ${error.message}\n${frames
      .filter((frame) => assetUrl(frame.filename, origin))
      .slice(-LIMITS.frames)
      .reverse()
      .map(
        (frame) =>
          `    at ${text(frame.function ?? "?", 256)} (${frame.filename}:${frame.lineno ?? 0}:${frame.colno ?? 0})`,
      )
      .join("\n")}`;
    const cause = data(value, "cause");
    if (cause !== undefined && nodes < LIMITS.nodes)
      error.cause = visit(
        cause,
        depth + 1,
        value instanceof ContractFailure &&
          value.context.stage === "response.decode",
      );
    const children = data(value, "errors");
    if (Array.isArray(children)) {
      const errors: Error[] = [];
      for (
        let index = 0;
        index < Math.min(children.length, LIMITS.aggregate) &&
        nodes < LIMITS.nodes;
        index++
      ) {
        errors.push(visit(data(children, String(index)), depth + 1));
      }
      if (children.length > errors.length) {
        incomplete = true;
        if (nodes < LIMITS.nodes) errors.push(marker("aggregate_limit"));
      }
      Object.defineProperty(error, "errors", { value: errors });
    }
    if (
      nodes >= LIMITS.nodes &&
      (cause !== undefined || Array.isArray(children))
    )
      incomplete = true;
    return error;
  };
  return { error: visit(value, 0), incomplete };
}

/** Keep only compiled first-party asset coordinates, never arbitrary stack URLs/functions. */
function assetUrl(
  value: string | undefined,
  origin: string,
): string | undefined {
  if (!value || value.length > 512) return undefined;
  try {
    const url = new URL(value);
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
  const safe: ErrorEvent = {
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
      boundary: ["app", "route", "query", "mutation"].includes(
        String(event.tags?.boundary),
      )
        ? event.tags?.boundary
        : "route",
      ...Object.fromEntries(
        ["api_stage", "api_status", "request_id", "operation_id"].flatMap(
          (key) => {
            const value = event.tags?.[key];
            if (typeof value !== "string") return [];
            const valid =
              key === "api_stage"
                ? /^response\.(?:content_type|decode|schema|status|identity)$/.test(
                    value,
                  )
                : key === "api_status"
                  ? /^[1-5][0-9]{2}$/.test(value)
                  : key === "request_id"
                    ? /^req_[a-zA-Z0-9_.:-]{1,124}$/.test(value)
                    : /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(
                        value,
                      );
            return valid ? [[key, value]] : [];
          },
        ),
      ),
      ...(event.tags?.diagnostic_incomplete === "true"
        ? { diagnostic_incomplete: "true" }
        : {}),
    },
    exception: {
      values: (event.exception?.values ?? [])
        .slice(-LIMITS.nodes)
        .map((exception) => ({
          type: text(exception.type ?? "Error", 128),
          value: text(exception.value ?? ""),
          mechanism: {
            type: exception.mechanism?.type ?? "generic",
            handled: true,
            ...(exception.mechanism?.exception_id === undefined
              ? {}
              : { exception_id: exception.mechanism.exception_id }),
            ...(exception.mechanism?.parent_id === undefined
              ? {}
              : { parent_id: exception.mechanism.parent_id }),
            ...(exception.mechanism?.source === undefined
              ? {}
              : { source: text(exception.mechanism.source, 128) }),
            ...(exception.mechanism?.is_exception_group === undefined
              ? {}
              : { is_exception_group: exception.mechanism.is_exception_group }),
          },
          stacktrace: {
            frames: (exception.stacktrace?.frames ?? [])
              .filter((frame) => assetUrl(frame.filename, origin))
              .slice(
                -Math.max(
                  1,
                  Math.floor(
                    LIMITS.frames / (event.exception?.values?.length || 1),
                  ),
                ),
              )
              .map((frame) => ({
                filename: assetUrl(frame.filename, origin) ?? "",
                ...(frame.lineno === undefined ? {} : { lineno: frame.lineno }),
                ...(frame.colno === undefined ? {} : { colno: frame.colno }),
                ...(frame.function === undefined
                  ? {}
                  : { function: text(frame.function, 256) }),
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
  // Keep causal text first if exceptionally long asset coordinates exhaust the
  // whole-event budget; retain the originating frame and its matching debug ID.
  // Reserve 1 KiB for the SDK metadata appended after beforeSend.
  if (new TextEncoder().encode(JSON.stringify(safe)).length > 64_512) {
    safe.tags = { ...safe.tags, diagnostic_incomplete: "true" };
    const values = safe.exception?.values ?? [];
    for (const [index, exception] of values.entries()) {
      if (exception.stacktrace)
        exception.stacktrace.frames =
          index === values.length - 1
            ? (exception.stacktrace.frames ?? []).slice(-1)
            : [];
    }
    const filename = values.at(-1)?.stacktrace?.frames?.at(-1)?.filename;
    if (safe.debug_meta)
      safe.debug_meta.images = (safe.debug_meta.images ?? [])
        .filter((image) => image.code_file === filename)
        .slice(0, 1);
  }
  return safe;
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
    integrations: [linkedErrorsIntegration({ limit: LIMITS.nodes })],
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
      const safe = exceptionCopy(error, origin);
      const scope = new Scope();
      scope.setClient(client);
      scope.setTag("boundary", context.boundary);
      const api = clientContractDefect(error)?.context;
      if (api) {
        scope.setTag("api_stage", api.stage);
        if (api.status) scope.setTag("api_status", String(api.status));
        if (api.request_id) scope.setTag("request_id", api.request_id);
        if (api.operation_id) scope.setTag("operation_id", api.operation_id);
      }
      if (safe.incomplete) scope.setTag("diagnostic_incomplete", "true");
      scope.captureException(safe.error);
    },
    flush: (timeout: number) => client.flush(timeout),
  };
}
