import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { expect, it } from "vitest";
import type { SourceManifest } from "../../../src/development-source/manifest.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import { captureSourceFiles as captureNativeFiles } from "../../../src/sandbox/source-capture.js";
import { leasedNativeSandbox, rawNativeSandbox } from "./lease-fixture.js";

type Stub = ReturnType<typeof env.PROJECT_SANDBOX.getByName>;
const deadline = () => Date.now() + 30_000;
async function newCapture(stub: Stub, baseline: SourceManifest | null = null) {
  const generation = await stub.inspectGeneration(deadline());
  if (!generation) throw Error("Generation missing");
  return stub.captureSourceFiles(
    crypto.randomUUID(),
    generation,
    deadline(),
    baseline,
  );
}
async function command(stub: Stub, script: string) {
  const result = await stub.runCommand({
    argv: ["node", "-e", script],
    cwd: "/workspace/project",
    env: executionEnvironment(),
    deadlineMs: deadline(),
    maxOutputBytes: 4096,
  });
  expect(result).toMatchObject({
    kind: "result",
    execution_outcome: "completed",
    exit_code: 0,
  });
}
async function owned(work: (stub: Stub, id: string) => Promise<void>) {
  const id = crypto.randomUUID();
  const stub = await leasedNativeSandbox(id);
  try {
    await stub.mkdir("/workspace/project");
    await work(stub, id);
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
}

it("distinguishes an absent attempt receipt from a retained capture", () =>
  owned(async (stub) => {
    await command(stub, "require('fs').writeFileSync('a.txt','saved')");
    const observed = await stub.inspectGeneration(deadline());
    if (!observed) throw Error("Generation missing");
    const attempt = crypto.randomUUID();
    expect(
      await stub.inspectSourceCaptureIfPresent(attempt, observed, deadline()),
    ).toBeNull();
    const capture = await stub.captureSourceFiles(
      attempt,
      observed,
      deadline(),
    );
    if (!capture) throw Error("Capture missing");
    try {
      expect(
        await stub.inspectSourceCaptureIfPresent(attempt, observed, deadline()),
      ).toMatchObject({ attempt, revision: capture.revision });
    } finally {
      await stub.releaseSourceCapture(attempt, observed, deadline());
    }
    const partial = crypto.randomUUID();
    await runInDurableObject(
      rawNativeSandbox(stub),
      async (_instance, state) => {
        if (!state.container) throw Error("Container missing");
        const process = await state.container.exec(
          [
            "node",
            "-e",
            `require('fs').mkdirSync('/workspace/.vibeeasy-runtime/source-captures/${observed}/${partial}',{recursive:true})`,
          ],
          { cwd: "/workspace" },
        );
        expect(await process.exitCode).toBe(0);
      },
    );
    try {
      const failure = await runInDurableObject(
        rawNativeSandbox(stub),
        async (instance) => {
          try {
            await instance.inspectSourceCaptureIfPresent(
              partial,
              observed,
              deadline(),
            );
            return null;
          } catch (error) {
            return error instanceof Error ? error.message : "unknown";
          }
        },
      );
      expect(failure).toMatch(/capture failed/);
    } finally {
      await stub.releaseSourceCapture(partial, observed, deadline());
    }
  }));

it("stages only files changed from a supplied source manifest", () =>
  owned(async (stub) => {
    await command(
      stub,
      "const fs=require('fs'); fs.writeFileSync('a.txt','old'); fs.writeFileSync('b.txt','same'); fs.writeFileSync('c.txt','remove'); fs.writeFileSync('d.sh','run')",
    );
    const first = await newCapture(stub);
    if (!first) throw Error("First capture missing");
    try {
      await command(
        stub,
        "const fs=require('fs'); fs.writeFileSync('a.txt','new'); fs.unlinkSync('c.txt'); fs.chmodSync('d.sh',0o755)",
      );
      const second = await newCapture(stub, first.manifest);
      if (!second) throw Error("Second capture missing");
      try {
        expect(second.manifest.entries.map((entry) => entry.path)).toEqual([
          "a.txt",
          "b.txt",
          "d.sh",
        ]);
        expect(second.stagedIndices).toEqual([0, 2]);
        expect(second.manifest.entries[2]).toMatchObject({ executable: true });
        expect(
          new TextDecoder().decode(
            await stub.openCapturedFile(second, 0, deadline()),
          ),
        ).toBe("new");
        const unchanged = await runInDurableObject(
          rawNativeSandbox(stub),
          async (instance) => {
            try {
              await instance.openCapturedFile(second, 1, deadline());
              return null;
            } catch (error) {
              return error instanceof Error ? error.message : "unknown";
            }
          },
        );
        expect(unchanged).toMatch(/unchanged/);
      } finally {
        await stub.releaseSourceCapture(
          second.attempt,
          second.generation,
          deadline(),
        );
      }
    } finally {
      await stub.releaseSourceCapture(
        first.attempt,
        first.generation,
        deadline(),
      );
    }
  }));

it("stages immutable bytes across live edits and detects captured corruption", () =>
  owned(async (stub) => {
    await command(stub, "require('fs').writeFileSync('a.txt','before')");
    const capture = await newCapture(stub);
    expect(capture).not.toBeNull();
    if (!capture) throw Error("capture missing");
    const index = capture.manifest.entries.findIndex(
      (entry) => entry.path === "a.txt",
    );
    expect(index).toBeGreaterThanOrEqual(0);
    try {
      await command(stub, "require('fs').writeFileSync('a.txt','after!')");
      expect(
        new TextDecoder().decode(
          await stub.openCapturedFile(capture, index, deadline()),
        ),
      ).toBe("before");
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw Error("Container missing");
          const process = await state.container.exec(
            [
              "node",
              "-e",
              `require('fs').writeFileSync('/workspace/.vibeeasy-runtime/source-captures/${capture.generation}/${capture.attempt}/${index}','tamper')`,
            ],
            { cwd: "/workspace" },
          );
          expect(await process.exitCode).toBe(0);
        },
      );
      const mismatch = await runInDurableObject(
        rawNativeSandbox(stub),
        async (instance) => {
          try {
            await instance.openCapturedFile(capture, index, deadline());
            return null;
          } catch (error) {
            return error;
          }
        },
      );
      expect(mismatch).toBeInstanceOf(Error);
      expect((mismatch as Error).message).toMatch(/checksum|byte count/);
    } finally {
      await stub.releaseSourceCapture(
        capture.attempt,
        capture.generation,
        deadline(),
      );
    }
  }));

it("captures during a running foreground command and preserves prior files", () =>
  owned(async (stub) => {
    await command(stub, "require('fs').writeFileSync('stable.txt','saved')");
    const running = stub.runCommand({
      argv: ["node", "-e", "setTimeout(()=>process.exit(0),3000)"],
      cwd: "/workspace/project",
      env: executionEnvironment(),
      deadlineMs: deadline(),
      maxOutputBytes: 4096,
    });
    const capture = await newCapture(stub);
    expect(capture).not.toBeNull();
    if (!capture) throw Error("capture missing");
    try {
      const index = capture.manifest.entries.findIndex(
        (entry) => entry.path === "stable.txt",
      );
      expect(index).toBeGreaterThanOrEqual(0);
      expect(
        new TextDecoder().decode(
          await stub.openCapturedFile(capture, index, deadline()),
        ),
      ).toBe("saved");
      expect(await running).toMatchObject({ kind: "result", exit_code: 0 });
    } finally {
      await stub.releaseSourceCapture(
        capture.attempt,
        capture.generation,
        deadline(),
      );
    }
  }));

it("rejects a source symlink without a completed capture", () =>
  owned(async (stub) => {
    await command(
      stub,
      "require('fs').symlinkSync('/etc/passwd','secret-link')",
    );
    const failure = await runInDurableObject(
      rawNativeSandbox(stub),
      async (instance) => {
        try {
          const generation = await instance.inspectGeneration(deadline());
          if (!generation) throw Error("Generation missing");
          await instance.captureSourceFiles(
            crypto.randomUUID(),
            generation,
            deadline(),
          );
          return null;
        } catch (error) {
          return error;
        }
      },
    );
    expect(failure).toBeInstanceOf(Error);
  }));

it("bounds retained staging and keeps earlier receipts after a rejected attempt", () =>
  owned(async (stub) => {
    await command(stub, "require('fs').writeFileSync('stable.txt','saved')");
    const first = await newCapture(stub);
    const second = await newCapture(stub);
    if (!first || !second) throw Error("capture missing");
    try {
      const generation = first.generation;
      const rejected = await runInDurableObject(
        rawNativeSandbox(stub),
        async (instance) => {
          try {
            await instance.captureSourceFiles(
              crypto.randomUUID(),
              generation,
              deadline(),
            );
            return null;
          } catch (error) {
            return error;
          }
        },
      );
      expect(rejected).toBeInstanceOf(Error);
      expect(
        await stub.inspectSourceCapture(first.attempt, generation, deadline()),
      ).toMatchObject({ revision: first.revision });
      expect(
        await stub.inspectSourceCapture(second.attempt, generation, deadline()),
      ).toMatchObject({ revision: second.revision });
    } finally {
      await stub.releaseSourceCapture(
        first.attempt,
        first.generation,
        deadline(),
      );
      await stub.releaseSourceCapture(
        second.attempt,
        second.generation,
        deadline(),
      );
    }
  }));

it("inventories binary, empty, executable and Git assume-unchanged source", () =>
  owned(async (stub) => {
    await command(
      stub,
      [
        "const fs=require('fs'),cp=require('child_process');",
        "cp.execFileSync('git',['init','-q']);",
        "fs.writeFileSync('binary.bin',Buffer.from([0,255,1]));",
        "fs.writeFileSync('empty.txt','');",
        "fs.writeFileSync('run.sh','#!/bin/sh\\nexit 0\\n',{mode:0o755});",
        "fs.writeFileSync('.env.example','EXAMPLE=1');",
        "fs.writeFileSync('.env.local','SECRET=1');",
        "cp.execFileSync('git',['add','binary.bin','empty.txt','run.sh']);",
        "cp.execFileSync('git',['-c','user.name=test','-c','user.email=test@example.invalid','commit','-qm','base']);",
        "cp.execFileSync('git',['update-index','--assume-unchanged','binary.bin']);",
        "fs.writeFileSync('binary.bin',Buffer.from([0,254,1]));",
      ].join(""),
    );
    const capture = await newCapture(stub);
    if (!capture) throw Error("capture missing");
    try {
      const paths = capture.manifest.entries.map((entry) => entry.path);
      expect(paths).toContain("binary.bin");
      expect(paths).toContain("empty.txt");
      expect(paths).toContain("run.sh");
      expect(paths).toContain(".env.example");
      expect(paths).not.toContain(".env.local");
      expect(paths.every((path) => !path.startsWith(".git/"))).toBe(true);
      expect(
        capture.manifest.entries.find((entry) => entry.path === "empty.txt"),
      ).toMatchObject({ size: 0 });
      expect(
        capture.manifest.entries.find((entry) => entry.path === "run.sh"),
      ).toMatchObject({ executable: true });
      const index = paths.indexOf("binary.bin");
      expect(
        Array.from(await stub.openCapturedFile(capture, index, deadline())),
      ).toEqual([0, 254, 1]);
    } finally {
      await stub.releaseSourceCapture(
        capture.attempt,
        capture.generation,
        deadline(),
      );
    }
  }));

it("rejects an obsolete generation before opening captured bytes", () =>
  owned(async (stub) => {
    await command(stub, "require('fs').writeFileSync('a.txt','saved')");
    const capture = await newCapture(stub);
    if (!capture) throw Error("capture missing");
    try {
      const stale = { ...capture, generation: crypto.randomUUID() };
      const failure = await runInDurableObject(
        rawNativeSandbox(stub),
        async (instance) => {
          try {
            await instance.openCapturedFile(stale, 0, deadline());
            return null;
          } catch (error) {
            return error;
          }
        },
      );
      expect(failure).toBeInstanceOf(Error);
      expect((failure as Error).message).toMatch(/generation changed/);
    } finally {
      await stub.releaseSourceCapture(
        capture.attempt,
        capture.generation,
        deadline(),
      );
    }
  }));

it("rejects a concurrent native capture lock and continues after its owner exits", () =>
  owned(async (stub) => {
    await command(stub, "require('fs').writeFileSync('a.txt','saved')");
    const generation = await stub.inspectGeneration(deadline());
    if (!generation) throw Error("Generation missing");
    await runInDurableObject(
      rawNativeSandbox(stub),
      async (instance, state) => {
        if (!state.container) throw Error("Container missing");
        const process = await state.container.exec(
          [
            "flock",
            "-F",
            "-n",
            "/workspace/.vibeeasy-runtime/source-capture.lock",
            "node",
            "-e",
            "process.stdout.write('locked');setInterval(()=>{},1000)",
          ],
          { cwd: "/workspace" },
        );
        if (!process.stdout) throw Error("Lock process stdout missing");
        const reader = process.stdout.getReader();
        try {
          const marker = await reader.read();
          expect(new TextDecoder().decode(marker.value)).toBe("locked");
          const rejected = await (async () => {
            try {
              await instance.captureSourceFiles(
                crypto.randomUUID(),
                generation,
                deadline(),
              );
              return null;
            } catch (error) {
              return error;
            }
          })();
          expect(rejected).toBeInstanceOf(Error);
          expect((rejected as Error).message).toMatch(/busy/);
        } finally {
          process.kill(15);
          await process.exitCode;
          await reader.cancel();
          reader.releaseLock();
        }
      },
    );
    const capture = await newCapture(stub);
    if (!capture) throw Error("capture missing");
    await stub.releaseSourceCapture(
      capture.attempt,
      capture.generation,
      deadline(),
    );
  }));

it("never reports a partial manifest while an actual file is overwritten and renamed", () =>
  owned(async (stub) => {
    await command(
      stub,
      "require('fs').writeFileSync('hot.bin',Buffer.alloc(8*1024*1024,1))",
    );
    const generation = await stub.inspectGeneration(deadline());
    if (!generation) throw Error("Generation missing");
    const attempt = crypto.randomUUID();
    const outcome = await runInDurableObject(
      rawNativeSandbox(stub),
      async (instance, state) => {
        if (!state.container) throw Error("Container missing");
        const writer = await state.container.exec(
          [
            "node",
            "-e",
            [
              "const fs=require('fs');let n=0;process.stdout.write('started');",
              "const timer=setInterval(()=>{const data=Buffer.alloc(8192,++n%256);",
              "fs.writeFileSync('replacement',data);fs.renameSync('replacement','hot.bin');},1);",
              "setTimeout(()=>{clearInterval(timer);process.exit(0)},1500);",
            ].join(""),
          ],
          { cwd: "/workspace/project" },
        );
        if (!writer.stdout) throw Error("Writer stdout missing");
        const reader = writer.stdout.getReader();
        try {
          expect(new TextDecoder().decode((await reader.read()).value)).toBe(
            "started",
          );
          try {
            return {
              capture: await instance.captureSourceFiles(
                attempt,
                generation,
                deadline(),
              ),
              error: null,
            };
          } catch (error) {
            return { capture: null, error };
          }
        } finally {
          await writer.exitCode;
          await reader.cancel();
          reader.releaseLock();
        }
      },
    );
    if (outcome.capture) {
      const capture = outcome.capture;
      try {
        expect(
          capture.manifest.entries.some((entry) => entry.path === "hot.bin"),
        ).toBe(true);
        for (let index = 0; index < capture.manifest.entries.length; index++) {
          const bytes = await stub.openCapturedFile(capture, index, deadline());
          expect(bytes.byteLength).toBe(capture.manifest.entries[index]?.size);
        }
      } finally {
        await stub.releaseSourceCapture(
          capture.attempt,
          capture.generation,
          deadline(),
        );
      }
    } else {
      expect(outcome.error).toBeInstanceOf(Error);
      expect((outcome.error as Error).message).toMatch(/busy|failed/);
      const missing = await runInDurableObject(
        rawNativeSandbox(stub),
        async (instance) => {
          try {
            await instance.inspectSourceCapture(
              attempt,
              generation,
              deadline(),
            );
            return null;
          } catch (error) {
            return error;
          }
        },
      );
      expect(missing).toBeInstanceOf(Error);
    }
  }));

it("detects same-size bytes after mtime restoration", () =>
  owned(async (stub) => {
    await command(
      stub,
      "const f=require('fs');f.writeFileSync('a.txt','aaaa');f.utimesSync('a.txt',1000,1000)",
    );
    const first = await newCapture(stub);
    if (!first) throw Error("capture missing");
    try {
      await command(
        stub,
        "const f=require('fs');f.writeFileSync('a.txt','bbbb');f.utimesSync('a.txt',1000,1000)",
      );
      const second = await newCapture(stub);
      if (!second) throw Error("capture missing");
      try {
        expect(second.revision).not.toBe(first.revision);
        expect(
          new TextDecoder().decode(
            await stub.openCapturedFile(second, 0, deadline()),
          ),
        ).toBe("bbbb");
      } finally {
        await stub.releaseSourceCapture(
          second.attempt,
          second.generation,
          deadline(),
        );
      }
    } finally {
      await stub.releaseSourceCapture(
        first.attempt,
        first.generation,
        deadline(),
      );
    }
  }));

it("inspects the exact completed attempt after Durable Object eviction", () =>
  owned(async (stub, id) => {
    await command(stub, "require('fs').writeFileSync('a.txt','saved')");
    const capture = await newCapture(stub);
    if (!capture) throw Error("capture missing");
    await evictDurableObject(rawNativeSandbox(stub));
    const fresh = env.PROJECT_SANDBOX.getByName(id);
    try {
      expect(
        await fresh.inspectSourceCapture(
          capture.attempt,
          capture.generation,
          deadline(),
        ),
      ).toMatchObject({ revision: capture.revision });
      expect(
        new TextDecoder().decode(
          await fresh.openCapturedFile(capture, 0, deadline()),
        ),
      ).toBe("saved");
    } finally {
      await fresh.releaseSourceCapture(
        capture.attempt,
        capture.generation,
        deadline(),
      );
    }
  }));

it("fences a captured attempt after physical compute disappears", () =>
  owned(async (stub, id) => {
    await command(stub, "require('fs').writeFileSync('a.txt','saved')");
    const capture = await newCapture(stub);
    if (!capture) throw Error("capture missing");
    const raw = env.PROJECT_SANDBOX.getByName(id);
    await raw.destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
    const failure = await runInDurableObject(raw, async (instance) => {
      try {
        await instance.openCapturedFile(capture, 0, deadline());
        return null;
      } catch (error) {
        return error;
      }
    });
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toMatch(/generation changed/);
  }));

it("bounds helper receipt output at the native owner and permits exact cleanup", () =>
  owned(async (stub) => {
    await command(
      stub,
      "const f=require('fs');for(let i=0;i<8;i++)f.writeFileSync('file'+i,'x')",
    );
    const generation = await stub.inspectGeneration(deadline());
    if (!generation) throw Error("Generation missing");
    const attempt = crypto.randomUUID();
    const failure = await runInDurableObject(
      rawNativeSandbox(stub),
      async (_instance, state) => {
        if (!state.container) throw Error("Container missing");
        try {
          await captureNativeFiles(
            state.container,
            attempt,
            generation,
            deadline(),
            null,
            {
              ...DEFAULT_QUOTA_POLICY.workspace,
              maxSourceManifestBytes: 1,
            },
          );
          return null;
        } catch (error) {
          return error;
        }
      },
    );
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).cause).toBeInstanceOf(Error);
    expect(((failure as Error).cause as Error).message).toMatch(
      /capture_manifest_limit/,
    );
    await stub.releaseSourceCapture(attempt, generation, deadline());
  }));

it("never follows a source path swapped between a regular inode and an external symlink", () =>
  owned(async (stub) => {
    await command(stub, "require('fs').writeFileSync('hot.txt','safe')");
    const generation = await stub.inspectGeneration(deadline());
    if (!generation) throw Error("Generation missing");
    const attempt = crypto.randomUUID();
    const outcome = await runInDurableObject(
      rawNativeSandbox(stub),
      async (instance, state) => {
        if (!state.container) throw Error("Container missing");
        const writer = await state.container.exec(
          [
            "node",
            "-e",
            [
              "const f=require('fs');let n=0;process.stdout.write('started');",
              "const timer=setInterval(()=>{const name='next'+(n++%2);",
              "f.rmSync(name,{force:true});if(n%2)f.symlinkSync('/etc/passwd',name);",
              "else f.writeFileSync(name,'safe');f.renameSync(name,'hot.txt')},1);",
              "setTimeout(()=>{clearInterval(timer);process.exit(0)},1200)",
            ].join(""),
          ],
          { cwd: "/workspace/project" },
        );
        if (!writer.stdout) throw Error("Writer stdout missing");
        const reader = writer.stdout.getReader();
        try {
          expect(new TextDecoder().decode((await reader.read()).value)).toBe(
            "started",
          );
          try {
            return {
              capture: await instance.captureSourceFiles(
                attempt,
                generation,
                deadline(),
              ),
              error: null,
            };
          } catch (error) {
            return { capture: null, error };
          }
        } finally {
          await writer.exitCode;
          await reader.cancel();
          reader.releaseLock();
        }
      },
    );
    if (outcome.capture) {
      try {
        const data = new TextDecoder().decode(
          await stub.openCapturedFile(outcome.capture, 0, deadline()),
        );
        expect(data).toBe("safe");
      } finally {
        await stub.releaseSourceCapture(
          outcome.capture.attempt,
          outcome.capture.generation,
          deadline(),
        );
      }
    } else {
      expect(outcome.error).toBeInstanceOf(Error);
      await stub.releaseSourceCapture(attempt, generation, deadline());
    }
  }));
