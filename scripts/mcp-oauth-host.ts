import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getDerivedCoordinates, getEnvironmentConfig } from "@vibeeasy/config";
import { ProjectsListResultSchema } from "@vibeeasy/contracts";
import { z } from "zod";

export const INSPECTOR_VERSION = "2.9.0";
// Local acceptance budgets, not product/runtime settings.
export const HOST_BOUNDS = {
  processTimeoutMs: 120_000,
  authorizationTimeoutMs: 600_000,
  shutdownTimeoutMs: 2_000,
  outputBytes: 1_048_576,
} as const;
export const DEVELOPMENT_MCP_URL = getDerivedCoordinates(
  getEnvironmentConfig("development"),
).mcpResourceUrl;
const CALLBACK_URL = "http://127.0.0.1:6276/oauth/callback";

export interface InspectorResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

export function inspectorEnvironment(
  root: string,
  secretKey: string,
  inherited: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv {
  // Exclude ambient Inspector auth/config/debug settings and unrelated credentials.
  const env: NodeJS.ProcessEnv = {};
  for (const key of [
    "PATH",
    "HOME",
    "USERPROFILE",
    "TMPDIR",
    "TMP",
    "TEMP",
    "SystemRoot",
    "PNPM_HOME",
    "COREPACK_HOME",
    "XDG_CACHE_HOME",
  ]) {
    if (inherited[key] !== undefined) env[key] = inherited[key];
  }
  return {
    ...env,
    MCP_STORAGE_DIR: root,
    MCP_INSPECTOR_OAUTH_STATE_PATH: join(root, "oauth.json"),
    MCP_CLIENT_CONFIG_PATH: join(root, "client.json"),
    MCP_INSPECTOR_SECRET_STORE: "file",
    MCP_INSPECTOR_SECRET_FILE: join(root, "secrets.json"),
    MCP_INSPECTOR_SECRET_KEY: secretKey,
    MCP_INSPECTOR_PERSIST_TOKENS: "all",
    MCP_AUTO_OPEN_ENABLED: "false",
    NO_COLOR: "1",
  };
}

export async function runInspector(
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
  interactive = false,
): Promise<InspectorResult> {
  return runHostProcess(
    "corepack",
    [
      "pnpm",
      "--silent",
      "dlx",
      `@modelcontextprotocol/inspector@${INSPECTOR_VERSION}`,
      "--cli",
      "--server-url",
      DEVELOPMENT_MCP_URL,
      "--transport",
      "http",
      "--protocol-era",
      "auto",
      "--callback-url",
      CALLBACK_URL,
      "--format",
      "json",
      ...args,
    ],
    { ...env, MCP_AUTO_OPEN_ENABLED: interactive ? "true" : "false" },
    signal,
    {
      timeoutMs: interactive
        ? HOST_BOUNDS.authorizationTimeoutMs
        : HOST_BOUNDS.processTimeoutMs,
      ...HOST_BOUNDS,
    },
  );
}

/** Local runner process ownership seam; also exercised with real disposable children. */
export async function runHostProcess(
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
  budget: { timeoutMs: number; outputBytes: number; shutdownTimeoutMs: number },
): Promise<InspectorResult> {
  if (signal.aborted) throw new Error("Inspector run interrupted");
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks: { stdout: Buffer[]; stderr: Buffer[] } = {
      stdout: [],
      stderr: [],
    };
    let bytes = 0;
    let failure: string | undefined;
    let killTimer: ReturnType<typeof setTimeout> | undefined;
    const kill = (kind: NodeJS.Signals) => {
      if (!child.pid) return;
      try {
        if (process.platform === "win32") child.kill(kind);
        else process.kill(-child.pid, kind);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH")
          failure = "Inspector owned process cleanup failed";
      }
    };
    const stop = (reason: string) => {
      if (failure) return;
      failure = reason;
      kill("SIGTERM");
      killTimer = setTimeout(() => kill("SIGKILL"), budget.shutdownTimeoutMs);
    };
    const abort = () => stop("Inspector run interrupted");
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(
      () => stop("Inspector process deadline exceeded"),
      budget.timeoutMs,
    );
    for (const stream of ["stdout", "stderr"] as const) {
      child[stream].on("data", (chunk: Buffer) => {
        if (failure) return;
        bytes += chunk.byteLength;
        if (bytes > budget.outputBytes) {
          stop("Inspector output budget exceeded");
          return;
        }
        chunks[stream].push(chunk);
      });
    }
    const clear = () => {
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      signal.removeEventListener("abort", abort);
    };
    child.on("error", () => {
      clear();
      reject(
        new Error(
          `Inspector ${INSPECTOR_VERSION} could not start; check Corepack/pnpm and package availability`,
        ),
      );
    });
    child.on("close", (code) => {
      // A launcher may exit before its owned descendants. Fence them before removing state.
      kill("SIGKILL");
      clear();
      if (failure) reject(new Error(failure));
      else
        resolve({
          code,
          stdout: Buffer.concat(chunks.stdout).toString("utf8"),
          stderr: Buffer.concat(chunks.stderr).toString("utf8"),
        });
    });
    if (signal.aborted) abort();
  });
}

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Inspector returned invalid JSON; raw output suppressed");
  }
}

export function inspectorError(result: InspectorResult): string {
  for (const line of result.stderr.trim().split("\n").reverse()) {
    try {
      const parsed = z
        .object({ error: z.object({ code: z.string() }) })
        .safeParse(JSON.parse(line));
      if (parsed.success) {
        const code = parsed.data.error.code;
        // Only known categories can enter user-visible output.
        if (
          [
            "auth_required",
            "no_stored_token",
            "auth_wait_timeout",
            "tool_is_error",
            "tool_not_found",
            "server_unreachable",
            "network_error",
          ].includes(code)
        )
          return code;
      }
    } catch {
      /* Non-JSON diagnostics may contain signed URLs; discard them. */
    }
  }
  return "inspector_failure";
}

export function expectSuccess(result: InspectorResult, phase: string): unknown {
  if (result.code !== 0)
    throw new Error(
      `${phase}: ${inspectorError(result)} (exit ${result.code}); Inspector ${INSPECTOR_VERSION}, raw output suppressed`,
    );
  return json(result.stdout);
}

export function assertStore(
  value: unknown,
  root: string,
  authorized: boolean,
): void {
  const parsed = z
    .object({
      oauthStatePath: z.literal(join(root, "oauth.json")),
      storedServerUrls: z.array(z.string()).max(1),
    })
    .safeParse(value);
  if (
    !parsed.success ||
    JSON.stringify(parsed.data.storedServerUrls) !==
      JSON.stringify(authorized ? [DEVELOPMENT_MCP_URL] : [])
  )
    throw new Error(
      `Inspector OAuth store isolation/persistence assertion failed (shape=${parsed.success}, entries=${parsed.success ? parsed.data.storedServerUrls.length : "invalid"}, target=${parsed.success && parsed.data.storedServerUrls.includes(DEVELOPMENT_MCP_URL)})`,
    );
}

export function assertChallenge(result: InspectorResult): void {
  if (
    result.code !== 3 ||
    !["auth_required", "no_stored_token"].includes(inspectorError(result))
  )
    throw new Error(
      `Empty-store challenge failed: ${inspectorError(result)} (exit ${result.code}); expected authentication required`,
    );
}

export function toolCount(value: unknown): number {
  const parsed = z
    .object({
      result: z.object({
        tools: z
          .array(z.object({ name: z.string().max(200) }))
          .min(1)
          .max(100),
      }),
    })
    .safeParse(value);
  if (
    !parsed.success ||
    !["projects.list", "projects.search", "projects.inspect"].every((name) =>
      parsed.data.result.tools.some((tool) => tool.name === name),
    )
  )
    throw new Error(
      "Inspector tools/list lacks expected VibeEasy Project tools",
    );
  return parsed.data.result.tools.length;
}

export function projectCount(value: unknown): number {
  const parsed = z
    .object({
      result: z.object({
        isError: z.literal(false).optional(),
        structuredContent: ProjectsListResultSchema.extend({
          projects: ProjectsListResultSchema.shape.projects.max(100),
        }),
      }),
    })
    .safeParse(value);
  if (!parsed.success)
    throw new Error(
      "Inspector projects.list did not return a successful canonical structured result",
    );
  return parsed.data.result.structuredContent.projects.length;
}

export type InspectorCall = (
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
  interactive?: boolean,
) => Promise<InspectorResult>;

export async function acceptOAuthHost(
  signal: AbortSignal,
  report: (message: string) => void,
  call: InspectorCall = runInspector,
): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "vibeeasy-mcp-oauth-"));
  const env = inspectorEnvironment(
    root,
    randomBytes(32).toString("hex"),
    process.env,
  );
  try {
    report(
      `Inspector ${INSPECTOR_VERSION}; target development: ${DEVELOPMENT_MCP_URL}`,
    );
    const store = async (authorized: boolean) =>
      assertStore(
        expectSuccess(
          await call(["--list-stored-auth"], env, signal),
          "OAuth store listing",
        ),
        root,
        authorized,
      );
    await store(false);
    report("Isolated OAuth store: empty");
    assertChallenge(
      await call(["--stored-auth-only", "--method", "tools/list"], env, signal),
    );
    await store(false);
    report("Empty-store tools/list: authentication required (exit 3)");
    report(
      "Opening VibeEasy authorization in your browser.\nComplete sign-in and consent, then return here.",
    );
    const interactiveResult = await call(
      ["--method", "tools/list"],
      env,
      signal,
      true,
    );
    toolCount(expectSuccess(interactiveResult, "Browser authorization"));
    if (!interactiveResult.stderr.includes("Authorization complete."))
      throw new Error(
        "Inspector returned tools without observable interactive OAuth completion",
      );
    report("Inspector reports interactive OAuth authorization complete");
    report(
      "OAuth registration mechanism: unobserved (no static client/CIMD supplied)",
    );
    // Inspector 2.9.0's listing omits issuer-scoped tokens (confirmed in the pinned bundle).
    // Diagnose through supported CLI operations, never by reading private state.
    const listed = expectSuccess(
      await call(["--list-stored-auth"], env, signal),
      "Post-auth store listing",
    );
    let issuerListingGap = false;
    try {
      assertStore(listed, root, true);
    } catch {
      assertStore(listed, root, false);
      issuerListingGap = true;
      report(
        "Inspector stored-auth listing is empty after interactive tools/list; testing native stored-auth reuse",
      );
    }

    const initialized = z
      .object({
        result: z.object({
          protocolVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        }),
      })
      .safeParse(
        expectSuccess(
          await call(
            ["--stored-auth-only", "--method", "initialize"],
            env,
            signal,
          ),
          "Stored-auth initialization",
        ),
      );
    if (!initialized.success)
      throw new Error("Inspector initialization returned no protocol version");
    report(`Negotiated protocol: ${initialized.data.result.protocolVersion}`);
    const count = toolCount(
      expectSuccess(
        await call(
          ["--stored-auth-only", "--method", "tools/list"],
          env,
          signal,
        ),
        "Stored-auth tools/list",
      ),
    );
    report(`Stored-auth tools/list passed: ${count} tools`);
    const projects = projectCount(
      expectSuccess(
        await call(
          [
            "--stored-auth-only",
            "--method",
            "tools/call",
            "--tool-name",
            "projects.list",
            "--tool-args-json",
            "{}",
          ],
          env,
          signal,
        ),
        "Stored-auth projects.list",
      ),
    );
    report(
      `Stored-auth projects.list passed: ${projects} Projects (content suppressed)`,
    );
    const reuse = await call(
      [
        "--stored-auth-only",
        "--use-stored-auth",
        "--method",
        "tools/call",
        "--tool-name",
        "projects.list",
        "--tool-args-json",
        "{}",
      ],
      env,
      signal,
    );
    if (issuerListingGap) {
      report(
        `Inspector use-stored-auth diagnostic: ${inspectorError(reuse)} (exit ${reuse.code})`,
      );
      throw new Error(
        "Inspector 2.9.0 issuer-scoped auth listing/reuse compatibility gap; native stored-auth calls passed, full host acceptance failed",
      );
    }
    projectCount(expectSuccess(reuse, "Stored-auth reuse/refresh path"));
    report(
      "Stored-auth reuse path passed; refresh grant not independently observed",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
    report("Owned temporary OAuth/secret store removed");
  }
}
