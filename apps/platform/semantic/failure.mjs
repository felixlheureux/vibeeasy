// Private semantic protocol, shared by the image tooling and its Worker caller.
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
  "diagnostic_response_invalid", "invalid_semantic_location", "invalid_semantic_range",
  "outside_workspace_symbol", "workspace_typescript_outside_project", "workspace_tsserver_outside_project",
  "project_load_already_armed", "semantic_request_and_close_failed"]);
const phases = new Set(["startup", "health.version", "lsp.response", "lsp.frame", "lsp.process",
  "request.decode", "request.outline", "request.definition", "request.references", "request.diagnostics"]);
const methods = new Set(["initialize", "workspace/executeCommand", "textDocument/documentSymbol", "textDocument/definition", "textDocument/references", "other"]);
const names = new Set(["Error", "TypeError", "SyntaxError", "RangeError", "AggregateError", "ResponseError", "UnknownThrownValue"]);
const nativeCodes = new Set(["ENOENT", "EACCES", "EPERM", "EIO", "EINVAL", "EPIPE", "ECONNRESET", "ETIMEDOUT", "ERR_MODULE_NOT_FOUND", "ERR_INVALID_ARG_TYPE", "ERR_ENCODING_INVALID_ENCODED_DATA"]);
const files = new Set(["outline-server.mjs", "failure.mjs", "synchronization.mjs", "diagnostics.mjs", "outline.mjs", "locations.mjs"]);
const metadata = Symbol("semantic_rpc_failure");
const data = (value, key) => {
  if (typeof value !== "object" || value === null) return undefined;
  try {
    for (let current = value, depth = 0; current && depth < 4; depth++, current = Object.getPrototypeOf(current)) {
      const field = Object.getOwnPropertyDescriptor(current, key);
      if (field) return field.value;
    }
  } catch { /* Never invoke provider/data getters. */ }
};
const integer = value => Number.isSafeInteger(value) && value >= -2147483648 && value <= 2147483647;
const rpcDescription = code => ({
  [-32700]: "Language server could not parse the semantic request",
  [-32600]: "Language server rejected the semantic request structure",
  [-32601]: "Language server does not support the semantic request method",
  [-32602]: "Language server rejected the semantic request parameters",
  [-32603]: "Language server failed internally while handling the semantic request",
  [-32002]: "Language server was not initialized",
  [-32800]: "Language server cancelled the semantic request",
  [-32801]: "Language server observed modified source during the request",
  [-32803]: "Language server could not complete the semantic request",
})[code] ?? "Language server rejected the semantic request";

export function languageServerFailure(original, method) {
  const raw = data(original, "code"), code = integer(raw) ? raw : undefined;
  const error = new Error(`${rpcDescription(code)}${code === undefined ? "; code unavailable" : ` (JSON-RPC ${code})`}`, { cause: original });
  error.name = "ResponseError";
  Object.defineProperty(error, metadata, { value: { method: methods.has(method) ? method : "other", code } });
  return error;
}

export function semanticFailureCategory(error) {
  for (let depth = 0; depth < 4 && error; depth++, error = data(error, "cause")) {
    if (data(error, metadata)) return "language_server_request_failed";
    const message = data(error, "message");
    if (typeof message === "string" && SAFE_SEMANTIC_FAILURES.has(message)) return message;
  }
  return "other";
}
const nativeStackGetter = Object.getOwnPropertyDescriptor(new Error(), "stack")?.get;
function frames(error) {
  try {
    if (!(error instanceof Error)) return [];
    const name = data(error, "name"), message = data(error, "message");
    if (typeof name !== "string" || typeof message !== "string" || name.length > 128 || message.length > 4096) return [];
    let stack = data(error, "stack");
    if (stack === undefined && nativeStackGetter && Object.getOwnPropertyDescriptor(error, "stack")?.get === nativeStackGetter) stack = nativeStackGetter.call(error);
    const prefix = `${name}: ${message}`;
    if (typeof stack !== "string" || !stack.startsWith(prefix)) return [];
    return stack.slice(prefix.length, prefix.length + 8192).split("\n").flatMap(line => {
      const match = /\/([^/\s():]+\.mjs):(\d+):(\d+)\)?$/.exec(line);
      if (!match || !files.has(match[1]) || !integer(Number(match[2])) || !integer(Number(match[3])) || Number(match[2]) < 1 || Number(match[3]) < 1) return [];
      return [{ file: match[1], line: Number(match[2]), column: Number(match[3]) }];
    }).slice(0, 2);
  } catch { return []; }
}

export function semanticFailureDiagnostic(error, phase) {
  const nodes = [], seen = new Set();
  const visit = (value, parent, relation, index) => {
    if (nodes.length >= 4 || (typeof value === "object" && value !== null && seen.has(value))) return;
    if (typeof value === "object" && value !== null) seen.add(value);
    const rpc = data(value, metadata), name = data(value, "name"), message = data(value, "message"), nativeCode = data(value, "code");
    const node = {
      type: typeof name === "string" && names.has(name) ? name : "UnknownThrownValue",
      reason: rpc ? "rpc_error" : typeof message === "string" && reasons.has(message) ? message : nativeCodes.has(nativeCode) ? "native_error" : "detail_omitted",
      phase: rpc ? "lsp.response" : phase,
      ...(parent === undefined ? {} : { parent, relation, ...(index === undefined ? {} : { index }) }),
      ...(rpc ? { method: rpc.method, ...(rpc.code === undefined ? {} : { rpc_code: rpc.code }) } : {}),
      ...(nativeCodes.has(nativeCode) ? { native_code: nativeCode } : {}),
      frames: frames(value),
    };
    const at = nodes.length;
    nodes.push(node);
    // The original JSON-RPC response stays a local cause, not a diagnostic graph.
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

const keys = (value, allowed) => typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).every(key => allowed.includes(key) && Object.getOwnPropertyDescriptor(value, key)?.get === undefined && Object.getOwnPropertyDescriptor(value, key)?.set === undefined);
export function decodeSemanticFailure(value) {
  try {
    if (!keys(value, ["version", "category", "phase", "incomplete", "omitted", "nodes"]) || value.version !== 1 ||
      !(SAFE_SEMANTIC_FAILURES.has(value.category) || value.category === "other") || !phases.has(value.phase) || value.incomplete !== true || value.omitted !== "untrusted_error_text_data_and_source" ||
      !Array.isArray(value.nodes) || value.nodes.length < 1 || value.nodes.length > 4) return undefined;
    const errors = [];
    for (const [index, node] of value.nodes.entries()) {
      if (!keys(node, ["type", "reason", "phase", "parent", "relation", "index", "method", "rpc_code", "native_code", "frames"]) ||
        !names.has(node.type) || !reasons.has(node.reason) || !phases.has(node.phase) ||
        (index === 0 ? node.parent !== undefined || node.relation !== undefined || node.index !== undefined : !Number.isInteger(node.parent) || node.parent < 0 || node.parent >= index || !["cause", "aggregate"].includes(node.relation)) ||
        (node.index !== undefined && (!Number.isInteger(node.index) || node.index < 0 || node.index > 1)) ||
        (node.method !== undefined && !methods.has(node.method)) || (node.rpc_code !== undefined && !integer(node.rpc_code)) ||
        (node.native_code !== undefined && !nativeCodes.has(node.native_code)) || !Array.isArray(node.frames) || node.frames.length > 2) return undefined;
      for (const frame of node.frames) if (!keys(frame, ["file", "line", "column"]) || !files.has(frame.file) || !integer(frame.line) || frame.line < 1 || !integer(frame.column) || frame.column < 1) return undefined;
      const message = node.reason === "rpc_error" ? `${rpcDescription(node.rpc_code)}${node.rpc_code === undefined ? "; code unavailable" : ` (JSON-RPC ${node.rpc_code})`}` : node.reason === "native_error" ? `Semantic native operation failed (${node.native_code})` : node.reason === "detail_omitted" ? "Semantic error detail omitted because it may contain source" : node.reason.replaceAll("_", " ");
      const error = new Error(message);
      error.name = node.type;
      Object.assign(error, { phase: `semantic.sidecar.${node.phase}`, ...(node.method ? { operation: node.method } : {}), ...(node.rpc_code === undefined ? {} : { code: node.rpc_code }), ...(node.native_code ? { code: node.native_code } : {}) });
      error.stack = `${error.name}: ${error.message}\n${node.frames.map(frame => `    at semantic_sidecar (file:///opt/vibeeasy-code-intelligence/${frame.file}:${frame.line}:${frame.column})`).join("\n")}`;
      errors.push(error);
      if (node.parent !== undefined) {
        if (node.relation === "cause") errors[node.parent].cause = error;
        else Object.defineProperty(errors[node.parent], "errors", { configurable: true, value: [...(data(errors[node.parent], "errors") ?? []), error] });
      }
    }
    return errors[0];
  } catch { return undefined; }
}
