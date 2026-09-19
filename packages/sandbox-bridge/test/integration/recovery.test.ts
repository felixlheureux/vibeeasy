import { describe, it, expect } from "vitest";
import { env, runInDurableObject } from "cloudflare:test";
import { GenerationFenceManager } from "../../src/fence.js";
import { RequestRouter } from "../../src/router.js";
import { ContainerManager } from "../../src/container.js";
import { PreviewProxyHandler } from "../../src/proxy.js";

// Real DO SQLite, with only the external container boundary substituted.
describe("preview completion and recovery", () => {
  for (const failure of [false, true]) {
    it(`rejects a superseded ${failure ? "failure" : "success"} completion`, async () => {
      await runInDurableObject(env.Sandbox.getByName(`race-${failure}`), async (_, state) => {
        const fm = new GenerationFenceManager(state.storage);
        const cm = new ContainerManager();
        cm.unpackRevision = async () => {};
        cm.validateLockfile = async () => {};
        cm.installDependencies = async () => {
          fm.evaluateFence("race", 6, "stop", "newer", "token");
          if (failure) throw new Error("container unavailable");
        };
        cm.startDevServer = async () => ({ processId: "old-process" });
        const router = new RequestRouter(fm, cm, new PreviewProxyHandler(), {} as any);
        const response = await router.handle(new Request("https://bridge/v1/previews/race/start", {
          method: "POST", headers: { "X-Preview-Generation": "5", "X-Revision-ID": "rev5" }, body: "archive",
        }), {}, []);
        expect(response.status).not.toBe(200);
        const fence = fm.getFence("race")!;
        expect(fence.accepted_generation).toBe(6);
        expect(fence.command_state).toBe("applying");
        expect(fence.current_revision_id).toBeNull();
        expect(fence.dev_process_id).toBeNull();
      });
    });
  }

  it("checkpoints launch before readiness and resumes it after a transient failure", async () => {
    await runInDurableObject(env.Sandbox.getByName("recover"), async (_, state) => {
      const fm = new GenerationFenceManager(state.storage);
      const cm = new ContainerManager();
      cm.unpackRevision = async () => {};
      cm.validateLockfile = async () => {};
      cm.installDependencies = async () => {};
      let launches = 0;
      let probes = 0;
      const proc = {
        id: "process-1",
        waitForPort: async () => {
          expect(fm.getFence("recover")?.dev_process_id).toBe("process-1");
          if (++probes === 1) throw new Error("temporary transport failure");
        },
      };
      const sandbox = { exec: async () => { launches++; return proc; }, getProcess: async () => proc };
      const router = new RequestRouter(fm, cm, new PreviewProxyHandler(), {} as any);
      const request = () => new Request("https://bridge/v1/previews/recover/start", {
        method: "POST", headers: { "X-Preview-Generation": "1", "X-Revision-ID": "rev1" }, body: "archive",
      });
      expect((await router.handle(request(), sandbox, [])).status).toBe(503);
      expect(fm.getFence("recover")?.command_state).toBe("applying");
      expect((await router.handle(request(), sandbox, [])).status).toBe(200);
      expect(launches).toBe(1);
      expect(fm.getFence("recover")?.status).toBe("ready");
      const stopped = await router.handle(new Request("https://bridge/v1/previews/recover/stop", {
        method: "POST", body: JSON.stringify({ generation: 2 }),
      }), { getProcess: async () => null }, []);
      expect(stopped.status).toBe(200);
      expect(fm.getFence("recover")?.dev_process_id).toBeNull();
    });
  });
});

it("fences every checkpoint by generation and fingerprint and clears stopped process state", async () => {
  await runInDurableObject(env.Sandbox.getByName("checkpoint-cas"), async (_, state) => {
    const fm = new GenerationFenceManager(state.storage);
    fm.evaluateFence("cas", 1, "start", "first", "token");
    fm.evaluateFence("cas", 2, "start", "second", "token");
    for (const [generation, fingerprint] of [[1, "first"], [2, "wrong"]] as const) {
      expect(() => fm.markApplied("cas", generation, fingerprint, "old", "old-pid", "url")).toThrow();
      expect(() => fm.markFailed("cas", generation, fingerprint, "FAILED", "old failure")).toThrow();
      expect(() => fm.updateDevProcess("cas", generation, fingerprint, "old-pid", "old")).toThrow();
    }
    expect(fm.getFence("cas")?.command_state).toBe("applying");
    fm.updateDevProcess("cas", 2, "second", "pid", "rev");
    fm.markApplied("cas", 2, "second", "rev", "pid", "url");
    fm.evaluateFence("cas", 3, "stop", "third", "token");
    const stopped = fm.markApplied("cas", 3, "third", "rev", null, "url", "stopped");
    expect(stopped.dev_process_id).toBeNull();
    expect(stopped.dev_process_generation).toBeNull();
    expect(stopped.dev_process_revision_id).toBeNull();
  });
});
