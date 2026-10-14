import { env } from "cloudflare:workers";
import { NATIVE_VERIFICATION_EXAMPLE } from "@vibeeasy/contracts";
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

// Execute the exact discovery example, not a copied approximation or fixture interpreter.
it("executes the discovered Playwright example and reads its exact ephemeral PNG", async () => {
  const id = crypto.randomUUID();
  const stub = await leasedNativeSandbox(id);
  const command = (argv: [string, ...string[]]) =>
    stub.runCommand({
      argv,
      cwd: PROJECT_DIR,
      env: executionEnvironment(),
      deadlineMs: Date.now() + 20_000,
      maxOutputBytes: 8192,
    });
  try {
    await stub.mkdir(PROJECT_DIR);
    const script = `import {createServer} from 'node:http';
import {expect as browserExpect} from '/opt/vibeeasy-playwright/node_modules/playwright/test.mjs';
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<button onclick="this.textContent=\\'Clicked\\'">Act</button>')});
await new Promise(resolve=>server.listen(5173,'127.0.0.1',resolve));
${NATIVE_VERIFICATION_EXAMPLE.replace("eq(e,0);", "await browserExpect(p.getByRole('button',{name:'Clicked',exact:true})).toBeVisible(); await browserExpect.poll(()=>e).toBe(0); eq(e,0);")}
await new Promise(resolve=>server.close(resolve));`;
    const result = await command(["node", "--input-type=module", "-e", script]);
    expect(result, JSON.stringify(result)).toMatchObject({
      kind: "result",
      exit_code: 0,
      execution_outcome: "completed",
      timed_out: false,
      truncated: false,
    });
    if (result.kind !== "result") throw Error("Example did not execute");
    const path = result.stdout.trim();
    expect(path).toMatch(/^run-[a-zA-Z0-9]+\/result\.png$/);
    const bytes = await stub.readVerificationImage(path, Date.now() + 10_000);
    if (!bytes) throw Error("Example image missing");
    expect(verificationImage(path, bytes)).toMatchObject({
      mime_type: "image/png",
      width: 640,
      height: 480,
    });
    const cleanup = await command([
      "node",
      "-e",
      `const fs=require('node:fs'),assert=require('node:assert/strict');fs.rmSync(${JSON.stringify(VERIFICATION_DIR)}+'/'+${JSON.stringify(path.split("/")[0])},{recursive:true});assert.deepEqual(fs.readdirSync('.'),[]);for(const pid of fs.readdirSync('/proc').filter(p=>/^\\d+$/.test(p))){try{assert.ok(!fs.readFileSync('/proc/'+pid+'/cmdline','utf8').startsWith(process.env.PLAYWRIGHT_BROWSERS_PATH+'/'))}catch(e){if(!['ENOENT','ESRCH'].includes(e.code))throw e}}`,
    ]);
    expect(cleanup, JSON.stringify(cleanup)).toMatchObject({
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
});
