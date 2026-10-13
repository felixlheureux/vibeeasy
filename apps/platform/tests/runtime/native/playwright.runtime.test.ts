import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import {
  executionEnvironment,
  PROJECT_DIR,
  VERIFICATION_DIR,
} from "../../../src/sandbox/native-io.js";
import { verificationImage } from "../../../src/sandbox/verification-image.js";
import { leasedNativeSandbox } from "./lease-fixture.js";
import {
  inspectPlaywrightRun,
  playwrightScript,
} from "./playwright-fixture.js";

it.each(["success", "failure", "deadline", "unavailable"])(
  "runs image-owned Playwright offline and settles detached Chromium after %s",
  async (mode) => {
    const id = crypto.randomUUID();
    const stub = await leasedNativeSandbox(id);
    const command = (
      argv: [string, ...string[]],
      extraEnvironment: Record<string, string> = {},
    ) =>
      stub.runCommand({
        argv,
        cwd: PROJECT_DIR,
        env: executionEnvironment(extraEnvironment),
        deadlineMs: Date.now() + 20_000,
        maxOutputBytes: 8192,
      });
    try {
      await stub.mkdir(PROJECT_DIR);
      await stub.writeSource(
        `${PROJECT_DIR}/sentinel`,
        new TextEncoder().encode("newer unsaved source"),
        Date.now() + 10_000,
      );
      await stub.writeSource(
        `${PROJECT_DIR}/verify.mjs`,
        new TextEncoder().encode(playwrightScript(id, mode)),
        Date.now() + 10_000,
      );
      const missingBrowsers = "/opt/vibeeasy-playwright/missing-browsers";
      const result = await command(
        ["node", "verify.mjs"],
        mode === "unavailable"
          ? { PLAYWRIGHT_BROWSERS_PATH: missingBrowsers }
          : {},
      );
      expect(result.kind, JSON.stringify(result)).toBe("result");
      if (result.kind !== "result") throw Error("Native command not started");
      if (mode === "unavailable") {
        expect(result).toMatchObject({
          exit_code: 1,
          execution_outcome: "completed",
          timed_out: false,
          truncated: false,
        });
        expect(result.stderr).toContain("Executable doesn't exist");
        const inspected = await command([
          "node",
          "-e",
          `const fs=require('node:fs'),assert=require('node:assert/strict');const run=${JSON.stringify(`${VERIFICATION_DIR}/${id}`)};assert.deepEqual(fs.readdirSync(run),[]);assert.ok(!fs.existsSync(${JSON.stringify(missingBrowsers)}));assert.equal(fs.readFileSync('sentinel','utf8'),'newer unsaved source');fs.rmSync(run,{recursive:true});`,
        ]);
        expect(inspected, JSON.stringify(inspected)).toMatchObject({
          kind: "result",
          exit_code: 0,
          execution_outcome: "completed",
        });
        return;
      }
      expect(result.stdout, JSON.stringify(result)).toContain('"browsers":[');
      expect(result).toMatchObject({
        exit_code: mode === "failure" ? 1 : 0,
        execution_outcome: mode === "deadline" ? "unknown" : "completed",
        timed_out: mode === "deadline",
        truncated: false,
      });
      const observation = JSON.parse(result.stdout.trim());
      expect(observation.cwd).toBe(PROJECT_DIR);
      expect(observation.version).toBe("153.0.8010.12");
      expect(observation.sharedMemory).toBeGreaterThan(0);
      console.info("Native Chromium launch evidence", {
        version: observation.version,
        sharedMemoryBytes: observation.sharedMemory,
        detachedGroupObserved: true,
      });
      const imageBytes = await stub.readVerificationImage(
        `${id}/result.png`,
        Date.now() + 10_000,
      );
      if (!imageBytes) throw Error("Verification image missing");
      const image = verificationImage(`${id}/result.png`, imageBytes);
      expect(image).toMatchObject({
        mime_type: "image/png",
        width: 1280,
        height: 720,
      });
      const inspected = await command(["node", "-e", inspectPlaywrightRun(id)]);
      expect(inspected, JSON.stringify(inspected)).toMatchObject({
        kind: "result",
        exit_code: 0,
        execution_outcome: "completed",
      });
    } finally {
      await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
        purpose: "owned_test_reset",
        correlationId: crypto.randomUUID(),
      });
    }
  },
);
