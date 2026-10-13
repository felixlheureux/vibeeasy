import { env } from "cloudflare:workers";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, inject, it } from "vitest";
import { createPreviewToken } from "../../../src/ide/preview-token.js";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { CloudflareWorkspaceRuntime } from "../../../src/sandbox/ide-runtime.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import { createPreviewApp } from "../../../src/sandbox/preview-app.js";
import { expectCompletedNativeCommand } from "../native-command-result.js";
import { leasedNativeSandbox } from "./lease-fixture.js";

const encoder = new TextEncoder();
type Stub = ReturnType<typeof env.PROJECT_SANDBOX.getByName>;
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
  await stub.mkdir("/workspace/project");
  const reply = await stub.runCommand({
    argv,
    cwd: "/workspace/project",
    env: executionEnvironment(),
    deadlineMs: Date.now() + timeout,
    maxOutputBytes: 8192,
  });
  expectCompletedNativeCommand(reply);
  if (reply.kind !== "result") throw new Error("Command not started");
  return reply;
}
const write = async (stub: Stub, name: string, text: string) => {
  await stub.mkdir("/workspace/project");
  return stub.writeSource(
    `/workspace/project/${name}`,
    encoder.encode(text),
    Date.now() + 10000,
  );
};
const secret = "native-preview-test-secret-with-thirty-two-bytes";

function preview(id: string, prefix = "p-") {
  const projectId = formatProjectId(id);
  const host = `${prefix}${projectId.slice(4)}.vibeeasy.dev`;
  const bindings = {
    ...env,
    SANDBOX_ACCESS_SECRET: secret,
    PROJECT_PREVIEW: { projectId, projectInternalId: id },
  };
  const app = createPreviewApp();
  return {
    projectId,
    request: (path: string, init?: RequestInit) =>
      app.fetch(new Request(`https://${host}${path}`, init), bindings as never),
  };
}

describe("native Project network boundary", () => {
  it(
    "installs and starts the exact retained App with container Internet disabled",
    () =>
      owned(async (stub, id) => {
        const runtime = new CloudflareWorkspaceRuntime(
          {
            ...env,
            VIBEEASY_APP_AUTH_ROOT_SECRET: "0123456789abcdef0123456789abcdef",
            PREVIEW_BASE_HOST: "vibeeasy.dev",
            PREVIEW_HOST_PREFIX: "prj-",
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
        const p = preview(id, "prj-");
        const token = await createPreviewToken(p.projectId, secret);
        const headers = { Cookie: `__Host-ve_preview=${token}` };
        const health = await p.request("/health", { headers });
        expect(health.status).toBe(200);
        expect(await health.json()).toEqual({ status: "ok" });
        expect((await p.request("/api/notes", { headers })).status).toBe(401);
      }),
    120_000,
  );

  it("does not wake cold compute and keeps native HTTP body/query/headers and semantic ports separate", () =>
    owned(async (stub, id) => {
      const p = preview(id);
      const token = await createPreviewToken(p.projectId, secret);
      expect(
        (
          await p.request("/", {
            headers: { Cookie: `__Host-ve_preview=${token}` },
          })
        ).status,
      ).toBe(503);
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
      await stub.mkdir("/workspace/project");
      await stub.startRole("dev", {
        argv: [
          "node",
          "-e",
          `const http=require('node:http');http.createServer(async(req,res)=>{let body='';for await(const c of req)body+=c;res.setHeader('Set-Cookie',['app=ok','__Host-ve_preview=bad']);res.end(JSON.stringify({method:req.method,url:req.url,headers:req.headers,body}));}).listen(5173,'0.0.0.0');http.createServer((q,s)=>s.end('semantic-private')).listen(5174,'0.0.0.0')`,
        ],
        cwd: "/workspace/project",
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
            return await response.text();
          } catch {
            return null;
          }
        })
        .toBe("semantic-private");
      const response = await p.request("/write?a=1?b=2", {
        method: "POST",
        body: "desired value",
        headers: {
          Cookie: `__Host-ve_preview=${token}; app=allowed; better-auth.session=hidden`,
          Authorization: "Bearer hidden",
          "cf-container-target-port": "5174",
          "x-sandbox-port": "5174",
          "x-vibeeasy-secret": "hidden",
          "content-type": "text/plain",
        },
      });
      expect(response.headers.getSetCookie()).toEqual(["app=ok"]);
      expect(await response.json()).toMatchObject({
        method: "POST",
        url: "/write?a=1?b=2",
        body: "desired value",
        headers: {
          host: "localhost:5173",
          cookie: "app=allowed",
          "content-type": "text/plain",
        },
      });
      const observed = (await (
        await p.request("/", {
          headers: { Cookie: `__Host-ve_preview=${token}` },
        })
      ).json()) as { headers: Record<string, string> };
      for (const name of [
        "authorization",
        "cf-container-target-port",
        "x-sandbox-port",
        "x-vibeeasy-secret",
        "x-vibeeasy-sandbox-port",
      ])
        expect(observed.headers[name]).toBeUndefined();
    }));

  it(
    "delivers actual Vite HMR through the authenticated native bridge, then closes when the upstream stops",
    () =>
      owned(async (stub, id) => {
        const dependencyFiles = inject("dependencyFiles") as Record<
          string,
          string
        >;
        for (const [name, text] of Object.entries(dependencyFiles))
          await write(stub, name, text);
        await write(
          stub,
          "vite.config.ts",
          `import { defineConfig } from 'vite';export default defineConfig({server:{host:'0.0.0.0',port:5173,strictPort:true}});`,
        );
        await write(
          stub,
          "index.html",
          `<script type="module" src="/main.js"></script>`,
        );
        await write(
          stub,
          "main.js",
          "export const value = 1; if (import.meta.hot) import.meta.hot.accept();\n",
        );
        const install = await command(
          stub,
          [
            "pnpm",
            "install",
            "--offline",
            "--frozen-lockfile",
            "--store-dir",
            "/pnpm/store",
          ],
          90000,
        );
        expectCompletedNativeCommand(install);
        await stub.startRole("dev", {
          argv: ["pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"],
          cwd: "/workspace/project",
          env: executionEnvironment(),
          deadlineMs: Date.now() + 10000,
          maxOutputBytes: 4096,
        });
        const p = preview(id);
        const token = await createPreviewToken(p.projectId, secret);
        const headers = { Cookie: `__Host-ve_preview=${token}` };
        let clientSource = "";
        await expect
          .poll(
            async () => {
              try {
                const res = await p.request("/@vite/client", { headers });
                clientSource = await res.text();
                return res.status;
              } catch {
                return null;
              }
            },
            { timeout: 15000 },
          )
          .toBe(200);
        const wsToken = /const wsToken = "([^"]+)"/.exec(clientSource)?.[1];
        expect(wsToken).toBeTruthy();
        expect((await p.request("/main.js", { headers })).status).toBe(200);
        // The preview capability is checked before attempting any handshake.
        expect(
          (
            await p.request(`/?token=${wsToken}`, {
              headers: {
                Upgrade: "websocket",
                "Sec-WebSocket-Protocol": "vite-hmr",
                Connection: "Upgrade",
                "Sec-WebSocket-Key": btoa("native-hmr-key-16"),
                "Sec-WebSocket-Version": "13",
              },
            })
          ).status,
        ).toBe(404);
        const response = await p.request(`/?token=${wsToken}`, {
          headers: {
            ...headers,
            Upgrade: "websocket",
            "Sec-WebSocket-Protocol": "vite-hmr",
            Connection: "Upgrade",
            "Sec-WebSocket-Key": btoa("native-hmr-key-16"),
            "Sec-WebSocket-Version": "13",
          },
        });
        expect(response.status).toBe(101);
        expect(response.headers.get("sec-websocket-protocol")).toBe("vite-hmr");
        const socket = response.webSocket;
        if (!socket) throw new Error("Missing HMR WebSocket");
        const messages: unknown[] = [];
        let closed = false;
        socket.addEventListener("message", (event) => {
          messages.push(JSON.parse(event.data as string));
        });
        socket.addEventListener("close", () => {
          closed = true;
        });
        socket.accept();
        try {
          await expect
            .poll(() => messages)
            .toContainEqual({ type: "connected" });
          const connectedAt = Date.now();
          // Observe the live connection past native inactivity; no work hold or monitor.
          await expect
            .poll(() => Date.now() - connectedAt, {
              timeout: 5000,
              interval: 250,
            })
            .toBeGreaterThan(2500);
          expect(closed).toBe(false);
          await write(
            stub,
            "main.js",
            "export const value = 2; if (import.meta.hot) import.meta.hot.accept();\n",
          );
          await expect
            .poll(() => messages)
            .toContainEqual(
              expect.objectContaining({
                type: "update",
                updates: expect.arrayContaining([
                  expect.objectContaining({ path: "/main.js" }),
                ]),
              }),
            );
          expect(
            await (await p.request("/main.js", { headers })).text(),
          ).toContain("value = 2");
          expect(await stub.stopRole("dev", Date.now() + 10000)).toBe(true);
          await expect.poll(() => closed).toBe(true);
        } finally {
          try {
            socket.close();
          } catch {}
        }
      }),
    120000,
  );
});
