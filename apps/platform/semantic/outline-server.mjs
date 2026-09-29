import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { normalizeLocations } from "./locations.mjs";

const ROOT = "/workspace/project";
const PORT = Number(process.argv[3]);
const READY_TIMEOUT_MS = Number(process.argv[4]);
const MAX_SYMBOLS = Number(process.argv[5]);
const MAX_NAME_LENGTH = Number(process.argv[6]);
const MAX_FILE_BYTES = Number(process.argv[7]);
const MAX_LOCATIONS = Number(process.argv[8]);
const MAX_FRAME_BYTES = 8 * 1024 * 1024;
const SYMBOL_KINDS = ["file", "module", "namespace", "package", "class", "method", "property", "field", "constructor", "enum", "interface", "function", "variable", "constant", "string", "number", "boolean", "array", "object", "key", "null", "enum_member", "struct", "event", "operator", "type_parameter"];
const SERVER = "/opt/vibeeasy-code-intelligence/node_modules/typescript-language-server/lib/cli.mjs";
const generation = process.argv[2];

if (!generation || !/^[a-f0-9-]{36}$/.test(generation) ||
    ![PORT, READY_TIMEOUT_MS, MAX_SYMBOLS, MAX_NAME_LENGTH, MAX_FILE_BYTES, MAX_LOCATIONS]
      .every((value) => Number.isSafeInteger(value) && value > 0)) process.exit(2);

const pending = new Map();
let nextId = 1;
let buffer = Buffer.alloc(0);
let selectedVersion;
let selectedVersionResolve;
const selectedVersionReady = new Promise((resolve) => { selectedVersionResolve = resolve; });
let projectLoading = false;
let projectLoadStarted = false;
let projectReadyOnce = false;
let projectProgressToken;
let projectReady;
let projectReadyResolve;
let projectReadyReject;
let languageServer;
let initialized;
let activeTsserverPath;
let unavailable;
let chain = Promise.resolve();

async function currentVersionMatches() {
  try {
    const packageFile = await realpath(resolve(ROOT, "node_modules/typescript/package.json"));
    if (!packageFile.startsWith(`${ROOT}${sep}`)) return false;
    const pkg = JSON.parse(await readFile(packageFile, "utf8"));
    const serverPath = await realpath(resolve(ROOT, "node_modules/typescript/lib/tsserver.js"));
    return pkg.version === initialized?.version && serverPath === activeTsserverPath;
  } catch { return false; }
}

function resetProjectBarrier() {
  projectLoadStarted = false;
  projectLoading = false;
  projectReady = new Promise((resolve, reject) => {
    projectReadyResolve = resolve;
    projectReadyReject = reject;
  });
}

function fail(error) {
  unavailable = error;
  projectReadyReject?.(error);
  for (const { reject } of pending.values()) reject(error);
  pending.clear();
}

function send(message) {
  if (!languageServer || languageServer.exitCode !== null || unavailable) {
    throw unavailable ?? new Error("language_server_stopped");
  }
  const body = Buffer.from(JSON.stringify(message));
  languageServer.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
  languageServer.stdin.write(body);
}

function request(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    try { send({ jsonrpc: "2.0", id, method, params }); }
    catch (error) { pending.delete(id); reject(error); }
  });
}

function receive(message) {
  if (typeof message.id === "number" && !message.method) {
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error("language_server_request_failed"));
    else waiter.resolve(message.result);
    return;
  }
  if (typeof message.id === "number" && message.method) {
    send({ jsonrpc: "2.0", id: message.id, result: message.method === "workspace/configuration" ? [] : null });
    return;
  }
  if (message.method === "$/typescriptVersion") {
    selectedVersion = message.params;
    selectedVersionResolve();
  }
  if (message.method === "$/progress") {
    const kind = message.params?.value?.kind;
    if (kind === "begin" &&
        message.params.value.title?.startsWith("Initializing JS/TS language features")) {
      if (projectReadyOnce) resetProjectBarrier();
      projectLoadStarted = true;
      projectLoading = true;
      projectProgressToken = message.params.token;
    }
    if (kind === "end" && projectLoading && message.params.token === projectProgressToken) {
      projectLoading = false;
      projectProgressToken = undefined;
      projectReadyOnce = true;
      projectReadyResolve?.();
    }
  }
}

function parseFrames(chunk) {
  buffer = Buffer.concat([buffer, chunk]);
  if (buffer.length > MAX_FRAME_BYTES) throw new Error("language_server_output_limit");
  for (;;) {
    const end = buffer.indexOf("\r\n\r\n");
    if (end < 0) return;
    const header = buffer.subarray(0, end).toString("ascii");
    const length = Number(/(?:^|\r\n)Content-Length: (\d+)/i.exec(header)?.[1]);
    if (!Number.isSafeInteger(length) || length < 0 || length > MAX_FRAME_BYTES) throw new Error("language_server_frame_invalid");
    if (buffer.length < end + 4 + length) return;
    const body = buffer.subarray(end + 4, end + 4 + length);
    buffer = buffer.subarray(end + 4 + length);
    receive(JSON.parse(body.toString("utf8")));
  }
}

async function withTimeout(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("project_load_timeout")), ms); }),
    ]);
  } finally { clearTimeout(timer); }
}

async function start() {
  const packageFile = await realpath(resolve(ROOT, "node_modules/typescript/package.json"));
  if (!packageFile.startsWith(`${ROOT}${sep}`)) throw new Error("workspace_typescript_outside_project");
  const packageJson = JSON.parse(await readFile(packageFile, "utf8"));
  const tsserverPath = await realpath(resolve(ROOT, "node_modules/typescript/lib/tsserver.js"));
  if (!tsserverPath.startsWith(`${ROOT}${sep}`)) throw new Error("workspace_tsserver_outside_project");
  activeTsserverPath = tsserverPath;
  languageServer = spawn(process.execPath, [SERVER, "--stdio", "--log-level", "1"], {
    cwd: ROOT,
    stdio: ["pipe", "pipe", "ignore"],
    env: { ...process.env, TSS_LOG: "-level off" },
  });
  languageServer.stdout.on("data", (chunk) => { try { parseFrames(chunk); } catch (error) { fail(error); languageServer.kill(); } });
  languageServer.on("error", fail);
  languageServer.on("exit", () => fail(new Error("language_server_stopped")));
  await withTimeout(request("initialize", {
    processId: process.pid,
    rootUri: pathToFileURL(ROOT).href,
    workspaceFolders: [{ uri: pathToFileURL(ROOT).href, name: "project" }],
    capabilities: { window: { workDoneProgress: true }, textDocument: { documentSymbol: { hierarchicalDocumentSymbolSupport: true } } },
    initializationOptions: {
      disableAutomaticTypingAcquisition: true,
      tsserver: { path: tsserverPath, logVerbosity: "off", trace: "off", useSyntaxServer: "never" },
    },
  }), READY_TIMEOUT_MS);
  send({ jsonrpc: "2.0", method: "initialized", params: {} });
  await withTimeout(selectedVersionReady, READY_TIMEOUT_MS);
  // The notification is sent during initialization; only explicit local selection is accepted.
  if (selectedVersion?.source !== "user-setting" || selectedVersion.version !== packageJson.version) {
    throw new Error("workspace_typescript_version_mismatch");
  }
  initialized = { version: packageJson.version, source: "workspace" };
}

function normalizeSymbols(nodes, path) {
  const symbols = [];
  const stack = Array.isArray(nodes) ? [{ nodes, index: 0, container: null }] : [];
  let truncated = false;
  while (stack.length) {
    if (symbols.length >= MAX_SYMBOLS) { truncated = true; break; }
    const frame = stack[stack.length - 1];
    if (frame.index >= frame.nodes.length) { stack.pop(); continue; }
    const node = frame.nodes[frame.index++];
    const container = frame.container;
    if (!node || typeof node.name !== "string" || !Number.isInteger(node.kind)) continue;
    if (node.location?.uri && node.location.uri !== pathToFileURL(resolve(ROOT, path)).href) throw new Error("outside_workspace_symbol");
    const range = node.range ?? node.location?.range;
    if (!range?.start || !range?.end) continue;
    const name = node.name.slice(0, MAX_NAME_LENGTH);
    const position = (p) => ({ line: p.line + 1, character: p.character + 1 });
    symbols.push({ name, kind: SYMBOL_KINDS[node.kind - 1] ?? "other", container, range: { start: position(range.start), end: position(range.end) } });
    if (Array.isArray(node.children)) {
      stack.push({ nodes: node.children, index: 0, container: name });
    }
  }
  return { path, symbols, truncated };
}

async function query(kind, inputPath, line, character) {
  if (!await currentVersionMatches()) throw new Error("workspace_typescript_changed");
  if (typeof inputPath !== "string" || !inputPath || inputPath.startsWith("/") || inputPath.includes("\\") || inputPath.includes("\0")) throw new Error("invalid_path");
  const candidate = resolve(ROOT, inputPath);
  const actual = await realpath(candidate);
  const relativePath = relative(ROOT, actual);
  if (!relativePath || relativePath.startsWith(`..${sep}`) || relativePath === ".." || relativePath.startsWith("/")) throw new Error("invalid_path");
  if (!/\.(tsx?|jsx?)$/.test(relativePath)) throw new Error("unsupported_path");
  if ((await stat(actual)).size > MAX_FILE_BYTES) throw new Error("file_too_large");
  if (kind !== "outline" && (!Number.isSafeInteger(line) || line < 1 || !Number.isSafeInteger(character) || character < 1)) throw new Error("invalid_position");
  const contents = await readFile(actual);
  if (contents.length > MAX_FILE_BYTES) throw new Error("file_too_large");
  const uri = pathToFileURL(actual).href;
  if (!projectReadyOnce) resetProjectBarrier();
  send({ jsonrpc: "2.0", method: "textDocument/didOpen", params: {
    textDocument: { uri, languageId: relativePath.endsWith("x") ? (relativePath.endsWith("tsx") ? "typescriptreact" : "javascriptreact") : (relativePath.endsWith("ts") ? "typescript" : "javascript"), version: 1, text: contents.toString("utf8") },
  } });
  try {
    // tsserver's configured-project load progress is the readiness signal.
    if (!projectReadyOnce || projectLoading) await withTimeout(projectReady, READY_TIMEOUT_MS);
    if (!projectReadyOnce || projectLoading) throw new Error("project_not_ready");
    const raw = await withTimeout(request(
      kind === "outline" ? "textDocument/documentSymbol" : kind === "definition" ? "textDocument/definition" : "textDocument/references",
      kind === "outline" ? { textDocument: { uri } } : {
        textDocument: { uri }, position: { line: line - 1, character: character - 1 },
        ...(kind === "references" ? { context: { includeDeclaration: true } } : {}),
      },
    ), READY_TIMEOUT_MS);
    return kind === "outline" ? normalizeSymbols(raw, relativePath) : await withTimeout(normalizeLocations(raw, ROOT, MAX_LOCATIONS), READY_TIMEOUT_MS);
  } catch (error) {
    if (error?.message === "project_load_timeout") {
      fail(error);
      languageServer?.kill();
    }
    throw error;
  } finally {
    try { send({ jsonrpc: "2.0", method: "textDocument/didClose", params: { textDocument: { uri } } }); }
    catch { /* The process is already unavailable. */ }
  }
}


try { await start(); } catch (error) { fail(error); }

createServer(async (req, res) => {
  const reply = (status, value) => {
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(value));
  };
  if (req.method === "GET" && req.url === "/health") return reply(200, { generation, ready: !unavailable && await currentVersionMatches(), ...initialized });
  if (req.method !== "POST" || !["/outline", "/definition", "/references"].includes(req.url)) return reply(404, { error: "not_found" });
  let bytes = 0;
  const chunks = [];
  req.on("data", (chunk) => {
    bytes += chunk.length;
    if (bytes > 4096) req.destroy();
    else chunks.push(chunk);
  });
  req.on("end", () => {
    chain = chain.catch(() => {}).then(async () => {
      if (unavailable) return reply(503, { error: "semantic_unavailable" });
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        return reply(200, await query(req.url.slice(1), body.path, body.line, body.character));
      } catch (error) {
        const code = error?.message;
        return reply(["invalid_path", "unsupported_path", "file_too_large", "invalid_position"].includes(code) ? 400 : 503,
          { error: ["invalid_path", "unsupported_path", "file_too_large", "invalid_position"].includes(code) ? code : "semantic_unavailable" });
      }
    });
  });
}).listen(PORT, "0.0.0.0");
