// Private semantic protocol shared by image tooling and its Worker caller.
// No Node imports: raw language-server messages/data never leave the sidecar.
export const SAFE_SEMANTIC_FAILURES = new Set([
  "project_load_timeout", "project_not_ready", "tsserver_request_failed",
  "tsserver_reload_timeout", "tsserver_project_info_timeout", "tsserver_other_timeout",
  "semantic_request_timeout", "language_server_initialize_timeout", "typescript_version_timeout",
  "language_server_stopped", "language_server_request_failed", "semantic_sync_failed",
  "workspace_typescript_changed", "workspace_typescript_version_mismatch", "stale_source_generation",
]);
const reasons = new Set([...SAFE_SEMANTIC_FAILURES, "rpc_error", "native_error", "detail_omitted",
  "language_server_frame_invalid", "language_server_output_limit", "diagnostic_deadline",
  "diagnostic_response_invalid", "invalid_semantic_location", "invalid_semantic_range", "invalid_semantic_symbol",
  "outside_workspace_symbol", "workspace_typescript_outside_project", "workspace_tsserver_outside_project",
  "project_load_already_armed", "semantic_request_and_close_failed"]);
const phases = new Set(["startup", "health.version", "lsp.response", "lsp.frame", "lsp.process",
  "request.decode", "request.outline", "request.definition", "request.references", "request.diagnostics"]);
export type SemanticPhase = "startup" | "health.version" | "lsp.response" | "lsp.frame" | "lsp.process" | "request.decode" | "request.outline" | "request.definition" | "request.references" | "request.diagnostics";
const methods = new Set(["initialize", "workspace/executeCommand", "textDocument/documentSymbol", "textDocument/definition", "textDocument/references", "other"]);
const names = new Set(["Error", "TypeError", "SyntaxError", "RangeError", "AggregateError", "ResponseError", "UnknownThrownValue"]);
const nativeCodes = new Set(["ENOENT", "EACCES", "EPERM", "EIO", "EINVAL", "EPIPE", "ECONNRESET", "ETIMEDOUT", "ERR_MODULE_NOT_FOUND", "ERR_INVALID_ARG_TYPE", "ERR_ENCODING_INVALID_ENCODED_DATA"]);
const files = new Set(["outline-server.mts", "failure.mts", "synchronization.mts", "diagnostics.mts", "outline.mts", "locations.mts"]);
const metadata = Symbol("semantic_rpc_failure");
type Rpc = { method: string; code: number | undefined };
type Frame = { file: string; line: number; column: number };
type FailureNode = { type: string; reason: string; phase: SemanticPhase; parent?: number; relation?: "cause" | "aggregate"; index?: number; method?: string; rpc_code?: number; native_code?: string; frames: Frame[] };
export interface SemanticFailureDiagnostic { version: 1; category: string; phase: SemanticPhase; incomplete: true; omitted: "untrusted_error_text_data_and_source"; nodes: FailureNode[] }

const data = (value: unknown, key: PropertyKey): unknown => {
  if (typeof value !== "object" || value === null) return undefined;
  try {
    for (let current: object | null = value, depth = 0; current && depth < 4; depth++, current = Object.getPrototypeOf(current) as object | null) {
      const field = Object.getOwnPropertyDescriptor(current, key);
      if (field) return field.value;
    }
  } catch { /* Never invoke provider/data getters. */ }
};
const integer = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= -2147483648 && value <= 2147483647;
const descriptions: Record<number, string> = {
  [-32700]: "Language server could not parse the semantic request",
  [-32600]: "Language server rejected the semantic request structure",
  [-32601]: "Language server does not support the semantic request method",
  [-32602]: "Language server rejected the semantic request parameters",
  [-32603]: "Language server failed internally while handling the semantic request",
  [-32002]: "Language server was not initialized",
  [-32800]: "Language server cancelled the semantic request",
  [-32801]: "Language server observed modified source during the request",
  [-32803]: "Language server could not complete the semantic request",
};
const rpcDescription = (code: unknown) => integer(code) ? descriptions[code] ?? "Language server rejected the semantic request" : "Language server rejected the semantic request";
function rpcValue(value: unknown): value is Rpc {
  return typeof value === "object" && value !== null && typeof data(value, "method") === "string" &&
    (data(value, "code") === undefined || integer(data(value, "code")));
}
export function languageServerFailure(original: unknown, method: string): Error {
  const raw = data(original, "code"), code = integer(raw) ? raw : undefined;
  const error = new Error(`${rpcDescription(code)}${code === undefined ? "; code unavailable" : ` (JSON-RPC ${code})`}`, { cause: original });
  error.name = "ResponseError";
  Object.defineProperty(error, metadata, { value: { method: methods.has(method) ? method : "other", code } satisfies Rpc });
  return error;
}
export function semanticFailureCategory(error: unknown): string {
  for (let depth = 0; depth < 4 && error; depth++, error = data(error, "cause")) {
    if (rpcValue(data(error, metadata))) return "language_server_request_failed";
    const message = data(error, "message");
    if (typeof message === "string" && SAFE_SEMANTIC_FAILURES.has(message)) return message;
  }
  return "other";
}
const nativeStackGetter = Object.getOwnPropertyDescriptor(new Error(), "stack")?.get;
function frames(error: unknown): Frame[] {
  try {
    if (!(error instanceof Error)) return [];
    const name = data(error, "name"), message = data(error, "message");
    if (typeof name !== "string" || typeof message !== "string" || name.length > 128 || message.length > 4096) return [];
    let stack = data(error, "stack");
    if (stack === undefined && nativeStackGetter && Object.getOwnPropertyDescriptor(error, "stack")?.get === nativeStackGetter) stack = nativeStackGetter.call(error);
    const prefix = `${name}: ${message}`;
    if (typeof stack !== "string" || !stack.startsWith(prefix)) return [];
    return stack.slice(prefix.length, prefix.length + 8192).split("\n").flatMap(line => {
      const match = /\/([^/\s():]+\.mts):(\d+):(\d+)\)?$/.exec(line);
      if (!match || !match[1] || !files.has(match[1]) || !integer(Number(match[2])) || !integer(Number(match[3])) || Number(match[2]) < 1 || Number(match[3]) < 1) return [];
      return [{ file: match[1], line: Number(match[2]), column: Number(match[3]) }];
    }).slice(0, 2);
  } catch { return []; }
}
export function semanticFailureDiagnostic(error: unknown, phase: SemanticPhase): SemanticFailureDiagnostic {
  const nodes: FailureNode[] = [], seen = new Set<object>();
  const visit = (value: unknown, parent?: number, relation?: "cause" | "aggregate", index?: number) => {
    if (nodes.length >= 4 || (typeof value === "object" && value !== null && seen.has(value))) return;
    if (typeof value === "object" && value !== null) seen.add(value);
    const candidate = data(value, metadata), rpc = rpcValue(candidate) ? candidate : undefined;
    const name = data(value, "name"), message = data(value, "message"), nativeCode = data(value, "code");
    const node: FailureNode = {
      type: typeof name === "string" && names.has(name) ? name : "UnknownThrownValue",
      reason: rpc ? "rpc_error" : typeof message === "string" && reasons.has(message) ? message : typeof nativeCode === "string" && nativeCodes.has(nativeCode) ? "native_error" : "detail_omitted",
      phase: rpc ? "lsp.response" : phase,
      ...(parent === undefined ? {} : { parent, ...(relation === undefined ? {} : { relation }), ...(index === undefined ? {} : { index }) }),
      ...(rpc ? { method: rpc.method, ...(rpc.code === undefined ? {} : { rpc_code: rpc.code }) } : {}),
      ...(typeof nativeCode === "string" && nativeCodes.has(nativeCode) ? { native_code: nativeCode } : {}),
      frames: frames(value),
    };
    const at = nodes.length;
    nodes.push(node);
    if (rpc) return;
    const cause = data(value, "cause");
    if (cause !== undefined) visit(cause, at, "cause");
    const errors = data(value, "errors"), length = data(errors, "length");
    if (Array.isArray(errors) && typeof length === "number")
      for (let child = 0; child < Math.min(2, length); child++) visit(data(errors, String(child)), at, "aggregate", child);
  };
  visit(error);
  return { version: 1, category: semanticFailureCategory(error), phase, incomplete: true, omitted: "untrusted_error_text_data_and_source", nodes };
}
function keys(value: unknown, allowed: string[]): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).every(key => allowed.includes(key) && Object.getOwnPropertyDescriptor(value, key)?.get === undefined && Object.getOwnPropertyDescriptor(value, key)?.set === undefined);
}
function validNode(value: unknown, index: number): value is FailureNode {
  if (!keys(value, ["type", "reason", "phase", "parent", "relation", "index", "method", "rpc_code", "native_code", "frames"]) ||
      typeof value.type !== "string" || !names.has(value.type) || typeof value.reason !== "string" || !reasons.has(value.reason) || typeof value.phase !== "string" || !phases.has(value.phase) ||
      (index === 0 ? value.parent !== undefined || value.relation !== undefined || value.index !== undefined : !Number.isInteger(value.parent) || (value.parent as number) < 0 || (value.parent as number) >= index || !["cause", "aggregate"].includes(value.relation as string)) ||
      (value.index !== undefined && (!Number.isInteger(value.index) || (value.index as number) < 0 || (value.index as number) > 1)) ||
      (value.method !== undefined && (typeof value.method !== "string" || !methods.has(value.method))) ||
      (value.rpc_code !== undefined && !integer(value.rpc_code)) ||
      (value.native_code !== undefined && (typeof value.native_code !== "string" || !nativeCodes.has(value.native_code))) ||
      !Array.isArray(value.frames) || value.frames.length > 2) return false;
  return value.frames.every((frame: unknown) => keys(frame, ["file", "line", "column"]) && typeof frame.file === "string" && files.has(frame.file) && integer(frame.line) && frame.line > 0 && integer(frame.column) && frame.column > 0);
}
export function decodeSemanticFailure(value: unknown): Error | undefined {
  try {
    if (!keys(value, ["version", "category", "phase", "incomplete", "omitted", "nodes"]) || value.version !== 1 ||
      !(typeof value.category === "string" && (SAFE_SEMANTIC_FAILURES.has(value.category) || value.category === "other")) ||
      typeof value.phase !== "string" || !phases.has(value.phase) || value.incomplete !== true || value.omitted !== "untrusted_error_text_data_and_source" ||
      !Array.isArray(value.nodes) || value.nodes.length < 1 || value.nodes.length > 4) return undefined;
    const errors: Error[] = [];
    for (const [index, raw] of value.nodes.entries()) {
      if (!validNode(raw, index)) return undefined;
      const node = raw;
      const message = node.reason === "rpc_error" ? `${rpcDescription(node.rpc_code)}${node.rpc_code === undefined ? "; code unavailable" : ` (JSON-RPC ${node.rpc_code})`}` : node.reason === "native_error" ? `Semantic native operation failed (${node.native_code})` : node.reason === "detail_omitted" ? "Semantic error detail omitted because it may contain source" : node.reason.replaceAll("_", " ");
      const error = new Error(message);
      error.name = node.type;
      Object.assign(error, { phase: `semantic.sidecar.${node.phase}`, ...(node.method ? { operation: node.method } : {}), ...(node.rpc_code === undefined ? {} : { code: node.rpc_code }), ...(node.native_code ? { code: node.native_code } : {}) });
      error.stack = `${error.name}: ${error.message}\n${node.frames.map(frame => `    at semantic_sidecar (file:///opt/vibeeasy-code-intelligence/${frame.file}:${frame.line}:${frame.column})`).join("\n")}`;
      errors.push(error);
      if (node.parent !== undefined) {
        const parent = errors[node.parent];
        if (!parent) return undefined;
        if (node.relation === "cause") Object.defineProperty(parent, "cause", { configurable: true, value: error });
        else Object.defineProperty(parent, "errors", { configurable: true, value: [...((data(parent, "errors") as Error[] | undefined) ?? []), error] });
      }
    }
    return errors[0];
  } catch { return undefined; }
}
