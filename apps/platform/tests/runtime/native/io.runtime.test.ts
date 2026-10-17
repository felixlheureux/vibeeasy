import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { SandboxFileError } from "@cloudflare/sandbox";
import { describe, expect, it } from "vitest";
import { LIST_DIRECTORY_SCRIPT } from "../../../src/sandbox/directory-list-script.js";
import {
  atomicNativeWrite,
  nativeFiles,
  pinnedSource,
  readNativeFile,
} from "../../../src/sandbox/native-files.js";
import {
  type CommandInput,
  executionEnvironment,
  LOCAL_D1_PERSIST_PATH,
  VERIFICATION_DIR,
} from "../../../src/sandbox/native-io.js";
import { supervisedJson } from "../../../src/sandbox/native-process.js";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
  renewNativeFixtureAdmission,
} from "./lease-fixture.js";
import { nativePhase, traceSourceExec } from "./phase-fixture.js";
import { fixtureCommand } from "./privileged-fixture.js";
import { assertSemanticRestart } from "./semantic-restart-fixture.js";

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
async function tracedSource<T>(
  stub: Stub,
  phase: string,
  work: () => Promise<T>,
) {
  let restore = () => {};
  await runInDurableObject(rawNativeSandbox(stub), async (_instance, state) => {
    if (!state.container) throw Error("Container missing");
    restore = traceSourceExec(state.container);
  });
  try {
    return await nativePhase(phase, work);
  } finally {
    await runInDurableObject(rawNativeSandbox(stub), async () => restore());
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
  it("rejects malformed mode inputs in the real image before creating runtime state", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw Error("Container missing");
          const cases = [
            ["foreground", {}],
            ["command-init", {}],
            ["command-inspect", {}],
            ["command-wait", {}],
            ["command-cancel", {}],
            ["start", { role: "dev" }],
            ["locked-start", { role: "dev" }],
            ["role-run", { role: "dev" }],
            ["stop", { role: "dev" }],
            ["locked-stop", { role: "dev" }],
            ["inspect", { role: "dev" }],
            ["logs", { role: "dev" }],
            ["generation", {}],
            ["unknown", { role: "dev" }],
          ] as const;
          for (const [mode, value] of cases) {
            const process = await state.container.exec(
              [
                "node",
                "/opt/vibeeasy-runtime/process-supervisor.mts",
                mode,
                JSON.stringify(value),
              ],
              { cwd: "/workspace", env: executionEnvironment() },
            );
            const output = await process.output();
            expect(output.exitCode, mode).toBe(70);
            expect(new TextDecoder().decode(output.stderr), mode).toMatch(
              /native_input_invalid|invalid_role|invalid_mode/,
            );
          }
          const check = await state.container.exec(
            [
              "node",
              "-e",
              "const fs=require('node:fs');process.stdout.write(String(fs.existsSync('/workspace/.vibeeasy-runtime/absent-token')))",
            ],
            { cwd: "/workspace", env: executionEnvironment() },
          );
          expect(new TextDecoder().decode((await check.output()).stdout)).toBe(
            "false",
          );
        },
      );
    }));
  it("retains a nonzero terminal receipt and partial source after a lost reply, then rejects corruption", () =>
    owned(async (stub, id) => {
      await stub.mkdir("/workspace/project");
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw Error("Container missing");
          const generation = (await supervisedJson(
            state.container,
            "generation",
            { token: crypto.randomUUID() },
            Date.now() + 10_000,
            4096,
          )) as { generation: string };
          const token = crypto.randomUUID();
          const config = {
            ...input(
              [
                "node",
                "-e",
                "const fs=require('fs');fs.writeFileSync('starts',String(Number(fs.existsSync('starts')?fs.readFileSync('starts','utf8'):0)+1));fs.writeFileSync('partial','changed bytes');process.stdout.write('partial out');process.stderr.write('partial err');process.exit(7)",
              ],
              20_000,
            ),
            token,
            generation: generation.generation,
            projectId: id,
            ownerToken: crypto.randomUUID(),
            effectId: crypto.randomUUID(),
            cleanupMs: 1000,
          };
          const first = await supervisedJson(
            state.container,
            "foreground",
            config,
            config.deadlineMs,
            16384,
          );
          expect(first).toMatchObject({
            kind: "result",
            execution_id: token,
            exit_code: 7,
            command_status: "exited",
            local_activity: "settled",
          });
          // Simulate a transport that drops its reply after receipt publication.
          await expect(
            Promise.resolve(first).then(() => {
              throw Error("synthetic_lost_reply");
            }),
          ).rejects.toThrow("synthetic_lost_reply");
          const repeated = await supervisedJson(
            state.container,
            "foreground",
            config,
            config.deadlineMs,
            16384,
          );
          expect(repeated).toEqual(first);
          expect(repeated).toMatchObject({
            stdout: btoa("partial out"),
            stderr: btoa("partial err"),
          });
          const corrupt = await state.container.exec([
            "node",
            "-e",
            "require('fs').writeFileSync(process.argv[1],'x'.repeat(20000))",
            `/run/vibeeasy-commands/${token}/terminal.json`,
          ]);
          expect(await corrupt.exitCode).toBe(0);
          expect(
            await supervisedJson(
              state.container,
              "foreground",
              config,
              config.deadlineMs,
              16384,
            ),
          ).toMatchObject({
            command_status: "unknown",
            local_activity: "settled",
            phase: "receipt_invalid",
            execution_outcome: "unknown",
          });
          for (const bytes of ["{", ""]) {
            const corrupt = await state.container.exec([
              "node",
              "-e",
              "require('fs').writeFileSync(process.argv[1],process.argv[2])",
              `/run/vibeeasy-commands/${token}/terminal.json`,
              bytes,
            ]);
            expect(await corrupt.exitCode).toBe(0);
            expect(
              await supervisedJson(
                state.container,
                "foreground",
                config,
                config.deadlineMs,
                16384,
              ),
            ).toMatchObject({
              command_status: "unknown",
              local_activity: "settled",
              phase: "receipt_invalid",
            });
          }
          const missing = await state.container.exec([
            "unlink",
            `/run/vibeeasy-commands/${token}/terminal.json`,
          ]);
          expect(await missing.exitCode).toBe(0);
          expect(
            await supervisedJson(
              state.container,
              "foreground",
              config,
              config.deadlineMs,
              16384,
            ),
          ).toMatchObject({
            command_status: "unknown",
            local_activity: "settled",
            execution_outcome: "unknown",
          });
          const late = {
            ...config,
            token: crypto.randomUUID(),
            deadlineMs: Date.now() - 1,
          };
          for (let attempt = 0; attempt < 2; attempt++)
            expect(
              await supervisedJson(
                state.container,
                "foreground",
                late,
                Date.now() + 10_000,
                16384,
              ),
            ).toMatchObject({
              kind: "not_started",
              reason: "cancelled_before_admission",
            });
        },
      );
      // A subsequent real command verifies both preserved bytes and no replay.
      // Source Files protocol coverage remains in its independent cases below.
      expect((await command(stub, ["cat", "starts", "partial"])).stdout).toBe(
        "1changed bytes",
      );
    }));
  it("settles an escaped setsid writer before another source command observes it", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      const result = await command(
        stub,
        [
          "node",
          "-e",
          "const fs=require('fs');const {spawn}=require('child_process');const child=spawn('setsid',['node','-e',\"const fs=require('fs');fs.writeFileSync('escaped-ready','1');setInterval(()=>{if(fs.existsSync('continue'))fs.writeFileSync('escaped-after','bad')},10)\"],{stdio:'ignore'});child.unref();const timer=setInterval(()=>{if(fs.existsSync('escaped-ready')){clearInterval(timer);process.exit(7)}},10)",
        ],
        20000,
      );
      expect(result).toMatchObject({
        exit_code: 7,
        command_status: "exited",
        local_activity: "settled",
      });
      const observed = await command(stub, [
        "node",
        "-e",
        "const fs=require('fs');fs.writeFileSync('continue','1');setTimeout(()=>process.stdout.write(String(fs.existsSync('escaped-after'))),250)",
      ]);
      expect(observed.stdout).toBe("false");
    }));
  it("separates nonzero/124 from launch failure, with explicit cwd/env and no late timer", () =>
    owned(async (stub) => {
      expect(
        await stub.runCommand({
          ...input(["absent-vibeeasy-executable"]),
          deadlineMs: Date.now() - 1,
        }),
      ).toEqual({ kind: "not_started" });
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
      await stub.mkdir("/workspace/project");
      expect(
        await stub.runCommand(input(["absent-vibeeasy-executable"])),
      ).toMatchObject({ kind: "not_started", reason: "ENOENT" });
      expect(
        await stub.runCommand(input(["/run/vibeeasy-commands"])),
      ).toMatchObject({ kind: "not_started", reason: "EACCES" });
      expect(
        await command(stub, [
          "node",
          "-e",
          "process.stdout.write(process.cwd()+'|'+process.env.HOME+'|'+process.env.VIBEEASY_D1_PERSIST_PATH+'|'+String(process.env.SANDBOX_SLEEP_AFTER));process.exitCode=124",
        ]),
      ).toMatchObject({
        exit_code: 124,
        stdout:
          "/workspace/project|/home/vibeeasy|/workspace/.vibeeasy/d1|undefined",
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
      await stub.mkdir("/workspace/project");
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
      await stub.mkdir("/workspace/project");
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
      expect(result.local_activity).toBe("settled");
    }));
  it("enforces the original remote deadline and records trustworthy timeout evidence", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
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
      await stub.mkdir("/workspace/project");
      await stub.ensureCompute();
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
        local_activity: "settled",
      });
    }));
  it("runs the guest without root capabilities or access to protected receipts", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      const result = await command(stub, [
        "node",
        "-e",
        "const fs=require('fs');const s=fs.readFileSync('/proc/self/status','utf8');if(process.geteuid()!==10001||!/^CapEff:\\s+0+$/m.test(s)||!/^NoNewPrivs:\\s+1$/m.test(s))process.exit(2);try{fs.writeFileSync('/run/vibeeasy-commands/forged','bad');process.exit(3)}catch(e){if(e.code!=='EACCES')throw e}process.stdout.write('guest denied')",
      ]);
      expect(result).toMatchObject({
        stdout: "guest denied",
        local_activity: "settled",
      });
      await command(stub, [
        "node",
        "-e",
        "require('fs').writeFileSync('inject.cjs',\"const fs=require('fs');try{fs.writeFileSync('/run/vibeeasy-commands/environment-injected','bad');process.exit(3)}catch(e){if(e.code!=='EACCES')throw e}\")",
      ]);
      expect(
        await stub.runCommand({
          ...input([
            "node",
            "-e",
            "process.stdout.write(String(process.getuid()))",
          ]),
          env: {
            ...executionEnvironment(),
            NODE_OPTIONS: "--require=/workspace/project/inject.cjs",
          },
        }),
      ).toMatchObject({
        kind: "result",
        exit_code: 0,
        stdout: "10001",
        local_activity: "settled",
      });
    }));
  it("distinguishes zombie-only descendants from live descendants and nonzero parents", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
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
  it("reads bytes and atomically replaces source with parent creation", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      await tracedSource(stub, "first atomic write", () =>
        stub.writeSource(
          "/workspace/project/nested/source.txt",
          encoder.encode("old😀"),
          Date.now() + 10000,
        ),
      );
      expect(
        new TextDecoder().decode(
          (await tracedSource(stub, "first read", () =>
            stub.readSource(
              "/workspace/project/nested/source.txt",
              20,
              Date.now() + 10000,
            ),
          )) ?? undefined,
        ),
      ).toBe("old😀");
      await tracedSource(stub, "second atomic write", () =>
        stub.writeSource(
          "/workspace/project/nested/source.txt",
          encoder.encode("new"),
          Date.now() + 10000,
        ),
      );
      expect(
        new TextDecoder().decode(
          (await tracedSource(stub, "second read", () =>
            stub.readSource(
              "/workspace/project/nested/source.txt",
              20,
              Date.now() + 10000,
            ),
          )) ?? undefined,
        ),
      ).toBe("new");
      expect(
        await tracedSource(stub, "absent read", () =>
          stub.readSource("/workspace/project/absent", 20, Date.now() + 10000),
        ),
      ).toBeNull();
    }));
  it("rejects bounded, symlink and traversal source access under separate admissions", async () => {
    // A failed native call may leave admission unknown; each denial has its
    // own Project so later assertions never bypass that fence.
    for (const [operation, path, maxBytes] of [
      ["readSource", "/workspace/project/nested/source.txt", 1],
      ["readSource", "/workspace/project/escape/passwd", 100],
      ["readSource", "/workspace/project/link", 100],
      ["readSource", "/workspace/project/../outside", 100],
      ["readSource", "/workspace/project/.git/config", 100],
      ["writeSource", "/workspace/project/escape/passwd", 0],
    ] as const) {
      await owned(async (stub, id) => {
        await stub.mkdir("/workspace/project");
        await stub.writeSource(
          "/workspace/project/nested/source.txt",
          encoder.encode("new"),
          Date.now() + 10000,
        );
        await command(stub, [
          "sh",
          "-c",
          "ln -s /etc /workspace/project/escape;ln -s /etc/passwd /workspace/project/link",
        ]);
        await runInDurableObject(rawNativeSandbox(stub), async (instance) => {
          await expect(
            instance.perform(nativeLeaseToken(id), operation, [
              path,
              operation === "readSource" ? maxBytes : encoder.encode("bad"),
              Date.now() + 10000,
            ]),
          ).rejects.toThrow();
        });
      });
    }
  });
  it("preserves old content after streamed write interruption and distinguishes real errno", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      await stub.ensureCompute();
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw new Error("container missing");
          const files = nativeFiles(state.container, 4096);
          const restoreTrace = traceSourceExec(state.container);
          const controller = new AbortController();
          const path = "/workspace/project/atomic";
          try {
            await nativePhase("interruption fixture initial write", () =>
              files.writeFile(path, "old"),
            );
            // Pinned Files awaits the first stdin write before the next read.
            // No prefetch: an immediate start() error would discard queued bytes.
            let reads = 0;
            const broken = new ReadableStream<Uint8Array>(
              {
                pull(control) {
                  if (reads++ === 0) control.enqueue(encoder.encode("partial"));
                  else control.error(new Error("source interrupted"));
                },
              },
              { highWaterMark: 0 },
            );
            await expect(
              nativePhase("interrupted atomic write", () =>
                atomicNativeWrite(files, path, broken, controller.signal),
              ),
            ).rejects.toThrow();
            expect(reads).toBe(2);
            expect(
              await nativePhase(
                "interruption fixture retained read",
                async () => (await files.readFile(path)).text(),
              ),
            ).toBe("old");
            await nativePhase("interruption fixture replacement", () =>
              atomicNativeWrite(
                files,
                path,
                encoder.encode("new"),
                controller.signal,
              ),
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
            restoreTrace();
          }
        },
      );
    }));
  it("keeps the descriptor-based shallow directory producer and its entry/byte limits", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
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
  it("keeps Working auth out of command lines, durable records and logs while ordinary exec has no auth env", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      const secret = "Wub1KlQzk6VNVl0Kn95LdE2j_cGPxfooD0PjGIfAnb4";
      const intent = input([
        "node",
        "-e",
        "const key=process.env.BETTER_AUTH_SECRET;process.stdout.write(key.slice(0,11));require('http').createServer((q,r)=>{if(q.url==='/finish'){process.stdout.write(key.slice(11));process.stderr.write(key)}r.end(JSON.stringify({auth:!!key,origin:process.env.VIBEEASY_APP_ORIGIN}))}).listen(5173,'0.0.0.0')",
      ]);
      intent.env.BETTER_AUTH_SECRET = secret;
      intent.env.VIBEEASY_APP_ORIGIN =
        "https://prj-01k5dpy000e008000000000004.preview.vibeeasy.dev";
      intent.runtimeIdentity = "a".repeat(64);
      const role = await stub.startRole("dev", intent);
      expect(JSON.stringify(role)).not.toContain(secret);
      expect(role.runtimeIdentity).toBe(intent.runtimeIdentity);
      await expect
        .poll(
          async () =>
            (
              await command(stub, [
                "curl",
                "--silent",
                "http://127.0.0.1:5173/",
              ])
            ).stdout,
        )
        .toBe(
          JSON.stringify({
            auth: true,
            origin: intent.env.VIBEEASY_APP_ORIGIN,
          }),
        );
      expect((await stub.roleLogs("dev", 4096)).stdout).toBe("");
      await command(stub, ["curl", "--silent", "http://127.0.0.1:5173/finish"]);
      const logs = await stub.roleLogs("dev", 4096);
      expect(logs.stdout).toBe("[REDACTED]");
      expect(logs.stderr).toBe("[REDACTED]");
      expect(JSON.stringify(await stub.inspectRole("dev"))).not.toContain(
        secret,
      );
      const scan = await fixtureCommand(stub, [
        "node",
        "-e",
        "const fs=require('fs');const secret=Buffer.from('577562314b6c517a6b36564e566c304b6e39354c6445326a5f63475078666f6f4430506a474966416e6234','hex');for(const pid of fs.readdirSync('/proc').filter(p=>/^\\d+$/.test(p))){try{const cmd=fs.readFileSync('/proc/'+pid+'/cmdline');if(cmd.includes(secret))process.exit(2);if(cmd.includes('process-supervisor.mts')&&fs.readFileSync('/proc/'+pid+'/environ').includes('BETTER_AUTH_SECRET='))process.exit(4)}catch(e){if(!['ENOENT','ESRCH'].includes(e.code))throw e}}function scan(dir){for(const f of fs.readdirSync(dir,{withFileTypes:true})){const path=dir+'/'+f.name;if(f.isDirectory())scan(path);else if(f.isFile()&&fs.readFileSync(path).includes(secret))process.exit(3)}}scan('/workspace/.vibeeasy-runtime');process.stdout.write(String(process.env.BETTER_AUTH_SECRET)+'|'+String(process.env.VIBEEASY_APP_ORIGIN));",
      ]);
      expect(scan).toMatchObject({
        exit_code: 0,
        stdout: "undefined|undefined",
      });
      await stub.stopRole("dev", Date.now() + 10000, role.id);
    }));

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
      await stub.mkdir("/workspace/project");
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
    "starts the actual image semantic role, restores health and retains real language-server failures",
    () =>
      owned(async (stub, id) => {
        await stub.mkdir("/workspace/project");
        await assertSemanticRestart(stub, id, true);
      }),
    // Real role restarts and the independent protocol failures exceed the
    // ordinary 60-second fixture budget on the native image.
    120000,
  );
  it("restarts an exited dev role once and retains unsaved source and local DB bytes", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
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
        (await fixtureCommand(stub, ["kill", "-TERM", String(first.pid)]))
          .exit_code,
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
      await expect(
        stub.stopRole("dev", Date.now() + 10000, first.id),
      ).rejects.toThrow();
      expect(
        (await fixtureCommand(stub, ["kill", "-0", String(next.pid)]))
          .exit_code,
      ).toBe(0);
    }));

  it("fences an unacknowledged spawn failure", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      await expect(
        stub.startRole("dev", input(["missing-role-executable"])),
      ).rejects.toThrow();
      await expect(
        stub.startRole("dev", input(["sleep", "100"])),
      ).rejects.toThrow("Native fixture ownership revoked");
    }));

  it("recovers a post-acknowledgement role exit", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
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
    }));

  it("preserves corrupt and missing role ownership records", async () => {
    for (const corruption of ["birth", "invalid-json", "missing"] as const)
      await owned(async (stub) => {
        await stub.mkdir("/workspace/project");
        const role = await stub.startRole("dev", input(["sleep", "100"]));
        const path = `/workspace/.vibeeasy-runtime/${role.generation}/dev/record.json`;
        const script =
          corruption === "birth"
            ? `const fs=require('fs');const p=${JSON.stringify(path)};const r=JSON.parse(fs.readFileSync(p));r.birth='0';fs.writeFileSync(p,JSON.stringify(r));`
            : corruption === "invalid-json"
              ? `require('fs').writeFileSync(${JSON.stringify(path)},'{');`
              : `require('fs').unlinkSync(${JSON.stringify(path)});`;
        expect(
          (await fixtureCommand(stub, ["node", "-e", script])).exit_code,
        ).toBe(0);
        await expect(
          stub.startRole("dev", input(["sleep", "100"])),
        ).rejects.toThrow();
        expect(
          (await fixtureCommand(stub, ["kill", "-0", String(role.pid)]))
            .exit_code,
        ).toBe(0);
      });
  });

  it("preserves a surviving group and rejects stale physical-generation records", async () => {
    for (const scenario of ["stale-generation", "surviving-group"] as const)
      await owned(async (stub) => {
        await stub.mkdir("/workspace/project");
        const role = await stub.startRole("dev", input(["sleep", "100"]));
        const path = `/workspace/.vibeeasy-runtime/${role.generation}/dev/record.json`;
        const body =
          scenario === "stale-generation"
            ? "r.generation=crypto.randomUUID();fs.writeFileSync(p,JSON.stringify(r));"
            : "process.kill(r.supervisorPid,'SIGKILL');";
        expect(
          (
            await fixtureCommand(stub, [
              "node",
              "-e",
              `const fs=require('fs');const p=${JSON.stringify(path)};const r=JSON.parse(fs.readFileSync(p));${body}`,
            ])
          ).exit_code,
        ).toBe(0);
        await expect(
          stub.startRole("dev", input(["sleep", "100"])),
        ).rejects.toThrow();
        expect(
          (await fixtureCommand(stub, ["kill", "-0", String(role.pid)]))
            .exit_code,
        ).toBe(0);
        expect(
          (await fixtureCommand(stub, ["test", "-f", path])).exit_code,
        ).toBe(0);
      });
  });

  it("claims startup once, recovers after DO eviction, bounds logs and settles the group", () =>
    owned(async (stub, id) => {
      await stub.mkdir("/workspace/project");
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
      let fresh = currentNativeSandbox(id);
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
      await renewNativeFixtureAdmission(id);
      fresh = currentNativeSandbox(id);
      await fresh.mkdir("/workspace/project");
      const newPhysical = await fresh.startRole("dev", input(["sleep", "100"]));
      expect(newPhysical.generation).not.toBe(first.generation);
    }));
});

describe("verification-root native image containment", () => {
  it("does not wake cold compute, and returns missing without recreating artifacts", () =>
    owned(async (stub) => {
      expect(
        await stub.readVerificationImage("absent.png", Date.now() + 10000),
      ).toBeNull();
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
      await stub.mkdir("/workspace/project");
      expect(
        await stub.readVerificationImage("absent.png", Date.now() + 10000),
      ).toBeNull();
    }));
  it("pins directories/file through rename and rejects mutation of the opened inode", () =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      await command(stub, [
        "node",
        "-e",
        `const fs=require('fs');fs.mkdirSync('${VERIFICATION_DIR}/run',{recursive:true});fs.writeFileSync('${VERIFICATION_DIR}/run/result.png','original');fs.mkdirSync('${VERIFICATION_DIR}/evil');fs.writeFileSync('${VERIFICATION_DIR}/evil/result.png','secret');`,
      ]);
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw Error("Container missing");
          const container = state.container;
          const path = `${VERIFICATION_DIR}/run/result.png`;
          const result = await pinnedSource(
            container,
            "verification",
            path,
            Date.now() + 10000,
            async (files, pin, signal) => {
              await files.rename(
                `${VERIFICATION_DIR}/run`,
                `${VERIFICATION_DIR}/renamed`,
                { signal },
              );
              const child = await container.exec([
                "ln",
                "-s",
                `${VERIFICATION_DIR}/evil`,
                `${VERIFICATION_DIR}/run`,
              ]);
              expect(await child.exitCode).toBe(0);
              return readNativeFile(files, pin.path, 100, signal, false);
            },
            100,
          );
          if (!result) throw Error("Pinned observation missing");
          expect(new TextDecoder().decode(result)).toBe("original");
          await expect(
            pinnedSource(
              container,
              "verification",
              `${VERIFICATION_DIR}/renamed/result.png`,
              Date.now() + 10000,
              async (files, pin, signal) => {
                const bytes = await readNativeFile(
                  files,
                  pin.path,
                  100,
                  signal,
                  false,
                );
                await files.writeFile(pin.path, "concurrent", { signal });
                return bytes;
              },
              100,
            ),
          ).rejects.toThrow("cleanup uncertain");
        },
      );
    }));
  it.each([
    "file_symlink",
    "parent_symlink",
    "hardlink",
    "fifo",
    "oversize",
    "root_symlink",
  ])("rejects %s before leaking any bytes", (mode) =>
    owned(async (stub) => {
      await stub.mkdir("/workspace/project");
      const script = `const fs=require('fs');const root='${VERIFICATION_DIR}';fs.writeFileSync('/workspace/project/private','private');fs.mkdirSync(root+'/run',{recursive:true});const mode=${JSON.stringify(mode)};
      if(mode==='file_symlink')fs.symlinkSync('/workspace/project/private',root+'/run/result');
      if(mode==='parent_symlink'){fs.rmdirSync(root+'/run');fs.symlinkSync('/workspace/project',root+'/run');}
      if(mode==='hardlink')fs.linkSync('/workspace/project/private',root+'/run/result');
      if(mode==='oversize')fs.writeFileSync(root+'/run/result',Buffer.alloc(2*1024*1024+1));
      if(mode==='root_symlink'){fs.rmSync(root,{recursive:true});fs.symlinkSync('/workspace/project',root);}`;
      await command(stub, ["node", "-e", script]);
      if (mode === "fifo")
        await command(stub, ["mkfifo", `${VERIFICATION_DIR}/run/result`]);
      await expect(
        stub.readVerificationImage("run/result", Date.now() + 10000),
      ).rejects.toThrow();
    }),
  );
});
