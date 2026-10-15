import { DrizzleQueryError } from "drizzle-orm";

/** Auth-local output boundary. Keep credentials out without losing failure reasons. */
export function redactDiagnosticString(raw: string): string {
  if (typeof raw !== "string") return "";
  let redacted = raw;

  redacted = redacted.replace(
    /-----BEGIN (?:[A-Z ]* )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z ]* )?PRIVATE KEY-----|$)/g,
    "[REDACTED_PRIVATE_KEY]",
  );
  redacted = redacted.replace(
    /([?&](?:x-amz-[a-z-]+|x-goog-[a-z-]+|signature|sig|key|token|access_token)=)[^\s&#"']*/gi,
    "$1[REDACTED]",
  );
  // Bearer / Basic auth tokens
  redacted = redacted.replace(
    /bearer\s+[a-zA-Z0-9_.-]+/gi,
    "Bearer [REDACTED]",
  );
  redacted = redacted.replace(/basic\s+[a-zA-Z0-9+/=]+/gi, "Basic [REDACTED]");

  // JWTs
  redacted = redacted.replace(
    /\beyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g,
    "[REDACTED_JWT]",
  );

  // GitHub tokens
  redacted = redacted.replace(
    /\b(?:gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9]{20,})\b/g,
    "[REDACTED_TOKEN]",
  );

  // URL credentials: http://user:password@host
  redacted = redacted.replace(
    /([a-zA-Z]+:\/\/[^/:]+:)[^@/]+(@)/g,
    "$1[REDACTED]$2",
  );

  // Password / token / secret / credential assignments
  redacted = redacted.replace(
    /(?:password|secret|token|api_key|apikey|private_key|client_secret|access_token|refresh_token|auth_token)\s*[:=]\s*['"]?[^\s,'"]+['"]?/gi,
    (match) => {
      const parts = match.split(/[:=]/);
      return `${parts[0]}=[REDACTED]`;
    },
  );

  // Cookie headers / sessions
  redacted = redacted.replace(
    /(?:cookie|session)\s*[:=]\s*['"]?[^\s,;'"]+['"]?/gi,
    (match) => {
      const parts = match.split(/[:=]/);
      return `${parts[0]}=[REDACTED]`;
    },
  );

  // Authorization headers
  redacted = redacted.replace(
    /authorization\s*:\s*[^\r\n,;]+/gi,
    "Authorization: [REDACTED]",
  );

  // Private key blocks and database URI passwords are credentials, even when
  // they appear inside an otherwise useful provider exception.
  redacted = redacted.replace(
    /-----BEGIN (?:[A-Z ]* )?PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z ]* )?PRIVATE KEY-----/g,
    "[REDACTED_PRIVATE_KEY]",
  );
  redacted = redacted.replace(
    /((?:postgres(?:ql)?|https?):\/\/[^\s/:@]+:)[^\s@/]+(@)/gi,
    "$1[REDACTED]$2",
  );

  return redacted;
}

// Private serializer safeguards, aligned with Platform's private evidence boundary.
const LIMITS = {
  depth: 8,
  nodes: 32,
  aggregate: 8,
  textBytes: 16_384,
  totalBytes: 65_536,
};
export function authDiagnosticText(
  raw: string,
  remaining: number,
): {
  text: string;
  bytes: number;
  truncation?: string;
} {
  const encoder = new TextEncoder();
  let truncation: string | undefined;
  const inputLimit = LIMITS.textBytes;
  let input = raw;
  if (input.length > inputLimit) {
    // Never emit a partially retained credential token at the input cutoff.
    input = input.slice(0, inputLimit).replace(/\S+$/, "");
    truncation = "text_truncated";
  }
  const safe = redactDiagnosticString(input);
  const budget = Math.min(LIMITS.textBytes, remaining);
  let low = 0,
    high = safe.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (encoder.encode(JSON.stringify(safe.slice(0, mid))).byteLength <= budget)
      low = mid;
    else high = mid - 1;
  }
  // Avoid splitting a Unicode surrogate pair.
  if (low > 0 && /[\uD800-\uDBFF]/.test(safe[low - 1] ?? "")) low--;
  const result = safe.slice(0, low);

  if (low < safe.length) {
    truncation = "byte_limit";
  }
  return {
    text: result,
    bytes: encoder.encode(JSON.stringify(result)).byteLength,
    ...(truncation ? { truncation } : {}),
  };
}

function diagnosticData(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  try {
    return Object.getOwnPropertyDescriptor(value, key)?.value;
  } catch {
    return undefined;
  }
}

const NATIVE_STACK_GETTER = Object.getOwnPropertyDescriptor(
  new Error(),
  "stack",
)?.get;
function diagnosticStack(error: unknown): unknown {
  const data = diagnosticData(error, "stack");
  if (data !== undefined) return data;
  if (!(error instanceof Error) || !NATIVE_STACK_GETTER) return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(error, "stack");
    // Default native formatting reads name/message: reject user accessors there too.
    for (const key of ["name", "message"]) {
      let owner: object | null = error;
      for (let depth = 0; owner && depth < 8; depth++) {
        const field = Object.getOwnPropertyDescriptor(owner, key);
        if (field) {
          if (
            !Object.hasOwn(field, "value") ||
            (field.value !== undefined && typeof field.value !== "string")
          )
            return undefined;
          break;
        }
        owner = Object.getPrototypeOf(owner);
      }
    }
    return descriptor?.get === NATIVE_STACK_GETTER
      ? NATIVE_STACK_GETTER.call(error)
      : undefined;
  } catch {
    return undefined;
  }
}

function diagnosticName(error: unknown): string {
  const own = diagnosticData(error, "name");
  if (typeof own === "string") return own;
  // Only native Error instances have a permitted prototype name fallback.
  try {
    if (error instanceof Error) {
      let owner: object | null = error;
      for (let depth = 0; owner && depth < 8; depth++) {
        const descriptor = Object.getOwnPropertyDescriptor(owner, "name");
        if (descriptor)
          return typeof descriptor.value === "string"
            ? descriptor.value
            : "Error";
        owner = Object.getPrototypeOf(owner);
      }
      return "Error";
    }
  } catch {
    /* Unknown records never grant prototype traversal. */
  }
  return "ThrownValue";
}

/** Copy selected exception evidence only; never enumerate provider/request objects. */
export function authDiagnosticException(
  value: unknown,
  secrets: readonly string[] = [],
): Error {
  const seen = new Set<object>();
  let nodes = 0;
  let remaining = LIMITS.totalBytes - LIMITS.nodes * 768;
  const text = (raw: unknown, fallback: string): string => {
    if (typeof raw !== "string") return fallback;
    let selected = raw;
    for (const secret of secrets)
      if (secret) selected = selected.split(secret).join("[REDACTED]");
    const safe = authDiagnosticText(selected, remaining);
    remaining = Math.max(0, remaining - safe.bytes);
    return safe.text + (safe.truncation ? ` [${safe.truncation}]` : "");
  };
  const visit = (error: unknown, depth: number): Error => {
    nodes++;
    if (
      depth >= LIMITS.depth ||
      nodes >= LIMITS.nodes ||
      (typeof error === "object" && error !== null && seen.has(error))
    ) {
      const marker = new Error("[depth_node_or_cycle_limit]");
      delete marker.stack;
      return marker;
    }
    if (typeof error === "object" && error !== null) seen.add(error);
    // Drizzle's wrapper message contains SQL and bind parameters. Its native
    // cause retains the actual PostgreSQL reason without copying query/data.
    if (error instanceof DrizzleQueryError) {
      const copy = new Error("PostgreSQL query failed");
      const stack = diagnosticStack(error);
      if (typeof stack === "string")
        copy.stack =
          "Error: PostgreSQL query failed\n" +
          stack
            .split("\n")
            .filter((line) => /^\s+at /.test(line))
            .join("\n");
      copy.cause = visit(diagnosticData(error, "cause"), depth + 1);
      return copy;
    }
    const name = diagnosticName(error);
    const children = diagnosticData(error, "errors");
    const copy = Array.isArray(children)
      ? new AggregateError(
          [],
          text(diagnosticData(error, "message"), "[unsupported_message]"),
        )
      : new Error(
          text(
            typeof error === "string"
              ? error
              : diagnosticData(error, "message"),
            "[unsupported_message]",
          ),
        );
    copy.name = text(name, "Error").slice(0, 128);
    for (const key of [
      "code",
      "status",
      "statusCode",
      "phase",
      "operation",
    ] as const) {
      const field = diagnosticData(error, key);
      if (typeof field === "string")
        Object.assign(copy, { [key]: text(field, "").slice(0, 128) });
      else if (typeof field === "number" && Number.isFinite(field))
        Object.assign(copy, { [key]: field });
    }
    // Native lazy Error.stack is safe to materialize here; plain records use data only.
    const stack = diagnosticStack(error);
    if (typeof stack === "string") copy.stack = text(stack, "");
    else delete copy.stack;
    const cause = diagnosticData(error, "cause");
    if (cause != null && nodes < LIMITS.nodes)
      copy.cause = visit(cause, depth + 1);
    if (copy instanceof AggregateError && Array.isArray(children)) {
      for (
        let index = 0;
        index < Math.min(children.length, LIMITS.aggregate) &&
        nodes < LIMITS.nodes;
        index++
      )
        copy.errors.push(
          visit(diagnosticData(children, String(index)), depth + 1),
        );
      if (children.length > copy.errors.length)
        copy.message += " [aggregate_limit]";
    }
    return copy;
  };
  return visit(value, 0);
}
