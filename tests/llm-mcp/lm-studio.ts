import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import {
  CLI_TIMEOUT_MS,
  CONTEXT_LENGTH,
  MAX_RESPONSE_BYTES,
  REQUEST_TIMEOUT_MS,
  SERVER_PORT,
} from "./config.js";

const exec = promisify(execFile);
export async function runLms(args: string[]): Promise<string> {
  try {
    return (
      await exec("lms", args, {
        timeout: CLI_TIMEOUT_MS,
        maxBuffer: MAX_RESPONSE_BYTES,
      })
    ).stdout;
  } catch (error) {
    // execFile errors contain stdout/stderr; never propagate those into Vitest.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(
        "Install LM Studio/llmster 0.4+ and put lms on PATH: https://lmstudio.ai/docs/developer/core/headless",
      );
    }
    throw new Error(
      `LM Studio CLI ${args[0]} ${args[1] ?? ""} failed or exceeded ${CLI_TIMEOUT_MS}ms; inspect lms status before retrying.`,
    );
  }
}

export async function boundedText(response: Response): Promise<string> {
  if (!response.body) throw new Error("LM Studio returned no body");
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

export async function lmRequest(
  port: number,
  token: string | undefined,
  path: string,
  body?: unknown,
  fetchFn = fetch,
  signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS),
) {
  const endpoint =
    path === "chat/completions" ? `/v1/${path}` : `/api/v1/${path}`;
  const response = await fetchFn(`http://127.0.0.1:${port}${endpoint}`, {
    method: body === undefined ? "GET" : "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal,
  }).catch(() => {
    throw new Error(
      `LM Studio ${path} disconnected or exceeded ${REQUEST_TIMEOUT_MS}ms; no request was retried.`,
    );
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(
      response.status === 401 || response.status === 403
        ? "LM Studio requires an API token: provide LM_API_TOKEN."
        : `LM Studio ${path} HTTP ${response.status}; check installed runtime/model custom-tool support. Response suppressed.`,
    );
  }
  return boundedJson(response);
}

const DaemonSchema = z.object({
  status: z.enum(["running", "not-running"]),
  pid: z.number().optional(),
  version: z.string().optional(),
});
const ServerSchema = z.object({
  running: z.boolean(),
  port: z.number().int().min(1).max(65535).optional(),
});
const ModelsSchema = z.object({
  models: z.array(
    z.object({
      type: z.string(),
      key: z.string(),
      format: z.string().nullable().optional(),
      quantization: z
        .object({ name: z.string().nullable() })
        .nullable()
        .optional(),
      loaded_instances: z.array(
        z.object({
          id: z.string(),
          config: z.object({ context_length: z.number() }),
        }),
      ),
    }),
  ),
});

function shape<T>(schema: z.ZodType<T>, input: unknown, label: string): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new Error(
      `Unsupported LM Studio ${label} shape; update the harness against official documentation (values suppressed).`,
    );
  return parsed.data;
}

/** One exclusive harness run; only successfully acquired resources are released. */
export class LmStudioLifecycle {
  private daemonPid: number | undefined;
  private ownsServer = false;
  private ownedModel: string | undefined;
  port = SERVER_PORT;
  model = "";
  constructor(
    private readonly cli = runLms,
    private readonly request = lmRequest,
  ) {}

  private async daemon() {
    return shape(
      DaemonSchema,
      JSON.parse(await this.cli(["daemon", "status", "--json"])),
      "daemon status",
    );
  }
  private async server() {
    return shape(
      ServerSchema,
      JSON.parse(await this.cli(["server", "status", "--json", "--quiet"])),
      "server status",
    );
  }
  private async models(token?: string) {
    return shape(
      ModelsSchema,
      await this.request(this.port, token, "models"),
      "models",
    ).models;
  }

  async start(key: string, token?: string) {
    const version = (await this.cli(["--version"])).trim();
    let daemon = await this.daemon();
    if (daemon.status === "not-running") {
      // llmster 0.0.25+1 prefixes daemon-up JSON with a startup message.
      // Inspect the machine-readable status instead of parsing mixed stdout.
      await this.cli(["daemon", "up", "--json"]);
      daemon = await this.daemon();
      if (daemon.status !== "running" || !daemon.pid)
        throw new Error("llmster did not report a running owned daemon");
      this.daemonPid = daemon.pid;
    }
    const server = await this.server();
    if (server.running) {
      if (!server.port)
        throw new Error("Running LM Studio server omitted port");
      this.port = server.port;
    } else {
      await this.cli([
        "server",
        "start",
        "--port",
        String(this.port),
        "--bind",
        "127.0.0.1",
      ]);
      this.ownsServer = true;
      const started = await this.server();
      if (!started.running || started.port !== this.port)
        throw new Error(
          "Owned LM Studio localhost server did not become ready",
        );
    }
    const installed = (await this.models(token)).find(
      (model) => model.type === "llm" && model.key === key,
    );
    if (!installed)
      throw new Error(`Model absent. Download manually: lms get ${key}`);
    const loaded = installed.loaded_instances.find(
      (instance) => instance.config.context_length >= CONTEXT_LENGTH,
    );
    if (installed.loaded_instances.length && !loaded)
      throw new Error(
        `Pre-existing model context is smaller than ${CONTEXT_LENGTH}; configure it manually before this run.`,
      );
    if (loaded) this.model = loaded.id;
    else {
      const identifier = `vibeeasy-mcp-${randomUUID()}`;
      // Reserve only this unique instance for cleanup, including uncertain load outcomes.
      this.ownedModel = identifier;
      const estimate = await this.cli([
        "load",
        key,
        "--context-length",
        String(CONTEXT_LENGTH),
        "--estimate-only",
      ]);
      const memory =
        [
          ...estimate.matchAll(
            /Estimated (GPU|Total) Memory:\s*(\d+(?:\.\d+)?)\s*(GB|MB)/g,
          ),
        ]
          .map((match) => `${match[1]}=${match[2]}${match[3]}`)
          .join(", ") || "estimate unavailable";
      console.log(
        JSON.stringify({
          model: key,
          context: CONTEXT_LENGTH,
          memory_estimate: memory,
        }),
      );
      try {
        await this.cli([
          "load",
          key,
          "--identifier",
          identifier,
          "--context-length",
          String(CONTEXT_LENGTH),
          "--gpu",
          "max",
        ]);
      } catch {
        throw new Error(
          `Model load failed or outcome unknown: ${key}, context ${CONTEXT_LENGTH}, ${memory}; inspect lms ps before retrying. No fallback model selected.`,
        );
      }
      const observed = (await this.models(token))
        .find((model) => model.key === key)
        ?.loaded_instances.find((instance) => instance.id === identifier);
      if (!observed || observed.config.context_length < CONTEXT_LENGTH)
        throw new Error(
          "Owned model load was not independently observed; inspect lms ps",
        );
      this.model = identifier;
    }
    return {
      cli: version,
      daemon: daemon.version ?? "not reported",
      model: key,
      instance: this.model,
      context: CONTEXT_LENGTH,
      loadedContext: loaded?.config.context_length ?? CONTEXT_LENGTH,
      format: installed.format,
      quantization: installed.quantization?.name,
    };
  }

  async close(token?: string) {
    const failures: string[] = [];
    const attempt = async (label: string, action: () => Promise<void>) => {
      try {
        await action();
      } catch {
        failures.push(label);
      }
    };
    if (this.ownedModel)
      await attempt("model", async () => {
        const id = this.ownedModel;
        if (
          (await this.models(token)).some((model) =>
            model.loaded_instances.some((instance) => instance.id === id),
          )
        )
          await this.cli(["unload", id as string]);
        this.ownedModel = undefined;
      });
    if (this.ownsServer)
      await attempt("server", async () => {
        const status = await this.server();
        if (status.running && status.port === this.port)
          await this.cli(["server", "stop"]);
        this.ownsServer = false;
      });
    if (this.daemonPid)
      await attempt("daemon", async () => {
        const status = await this.daemon();
        if (status.status === "running" && status.pid === this.daemonPid)
          await this.cli(["daemon", "down"]);
        this.daemonPid = undefined;
      });
    if (failures.length)
      throw new Error(
        `LM Studio owned cleanup requires inspection: ${failures.join(", ")}`,
      );
  }

  async restartOwnedServer(): Promise<boolean> {
    if (!this.ownsServer) return false;
    const current = await this.server();
    if (!current.running || current.port !== this.port)
      throw new Error(
        "Owned server identity changed; persistence restart refused",
      );
    await this.cli(["server", "stop"]);
    await this.cli([
      "server",
      "start",
      "--port",
      String(this.port),
      "--bind",
      "127.0.0.1",
    ]);
    const restarted = await this.server();
    if (!restarted.running || restarted.port !== this.port)
      throw new Error("Owned server restart did not become ready");
    return true;
  }
}
