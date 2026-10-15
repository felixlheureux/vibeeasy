import { z } from "zod";
import { SourceDownloadError } from "./errors.js";

const PhaseSchema = z.enum([
  "verify",
  "zstd",
  "tar",
  "zip.add",
  "zip.close",
  "worker.convert",
  "worker.start",
  "worker.post",
  "worker.error",
  "worker.message",
  "worker.protocol",
  "transfer.read",
]);
export type ConversionPhase = z.infer<typeof PhaseSchema>;
const NativeTypeSchema = z.enum([
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "EvalError",
  "AbortError",
  "DataCloneError",
  "OperationError",
  "SecurityError",
  "NotSupportedError",
  "InvalidStateError",
  "ZodError",
  "ThrownValue",
]);

function compiledAsset(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      typeof location !== "undefined" &&
      url.origin === location.origin &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      /^\/assets\/[a-zA-Z0-9_.-]+\.js$/.test(url.pathname)
    );
  } catch {
    return false;
  }
}
const FrameSchema = z.strictObject({
  url: z.string().max(512).refine(compiledAsset),
  line: z.number().int().min(1).max(2_147_483_647),
  column: z.number().int().min(1).max(2_147_483_647),
});
export const ConversionDiagnosticSchema = z
  .strictObject({
    version: z.literal(1),
    attempt_id: z.uuid(),
    phase: PhaseSchema,
    omitted: z.literal("untrusted_error_text_and_payload"),
    incomplete: z.literal(true),
    nodes: z
      .array(
        z.strictObject({
          type: NativeTypeSchema,
          parent: z.number().int().min(0).max(3).optional(),
          relation: z.enum(["cause", "aggregate"]).optional(),
          frames: z.array(FrameSchema).max(2),
        }),
      )
      .min(1)
      .max(4),
  })
  .refine(
    (value) =>
      value.nodes.every((node, index) =>
        index === 0
          ? node.parent === undefined && node.relation === undefined
          : node.parent !== undefined &&
            node.parent < index &&
            node.relation !== undefined,
      ),
    "Invalid diagnostic cause topology",
  );
export type ConversionDiagnostic = z.infer<typeof ConversionDiagnosticSchema>;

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
    /* No provider accessors/proxies. */
  }
  return undefined;
}
const nativeStackGetter = Object.getOwnPropertyDescriptor(
  new Error(),
  "stack",
)?.get;
function frames(
  value: unknown,
): ConversionDiagnostic["nodes"][number]["frames"] {
  let stack = data(value, "stack");
  if (
    stack === undefined &&
    nativeStackGetter &&
    value instanceof Error &&
    typeof data(value, "name") === "string" &&
    typeof data(value, "message") === "string"
  ) {
    try {
      if (
        Object.getOwnPropertyDescriptor(value, "stack")?.get ===
        nativeStackGetter
      )
        stack = nativeStackGetter.call(value);
    } catch {
      /* Native evidence unavailable. */
    }
  }
  if (typeof stack !== "string") return [];
  const name = data(value, "name"),
    message = data(value, "message");
  if (
    typeof name !== "string" ||
    typeof message !== "string" ||
    message.length > 4096
  )
    return [];
  // V8 embeds the entire possibly multiline message before native frames. Never
  // interpret message-supplied fake frame lines as first-party coordinates.
  const prefix = `${name}: ${message}`;
  const nativeFrames = stack.startsWith(prefix)
    ? stack.slice(prefix.length)
    : stack;
  if (nativeFrames === stack && message && stack.includes(message)) return [];

  const selected: ConversionDiagnostic["nodes"][number]["frames"] = [];
  for (const line of nativeFrames.slice(0, 8192).split("\n").slice(0, 12)) {
    const match = /(?:\(|@|\s)(https?:\/\/[^\s()]+):(\d+):(\d+)\)?$/.exec(line);
    if (!match?.[1] || !compiledAsset(match[1])) continue;
    const parsed = FrameSchema.safeParse({
      url: match[1],
      line: Number(match[2]),
      column: Number(match[3]),
    });
    if (parsed.success) selected.push(parsed.data);
    if (selected.length === 2) break;
  }
  return selected;
}

/** Native text may contain source. Keep original locally, project only finite categories/frames. */
export function conversionDiagnostic(
  phase: ConversionPhase,
  original: unknown,
  attemptId: string,
): ConversionDiagnostic {
  const nodes: ConversionDiagnostic["nodes"] = [];
  const seen = new Set<object>();
  const visit = (
    value: unknown,
    parent?: number,
    relation?: "cause" | "aggregate",
  ) => {
    if (
      nodes.length >= 4 ||
      (typeof value === "object" && value !== null && seen.has(value))
    )
      return;
    if (typeof value === "object" && value !== null) seen.add(value);
    const name = NativeTypeSchema.safeParse(data(value, "name"));
    const index = nodes.length;
    nodes.push({
      type: name.success ? name.data : "ThrownValue",
      ...(parent === undefined ? {} : { parent, relation }),
      frames: frames(value),
    });
    const cause = data(value, "cause");
    if (cause !== undefined) visit(cause, index, "cause");
    const errors = data(value, "errors");
    const length = data(errors, "length");
    if (Array.isArray(errors) && typeof length === "number")
      for (
        let indexInGroup = 0;
        indexInGroup < Math.min(length, 2);
        indexInGroup++
      )
        visit(data(errors, String(indexInGroup)), index, "aggregate");
  };
  visit(original);
  return {
    version: 1,
    attempt_id: attemptId,
    phase,
    omitted: "untrusted_error_text_and_payload",
    incomplete: true,
    nodes,
  };
}

function reportable(diagnostic: ConversionDiagnostic): Error {
  const nodes = diagnostic.nodes.map((node) => {
    const error = new Error(
      `${node.type} during source conversion; untrusted error text omitted`,
    );
    error.name = node.type;
    error.stack = `${error.name}: ${error.message}\n${node.frames.map((frame) => `    at source_conversion (${frame.url}:${frame.line}:${frame.column})`).join("\n")}`;
    return error;
  });
  for (const [index, node] of diagnostic.nodes.entries()) {
    if (node.parent === undefined || node.parent >= index) continue;
    const owner = nodes[node.parent],
      child = nodes[index];
    if (!owner || !child) continue;
    if (node.relation === "cause") owner.cause = child;
    else
      Object.defineProperty(owner, "errors", {
        configurable: true,
        value: [
          ...((data(owner, "errors") as Error[] | undefined) ?? []),
          child,
        ],
      });
  }
  const error = new Error(
    `Source conversion failed at ${diagnostic.phase}; attempt ${diagnostic.attempt_id}; diagnostic incomplete: untrusted error text and archive payload omitted`,
    { cause: nodes[0] },
  );
  error.name = "SourceConversionFailure";
  return error;
}

export class SourceConversionFailure extends SourceDownloadError {
  readonly diagnostic: ConversionDiagnostic;
  readonly reportable: Error;
  constructor(
    readonly phase: ConversionPhase,
    cause?: unknown,
    diagnostic?: ConversionDiagnostic,
    attemptId = crypto.randomUUID(),
  ) {
    super("unavailable", { cause });
    this.name = "SourceConversionFailure";
    this.diagnostic =
      diagnostic ?? conversionDiagnostic(phase, cause, attemptId);
    this.reportable = reportable(this.diagnostic);
  }
}
