import { cpus, totalmem } from "node:os";
import { createVitest, type Vitest } from "vitest/node";
import { cliOptions } from "../tests/llm-mcp/config.js";
import { LlamaCppLifecycle } from "../tests/llm-mcp/llama-cpp.js";

const runtime = new LlamaCppLifecycle();
const abort = new AbortController();
let vitest: Vitest | undefined;
let interrupted = false;
function interrupt() {
  interrupted = true;
  abort.abort();
  // Let bounded in-flight requests settle, run afterAll, then global teardown.
  void vitest?.cancelCurrentRun("keyboard-input");
}
process.on("SIGINT", interrupt);
process.on("SIGTERM", interrupt);
try {
  const options = cliOptions(process.argv.slice(2));
  const observed = await runtime.start(options.modelPath, abort.signal);
  await runtime.probe(abort.signal);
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
    await runtime.close();
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Owned llama.cpp cleanup failed",
    );
    process.exitCode = 1;
  }
  process.off("SIGINT", interrupt);
  process.off("SIGTERM", interrupt);
}
