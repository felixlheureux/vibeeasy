import { env as bindings } from "cloudflare:workers";
import { LOCAL_APP_ORIGIN } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import type { Env } from "../../../src/env.js";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { CloudflareWorkspaceRuntime } from "../../../src/sandbox/ide-runtime.js";
import {
  executionEnvironment,
  PROJECT_DIR,
} from "../../../src/sandbox/native-io.js";
import { expectCompletedNativeCommand } from "../native-command-result.js";
import { leasedNativeSandbox } from "./lease-fixture.js";

const env = bindings as Env;
type Stub =
  ReturnType<typeof leasedNativeSandbox> extends Promise<infer T> ? T : never;
async function owned(work: (stub: Stub, id: string) => Promise<void>) {
  const id = newUuidV7();
  const stub = await leasedNativeSandbox(id);
  try {
    await work(stub, id);
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
}
async function command(
  stub: Stub,
  argv: [string, ...string[]],
  timeout = 10000,
) {
  await stub.mkdir(PROJECT_DIR);
  const reply = await stub.runCommand({
    argv,
    cwd: PROJECT_DIR,
    env: executionEnvironment(),
    deadlineMs: Date.now() + timeout,
    maxOutputBytes: 8192,
  });
  expectCompletedNativeCommand(reply);
  if (reply.kind !== "result") throw new Error("Command not started");
  return reply;
}

describe("native Project private/local network boundary", () => {
  it(
    "installs and starts the exact retained App offline and verifies local health/protected data without hosted ingress",
    () =>
      owned(async (stub, id) => {
        const runtime = new CloudflareWorkspaceRuntime(
          {
            ...env,
            VIBEEASY_APP_AUTH_ROOT_SECRET: "0123456789abcdef0123456789abcdef",
          },
          () => stub,
        );
        const ready = await runtime.ensure(
          id,
          {
            branch: "vibeeasy/dev",
            databaseEnabled: true,
            accountsEnabled: true,
            template: {
              versionId: APP_VERSION_ID,
              sourceRef: APP_SOURCE_REF,
              bootstrapAllowed: true,
              continuityBootstrapAllowed: true,
            },
          },
          true,
        );
        expect(ready.status).toBe("ready");
        expect(ready.head_sha).toBe(APP_INITIAL_SHA);
        const reply = await command(stub, [
          "node",
          "--input-type=module",
          "-e",
          `import assert from 'node:assert/strict'; const origin=${JSON.stringify(LOCAL_APP_ORIGIN)}; const health=await fetch(origin+'/health'); assert.equal(health.status,200); assert.deepEqual(await health.json(),{status:'ok'}); assert.equal((await fetch(origin+'/api/notes')).status,401); console.log('local App health and protected data accepted');`,
        ]);
        expect(reply.stdout).toContain(
          "local App health and protected data accepted",
        );
      }),
    120_000,
  );

  it("keeps private semantic HTTP cold until explicitly started and fixes the target port against caller headers", () =>
    owned(async (stub) => {
      const cold = await stub.fetchSemantic(
        new Request("http://localhost:5174/health"),
      );
      expect(cold.status).toBe(503);
      await cold.body?.cancel();
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
      await stub.mkdir(PROJECT_DIR);
      await stub.startRole("semantic", {
        argv: [
          "node",
          "-e",
          `const http=require('node:http');http.createServer(async(req,res)=>{let body='';for await(const c of req)body+=c;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({method:req.method,url:req.url,headers:req.headers,body}));}).listen(5174,'0.0.0.0')`,
        ],
        cwd: PROJECT_DIR,
        env: executionEnvironment(),
        deadlineMs: Date.now() + 10000,
        maxOutputBytes: 4096,
      });
      await expect
        .poll(async () => {
          try {
            const response = await stub.fetchSemantic(
              new Request("http://localhost:5174/health"),
            );
            await response.body?.cancel();
            return response.status;
          } catch {
            return null;
          }
        })
        .toBe(200);
      const response = await stub.fetchSemantic(
        new Request("http://foreign.invalid:5173/write?a=1?b=2", {
          method: "POST",
          body: "desired value",
          headers: {
            "cf-container-target-port": "5173",
            "x-sandbox-port": "5173",
            "x-vibeeasy-sandbox-port": "5173",
            "x-vibeeasy-sandbox-proxy": "1",
            "content-type": "application/json",
          },
        }),
      );
      expect(response.status).toBe(200);
      const observed = (await response.json()) as {
        headers: Record<string, string>;
      };
      expect(observed).toMatchObject({
        method: "POST",
        url: "/write?a=1?b=2",
        body: "desired value",
        headers: { host: "localhost:5174", "content-type": "application/json" },
      });
      for (const name of [
        "cf-container-target-port",
        "x-sandbox-port",
        "x-vibeeasy-sandbox-port",
        "x-vibeeasy-sandbox-proxy",
      ])
        expect(observed.headers[name]).toBeUndefined();
      await expect(
        stub.fetchSemantic(
          new Request("http://localhost:5174/", {
            headers: { Upgrade: "websocket" },
          }),
        ),
      ).rejects.toThrow();
    }));
});
