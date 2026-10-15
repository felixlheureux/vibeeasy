import {
  type ErrorCode,
  type ErrorDefinition,
  type ErrorSafeDetailsMap,
  ErrorSafeDetailsSchemas,
  errors,
  type ProblemDetails,
  ProblemDetailsSchema,
  PUBLIC_ERROR_EXPLANATION_LIMITS,
  type PublicError,
  type PublicErrorExplanation,
  PublicErrorSchema,
} from "@vibeeasy/contracts";

export interface DiagnosticContext {
  phase?: string;
  origin_error_id?: string;
  startup_diagnostic_id?: string;
  startup_diagnostic_delivery?: string;
  startup_failure_reason?: string;
  project_id?: string;
  workspace_id?: string;
  deployment_id?: string;
  provider?: string;
  provider_operation?: string;
  git_operation?: string;
  configured_timeout_ms?: number;
  git_exit_code?: number;
  git_timed_out?: string;
  git_trace_root_exited?: string;
  git_trace_root_exit_code?: number;
  provider_request_id?: string;
  attempt?: number;
  provider_failure_kind?: string;
  sandbox_reason?: string;
  retry_after_ms?: number;
  reconciliation_status?: string;
  remaining_ms?: number;
  phase_duration_ms?: number;
  process_state?: string;
  startup_status_inspection?: string;
  startup_output_inspection?: string;
  startup_output_truncated?: string;
  startup_cleanup?: string;
  startup_output_category?: string;
  startup_output_bytes?: number;
}

const DIAGNOSTIC_CONTEXT_KEYS = new Set<keyof DiagnosticContext>([
  "phase",
  "origin_error_id",
  "startup_diagnostic_id",
  "startup_diagnostic_delivery",
  "startup_failure_reason",
  "project_id",
  "workspace_id",
  "deployment_id",
  "provider",
  "provider_operation",
  "git_operation",
  "configured_timeout_ms",
  "git_exit_code",
  "git_timed_out",
  "git_trace_root_exited",
  "git_trace_root_exit_code",
  "provider_request_id",
  "attempt",
  "provider_failure_kind",
  "sandbox_reason",
  "retry_after_ms",
  "reconciliation_status",
  "remaining_ms",
  "phase_duration_ms",
  "process_state",
  "startup_status_inspection",
  "startup_output_inspection",
  "startup_output_truncated",
  "startup_cleanup",
  "startup_output_category",
  "startup_output_bytes",
]);
const DIAGNOSTIC_NUMBER_KEYS = new Set<keyof DiagnosticContext>([
  "attempt",
  "configured_timeout_ms",
  "git_exit_code",
  "git_trace_root_exit_code",
  "retry_after_ms",
  "remaining_ms",
  "phase_duration_ms",
  "startup_output_bytes",
]);

const DIAGNOSTIC_MAP = new WeakMap<object, DiagnosticContext>();

// Node 24 uses one intrinsic lazy stack getter; workerd uses a data property.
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

/** Read data only: SDK getters and toJSON are never diagnostic capabilities. */
export function diagnosticData(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  try {
    return Object.getOwnPropertyDescriptor(value, key)?.value;
  } catch {
    return undefined;
  }
}

export function getDiagnosticContext(
  error: unknown,
): DiagnosticContext | undefined {
  const seen = new Set<object>();
  const merged: DiagnosticContext = {};
  let current = error;
  // Nearest semantic context wins collisions; deeper provider-only fields survive.
  while (
    typeof current === "object" &&
    current !== null &&
    !seen.has(current) &&
    seen.size < 32
  ) {
    seen.add(current);
    const direct =
      DIAGNOSTIC_MAP.get(current) ??
      (current instanceof VibeEasyError
        ? diagnosticData(current, "diagnostic")
        : undefined);
    for (const key of DIAGNOSTIC_CONTEXT_KEYS) {
      const value = diagnosticData(direct, key);
      if (merged[key] !== undefined) continue;
      if (DIAGNOSTIC_NUMBER_KEYS.has(key)) {
        if (typeof value === "number" && Number.isFinite(value))
          (merged as Record<string, unknown>)[key] = value;
      } else if (typeof value === "string" && value.length <= 512) {
        (merged as Record<string, unknown>)[key] = value;
      }
    }
    current = diagnosticData(current, "cause");
  }
  return Object.keys(merged).length ? merged : undefined;
}

export function enrichError<T>(error: T, context: DiagnosticContext): T {
  if (typeof error !== "object" || error === null) return error;
  try {
    // Retain each usable operational field independently. A novel provider
    // value cannot erase every other diagnostic attached to the exception.
    const filtered: Record<string, string | number> = {};
    for (const key of Object.keys(context)) {
      if (!DIAGNOSTIC_CONTEXT_KEYS.has(key as keyof DiagnosticContext))
        continue;
      try {
        const value = diagnosticData(context, key);
        if (DIAGNOSTIC_NUMBER_KEYS.has(key as keyof DiagnosticContext)) {
          if (typeof value === "number" && Number.isFinite(value))
            filtered[key] = value;
        } else if (typeof value === "string" && value.length <= 512) {
          filtered[key] = value;
        }
      } catch {
        // Skip only the field with an unsafe getter.
      }
    }
    if (Object.keys(filtered).length) {
      const existing = getDiagnosticContext(error);
      const merged = { ...existing, ...filtered } as DiagnosticContext;
      if (error instanceof VibeEasyError) error.diagnostic = merged;
      DIAGNOSTIC_MAP.set(error, merged);
    }
  } catch {
    // Non-throwing guarantee
  }
  return error;
}

/**
 * Redact sensitive tokens, authorization credentials, and obvious secrets.
 */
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

// Private serializer safeguards, not public result limits or runtime tuning.
export const PRIVATE_ERROR_LIMITS = {
  depth: 8,
  nodes: 32,
  aggregate: 8,
  textBytes: 16_384,
  totalBytes: 65_536,
  // Conservative per-node ceiling for selected keys, numeric values and markers.
  structureBytes: 32 * 768,
} as const;
export const OPERATIONAL_ERROR_FIELDS = [
  "code",
  "status",
  "statusCode",
  "exit_code",
  "origin_error_id",
  "startup_diagnostic_id",
  "startup_diagnostic_delivery",
  "startup_failure_reason",
  "errno",
  "syscall",
  "requestId",
  "request_id",
  "provider_request_id",
  "provider",
  "provider_operation",
  "operation",
  "phase",
] as const;

export interface PrivateErrorNode {
  id: number;
  parent?: number;
  relation?: "cause" | "aggregate";
  index?: number;
  type?: string;
  message?: string;
  stack?: string;
  fields?: Record<string, string | number | boolean>;
  marker?: string;
  ref?: number;
}
export interface PrivateErrorEvidence {
  version: 1;
  nodes: PrivateErrorNode[];
  incomplete: boolean;
  omitted: "unselected_payload_fields";
}

/** Redact once at each output boundary, bounding input work and escaped UTF-8. */
export function privateDiagnosticText(
  raw: string,
  remaining: number,
  secrets: readonly string[] = [],
): {
  text: string;
  bytes: number;
  truncation?: string;
} {
  const encoder = new TextEncoder();
  let truncation: string | undefined;
  const inputLimit = PRIVATE_ERROR_LIMITS.textBytes;
  let input = raw;
  if (input.length > inputLimit) {
    // Never emit a partially retained credential token at the input cutoff.
    input = input.slice(0, inputLimit).replace(/\S+$/, "");
    truncation = "text_truncated";
  }
  for (const secret of secrets)
    if (secret) input = input.split(secret).join("[REDACTED]");
  const safe = redactDiagnosticString(input);
  const budget = Math.min(PRIVATE_ERROR_LIMITS.textBytes, remaining);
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

/** One bounded data-only projection feeds native logging, flat compatibility and CLI. */
export function projectPrivateError(
  error: unknown,
  secrets: readonly string[] = [],
): {
  exception: Error;
  evidence: PrivateErrorEvidence;
  objects: object[];
} {
  const nodes: PrivateErrorNode[] = [];
  const objects: object[] = [];
  const seen = new Map<object, number>();
  // Reserve JSON structure/markers in advance; count escaped UTF-8, not characters.
  let remaining =
    PRIVATE_ERROR_LIMITS.totalBytes - PRIVATE_ERROR_LIMITS.structureBytes;
  let incomplete = false;
  const text = (raw: string, node: PrivateErrorNode): string => {
    const safe = privateDiagnosticText(raw, remaining, secrets);
    remaining -= safe.bytes;
    if (safe.truncation) {
      node.marker = safe.truncation;
      incomplete = true;
    }
    return safe.text;
  };
  const visit = (
    value: unknown,
    depth: number,
    edge: Pick<PrivateErrorNode, "parent" | "relation" | "index"> = {},
  ): void => {
    if (nodes.length >= PRIVATE_ERROR_LIMITS.nodes - 1) {
      incomplete = true;
      if (nodes.length < PRIVATE_ERROR_LIMITS.nodes)
        nodes.push({ id: nodes.length, ...edge, marker: "node_limit" });
      return;
    }
    const node: PrivateErrorNode = { id: nodes.length, ...edge };
    nodes.push(node);
    const object =
      typeof value === "object" && value !== null ? value : undefined;
    if (object && seen.has(object)) {
      node.marker = "shared_or_cycle";
      const ref = seen.get(object);
      if (ref !== undefined) node.ref = ref;
      incomplete = true;
      return;
    }
    if (depth >= PRIVATE_ERROR_LIMITS.depth) {
      node.marker = "depth_limit";
      incomplete = true;
      return;
    }
    if (object) {
      seen.set(object, node.id);
      objects.push(object);
    }
    const message =
      typeof value === "string" ? value : diagnosticData(value, "message");
    node.type = text(diagnosticName(value).slice(0, 128), node);
    if (typeof message === "string") node.message = text(message, node);
    else {
      node.marker = "unsupported_message";
      incomplete = true;
    }
    const stack = diagnosticStack(value);
    if (typeof stack === "string") node.stack = text(stack, node);
    for (const key of [
      "name",
      "message",
      "stack",
      "cause",
      "errors",
      ...OPERATIONAL_ERROR_FIELDS,
    ]) {
      try {
        const descriptor =
          object && Object.getOwnPropertyDescriptor(object, key);
        if (
          descriptor &&
          !Object.hasOwn(descriptor, "value") &&
          !(key === "stack" && typeof stack === "string")
        ) {
          node.marker = "unsupported_accessor";
          incomplete = true;
        }
      } catch {
        node.marker = "descriptor_unavailable";
        incomplete = true;
      }
    }
    const fields: NonNullable<PrivateErrorNode["fields"]> = {};
    const attached = object
      ? (DIAGNOSTIC_MAP.get(object) ??
        (value instanceof VibeEasyError
          ? diagnosticData(value, "diagnostic")
          : undefined))
      : undefined;
    for (const key of OPERATIONAL_ERROR_FIELDS) {
      // Node-local phase/provider evidence survives top-level context collisions.
      const field = diagnosticData(value, key) ?? diagnosticData(attached, key);
      if (typeof field === "string") fields[key] = text(field, node);
      else if (
        (typeof field === "number" && Number.isFinite(field)) ||
        typeof field === "boolean"
      )
        fields[key] = field;
      else if (field !== undefined) {
        node.marker = "unsupported_field";
        incomplete = true;
      }
    }
    if (Object.keys(fields).length) node.fields = fields;
    const cause = diagnosticData(value, "cause");
    if (cause !== undefined && cause !== null)
      visit(cause, depth + 1, { parent: node.id, relation: "cause" });
    const children = diagnosticData(value, "errors");
    if (Array.isArray(children)) {
      const length = diagnosticData(children, "length");
      if (typeof length === "number") {
        for (
          let index = 0;
          index < Math.min(length, PRIVATE_ERROR_LIMITS.aggregate);
          index++
        )
          visit(diagnosticData(children, String(index)), depth + 1, {
            parent: node.id,
            relation: "aggregate",
            index,
          });
        if (length > PRIVATE_ERROR_LIMITS.aggregate) {
          node.marker = "aggregate_limit";
          incomplete = true;
        }
      }
    } else if (children !== undefined) {
      node.marker = "unsupported_aggregate";
      incomplete = true;
    }
  };
  visit(error, 0);
  const copies = nodes.map((node) => {
    const message = node.message ?? `[${node.marker ?? "unavailable"}]`;
    const copy =
      node.type === "AggregateError"
        ? new AggregateError([], message)
        : new Error(message);
    copy.name = node.type ?? "Error";
    // Plain records have no native stack; never fabricate source evidence.
    if (node.stack !== undefined) copy.stack = node.stack;
    else delete copy.stack;
    return copy;
  });
  for (const node of nodes) {
    const parent = node.parent === undefined ? undefined : copies[node.parent];
    if (parent && node.relation === "cause") parent.cause = copies[node.id];
    if (parent instanceof AggregateError && node.relation === "aggregate")
      parent.errors.push(copies[node.id]);
  }
  return {
    exception: copies[0] ?? new Error("[projection unavailable]"),
    evidence: {
      version: 1,
      nodes,
      incomplete,
      omitted: "unselected_payload_fields",
    },
    objects,
  };
}

export type SafeDetailsFor<C extends ErrorCode> =
  C extends keyof ErrorSafeDetailsMap ? ErrorSafeDetailsMap[C] : undefined;

type ErrorOptions<C extends ErrorCode> = {
  details?: SafeDetailsFor<C>;
  diagnostic?: DiagnosticContext;
} & ((typeof errors)[C]["cause"] extends "required"
  ? { cause: unknown }
  : (typeof errors)[C]["cause"] extends "forbidden"
    ? { cause?: never }
    : { cause?: unknown });

type ConstructorArgs<C extends ErrorCode> =
  (typeof errors)[C]["cause"] extends "required"
    ? [options: ErrorOptions<C>]
    : [options?: ErrorOptions<C>];

export class VibeEasyError<C extends ErrorCode = ErrorCode> extends Error {
  readonly definition: ErrorDefinition;
  readonly safeDetails: SafeDetailsFor<C> | undefined;
  diagnostic?: DiagnosticContext;

  get status(): number {
    return this.definition.status;
  }

  constructor(
    readonly code: C,
    ...[options]: ConstructorArgs<C>
  ) {
    const policy = errors[code].cause;
    const supplied = options !== undefined && "cause" in options;
    if (policy === "required" && (!supplied || options.cause == null)) {
      throw new Error("error_cause_required");
    }
    if (policy === "forbidden" && supplied) {
      throw new Error("error_cause_forbidden");
    }
    super(errors[code].detail, options ? { cause: options.cause } : undefined);
    this.name = "VibeEasyError";
    this.definition = errors[code];
    this.safeDetails = options?.details;
    if (options?.diagnostic) {
      enrichError(this, options.diagnostic);
    }
  }
}

export function normalizeError(error: unknown): VibeEasyError {
  if (error instanceof VibeEasyError) return error;
  const foreignCode = diagnosticData(error, "code");
  if (typeof foreignCode === "string" && Object.hasOwn(errors, foreignCode)) {
    const code = foreignCode as ErrorCode;
    const detailsSchema = Object.hasOwn(ErrorSafeDetailsSchemas, code)
      ? ErrorSafeDetailsSchemas[code as keyof typeof ErrorSafeDetailsSchemas]
      : undefined;
    const rawDetails =
      diagnosticData(error, "safeDetails") ?? diagnosticData(error, "details");
    const selectedDetails: Record<string, unknown> = {};
    if (detailsSchema) {
      // Project only declared data fields before validation: Zod must never
      // execute an SDK getter or traverse arbitrary provider detail objects.
      for (const key of Object.keys(detailsSchema.shape)) {
        const value = diagnosticData(rawDetails, key);
        if (typeof value === "string" || typeof value === "number")
          selectedDetails[key] = value;
        else if (key === "fields" && Array.isArray(value)) {
          const length = diagnosticData(value, "length");
          if (
            typeof length === "number" &&
            length <= PUBLIC_ERROR_EXPLANATION_LIMITS.nodes
          ) {
            const fields = Array.from({ length }, (_, index) =>
              diagnosticData(value, String(index)),
            );
            if (fields.every((field) => typeof field === "string"))
              selectedDetails[key] = fields;
          }
        }
      }
    }
    const details = Object.keys(selectedDetails).length
      ? detailsSchema?.safeParse(selectedDetails)
      : undefined;
    // Foreign coded errors retain their public semantics, while the catalog
    // decides whether their original identity belongs in the cause chain.
    return new VibeEasyError(code, {
      ...(errors[code].cause === "forbidden" ? {} : { cause: error }),
      ...(details?.success ? { details: details.data } : {}),
    });
  }
  // Provider details remain internal; only a known transient condition is normalized.
  if (diagnosticData(error, "status") === 429)
    return new VibeEasyError("provider.rate_limited", { cause: error });
  return new VibeEasyError("internal.unexpected", { cause: error });
}

// These existing typed codes own the state facts. An arbitrary provider message
// or foreign coded record cannot opt into this selection by matching its words.
const OWNED_PUBLIC_EXPLANATIONS: Partial<Record<ErrorCode, string>> = {
  "workspace.recovery_required":
    "A source-preserving recovery barrier has not been proven. Working files remain fenced; ask the operator to inspect recovery evidence before resuming.",
  "workspace.source_continuity_unknown":
    "The working files could not be verified as a continuation of your latest work. Saved checkpoints remain unchanged; inspect recovery evidence before another save or release.",
  "workspace.checkpoint_completion_unknown":
    "The checkpoint is durable, but working source coverage or Project coordination completion is unconfirmed. Inspect workspace and release state; do not repeat the save blindly.",
  "workspace.outcome_unknown":
    "Ownership or completion of the Project operation could not be confirmed. Work may still be running; inspect workspace state before another mutation.",
};

/** Public text is a selected explanation, never the private graph or stack. */
function publicExplanation(
  error: VibeEasyError,
  original: unknown,
): PublicErrorExplanation | undefined {
  if ([401, 403, 404].includes(error.status)) return undefined;
  const context = getDiagnosticContext(original);
  // These failures occur before resource authorization or carry private identity.
  // A supplied cause/context cannot turn a denial into an evidence oracle.
  if (
    !/^(?:workspace|execution|source|checkpoint|deployment|preview|provider)\./.test(
      error.code,
    ) &&
    !(
      error.code === "internal.unexpected" &&
      /^(?:native\.|startup\.|workspace_)/.test(context?.phase ?? "")
    )
  )
    return undefined;
  const limits = PUBLIC_ERROR_EXPLANATION_LIMITS;
  let incomplete = false;
  const text = (
    raw: unknown,
    bytes: number,
    messageOnly = false,
  ): string | undefined => {
    if (typeof raw !== "string" || raw.length === 0) return undefined;
    // Examine bounded input, dropping a possibly partial credential at cutoff.
    let input = raw;
    if (input.length > limits.totalBytes) {
      input = input.slice(0, limits.totalBytes).replace(/\S+$/, "");
      incomplete = true;
    }
    // Exception summaries may include a stack, SQL, body or source dump. Only
    // the first explanation line is eligible; data-bearing lines stay private.
    const firstLine = input.split(/[\r\n]/, 1)[0] ?? "";
    if (firstLine !== input) incomplete = true;
    // A standalone opaque identity is not an actionable exception explanation.
    if (messageOnly && !/\s/.test(firstLine) && /[-_]/.test(firstLine)) {
      incomplete = true;
      return undefined;
    }
    if (
      /\b(?:select\s+.+\s+from|insert\s+into|update\s+.+\s+set|delete\s+from|SQL|parameters?|response body|request body)\b|[{}<>]/i.test(
        firstLine,
      )
    ) {
      incomplete = true;
      return undefined;
    }
    let selected = firstLine
      .replace(
        /(\b(?:(?:provider_)?request_?id|request id|ray_?id|cf-ray|account_?id|database_?id|sandbox_?id)\s*[:=]\s*)['"]?[^\s,;'"\]]+['"]?/gi,
        "$1[internal identifier]",
      )
      .replace(/\b[\w-]*[-_](?:token|credential|secret)\b/gi, "[REDACTED]")
      .replace(/\b(?:Cookie|Set-Cookie)\s*:[^\r\n]*/gi, "Cookie: [REDACTED]")
      .replace(/\/workspace\/project\//g, "")
      .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s'"\])]+/gi, "[URL]")
      .replace(
        /\b(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|[0-9a-f]{32}|(?:prj|wsp|usr|dep)_[a-z0-9]+)\b/gi,
        "[internal identifier]",
      )
      .replace(
        /(?:^|(?<=[\s'"(]))\/(?:[^\s'"),:]+\/)*[^\s'"),:]+/g,
        "[internal path]",
      );
    if (context?.provider_request_id && context.provider_request_id.length >= 4)
      selected = selected
        .split(context.provider_request_id)
        .join("[internal identifier]");
    const safe = privateDiagnosticText(selected, bytes);
    if (safe.truncation) incomplete = true;
    return safe.text.trim() || undefined;
  };
  const phase =
    typeof context?.phase === "string" &&
    /^[a-z][a-z0-9_.-]*$/.test(context.phase)
      ? text(context.phase, limits.labelBytes)
      : undefined;
  const causes: PublicErrorExplanation["causes"] = [];
  const seen = new Set<object>();
  const add = (value: unknown, message: unknown): void => {
    const safe = text(message, limits.messageBytes, true);
    if (!safe || causes.some((cause) => cause.message === safe)) return;
    if (causes.length >= limits.causes) {
      incomplete = true;
      return;
    }
    const code = diagnosticData(value, "code");
    const status =
      diagnosticData(value, "status") ?? diagnosticData(value, "statusCode");
    const exitCode = diagnosticData(value, "exit_code");
    causes.push({
      message: safe,
      ...(typeof code === "string" &&
      code.length <= limits.labelBytes &&
      /^(?:[A-Z][A-Z0-9_]+|[a-z]+\.[a-z_]+)$/.test(code)
        ? { code: text(code, limits.labelBytes) }
        : {}),
      ...(typeof status === "number" &&
      Number.isInteger(status) &&
      status >= 100 &&
      status <= 599
        ? { status }
        : {}),
      ...(typeof exitCode === "number" && Number.isSafeInteger(exitCode)
        ? { exit_code: exitCode }
        : {}),
    });
  };
  // The startup owner selects a recognized failure line after known-secret
  // redaction. Raw startup output never enters this projection.
  if (context?.startup_failure_reason)
    add(undefined, context.startup_failure_reason);
  const visit = (value: unknown, depth: number): void => {
    if (typeof value !== "object" || value === null) {
      if (value !== undefined) incomplete = true;
      return;
    }
    if (seen.has(value) || seen.size >= limits.nodes || depth >= limits.depth) {
      incomplete = true;
      return;
    }
    seen.add(value);
    const code = diagnosticData(value, "code");
    const message = diagnosticData(value, "message");
    // Canonical wrapper prose adds no cause. Database exceptions/data are not
    // developer source evidence, even if nested under a runtime failure.
    const database =
      typeof code === "string" &&
      code.length === 5 &&
      /^[0-9A-Z]{5}$/.test(code) &&
      /[0-9]/.test(code);
    const catalog =
      typeof code === "string" && Object.hasOwn(errors, code)
        ? errors[code as ErrorCode].detail
        : undefined;
    const owned =
      value instanceof VibeEasyError &&
      typeof code === "string" &&
      Object.hasOwn(OWNED_PUBLIC_EXPLANATIONS, code)
        ? OWNED_PUBLIC_EXPLANATIONS[code as ErrorCode]
        : undefined;
    if (owned) add(value, owned);
    else if (!database && message !== catalog) add(value, message);
    if (database) {
      incomplete = true;
      return;
    }
    const cause = diagnosticData(value, "cause");
    if (cause !== undefined) visit(cause, depth + 1);
    const children = diagnosticData(value, "errors");
    if (Array.isArray(children)) {
      const length = diagnosticData(children, "length");
      if (typeof length === "number") {
        for (let index = 0; index < Math.min(length, limits.aggregate); index++)
          visit(diagnosticData(children, String(index)), depth + 1);
        if (length > limits.aggregate) incomplete = true;
      }
    }
  };
  visit(original, 0);
  return phase || causes.length || incomplete
    ? { ...(phase ? { phase } : {}), causes, incomplete }
    : undefined;
}

export function publicError(
  error: unknown,
  errorId?: string,
  operationId?: string,
  requestId?: string,
): PublicError {
  const normalized = normalizeError(error);
  const { title, detail, retry, next_action } = normalized.definition;
  const explanation = publicExplanation(normalized, error);
  const candidate = {
    code: normalized.code,
    title,
    detail,
    retry,
    ...(next_action ? { next_action } : {}),
    ...(normalized.safeDetails ? { details: normalized.safeDetails } : {}),
    ...(errorId ? { error_id: errorId } : {}),
    ...(operationId ? { operation_id: operationId } : {}),
    ...(requestId ? { request_id: requestId } : {}),
    ...(explanation ? { explanation } : {}),
  };
  return PublicErrorSchema.parse(candidate);
}

export function restError(
  error: unknown,
  errorId?: string,
  operationId?: string,
  requestId?: string,
): Response {
  const normalized = normalizeError(error);
  const candidate = {
    type: `https://vibeeasy.dev/problems/${normalized.code}`,
    status: normalized.definition.status,
    ...publicError(error, errorId, operationId, requestId),
  };
  const body: ProblemDetails = ProblemDetailsSchema.parse(candidate);
  return new Response(JSON.stringify(body), {
    status: normalized.definition.status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

export function mcpToolError(
  error: unknown,
  errorId?: string,
  operationId?: string,
  requestId?: string,
) {
  const body = publicError(error, errorId, operationId, requestId);
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(body),
      },
    ],
    isError: true as const,
  };
}
