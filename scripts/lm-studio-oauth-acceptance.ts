import { mkdir, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { oauthHostDatabaseUrl } from "../tests/cloud/config.js";
import {
  apiToken,
  CONTEXT_LENGTH,
  DEFAULT_MODEL,
  REQUEST_TIMEOUT_MS,
} from "../tests/llm-mcp/config.js";
import { LmStudioLifecycle, lmRequest } from "../tests/llm-mcp/lm-studio.js";
import {
  installation,
  OAuthHostError,
  PLUGIN_ID,
  preflight,
  verifyAccount,
  verifyPluginResult,
} from "../tests/llm-mcp/oauth-host.js";

const lock = join(tmpdir(), "vibeeasy-local-llm-mcp.lock");
const runtime = new LmStudioLifecycle();
const token = apiToken();
const abort = new AbortController();
const interrupt = () => abort.abort();
process.on("SIGINT", interrupt);
process.on("SIGTERM", interrupt);
let locked = false;
let prompt: ReturnType<typeof createInterface> | undefined;
try {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((arg) => arg !== "--"),
    options: { model: { type: "string", default: DEFAULT_MODEL } },
  });
  const model = z
    .string()
    .regex(/^[a-zA-Z0-9][\w./@-]*$/)
    .parse(values.model);
  let databaseUrl: string;
  try {
    databaseUrl = oauthHostDatabaseUrl();
  } catch {
    throw new OAuthHostError(
      "Provide VIBEEASY_CLOUD_TEST_DATABASE_URL for independent development account verification.",
    );
  }
  if (!token)
    throw new OAuthHostError(
      "Set LM_API_TOKEN with permission to call configured MCP servers; never provide a VibeEasy token.",
    );
  const discovery = await preflight();
  if (!process.stdin.isTTY)
    throw new OAuthHostError(
      "Interactive terminal required for fresh OAuth evidence. Run test:lmstudio:oauth in your terminal.",
    );
  try {
    await mkdir(lock);
    locked = true;
  } catch {
    throw new OAuthHostError(
      "Another local LLM harness owns the lifecycle lock; inspect LM Studio before retrying.",
    );
  }
  prompt = createInterface({ input: process.stdin, output: process.stdout });
  const input = prompt;
  const ask = (question: string) =>
    input.question(question, { signal: abort.signal });
  console.log(
    JSON.stringify(
      { environment: "development", ...discovery, ...installation() },
      null,
      2,
    ),
  );
  const appVersion = await ask(
    "LM Studio app version from About (0.4+ required): ",
  );
  if (!/^0\.(?:[4-9]|[1-9]\d+)\.\d+$/.test(appVersion.trim()))
    throw new OAuthHostError("Confirm a supported LM Studio 0.4+ app version.");
  const email = z
    .email()
    .parse(
      (
        await ask(
          "Dedicated admitted development account email (not recorded): ",
        )
      )
        .trim()
        .toLowerCase(),
    );
  if (
    (await ask(
      "Confirm this test integration is unconnected, with no auth/headers in its URL-only config. Type fresh: ",
    )) !== "fresh"
  )
    throw new OAuthHostError(
      "Fresh unconnected authorization evidence is required; remove/revoke only the test integration through supported UI first.",
    );
  // Verify database reachability before the assisted browser step. Membership
  // assertions follow actual plugin results; this empty list is connectivity only.
  await verifyAccount(databaseUrl, email, []);
  let observed: Awaited<ReturnType<LmStudioLifecycle["start"]>>;
  try {
    observed = await runtime.start(model, token);
  } catch {
    throw new OAuthHostError(
      "LM Studio lifecycle/model preflight failed. Check lms daemon/server status, installed model and context, and LM_API_TOKEN. No model is downloaded or substituted.",
    );
  }
  console.log(JSON.stringify({ app_version: appVersion.trim(), ...observed }));
  console.log(
    'Enable "Allow calling servers from mcp.json" and API token plugin permissions. Install the printed URL-only integration through LM Studio. Complete VibeEasy sign-in/consent in the browser, then return here.',
  );
  if (
    (await ask(
      "After LM Studio completes its callback and exposes tools, type authorized (deny/failure must stop): ",
    )) !== "authorized"
  )
    throw new OAuthHostError("Browser OAuth was not confirmed successful");
  const registration = z
    .enum(["dcr", "cimd", "unknown"])
    .safeParse(
      await ask(
        "Registration path actually observed (dcr/cimd/unknown; never inspect stored tokens): ",
      ),
    );
  if (!registration.success)
    throw new OAuthHostError(
      "Unsupported registration evidence; custom credentials require separate compatibility investigation",
    );
  const invoke = async () => {
    if (abort.signal.aborted)
      throw new OAuthHostError("Acceptance interrupted");
    const value = await lmRequest(
      runtime.port,
      token,
      "chat",
      {
        model: runtime.model,
        input:
          "Show me my VibeEasy Projects. Call projects.list for the first active page before answering.",
        store: false,
        stream: false,
        temperature: 0,
        context_length: CONTEXT_LENGTH,
        max_output_tokens: 2048,
        integrations: [
          { type: "plugin", id: PLUGIN_ID, allowed_tools: ["projects.list"] },
        ],
      },
      fetch,
      AbortSignal.any([abort.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    );
    const lists = verifyPluginResult(value);
    await verifyAccount(databaseUrl, email, lists);
    return {
      tool: "projects.list",
      calls: lists.length,
      independent_account_verified: true,
    };
  };
  const first = await invoke();
  const restarted = await runtime.restartOwnedServer();
  if (restarted) await invoke();
  console.log(
    JSON.stringify({
      result: "passed",
      environment: "development",
      fresh_authorization: "operator-confirmed",
      browser: "assisted",
      registration: registration.data,
      ...first,
      persistence: restarted
        ? "owned API server restart passed; app/daemon not restarted"
        : "not tested: developer-owned server",
      privacy: "no VibeEasy token supplied or inspected",
    }),
  );
} catch (error) {
  if (error instanceof OAuthHostError) console.error(error.message);
  // Native/provider/parser errors can include credentials, tool data or signed URLs.
  console.error(
    "LM Studio OAuth acceptance failed; no pass recorded. Check development availability, LM_API_TOKEN/plugin permissions, fresh browser authorization and independent database/account setup. No request is retried; inspect the integration before rerunning. See docs/local-development.md#lm-studio-oauth-host-acceptance.",
  );
  process.exitCode = abort.signal.aborted ? 130 : 1;
} finally {
  prompt?.close();
  try {
    if (locked) await runtime.close(token);
  } catch {
    console.error(
      "Owned LM Studio cleanup failed; inspect local lifecycle before retrying.",
    );
    process.exitCode = 1;
  }
  if (locked) await rmdir(lock);
  process.off("SIGINT", interrupt);
  process.off("SIGTERM", interrupt);
}
