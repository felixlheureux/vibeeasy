import { verifyOperatingContract } from "./contract-guard.js";
import { AxHarness } from "./harness.js";
import { runAllScenarios } from "./scenarios/index.js";

async function main() {
  const args = process.argv.slice(2);
  const jsonMode = args.includes("--json");
  const filterArg = args.find((a) => !a.startsWith("--"));

  const harness = await AxHarness.create();

  try {
    const toolList = await harness.agent.listTools();
    const contractResult = verifyOperatingContract({ tools: toolList.tools });
    if (!contractResult.ok) {
      if (jsonMode) {
        console.log(
          JSON.stringify({ contractErrors: contractResult.errors }, null, 2),
        );
      } else {
        console.error("❌ Operating contract verification failed:");
        for (const err of contractResult.errors) {
          console.error(`   ↳ ${err}`);
        }
      }
      process.exit(1);
    }

    const summary = await runAllScenarios(harness, filterArg);

    if (jsonMode) {
      console.log(
        JSON.stringify({ ...summary, contractVerified: true }, null, 2),
      );
      process.exit(summary.failedScenarios === 0 ? 0 : 1);
    }

    console.log(
      "\n🧪 VibeEasy Deterministic Agent Experience (AX) Evaluation\n",
    );
    console.log(
      `🛡️ Operating Contract Guard: ✅ PASS (${toolList.tools.length} tools, schemas & context bounded)`,
    );
    console.log("=".repeat(88));

    console.log(
      `${"Scenario".padEnd(28)} | ${"Status".padEnd(6)} | ${"Tools".padEnd(5)} | ${"Bytes".padEnd(7)} | ${"Conflicts".padEnd(10)} | ${"Unsafe".padEnd(6)} | ${"Time".padEnd(6)}`,
    );
    console.log("-".repeat(88));

    for (const result of summary.results) {
      const m = result.metrics;
      const statusStr = result.success ? "✅ PASS" : "❌ FAIL";
      const conflictStr =
        m.conflictCount > 0
          ? `${m.conflictCount} (rec: ${m.recoverySuccess ? "yes" : "no"})`
          : "0";

      console.log(
        `${result.scenarioName.padEnd(28)} | ${statusStr.padEnd(6)} | ${String(m.totalToolCalls).padStart(5)} | ${String(m.totalPayloadBytes).padStart(7)} | ${conflictStr.padStart(10)} | ${String(m.unsafeRetryCount).padStart(6)} | ${`${m.durationMs}ms`.padStart(6)}`,
      );

      if (!result.success && result.error) {
        console.log(`   ↳ Error: ${result.error}`);
      }
    }

    console.log("=".repeat(88));
    console.log(
      `Results: ${summary.passedScenarios}/${summary.totalScenarios} passed (${summary.failedScenarios} failed)`,
    );
    console.log(
      `Totals:  ${summary.totalToolCalls} tool calls | ${summary.totalPayloadBytes} bytes | ${summary.totalConflicts} conflicts (${summary.totalRecoveries} recovered) | ${summary.totalUnsafeRetries} unsafe retries`,
    );
    console.log(`Elapsed: ${summary.durationMs}ms\n`);

    if (summary.failedScenarios > 0) {
      process.exit(1);
    }
  } finally {
    await harness.close();
  }
}

main().catch((err) => {
  console.error("AX evaluation runner error:", err);
  process.exit(1);
});
