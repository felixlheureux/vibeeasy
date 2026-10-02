import { mkdir, rmdir } from "node:fs/promises";
import { cpus, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { createVitest, type Vitest } from "vitest/node";
import { apiToken, cliOptions } from "../tests/llm-mcp/config.js";
import { LmStudioLifecycle } from "../tests/llm-mcp/lm-studio.js";

// Global LM Studio lifecycle has no atomic acquire operation: serialize owned
// harness runs and require other clients not to change lifecycle during a run.
const lock = join(tmpdir(), "vibeeasy-local-llm-mcp.lock");
const runtime = new LmStudioLifecycle();
const token = apiToken();
let vitest: Vitest | undefined;
let interrupted = false;
function interrupt() {
  interrupted = true;
  // Let bounded in-flight requests settle, run afterAll, then global teardown.
  void vitest?.cancelCurrentRun("keyboard-input");
}
process.on("SIGINT", interrupt);
process.on("SIGTERM", interrupt);
let locked = false;
try {
  const options = cliOptions(process.argv.slice(2));
  try {
    await mkdir(lock);
    locked = true;
  } catch {
    throw new Error(
      `Another local LLM harness owns the lifecycle lock: ${lock}. If a prior process crashed, inspect LM Studio before removing that lock.`,
    );
  }
  const observed = await runtime.start(options.model, token);
  console.log(
    JSON.stringify({
      ...observed,
      architecture: process.arch,
      cpu: cpus()[0]?.model,
      ram_gib: Math.round(totalmem() / 1024 ** 3),
    }),
  );
  if (interrupted)
    throw new Error("Local LLM acceptance interrupted before fixture startup");
  vitest = await createVitest(
    "test",
    { config: "vitest.llm-mcp.config.ts", run: true, reporters: ["verbose"] },
    {
      test: {
        env: {
          VIBEEASY_LLM_MODEL_INSTANCE: runtime.model,
          VIBEEASY_LLM_PORT: String(runtime.port),
          VIBEEASY_LLM_PROFILE: options.profile,
        },
      },
    },
  );
  if (interrupted)
    throw new Error("Local LLM acceptance interrupted before test startup");
  const result = await vitest.start();
  if (
    result.unhandledErrors.length ||
    result.testModules.some((module) => module.state() === "failed")
  )
    process.exitCode = 1;
  if (interrupted) process.exitCode = 130;
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : "Local LLM acceptance failed (details suppressed)",
  );
  process.exitCode = interrupted ? 130 : 1;
} finally {
  try {
    await vitest?.close();
  } catch {
    console.error(
      "Local LLM fixture teardown failed; inspect local test resources.",
    );
    process.exitCode = 1;
  }
  try {
    if (locked) await runtime.close(token);
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Owned LM Studio cleanup failed",
    );
    process.exitCode = 1;
  }
  if (locked) await rmdir(lock);
  process.off("SIGINT", interrupt);
  process.off("SIGTERM", interrupt);
}
