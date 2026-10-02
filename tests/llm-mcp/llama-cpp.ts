import { type ChildProcess, execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, realpath, stat } from "node:fs/promises";
import { createServer } from "node:net";
import { basename, isAbsolute, relative, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { parseChat } from "./assertions.js";
import {
  CLI_TIMEOUT_MS,
  CONTEXT_LENGTH,
  HEALTH_POLL_MS,
  HEALTH_TIMEOUT_MS,
  MAX_RESPONSE_BYTES,
  MAX_SERVER_LOG_BYTES,
  MODEL_ALIAS,
  REQUEST_TIMEOUT_MS,
  SHUTDOWN_TIMEOUT_MS,
  STARTUP_TIMEOUT_MS,
} from "./config.js";

const exec = promisify(execFile);
export async function boundedText(response: Response): Promise<string> {
  if (!response.body) throw new Error("Local API returned no body");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES)
        throw new Error("Local API response exceeded test byte budget");
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}
export async function boundedJson(response: Response): Promise<unknown> {
  const text = await boundedText(response);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Local API returned malformed JSON (body suppressed)");
  }
}

/** No retries: a lost response must never replay a scenario's mutations. */
export async function inferenceRequest(
  port: number,
  body: unknown,
  fetchFn = fetch,
  signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS),
): Promise<unknown> {
  const response = await fetchFn(
    `http://127.0.0.1:${port}/v1/chat/completions`,
    {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    },
  ).catch(() => {
    throw new Error(
      "Local inference disconnected or timed out; no request was retried.",
    );
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(
      `Local inference HTTP ${response.status}; response suppressed.`,
    );
  }
  return boundedJson(response);
}

export async function preflightModel(path: string) {
  const resolved = await realpath(resolve(path)).catch(() => {
    throw new Error(
      "Model path missing or unreadable; explicitly download Qwen GGUF and supply --model-path.",
    );
  });
  const readable = await stat(resolved)
    .then(async (info) => {
      if (!info.isFile()) return false;
      await access(resolved, 4);
      return true;
    })
    .catch(() => false);
  if (!readable)
    throw new Error("Model path must be a regular readable GGUF file");
  const root = await realpath(process.cwd());
  // Check the requested spelling and the real target independently (symlinks).
  for (const candidate of [resolve(path), resolved]) {
    const local = relative(root, candidate);
    if (local === ".." || local.startsWith("../") || isAbsolute(local))
      continue;
    try {
      await exec("git", ["check-ignore", "--quiet", "--", candidate]);
    } catch {
      throw new Error(
        "Repository-local model must be explicitly gitignored; prefer an external model path.",
      );
    }
  }
  return resolved;
}
export async function serverVersion(signal?: AbortSignal) {
  try {
    const output = await exec("llama-server", ["--version"], {
      timeout: CLI_TIMEOUT_MS,
      maxBuffer: MAX_SERVER_LOG_BYTES,
      signal,
      env: { PATH: process.env.PATH } as unknown as NodeJS.ProcessEnv,
    });
    return (output.stdout + output.stderr).trim();
  } catch {
    throw new Error(
      "llama-server missing or version preflight failed; install manually with brew install llama.cpp (https://github.com/ggml-org/llama.cpp/blob/master/docs/install.md).",
    );
  }
}
async function freePort() {
  const server = createServer();
  await new Promise<void>((ok, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", ok);
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  await new Promise<void>((ok, fail) =>
    server.close((error) => (error ? fail(error) : ok())),
  );
  if (!port) throw new Error("Could not select loopback inference port");
  return port;
}
export function serverArgs(model: string, port: number) {
  return [
    "--model",
    model,
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--alias",
    MODEL_ALIAS,
    "--ctx-size",
    String(CONTEXT_LENGTH),
    "--parallel",
    "1",
    "--jinja",
    "--n-gpu-layers",
    "99",
    "--offline",
    "--cors-origins",
    "",
    "--no-webui",
    "--log-colors",
    "off",
  ];
}

/** Only this object’s child handle can be terminated; never discover/reuse foreign servers. */
export class LlamaCppLifecycle {
  port = 0;
  private child?: ChildProcess;
  private acquired = false;
  private exited?: Promise<void>;
  private dead = false;
  private logs = Buffer.alloc(0);
  constructor(
    private readonly dependencies: {
      spawn: (args: string[]) => ChildProcess;
      version: (signal?: AbortSignal) => Promise<string>;
      fetch: typeof fetch;
      startupMs: number;
      shutdownMs: number;
    } = {
      spawn: (args: string[]) =>
        spawn("llama-server", args, {
          stdio: ["ignore", "pipe", "pipe"],
          // Do not inherit provider tokens, DB credentials, or llama argument overrides.
          env: { PATH: process.env.PATH } as unknown as NodeJS.ProcessEnv,
        }),
      version: serverVersion,
      fetch: fetch,
      startupMs: STARTUP_TIMEOUT_MS,
      shutdownMs: SHUTDOWN_TIMEOUT_MS,
    },
  ) {}

  async start(path: string, signal = new AbortController().signal) {
    if (this.acquired) throw new Error("Inference child already acquired");
    this.acquired = true;
    const model = await preflightModel(path);
    signal.throwIfAborted();
    const version = await this.dependencies.version(signal);
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(model)) {
      signal.throwIfAborted();
      hash.update(chunk);
    }
    this.port = await freePort();
    signal.throwIfAborted();
    const started = Date.now();
    this.child = this.dependencies.spawn(serverArgs(model, this.port));
    this.dead = false;
    this.exited = new Promise<void>((ok) => {
      const exit = () => {
        this.dead = true;
        ok();
      };
      this.child?.once("exit", exit);
      this.child?.once("error", exit);
    });
    let listening = false;
    const capture = (chunk: Buffer) => {
      // Retain only a bounded tail while draining the pipes.
      const tail = chunk.subarray(
        Math.max(0, chunk.length - MAX_SERVER_LOG_BYTES),
      );
      this.logs = Buffer.concat([this.logs, tail]).subarray(
        -MAX_SERVER_LOG_BYTES,
      );
      listening ||= this.logs
        .toString("utf8")
        .includes(`listening on http://127.0.0.1:${this.port}`);
    };
    this.child?.stdout?.on("data", capture);
    this.child?.stderr?.on("data", capture);
    const deadline = AbortSignal.any([
      signal,
      AbortSignal.timeout(this.dependencies.startupMs),
    ]);
    try {
      for (;;) {
        deadline.throwIfAborted();
        if (this.dead)
          throw new Error("Inference server exited during model loading");
        let response: Response | undefined;
        try {
          response = await this.dependencies.fetch(
            `http://127.0.0.1:${this.port}/health`,
            {
              signal: AbortSignal.any([
                deadline,
                AbortSignal.timeout(HEALTH_TIMEOUT_MS),
              ]),
              redirect: "error",
            },
          );
        } catch {
          deadline.throwIfAborted();
        }
        if (response?.status === 200) {
          const health = await boundedJson(response);
          if (
            typeof health !== "object" ||
            health === null ||
            !("status" in health) ||
            health.status !== "ok"
          )
            throw new Error("Invalid inference health response");
          if (this.dead) throw new Error("Inference child exited at readiness");
          // Health alone could belong to a process winning the free-port race.
          // Pinned llama.cpp emits this only after its own successful bind/load.
          if (listening) break;
          await delay(HEALTH_POLL_MS, undefined, { signal: deadline });
          continue;
        }
        if (response) {
          await response.body?.cancel();
          if (response.status !== 503)
            throw new Error(`Inference health HTTP ${response.status}`);
        }
        await delay(HEALTH_POLL_MS, undefined, { signal: deadline });
      }
    } catch {
      const log = this.logs.toString("utf8");
      const category = /out of memory|failed to allocate/i.test(log)
        ? "memory allocation"
        : /address already in use|bind.*fail|couldn.t bind/i.test(log)
          ? "port collision"
          : /template.*error|failed.*model|error loading/i.test(log)
            ? "model/template load"
            : this.dead
              ? "child exited"
              : signal.aborted
                ? "interrupted"
                : "readiness deadline/protocol";
      await this.close();
      throw new Error(
        `llama.cpp startup failed: ${category}; server values suppressed. No fallback or restart.`,
      );
    }
    const handler =
      this.logs.toString("utf8").match(/Chat format:\s*([\w-]+)/i)?.[1] ??
      "not reported";
    return {
      version,
      model: basename(model),
      sha256: hash.digest("hex"),
      context: CONTEXT_LENGTH,
      handler,
      startup_ms: Date.now() - started,
    };
  }

  async probe(signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)) {
    signal = AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
    const messages: Record<string, unknown>[] = [
      {
        role: "user",
        content:
          "Call echo_value with value 7 once, then acknowledge its result.",
      },
    ];
    const body = {
      model: MODEL_ALIAS,
      messages,
      temperature: 0,
      max_tokens: 256,
      stream: false,
      tools: [
        {
          type: "function",
          function: {
            name: "echo_value",
            description: "Echo a number",
            parameters: {
              type: "object",
              properties: { value: { type: "integer" } },
              required: ["value"],
              additionalProperties: false,
            },
          },
        },
      ],
    };
    const response = parseChat(
      await inferenceRequest(this.port, body, this.dependencies.fetch, signal),
    );
    const call = response.calls[0];
    if (response.calls.length !== 1 || call?.function.name !== "echo_value")
      throw new Error("Structured tool-call probe failed; no prose repair");
    let args: unknown;
    try {
      args = JSON.parse(call.function.arguments);
    } catch {
      throw new Error("Probe arguments malformed; no repair");
    }
    if (JSON.stringify(args) !== '{"value":7}')
      throw new Error("Probe arguments differ from requested value");
    messages.push(response.message, {
      role: "tool",
      tool_call_id: call.id,
      content: '{"value":7}',
    });
    const second = parseChat(
      await inferenceRequest(this.port, body, this.dependencies.fetch, signal),
    );
    if (second.calls.length)
      throw new Error("Probe repeated tool call after result");
    console.log(
      JSON.stringify({
        event: "inference.probe",
        tool: call.function.name,
        arguments_encoding: "string",
        second_turn: "accepted",
      }),
    );
  }

  async close() {
    if (!this.child) return;
    const child = this.child;
    const wait = async () => {
      const timer = new AbortController();
      try {
        return await Promise.race([
          this.exited?.then(() => true),
          delay(this.dependencies.shutdownMs, false, { signal: timer.signal }),
        ]);
      } finally {
        timer.abort();
      }
    };
    if (!this.dead) {
      child.kill("SIGTERM");
      if (!(await wait())) {
        child.kill("SIGKILL");
        if (!(await wait()))
          throw new Error(
            "Owned llama-server did not exit after SIGKILL; inspect owned child",
          );
      }
    }
    this.child = undefined;
    this.logs = Buffer.alloc(0);
  }
}
