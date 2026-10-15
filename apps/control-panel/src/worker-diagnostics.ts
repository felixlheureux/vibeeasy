import { type ErrorCode, newId } from "@vibeeasy/contracts";

function data(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  try {
    for (
      let owner: object | null = value, depth = 0;
      owner && depth < 4;
      depth++
    ) {
      const field = Object.getOwnPropertyDescriptor(owner, key);
      if (field) return field.value;
      owner = Object.getPrototypeOf(owner);
    }
  } catch {
    /* Provider accessors/proxies are not diagnostic authority. */
  }
  return undefined;
}
const nativeStackGetter = Object.getOwnPropertyDescriptor(
  new Error(),
  "stack",
)?.get;
function stack(value: unknown): unknown {
  const selected = data(value, "stack");
  if (selected !== undefined) return selected;
  try {
    if (
      value instanceof Error &&
      nativeStackGetter &&
      Object.getOwnPropertyDescriptor(value, "stack")?.get ===
        nativeStackGetter &&
      typeof data(value, "name") === "string" &&
      typeof data(value, "message") === "string"
    )
      return nativeStackGetter.call(value);
  } catch {
    /* Do not invoke user-defined stack/name/message accessors. */
  }
  return undefined;
}

/** Worker-only selected evidence. No browser reporter/SDK, request or provider object dump. */
function evidence(error: unknown, secrets: readonly string[]) {
  let remaining = 10_240,
    incomplete = false;
  const text = (raw: string, limit = 1024) => {
    let selected = raw;
    for (const secret of secrets)
      if (secret) selected = selected.split(secret).join("[REDACTED]");
    if (selected.length > 16_384) {
      selected = selected.slice(0, 16_384).replace(/\S+$/, "");
      incomplete = true;
    }
    selected = selected
      .replace(
        /-----BEGIN (?:[A-Z ]* )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z ]* )?PRIVATE KEY-----|$)/g,
        "[REDACTED_PRIVATE_KEY]",
      )
      .replace(/\b(?:https?|postgres(?:ql)?):\/\/[^\s<>"']+/gi, "[URL]")
      .replace(
        /(?:authorization|cookie|set-cookie)\s*:\s*[^\r\n]+/gi,
        "[REDACTED_HEADER]",
      )
      .replace(
        /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
        "[REDACTED_EMAIL]",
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
    const budget = Math.max(0, Math.min(limit, remaining));
    let low = 0,
      high = selected.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (
        new TextEncoder().encode(JSON.stringify(selected.slice(0, mid)))
          .byteLength <= budget
      )
        low = mid;
      else high = mid - 1;
    }
    if (low > 0 && /[\uD800-\uDBFF]/.test(selected[low - 1] ?? "")) low--;
    if (low < selected.length) incomplete = true;
    const result = selected.slice(0, low);
    remaining -= new TextEncoder().encode(JSON.stringify(result)).byteLength;
    return result;
  };
  const nodes: Record<string, unknown>[] = [],
    seen = new Set<object>();
  const visit = (
    value: unknown,
    depth: number,
    edge: Record<string, unknown> = {},
  ) => {
    if (nodes.length >= 32 || depth >= 8) {
      incomplete = true;
      return;
    }
    const node: Record<string, unknown> = { id: nodes.length, ...edge };
    nodes.push(node);
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) {
        node.marker = "shared_or_cycle";
        incomplete = true;
        return;
      }
      seen.add(value);
    }
    const message = typeof value === "string" ? value : data(value, "message"),
      name = data(value, "name");
    node.name = text(typeof name === "string" ? name : "ThrownValue", 128);
    if (typeof message === "string") {
      const firstLine = message.split(/[\r\n]/, 1)[0] ?? "";
      if (firstLine !== message) incomplete = true;
      node.message = text(
        firstLine.replace(
          /(?:^|(?<=[\s'"(]))\/(?:[^\s'"),]+\/)*[^\s'"),]+/g,
          "[internal path]",
        ),
      );
    } else {
      node.marker = "unsupported_message";
      incomplete = true;
    }
    const sourceStack = stack(value);
    if (typeof sourceStack === "string")
      node.stack = text(
        sourceStack
          .split("\n")
          .filter((line) => /^\s+at .+:\d+:\d+\)?$/.test(line))
          .join("\n"),
        2048,
      );
    for (const key of ["code", "status", "statusCode", "syscall"]) {
      const field = data(value, key);
      if (typeof field === "string") node[key] = text(field, 128);
      else if (typeof field === "number" && Number.isFinite(field))
        node[key] = field;
    }
    const cause = data(value, "cause");
    if (cause !== undefined)
      visit(cause, depth + 1, { parent: node.id, relation: "cause" });
    const children = data(value, "errors");
    if (Array.isArray(children)) {
      const length = data(children, "length");
      if (typeof length === "number") {
        for (let index = 0; index < Math.min(length, 8); index++)
          visit(data(children, String(index)), depth + 1, {
            parent: node.id,
            relation: "aggregate",
            index,
          });
        if (length > 8) incomplete = true;
      }
    }
  };
  visit(error, 0);
  return {
    version: 1,
    nodes,
    incomplete,
    omitted: "unselected_payload_fields",
  };
}

const OPERATION_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export function responseCorrelation(response: Response) {
  const result: Record<string, string> = {};
  for (const [header, field] of [
    ["Request-Id", "request_id"],
    ["Operation-Id", "operation_id"],
  ] as const) {
    const value = response.headers.get(header);
    if (
      value &&
      (field === "operation_id"
        ? OPERATION_ID.test(value)
        : /^req_[a-zA-Z0-9_.:-]{1,124}$/.test(value))
    )
      result[field] = value;
  }
  return result;
}

export function createBffDiagnostics(request: Request) {
  const suppliedOperation = request.headers.get("Operation-Id");
  const references = {
    request_id: newId("request"),
    operation_id:
      suppliedOperation && OPERATION_ID.test(suppliedOperation)
        ? suppliedOperation
        : crypto.randomUUID(),
  };
  const secrets = [
    request.headers.get("Cookie"),
    request.headers.get("Authorization"),
  ].filter((value): value is string => !!value);
  for (const cookie of (request.headers.get("Cookie") ?? "").split(";"))
    if (cookie.includes("="))
      secrets.push(cookie.slice(cookie.indexOf("=") + 1).trim());
  return {
    references,
    protect: (values: unknown[]) => {
      for (const value of values)
        if (typeof value === "string") secrets.push(value);
    },
    capture(
      error: unknown,
      phase: string,
      code: ErrorCode,
      response?: Response,
    ) {
      const errorId = crypto.randomUUID();
      try {
        console.error({
          event: "dashboard.bff_failure",
          service: "control-panel",
          ...references,
          error_id: errorId,
          error_code: code,
          phase,
          ...(response
            ? {
                upstream_status: response.status,
                upstream: responseCorrelation(response),
              }
            : {}),
          exception: evidence(error, secrets),
        });
        return { ...references, error_id: errorId };
      } catch {
        return references; /* A failed log sink cannot change the response. */
      }
    },
  };
}

export type BffDiagnostics = ReturnType<typeof createBffDiagnostics>;
