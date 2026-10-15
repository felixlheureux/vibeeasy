export type DispatchPhase =
  | "hostname"
  | "route.read"
  | "route.validate"
  | "candidate.lookup"
  | "candidate.fetch";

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
    /* Provider/customer accessors are not diagnostic authority. */
  }
  return undefined;
}
const nativeStackGetter = Object.getOwnPropertyDescriptor(
  new Error(),
  "stack",
)?.get;
function sourceStack(
  value: unknown,
  name: unknown,
  message: unknown,
): string | undefined {
  if (
    typeof name !== "string" ||
    typeof message !== "string" ||
    name.length > 128 ||
    message.length > 4096
  )
    return undefined;
  let selected = data(value, "stack");
  try {
    if (
      selected === undefined &&
      value instanceof Error &&
      nativeStackGetter &&
      Object.getOwnPropertyDescriptor(value, "stack")?.get === nativeStackGetter
    )
      selected = nativeStackGetter.call(value);
  } catch {
    return undefined;
  }
  if (typeof selected !== "string") return undefined;
  const prefix = `${name}: ${message}`;
  if (!selected.startsWith(prefix)) return undefined;
  return selected
    .slice(prefix.length, prefix.length + 8192)
    .split("\n")
    .filter((line) => /^\s+at .+:\d+:\d+\)?$/.test(line))
    .slice(0, 6)
    .join("\n");
}

function text(raw: string, limit = 512) {
  const input =
    raw.length > 8192 ? raw.slice(0, 8192).replace(/\S+$/, "") : raw;
  const safe = input
    .replace(
      /-----BEGIN (?:[A-Z ]* )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z ]* )?PRIVATE KEY-----|$)/g,
      "[PRIVATE_KEY]",
    )
    .replace(/\b(?:https?|postgres(?:ql)?):\/\/[^\s<>"']+/gi, "[URL]")
    .replace(/(?:authorization|cookie|set-cookie)\s*:\s*[^\r\n]+/gi, "[HEADER]")
    .replace(/\b(?:Bearer|Basic)\s+[a-zA-Z0-9_./+=-]+/gi, "[AUTH]")
    .replace(
      /\beyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g,
      "[JWT]",
    )
    .replace(
      /\b(?:gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9]{20,})\b/g,
      "[TOKEN]",
    )
    .replace(
      /\b([a-zA-Z0-9_-]*(?:password|secret|token|api_?key|credential|session|cookie)[a-zA-Z0-9_-]*)\s*[:=]\s*(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s,;]+)/gi,
      "$1=[REDACTED]",
    );
  let end = Math.min(safe.length, limit);
  while (
    end > 0 &&
    new TextEncoder().encode(JSON.stringify(safe.slice(0, end))).length > limit
  )
    end--;
  if (end && /[\uD800-\uDBFF]/.test(safe[end - 1] ?? "")) end--;
  return safe.slice(0, end);
}

/** Only pre-execution provider errors have selected message provenance. */
export function dispatchFailure(error: unknown, phase: DispatchPhase) {
  if (phase === "candidate.fetch")
    return {
      category: "dispatch_or_customer_execution",
      reason: "Exact candidate invocation rejected; origin requires inspection",
      detail_omitted: "untrusted_customer_exception",
    };
  if (phase === "route.validate")
    return {
      category: "owned_route_validation",
      reason:
        data(error, "name") === "SyntaxError"
          ? "Stored route JSON is invalid"
          : "Stored route failed the canonical Project/candidate contract",
      detail_omitted: "untrusted_route_value_and_decoder_excerpt",
    };
  const nodes: Record<string, unknown>[] = [];
  const seen = new Set<object>();
  let incomplete = false;
  const visit = (value: unknown, parent?: number, relation?: string) => {
    if (
      nodes.length >= 4 ||
      (typeof value === "object" && value !== null && seen.has(value))
    ) {
      incomplete = true;
      return;
    }
    if (typeof value === "object" && value !== null) seen.add(value);
    const name = data(value, "name"),
      message = data(value, "message");
    const node: Record<string, unknown> = {
      id: nodes.length,
      ...(parent === undefined ? {} : { parent, relation }),
      type: [
        "Error",
        "TypeError",
        "RangeError",
        "SyntaxError",
        "ReferenceError",
        "AbortError",
        "AggregateError",
      ].includes(typeof name === "string" ? name : "")
        ? name
        : "ProviderFailure",
    };
    nodes.push(node);
    if (typeof message === "string") {
      const bounded =
        message.length > 8192
          ? message.slice(0, 8192).replace(/\S+$/, "")
          : message;
      const firstLine = bounded.split(/[\r\n]/, 1)[0] ?? "";
      node.message = text(firstLine);
      if (node.message !== firstLine || message !== firstLine)
        incomplete = true;
    } else incomplete = true;
    const stack = sourceStack(value, name, message);
    if (stack) {
      node.stack = text(stack, 1024);
      if (node.stack !== stack) incomplete = true;
    } else incomplete = true;
    const requestId = data(value, "requestId");
    if (
      typeof requestId === "string" &&
      (/^[0-9a-f]{16,32}(?:-[A-Z]{3})?$/.test(requestId) ||
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(requestId))
    )
      node.provider_request_id = requestId;
    for (const key of ["code", "status", "statusCode"]) {
      const field = data(value, key);
      if (typeof field === "number" && Number.isFinite(field))
        node[key] = field;
      else if (typeof field === "string") {
        node[key] = text(field, 64);
        if (node[key] !== field) incomplete = true;
      }
    }
    const cause = data(value, "cause");
    if (cause !== undefined) visit(cause, Number(node.id), "cause");
    const errors = data(value, "errors"),
      length = data(errors, "length");
    if (Array.isArray(errors) && typeof length === "number") {
      for (let index = 0; index < Math.min(length, 2); index++)
        visit(data(errors, String(index)), Number(node.id), "aggregate");
      if (length > 2) incomplete = true;
    }
  };
  visit(error);
  return {
    category: "routing_provider_or_configuration",
    nodes,
    incomplete,
    omitted: "unselected_provider_payload",
  };
}
