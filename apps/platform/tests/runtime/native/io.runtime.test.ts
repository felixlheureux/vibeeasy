import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { SandboxFileError } from "@cloudflare/sandbox";
import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  MAX_CODE_DIAGNOSTIC_FILES,
  MAX_CODE_DIAGNOSTIC_MESSAGE,
  MAX_CODE_DIAGNOSTICS,
  MAX_CODE_LOCATIONS,
  MAX_FILE_BYTES,
  MAX_OUTLINE_NAME_LENGTH,
  MAX_OUTLINE_SYMBOLS,
} from "@vibeeasy/contracts";
import { describe, expect, inject, it } from "vitest";
import { CloudflareCodeIntelligenceRuntime } from "../../../src/sandbox/code-intelligence.js";
import { LIST_DIRECTORY_SCRIPT } from "../../../src/sandbox/directory-list-script.js";
import {
  atomicNativeWrite,
  nativeFiles,
  readNativeFile,
} from "../../../src/sandbox/native-files.js";
import {
  type CommandInput,
  executionEnvironment,
  LOCAL_D1_PERSIST_PATH,
} from "../../../src/sandbox/native-io.js";
import { expectCompletedNativeCommand } from "../native-command-result.js";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
} from "./lease-fixture.js";

type Stub = ReturnType<typeof env.PROJECT_SANDBOX.getByName>;
const encoder = new TextEncoder();
async function owned(work: (stub: Stub, id: string) => Promise<void>) {
  const id = crypto.randomUUID();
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
function input(
  argv: [string, ...string[]],
  timeout = 10000,
  maxOutputBytes = 4096,
): CommandInput {
  return {
    argv,
    cwd: "/workspace/project",
    env: executionEnvironment(),
    deadlineMs: Date.now() + timeout,
    maxOutputBytes,
  };
}
async function observeCommand(
  stub: Stub,
  argv: [string, ...string[]],
  timeout?: number,
  bytes?: number,
) {
  const result = await stub.runCommand(input(argv, timeout, bytes));
  if (result.kind !== "result") throw new Error("Command not started");
  return result;
}

async function command(...args: Parameters<typeof observeCommand>) {
  const result = await observeCommand(...args);
  expect(result, JSON.stringify(result)).toMatchObject({
    execution_outcome: "completed",
  });
  return result;
}

describe("native bounded Linux I/O", () => {
  it("separates nonzero/124 from launch failure, with explicit cwd/env and no late timer", () =>
    owned(async (stub) => {
      expect(
        await stub.runCommand({
          ...input(["absent-vibeeasy-executable"]),
          deadlineMs: Date.now() - 1,
        }),
      ).toEqual({ kind: "not_started" });
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
      expect(
        await stub.runCommand(input(["absent-vibeeasy-executable"])),
      ).toEqual({ kind: "not_started" });
      expect(
        await command(stub, [
          "node",
          "-e",
          "process.stdout.write(process.cwd()+'|'+process.env.HOME+'|'+process.env.VIBEEASY_D1_PERSIST_PATH+'|'+String(process.env.SANDBOX_SLEEP_AFTER));process.exitCode=124",
        ]),
      ).toMatchObject({
        exit_code: 124,
        stdout: "/workspace/project|/root|/workspace/.vibeeasy/d1|undefined",
        timed_out: false,
        execution_outcome: "completed",
      });
      expect(await command(stub, ["true"])).toMatchObject({
        exit_code: 0,
        execution_outcome: "completed",
      });
    }));
  it("drains stdout/stderr floods concurrently within a multibyte budget", () =>
    owned(async (stub) => {
      for (const script of [
        "process.stdout.write('😀'.repeat(50000));process.stderr.write('e'.repeat(50000))",
        "process.stderr.write('😀'.repeat(50000))",
      ]) {
        const result = await command(stub, ["node", "-e", script], 10000, 7);
        expect(result).toMatchObject({
          exit_code: 0,
          truncated: true,
          execution_outcome: "completed",
        });
        expect(
          encoder.encode(result.stdout + result.stderr).length,
        ).toBeLessThanOrEqual(7);
        expect(result.stdout + result.stderr).not.toContain("�");
      }
    }));
  it("settles a fork that ignores SIGTERM and holds stdout after its parent exits", () =>
    owned(async (stub) => {
      const result = await command(
        stub,
        [
          "node",
          "-e",
          "const {spawn}=require('node:child_process');const child=spawn('node',['-e',\"process.on('SIGTERM',()=>{});setInterval(()=>{},100)\"],{stdio:['ignore',1,2]});require('node:fs').writeFileSync('/workspace/project/child-pid',String(child.pid));child.unref();setTimeout(()=>process.exit(0),200)",
        ],
        5000,
      );
      expect(result).toMatchObject({
        exit_code: 0,
        execution_outcome: "completed",
        timed_out: false,
      });
      const observed = await command(stub, [
        "node",
        "-e",
        "const fs=require('node:fs'),pid=fs.readFileSync('child-pid','utf8');try {const s=fs.readFileSync('/proc/'+pid+'/stat','utf8');if(s.slice(s.lastIndexOf(')')+2)[0]!=='Z')process.exit(2)}catch(e){if(e.code!=='ENOENT')throw e}",
      ]);
      expect(observed.exit_code).toBe(0);
    }));
  it("enforces the original remote deadline and records trustworthy timeout evidence", () =>
    owned(async (stub) => {
      await stub.ensureCompute();
      const started = Date.now();
      const result = await observeCommand(
        stub,
        [
          "node",
          "-e",
          "process.on('SIGTERM',()=>{});process.stdout.write('late'.repeat(32));setInterval(()=>process.stdout.write('late'),50)",
        ],
        1500,
        32,
      );
      expect(result).toMatchObject({
        timed_out: true,
        execution_outcome: "unknown",
        truncated: true,
      });
      expect(Date.now() - started).toBeLessThan(2500);
    }));
  it("returns unknown for a detached descendant retaining pipes, within the deadline", () =>
    owned(async (stub) => {
      await stub.ensureCompute();
      try {
        const result = await observeCommand(
          stub,
          [
            "node",
            "-e",
            "const {spawn}=require('node:child_process');const child=spawn('node',['-e','setInterval(()=>{},100)'],{detached:true,stdio:['ignore',1,2]});require('node:fs').writeFileSync('escaped-pid',String(child.pid));child.unref();process.exit(0)",
          ],
          5000,
        );
        expect(result).toMatchObject({
          exit_code: 0,
          timed_out: false,
          execution_outcome: "unknown",
        });
      } finally {
        await command(stub, [
          "node",
          "-e",
          "const fs=require('node:fs');try{process.kill(Number(fs.readFileSync('escaped-pid','utf8')),'SIGKILL')}catch(e){if(!['ENOENT','ESRCH'].includes(e.code))throw e}",
        ]);
      }
    }));
  it("distinguishes zombie-only descendants from live descendants and nonzero parents", () =>
    owned(async (stub) => {
      // Node reaps its children; /bin/sh background creates an orphan which Tini
      // reaps. The supervisor must accept either no members or zombie-only members.
      const zero = await command(stub, ["sh", "-c", "sleep 0.01 & exit 0"]);
      expect(zero).toMatchObject({
        exit_code: 0,
        execution_outcome: "completed",
      });
      const nonzero = await command(stub, ["sh", "-c", "sleep 0.01 & exit 7"]);
      expect(nonzero).toMatchObject({
        exit_code: 7,
        execution_outcome: "completed",
      });
    }));
  it("reads bytes, rejects symlinks/traversal, and atomically replaces source with parent creation", () =>
    owned(async (stub, id) => {
      await stub.writeSource(
        "/workspace/project/nested/source.txt",
        encoder.encode("old😀"),
        Date.now() + 10000,
      );
      expect(
        new TextDecoder().decode(
          (await stub.readSource(
            "/workspace/project/nested/source.txt",
            20,
            Date.now() + 10000,
          )) ?? undefined,
        ),
      ).toBe("old😀");
      await stub.writeSource(
        "/workspace/project/nested/source.txt",
        encoder.encode("new"),
        Date.now() + 10000,
      );
      expect(
        new TextDecoder().decode(
          (await stub.readSource(
            "/workspace/project/nested/source.txt",
            20,
            Date.now() + 10000,
          )) ?? undefined,
        ),
      ).toBe("new");
      expect(
        await stub.readSource(
          "/workspace/project/absent",
          20,
          Date.now() + 10000,
        ),
      ).toBeNull();
      await runInDurableObject(rawNativeSandbox(stub), async (instance) => {
        await expect(
          instance.perform(nativeLeaseToken(id), "readSource", [
            "/workspace/project/nested/source.txt",
            1,
            Date.now() + 10000,
          ]),
        ).rejects.toThrow();
      });
      await command(stub, [
        "sh",
        "-c",
        "ln -s /etc /workspace/project/escape;ln -s /etc/passwd /workspace/project/link",
      ]);
      await runInDurableObject(rawNativeSandbox(stub), async (instance) => {
        for (const path of [
          "/workspace/project/escape/passwd",
          "/workspace/project/link",
          "/workspace/project/../outside",
          "/workspace/project/.git/config",
        ])
          await expect(
            instance.perform(nativeLeaseToken(id), "readSource", [
              path,
              100,
              Date.now() + 10000,
            ]),
          ).rejects.toThrow();
        await expect(
          instance.perform(nativeLeaseToken(id), "writeSource", [
            "/workspace/project/escape/passwd",
            encoder.encode("bad"),
            Date.now() + 10000,
          ]),
        ).rejects.toThrow();
      });
    }));
  it("preserves old content after streamed write interruption and distinguishes real errno", () =>
    owned(async (stub) => {
      await stub.ensureCompute();
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw new Error("container missing");
          const files = nativeFiles(state.container);
          const controller = new AbortController();
          const path = "/workspace/project/atomic";
          await files.writeFile(path, "old");
          // Exercise the same atomic helper with the real Files/shim, including a
          // source stream that fails after bytes have reached the temporary file.
          const broken = new ReadableStream<Uint8Array>({
            start(control) {
              control.enqueue(encoder.encode("partial"));
              control.error(new Error("source interrupted"));
            },
          });
          const temporary = "/workspace/project/.vibeeasy-write-interrupted";
          try {
            await expect(
              atomicNativeWrite(files, path, broken, controller.signal),
            ).rejects.toThrow();
            expect(await (await files.readFile(path)).text()).toBe("old");
            await atomicNativeWrite(
              files,
              path,
              encoder.encode("new"),
              controller.signal,
            );
            expect(await (await files.readFile(path)).text()).toBe("new");
            expect(
              await readNativeFile(
                files,
                "/workspace/project/no-file",
                20,
                controller.signal,
              ),
            ).toBeNull();
            await expect(
              readNativeFile(
                files,
                "/workspace/project/atomic/child",
                20,
                controller.signal,
              ),
            ).rejects.toSatisfy(
              (error) => SandboxFileError.is(error) && error.code === "ENOTDIR",
            );
            await expect(
              files.readFile("/etc/shadow", { user: "65534:65534" }),
            ).rejects.toSatisfy(
              (error) => SandboxFileError.is(error) && error.code === "EACCES",
            );
          } finally {
            await files.remove(temporary, { force: true });
          }
        },
      );
    }));
  it("keeps the descriptor-based shallow directory producer and its entry/byte limits", () =>
    owned(async (stub) => {
      await command(stub, [
        "node",
        "-e",
        "const f=require('node:fs');for(let n=0;n<20;n++)f.writeFileSync('file-'+n,'x');f.mkdirSync('node_modules');f.writeFileSync('node_modules/hidden','x')",
      ]);
      const result = await command(stub, [
        "node",
        "-e",
        LIST_DIRECTORY_SCRIPT,
        "/workspace/project",
        "",
        "5",
        "1024",
      ]);
      expect(result).toMatchObject({ exit_code: 0, truncated: false });
      const listing = JSON.parse(result.stdout);
      expect(listing.files).toHaveLength(5);
      expect(listing.truncated).toBe(true);
      expect(encoder.encode(result.stdout).length).toBeLessThanOrEqual(1024);
    }));
});

describe("generation-owned native roles", () => {
  it("does not wake compute for inspection/logs/shutdown", () =>
    owned(async (stub) => {
      expect(await stub.inspectRole("dev")).toBeNull();
      expect(await stub.roleLogs("dev", 10)).toMatchObject({
        status: "not_running",
      });
      expect(await stub.stopRole("dev", Date.now() + 1000)).toBe(false);
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
    }));
  it("lets unattended managed roles stop under native inactivity", () =>
    owned(async (stub) => {
      await stub.startRole("dev", input(["sleep", "100"]));
      await expect
        .poll(
          async () => {
            const observation = await stub.inspectCompute();
            if (observation.status !== "cold")
              await evictDurableObject(rawNativeSandbox(stub));
            return observation.status;
          },
          { timeout: 10000, interval: 3000 },
        )
        .toBe("cold");
    }));
  it(
    "starts the actual image semantic role with workspace TypeScript and restores health after restart",
    () =>
      owned(async (stub, id) => {
        const write = async (path: string, text: string) =>
          stub.writeSource(
            `/workspace/project/${path}`,
            encoder.encode(text),
            Date.now() + 10000,
          );
        // Use the canonical lock/policy receipt prefetched into this image.
        // A synthetic one-package lock has no offline pnpm 12 policy metadata.
        for (const [name, content] of Object.entries(
          inject("starterFiles") as Record<string, string>,
        ))
          await write(name, content);
        await write(
          "tsconfig.json",
          JSON.stringify({
            compilerOptions: { target: "ES2022", strict: true },
            include: ["*.ts"],
          }),
        );
        await write("index.ts", "export const first = 1;\n");
        const install = await command(
          stub,
          [
            "pnpm",
            "install",
            "--offline",
            "--frozen-lockfile",
            "--ignore-scripts",
            "--store-dir",
            "/pnpm/store",
          ],
          20000,
        );
        expectCompletedNativeCommand(install);
        const workspaceTypeScript = await command(stub, [
          "node",
          "-p",
          "require('./node_modules/typescript/package.json').version",
        ]);
        expectCompletedNativeCommand(workspaceTypeScript);
        expect(workspaceTypeScript.stdout.trim()).toBe("5.9.3");
        const settings = [
          5174,
          DEFAULT_RUNTIME_CONFIG.workspace.semanticReadyTimeoutMs,
          MAX_OUTLINE_SYMBOLS,
          MAX_OUTLINE_NAME_LENGTH,
          MAX_FILE_BYTES,
          MAX_CODE_LOCATIONS,
          MAX_CODE_DIAGNOSTICS,
          MAX_CODE_DIAGNOSTIC_MESSAGE,
          MAX_CODE_DIAGNOSTIC_FILES,
          DEFAULT_QUOTA_POLICY.observation.maxCodeOutlineDepth,
          DEFAULT_QUOTA_POLICY.observation.maxCodeOutlineTextBytes,
          DEFAULT_QUOTA_POLICY.observation.maxCodeDiagnosticTextBytes,
        ].map(String);
        const start = async () => {
          const generation = crypto.randomUUID();
          const role = await stub.startRole(
            "semantic",
            input([
              "node",
              "/opt/vibeeasy-code-intelligence/outline-server.mjs",
              generation,
              ...settings,
            ]),
          );
          await expect
            .poll(
              async () => {
                const health = await command(stub, [
                  "curl",
                  "--silent",
                  "--max-time",
                  "1",
                  "http://localhost:5174/health",
                ]);
                return health.exit_code === 0 &&
                  health.execution_outcome === "completed" &&
                  !health.timed_out &&
                  !health.truncated
                  ? JSON.parse(health.stdout)
                  : null;
              },
              { timeout: 15000, interval: 100 },
            )
            .toMatchObject({ generation, ready: true, source: "workspace" });
          return role;
        };
        const query = async (source_generation: number) => {
          const result = await command(
            stub,
            [
              "curl",
              "--silent",
              "--fail",
              "--max-time",
              "10",
              "-H",
              "content-type: application/json",
              "--data",
              JSON.stringify({ path: "index.ts", source_generation }),
              "http://localhost:5174/outline",
            ],
            15000,
          );
          expectCompletedNativeCommand(result);
          return JSON.parse(result.stdout);
        };
        const first = await start();
        expect(await query(0)).toMatchObject({
          symbols: [expect.objectContaining({ name: "first" })],
        });
        await write("index.ts", "export const second = 2;\n");
        expect(await query(1)).toMatchObject({
          symbols: [expect.objectContaining({ name: "second" })],
        });
        // Simulate an application-side exit without retiring the role metadata.
        expect(
          (await command(stub, ["kill", "-TERM", String(first.pid)])).exit_code,
        ).toBe(0);
        await expect
          .poll(async () => (await stub.inspectRole("semantic"))?.state)
          .toBe("exited");
        // The initialized checkout is real; only Git/source preparation is out
        // of scope here. The next actual semantic adapter request owns restart.
        const semantic = new CloudflareCodeIntelligenceRuntime(
          {} as never,
          () => stub as never,
          { prepare: async () => {} } as never,
        );
        expect(
          await semantic.outline(
            id,
            {
              repository_full_name: "fixture/project",
              repository_id: 1,
              branch: "vibeeasy/dev",
            },
            "index.ts",
            2,
          ),
        ).toMatchObject({
          symbols: [expect.objectContaining({ name: "second" })],
        });
        const next = await stub.inspectRole("semantic");
        expect(next?.id).not.toBe(first.id);
        expect(next?.state).toBe("running");
        expect(next?.generation).toBe(first.generation);
        expect((await command(stub, ["cat", "index.ts"])).stdout).toBe(
          "export const second = 2;\n",
        );
      }),
    60000,
  );
  it("restarts an exited dev role once and retains unsaved source and local DB bytes", () =>
    owned(async (stub) => {
      expect(
        (
          await command(stub, [
            "node",
            "-e",
            `const fs=require("fs");fs.writeFileSync("/workspace/project/unsaved.txt","unsaved");fs.mkdirSync(${JSON.stringify(LOCAL_D1_PERSIST_PATH)},{recursive:true});fs.writeFileSync(${JSON.stringify(`${LOCAL_D1_PERSIST_PATH}/proof`)},"retained");`,
          ])
        ).exit_code,
      ).toBe(0);
      const intent = input([
        "node",
        "-e",
        "require('http').createServer((q,r)=>r.end('ready')).listen(5173,'0.0.0.0')",
      ]);
      const first = await stub.startRole("dev", intent);
      expect(
        (await command(stub, ["kill", "-TERM", String(first.pid)])).exit_code,
      ).toBe(0);
      await expect
        .poll(async () => (await stub.inspectRole("dev"))?.state)
        .toBe("exited");
      const [next, concurrent] = await Promise.all([
        stub.startRole("dev", { ...intent, deadlineMs: Date.now() + 10000 }),
        stub.startRole("dev", { ...intent, deadlineMs: Date.now() + 10000 }),
      ]);
      expect(next.id).not.toBe(first.id);
      expect(next.id).toBe(concurrent.id);
      expect(next.generation).toBe(first.generation);
      await expect(
        stub.stopRole("dev", Date.now() + 10000, first.id),
      ).rejects.toThrow();
      expect((await stub.inspectRole("dev"))?.id).toBe(next.id);
      expect(
        (
          await stub.startRole("dev", {
            ...intent,
            deadlineMs: Date.now() + 10000,
          })
        ).id,
      ).toBe(next.id);
      await expect
        .poll(
          async () =>
            (
              await command(stub, [
                "curl",
                "--silent",
                "--max-time",
                "1",
                "http://localhost:5173/",
              ])
            ).stdout,
        )
        .toBe("ready");
      expect(
        (
          await command(stub, [
            "cat",
            "/workspace/project/unsaved.txt",
            `${LOCAL_D1_PERSIST_PATH}/proof`,
          ])
        ).stdout,
      ).toBe("unsavedretained");
    }));

  it("recovers a proven spawn failure but preserves corrupt and missing ownership records", () =>
    owned(async (stub) => {
      await expect(
        stub.startRole("dev", input(["missing-role-executable"])),
      ).rejects.toThrow();
      // A post-acknowledgement application failure also converges on the next launch.
      const exited = await stub.startRole(
        "dev",
        input(["node", "-e", "process.exit(7)"]),
      );
      await expect
        .poll(async () => (await stub.inspectRole("dev"))?.state)
        .toBe("exited");
      const next = await stub.startRole("dev", input(["sleep", "100"]));
      expect(next.state).toBe("running");
      expect(next.id).not.toBe(exited.id);
      const dir = `/workspace/.vibeeasy-runtime/${next.generation}/dev`;
      // A reused child identity and a missing record are not retirement proof.
      expect(
        (
          await command(stub, [
            "node",
            "-e",
            `const fs=require('fs');const p=${JSON.stringify(dir)}+'/record.json';const r=JSON.parse(fs.readFileSync(p));r.birth='0';fs.writeFileSync(p,JSON.stringify(r));`,
          ])
        ).exit_code,
      ).toBe(0);
      await expect(
        stub.startRole("dev", input(["sleep", "100"])),
      ).rejects.toThrow();
      expect(
        (await command(stub, ["kill", "-0", String(next.pid)])).exit_code,
      ).toBe(0);
      expect(
        (
          await command(stub, [
            "node",
            "-e",
            `require('fs').writeFileSync(${JSON.stringify(dir)}+'/record.json','{');`,
          ])
        ).exit_code,
      ).toBe(0);
      await expect(
        stub.startRole("dev", input(["sleep", "100"])),
      ).rejects.toThrow();
      expect(
        (await command(stub, ["kill", "-0", String(next.pid)])).exit_code,
      ).toBe(0);
      expect(
        (await command(stub, ["rm", `${dir}/record.json`])).exit_code,
      ).toBe(0);
      await expect(
        stub.startRole("dev", input(["sleep", "100"])),
      ).rejects.toThrow();
      expect(
        (await command(stub, ["kill", "-0", String(next.pid)])).exit_code,
      ).toBe(0);
    }));

  it("preserves a surviving group and rejects stale physical-generation records", () =>
    owned(async (stub) => {
      const role = await stub.startRole("dev", input(["sleep", "100"]));
      const path = `/workspace/.vibeeasy-runtime/${role.generation}/dev/record.json`;
      const mutate = (body: string) =>
        command(stub, [
          "node",
          "-e",
          `const fs=require('fs');const p=${JSON.stringify(path)};const r=JSON.parse(fs.readFileSync(p));${body}`,
        ]);
      expect(
        (
          await mutate(
            "r.generation=crypto.randomUUID();fs.writeFileSync(p,JSON.stringify(r));",
          )
        ).exit_code,
      ).toBe(0);
      await expect(
        stub.startRole("dev", input(["sleep", "100"])),
      ).rejects.toThrow();
      expect(
        (await command(stub, ["kill", "-0", String(role.pid)])).exit_code,
      ).toBe(0);
      expect(
        (
          await mutate(
            `r.generation=${JSON.stringify(role.generation)};fs.writeFileSync(p,JSON.stringify(r));process.kill(r.supervisorPid,'SIGKILL');`,
          )
        ).exit_code,
      ).toBe(0);
      await expect(
        stub.startRole("dev", input(["sleep", "100"])),
      ).rejects.toThrow();
      expect(
        (await command(stub, ["kill", "-0", String(role.pid)])).exit_code,
      ).toBe(0);
      expect((await command(stub, ["test", "-f", path])).exit_code).toBe(0);
    }));

  it("claims startup once, recovers after DO eviction, bounds logs and settles the group", () =>
    owned(async (stub, id) => {
      const role = input(
        [
          "node",
          "-e",
          "process.on('SIGTERM',()=>{});setInterval(()=>{process.stdout.write('😀'.repeat(100));process.stderr.write('e'.repeat(100))},10)",
        ],
        10000,
        101,
      );
      const [first, second] = await Promise.all([
        stub.startRole("dev", role),
        stub.startRole("dev", role),
      ]);
      expect(first.id).toBe(second.id);
      expect(first.pid).toBe(second.pid);
      await stub.holdWork(nativeLeaseToken(id), Date.now() + 20000);
      await evictDurableObject(rawNativeSandbox(stub));
      const fresh = currentNativeSandbox(id);
      expect((await fresh.inspectRole("dev"))?.id).toBe(first.id);
      await expect
        .poll(async () => (await fresh.roleLogs("dev", 21)).truncated)
        .toBe(true);
      const logs = await fresh.roleLogs("dev", 21);
      expect(
        encoder.encode(logs.stdout + logs.stderr).length,
      ).toBeLessThanOrEqual(21);
      expect(logs.stdout + logs.stderr).not.toContain("�");
      expect(await fresh.stopRole("dev", Date.now() + 12000)).toBe(true);
      expect(await fresh.inspectRole("dev")).toBeNull();
      const replacement = await fresh.startRole("dev", input(["sleep", "100"]));
      expect(replacement.id).not.toBe(first.id);
      expect(replacement.generation).toBe(first.generation);
      await fresh.destroyCompute({
        purpose: "owned_test_reset",
        correlationId: crypto.randomUUID(),
      });
      expect(await fresh.inspectRole("dev")).toBeNull();
      const newPhysical = await fresh.startRole("dev", input(["sleep", "100"]));
      expect(newPhysical.generation).not.toBe(first.generation);
    }));
});
