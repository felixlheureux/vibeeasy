import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  resolveQuotaPolicy,
} from "@vibeeasy/config";
import {
  buildPreviewHost,
  formatProjectId,
  newUuidV7,
} from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "../errors.js";
import { withProjectLease } from "../ide/coordinator-client.js";
import type { HeadlessIdeService } from "../ide/service.js";
import type { Principal } from "../principal.js";
import type { ProjectsService } from "../projects/service.js";
import {
  acquireLease,
  emptyState,
  releaseLease,
} from "../sandbox/coordinator-lease.js";
import { CloudflareBrowserRuntime } from "./cloudflare-runtime.js";
import type {
  BrowserSessionCoordinator,
  BrowserSessionRecord,
} from "./coordinator-client.js";
import { createBrowserSessionCoordinator } from "./coordinator-client.js";
import { BrowserObserver } from "./observer.js";
import type { BrowserQuota, BrowserQuotaEntry } from "./quota.js";
import type { BrowserRuntime } from "./runtime.js";

const playwright = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock("@cloudflare/playwright", () => ({ connect: playwright.connect }));

import { BrowserService } from "./service.js";

const projectId = formatProjectId(newUuidV7());
const internalId = newUuidV7();
const host = buildPreviewHost(projectId, "sandbox.vibeeasy.dev");
const previewUrl = `https://${host}/s/private-preview-token`;
const actor = { userId: newUuidV7() } as Principal;

function setup(
  authorized = true,
  publishFails = false,
  observationPolicy = DEFAULT_QUOTA_POLICY.observation,
  sessionCoordinator?: BrowserSessionCoordinator,
  observerStarts = true,
) {
  let record: BrowserSessionRecord | null = null;
  let tail = Promise.resolve();
  const coordinator: BrowserSessionCoordinator = {
    withBrowserLease: async (_projectId, action) => {
      const prior = tail;
      let release = () => {};
      tail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prior;
      try {
        return await action({
          get: async () => record,
          put: async (value) => {
            if (publishFails) throw new Error("Project lease expired");
            record = value;
          },
          clear: async (generation) => {
            if (record?.generation === generation) record = null;
          },
          startObserver: async () => observerStarts,
          stopObserver: async () => true,
          inspect: async () => null,
        });
      } finally {
        release();
      }
    },
  };
  const projects = {
    getAuthorizedActiveProject: vi.fn(async () => {
      if (!authorized) throw new Error("unauthorized");
      return { id: internalId, publicId: projectId };
    }),
  } as unknown as ProjectsService;
  const ide = {
    ensureForBrowser: vi.fn(async () => ({
      readiness: { workspace: { status: "ready" } },
      previewUrl,
    })),
  } as unknown as HeadlessIdeService;
  const live = new Set<string>();
  const slots = new Map<string, BrowserQuotaEntry>();
  const quota: BrowserQuota = {
    claim: vi.fn(async (_userId, id, generation, limit) => {
      if (slots.size >= limit || slots.has(id)) return false;
      slots.set(id, { projectId: id, generation, claimedAt: Date.now() });
      return true;
    }),
    beginAcquire: vi.fn(
      async (_userId, id, generation) =>
        slots.get(id)?.generation === generation,
    ),
    publish: vi.fn(async (_userId, id, generation, sessionId) => {
      const entry = slots.get(id);
      if (!entry || entry.generation !== generation) return false;
      slots.set(id, {
        projectId: entry.projectId,
        generation: entry.generation,
        claimedAt: entry.claimedAt,
        sessionId,
      });
      return true;
    }),
    release: vi.fn(async (_userId, id, generation) => {
      if (slots.get(id)?.generation === generation) slots.delete(id);
    }),
    entries: vi.fn(async () => [...slots.values()]),
  };
  let next = 0;
  const runtime: BrowserRuntime = {
    acquire: vi.fn(async () => {
      const id = `provider-${++next}`;
      live.add(id);
      return id;
    }),
    alive: vi.fn(async (id) => live.has(id)),
    validatePreview: vi.fn(async (id) =>
      live.has(id) ? ("ready" as const) : ("session_gone" as const),
    ),
    openPreview: vi.fn(
      async (_handle, _url, _origin, _replace, beforeNavigate) => {
        await beforeNavigate?.();
      },
    ),
    interact: vi.fn(async () => ({
      status: "applied" as const,
    })),
    screenshot: vi.fn(async () => new Uint8Array([1, 2, 3])),
    close: vi.fn(async (id) => {
      live.delete(id);
    }),
  };
  const service = new BrowserService(
    projects,
    ide,
    runtime,
    sessionCoordinator ?? coordinator,
    "sandbox.vibeeasy.dev",
    observationPolicy,
    quota,
    DEFAULT_QUOTA_POLICY.browser,
  );
  return {
    service,
    projects,
    ide,
    runtime,
    live,
    quota,
    slots,
    getRecord: () => record,
  };
}

describe("Project browser session lifecycle", () => {
  it("keeps healthy HTTP readiness independent of unknown browser acquisition", async () => {
    const ready = setup();
    const readiness = {
      workspace: { status: "ready" as const },
      development_process: { status: "running" as const },
      preview: { status: "available" as const, reason: "none" as const },
    };
    vi.mocked(ready.ide.ensureForBrowser).mockResolvedValue({
      readiness,
      previewUrl,
    });
    vi.mocked(ready.runtime.acquire).mockRejectedValueOnce(
      new VibeEasyError("browser.unavailable", {
        cause: new Error("browser_acquire_timeout"),
      }),
    );
    await expect(ready.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
      definition: { retry: "inspect_first" },
    });
    expect(readiness.preview).toEqual({ status: "available", reason: "none" });
    expect(ready.slots.size).toBe(1);
    expect(ready.quota.release).not.toHaveBeenCalled();
    expect(ready.runtime.acquire).toHaveBeenCalledOnce();
    await expect(ready.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.quota_exceeded",
    });
    expect(ready.runtime.acquire).toHaveBeenCalledOnce();
  });
  it("classifies observer attachment and observation failure independently of the preview", async () => {
    const failed = setup(
      true,
      false,
      DEFAULT_QUOTA_POLICY.observation,
      undefined,
      false,
    );
    await expect(failed.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    expect(failed.runtime.close).toHaveBeenCalledWith("provider-1");
    expect(failed.slots.size).toBe(0);
    const ready = setup();
    await ready.service.open(actor, projectId);
    await expect(ready.service.inspect(actor, projectId)).rejects.toMatchObject(
      { code: "browser.unavailable" },
    );
    expect(ready.getRecord()?.sessionId).toBe("provider-1");
  });
  it("guides reopening only when authoritative Project state has no session", async () => {
    const ready = setup();
    await expect(
      ready.service.screenshot(actor, {
        project_id: projectId,
        width: 640,
        height: 480,
      }),
    ).rejects.toMatchObject({
      code: "browser.session_not_found",
      definition: { retry: "after_user_action" },
    });
    expect(ready.runtime.screenshot).not.toHaveBeenCalled();
    expect(ready.ide.ensureForBrowser).not.toHaveBeenCalled();
  });
  it.each(["browser.target_not_found", "browser.target_ambiguous"] as const)(
    "releases a settled %s before subsequent Project work",
    async (code) => {
      let state = emptyState();
      const stub = {
        queueEpoch: async () => ({ epoch: 0, now: Date.now() }),
        acquire: async (ticket: string) => {
          const next = acquireLease(state, ticket, Date.now(), () =>
            crypto.randomUUID(),
          );
          state = next.state;
          return next.result;
        },
        release: vi.fn(async (token: string) => {
          const next = releaseLease(state, token, Date.now());
          state = next.state;
          return next.released;
        }),
        heartbeat: async () => true,
        getBrowserSession: async () => ({
          sessionId: "owned-session",
          origin: `https://${host}`,
          generation: "owned-generation",
        }),
        sourceGeneration: async () => 0,
      };
      const namespace = { idFromName: () => "id", get: () => stub };
      const ready = setup(
        true,
        false,
        DEFAULT_QUOTA_POLICY.observation,
        createBrowserSessionCoordinator(namespace as never),
      );
      const error = new VibeEasyError(code);
      vi.mocked(ready.runtime.interact).mockRejectedValueOnce(error);
      await expect(
        ready.service.interact(actor, projectId, {
          kind: "click",
          target: { by: "text", value: "missing" },
        }),
      ).rejects.toBe(error);
      expect(state).toMatchObject({ active: null, needsRecycle: false });
      expect(
        await withProjectLease(namespace as never, internalId, (lease) =>
          lease.current(),
        ),
      ).toBe(0);
      expect(stub.release).toHaveBeenCalledTimes(2);
    },
  );
  it("enforces an injected screenshot quota after runtime capture", async () => {
    const policy = resolveQuotaPolicy({
      observation: { maxBrowserScreenshotBytes: 2 },
    }).observation;
    const ready = setup(true, false, policy);
    await ready.service.open(actor, projectId);
    await expect(
      ready.service.screenshot(actor, {
        project_id: projectId,
        width: 640,
        height: 480,
      }),
    ).rejects.toMatchObject({ code: "browser.unavailable" });
  });
  it("bounds screenshot input before provider work and preserves the session after capture failure", async () => {
    const ready = setup();
    await ready.service.open(actor, projectId);
    await expect(
      ready.service.screenshot(actor, {
        project_id: projectId,
        width: 2000,
        height: 720,
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
    expect(ready.runtime.screenshot).not.toHaveBeenCalled();
    vi.mocked(ready.runtime.screenshot).mockRejectedValueOnce(
      new Error("private rendered text"),
    );
    await expect(
      ready.service.screenshot(actor, {
        project_id: projectId,
        width: 640,
        height: 480,
      }),
    ).rejects.toThrow();
    expect(ready.getRecord()?.sessionId).toBe("provider-1");
    vi.mocked(ready.runtime.screenshot).mockResolvedValueOnce(
      new Uint8Array(
        DEFAULT_QUOTA_POLICY.observation.maxBrowserScreenshotBytes + 1,
      ),
    );
    await expect(
      ready.service.screenshot(actor, {
        project_id: projectId,
        width: 640,
        height: 480,
      }),
    ).rejects.toMatchObject({ code: "browser.unavailable" });
    expect(ready.getRecord()?.sessionId).toBe("provider-1");
    await expect(
      ready.service.screenshot(actor, {
        project_id: projectId,
        width: 640,
        height: 480,
      }),
    ).resolves.toMatchObject({
      mime_type: "image/jpeg",
      width: 640,
      height: 480,
    });
    expect(ready.ide.ensureForBrowser).toHaveBeenCalledTimes(1);
  });
  it("authorizes interaction before provider access and uses the existing session", async () => {
    const denied = setup(false);
    await expect(
      denied.service.interact(actor, projectId, {
        kind: "click",
        target: { by: "text", value: "Save" },
      }),
    ).rejects.toThrow("unauthorized");
    expect(denied.runtime.interact).not.toHaveBeenCalled();
    const ready = setup();
    await expect(
      ready.service.interact(actor, projectId, {
        kind: "click",
        target: { by: "text", value: "Save" },
      }),
    ).rejects.toMatchObject({ code: "browser.session_not_found" });
    await ready.service.open(actor, projectId);
    expect(
      await ready.service.interact(actor, projectId, {
        kind: "click",
        target: { by: "text", value: "Save" },
      }),
    ).toEqual({ status: "applied" });
    expect(ready.runtime.interact).toHaveBeenCalledWith(
      "provider-1",
      `https://${host}`,
      { kind: "click", target: { by: "text", value: "Save" } },
    );
    expect(ready.ide.ensureForBrowser).toHaveBeenCalledTimes(1);
  });
  it("authorizes before workspace and provider access", async () => {
    const { service, ide, runtime } = setup(false);
    await expect(service.open(actor, projectId)).rejects.toThrow(
      "unauthorized",
    );
    expect(ide.ensureForBrowser).not.toHaveBeenCalled();
    expect(runtime.acquire).not.toHaveBeenCalled();
  });

  it("inspects only an existing authorized session without waking the IDE", async () => {
    const { service, ide, runtime } = setup();
    await expect(service.inspect(actor, projectId)).rejects.toMatchObject({
      code: "browser.session_not_found",
    });
    expect(ide.ensureForBrowser).not.toHaveBeenCalled();
    expect(runtime.acquire).not.toHaveBeenCalled();
  });

  it("preserves an opening record on uncertain closure and reconciles without navigation replay", async () => {
    const f = setup();
    vi.mocked(f.runtime.openPreview).mockRejectedValueOnce(
      new VibeEasyError("browser.unavailable", {
        cause: new Error("lost_navigation_reply"),
      }),
    );
    vi.mocked(f.runtime.close).mockRejectedValueOnce(
      new VibeEasyError("browser.unavailable", {
        cause: new Error("unknown_close"),
      }),
    );
    await expect(f.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    expect(f.getRecord()).toMatchObject({
      sessionId: "provider-1",
      readiness: "opening",
    });
    await expect(f.service.inspect(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    expect(f.quota.release).not.toHaveBeenCalled();
    await f.service.open(actor, projectId);
    expect(f.getRecord()).toMatchObject({ readiness: "ready" });
    expect(f.runtime.openPreview).toHaveBeenCalledOnce();
    expect(f.runtime.acquire).toHaveBeenCalledOnce();
  });

  it("converges concurrent and repeated open on one guarded session", async () => {
    const { service, runtime, live, quota, getRecord } = setup();
    expect(
      await Promise.all(
        Array.from({ length: 4 }, () => service.open(actor, projectId)),
      ),
    ).toEqual(Array.from({ length: 4 }, () => ({ status: "open" })));
    expect(runtime.openPreview).toHaveBeenCalledOnce();
    expect(runtime.validatePreview).toHaveBeenCalledTimes(4);
    expect(runtime.acquire).toHaveBeenCalledTimes(1);
    expect(quota.claim).toHaveBeenCalledTimes(1);
    expect(runtime.acquire).toHaveBeenCalledWith(host);
    expect(runtime.openPreview).toHaveBeenCalledWith(
      "provider-1",
      previewUrl,
      `https://${host}`,
      false,
      expect.any(Function),
    );
    expect(live.size).toBe(1);
    expect(JSON.stringify(await service.open(actor, projectId))).not.toContain(
      "provider-",
    );
    expect(quota.claim).toHaveBeenCalledTimes(1);
    expect(getRecord()?.sessionId).toBe("provider-1");
  });

  it.each(["page_missing", "page_crashed", "access_invalid"] as const)(
    "repairs definitive %s once while retaining generation and capacity",
    async (state) => {
      const f = setup();
      await f.service.open(actor, projectId);
      const old = f.getRecord();
      vi.mocked(f.runtime.validatePreview).mockResolvedValueOnce(state);
      await Promise.all([
        f.service.open(actor, projectId),
        f.service.open(actor, projectId),
      ]);
      expect(f.getRecord()).toEqual(old);
      expect(f.runtime.openPreview).toHaveBeenCalledTimes(2);
      expect(f.runtime.openPreview).toHaveBeenLastCalledWith(
        "provider-1",
        previewUrl,
        `https://${host}`,
        state === "page_crashed",
        expect.any(Function),
      );
      expect(f.runtime.acquire).toHaveBeenCalledOnce();
      expect(f.runtime.close).not.toHaveBeenCalled();
      expect(f.quota.release).not.toHaveBeenCalled();
      expect(f.slots.size).toBe(1);
    },
  );

  it("preserves ownership on unknown validation and does not navigate or acquire", async () => {
    const f = setup();
    await f.service.open(actor, projectId);
    const old = f.getRecord();
    vi.mocked(f.runtime.validatePreview).mockRejectedValueOnce(
      new VibeEasyError("browser.unavailable", {
        cause: new Error("browser_observation_unknown"),
      }),
    );
    await expect(f.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
      definition: { retry: "inspect_first" },
    });
    expect(f.getRecord()).toEqual(old);
    expect(f.runtime.acquire).toHaveBeenCalledOnce();
    expect(f.runtime.openPreview).toHaveBeenCalledOnce();
    expect(f.runtime.close).not.toHaveBeenCalled();
    expect(f.quota.release).not.toHaveBeenCalled();
  });

  it("observes after a lost repair reply without replaying a successful navigation", async () => {
    const f = setup();
    await f.service.open(actor, projectId);
    const old = f.getRecord();
    vi.mocked(f.runtime.validatePreview).mockResolvedValueOnce(
      "access_invalid",
    );
    vi.mocked(f.runtime.openPreview).mockRejectedValueOnce(
      new VibeEasyError("browser.unavailable", {
        cause: new Error("browser_observation_unknown"),
      }),
    );
    await expect(f.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    expect(f.getRecord()).toEqual({ ...old, readiness: "opening" });
    await f.service.open(actor, projectId);
    expect(f.runtime.openPreview).toHaveBeenCalledTimes(2);
    expect(f.runtime.acquire).toHaveBeenCalledOnce();
    expect(f.runtime.close).not.toHaveBeenCalled();
    expect(f.slots.size).toBe(1);
  });

  it("does not loop or replace a session when repair is not verified", async () => {
    const f = setup();
    await f.service.open(actor, projectId);
    const old = f.getRecord();
    vi.mocked(f.runtime.validatePreview).mockResolvedValue("access_invalid");
    await expect(f.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    expect(f.getRecord()).toEqual({ ...old, readiness: "opening" });
    expect(f.runtime.openPreview).toHaveBeenCalledTimes(2);
    expect(f.runtime.acquire).toHaveBeenCalledOnce();
    expect(f.runtime.close).not.toHaveBeenCalled();
  });

  it("rejects wrong-origin page observation without replacing ownership", async () => {
    const f = setup();
    await f.service.open(actor, projectId);
    vi.mocked(f.runtime.validatePreview).mockRejectedValueOnce(
      new VibeEasyError("browser.navigation_blocked"),
    );
    await expect(f.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.navigation_blocked",
    });
    expect(f.runtime.acquire).toHaveBeenCalledOnce();
    expect(f.runtime.openPreview).toHaveBeenCalledOnce();
    expect(f.runtime.close).not.toHaveBeenCalled();
  });

  it("refuses a mismatched recorded origin before runtime observation or replacement", async () => {
    const f = setup();
    await f.service.open(actor, projectId);
    const record = f.getRecord();
    if (!record) throw new Error("fixture_record_missing");
    record.origin = "https://other-project.example";
    vi.mocked(f.runtime.validatePreview).mockClear();
    await expect(f.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.navigation_blocked",
    });
    expect(f.runtime.validatePreview).not.toHaveBeenCalled();
    expect(f.runtime.close).not.toHaveBeenCalled();
    expect(f.runtime.acquire).toHaveBeenCalledOnce();
  });

  it("closes an unverified new page before publishing and releases only confirmed closure", async () => {
    const f = setup();
    vi.mocked(f.runtime.validatePreview).mockResolvedValueOnce(
      "access_invalid",
    );
    await expect(f.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    expect(f.getRecord()).toBeNull();
    expect(f.runtime.close).toHaveBeenCalledWith("provider-1");
    expect(f.slots.size).toBe(0);
  });

  it("replaces a dead provider session and closes idempotently", async () => {
    const { service, runtime, live, getRecord } = setup();
    await service.open(actor, projectId);
    live.clear();
    await service.open(actor, projectId);
    expect(runtime.acquire).toHaveBeenCalledTimes(2);
    expect(getRecord()?.sessionId).toBe("provider-2");
    expect(await service.close(actor, projectId)).toEqual({ status: "closed" });
    expect(await service.close(actor, projectId)).toEqual({ status: "closed" });
    expect(live.size).toBe(0);
    expect(getRecord()).toBeNull();
  });

  it("does not publish a session when preview navigation fails", async () => {
    const { service, runtime, live, getRecord } = setup();
    vi.mocked(runtime.openPreview).mockRejectedValueOnce(
      new Error("private-preview-token"),
    );
    await expect(service.open(actor, projectId)).rejects.toThrow(
      "private-preview-token",
    );
    expect(live.size).toBe(0);
    expect(getRecord()).toBeNull();
  });

  it("closes a newly acquired session if fenced publication fails", async () => {
    const { service, runtime, live, getRecord } = setup(true, true);
    await expect(service.open(actor, projectId)).rejects.toThrow(
      "Project lease expired",
    );
    expect(runtime.close).toHaveBeenCalledWith("provider-1");
    expect(live.size).toBe(0);
    expect(getRecord()).toBeNull();
  });

  it("denies at the user cap before provider acquire and reconciles a dead slot", async () => {
    const ready = setup();
    ready.slots.set("other-1", {
      projectId: "other-1",
      generation: "g1",
      sessionId: "dead-1",
      claimedAt: Date.now(),
    });
    ready.slots.set("other-2", {
      projectId: "other-2",
      generation: "g2",
      sessionId: "live-2",
      claimedAt: Date.now(),
    });
    ready.live.add("live-2");
    await ready.service.open(actor, projectId);
    expect(ready.slots.has("other-1")).toBe(false);
    expect(ready.slots.size).toBe(2);
    expect(ready.runtime.acquire).toHaveBeenCalledTimes(1);

    const denied = setup();
    for (const id of ["other-1", "other-2"]) {
      denied.slots.set(id, {
        projectId: id,
        generation: id,
        sessionId: id,
        claimedAt: Date.now(),
      });
      denied.live.add(id);
    }
    await expect(denied.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.quota_exceeded",
    });
    expect(denied.runtime.acquire).not.toHaveBeenCalled();
  });

  it("does not contact Browser Run when the claim expires before acquisition starts", async () => {
    const ready = setup();
    vi.mocked(ready.quota.beginAcquire).mockResolvedValueOnce(false);
    await expect(ready.service.open(actor, projectId)).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    expect(ready.runtime.acquire).not.toHaveBeenCalled();
    expect(ready.slots.size).toBe(0);
  });

  it("keeps capacity when provider liveness is unknown", async () => {
    const ready = setup();
    for (const id of ["other-1", "other-2"]) {
      ready.slots.set(id, {
        projectId: id,
        generation: id,
        sessionId: id,
        claimedAt: Date.now(),
      });
    }
    vi.mocked(ready.runtime.alive).mockRejectedValueOnce(
      new Error("provider liveness unknown"),
    );
    await expect(ready.service.open(actor, projectId)).rejects.toThrow(
      "provider liveness unknown",
    );
    expect(ready.slots.size).toBe(2);
    expect(ready.quota.release).not.toHaveBeenCalled();
    expect(ready.runtime.acquire).not.toHaveBeenCalled();
  });

  it("releases definite acquire rejection and retains unknown acquisition ownership", async () => {
    const rejected = setup();
    vi.mocked(rejected.runtime.acquire).mockRejectedValueOnce(
      new VibeEasyError("provider.rate_limited", {
        cause: new Error("browser_acquire_rate_limited"),
      }),
    );
    await expect(rejected.service.open(actor, projectId)).rejects.toMatchObject(
      {
        code: "provider.rate_limited",
      },
    );
    expect(rejected.slots.size).toBe(0);

    const unknown = setup();
    vi.mocked(unknown.runtime.acquire).mockRejectedValueOnce(
      new Error("provider acquisition outcome unknown"),
    );
    await expect(unknown.service.open(actor, projectId)).rejects.toThrow(
      "provider acquisition outcome unknown",
    );
    expect(unknown.slots.size).toBe(1);
    expect(unknown.quota.release).not.toHaveBeenCalled();
  });

  it("retains ownership when a newly acquired provider session cannot be closed", async () => {
    const orphan = setup(true, true);
    vi.mocked(orphan.runtime.close).mockRejectedValueOnce(
      new Error("provider close failed"),
    );
    await expect(orphan.service.open(actor, projectId)).rejects.toThrow(
      "Project lease expired",
    );
    expect(orphan.slots.size).toBe(1);
    expect([...orphan.slots.values()][0]?.sessionId).toBe("provider-1");
  });

  it("rejects a preview URL outside the canonical project host before acquisition", async () => {
    const { service, runtime, ide } = setup();
    vi.mocked(ide.ensureForBrowser).mockResolvedValueOnce({
      readiness: { workspace: { status: "ready" } },
      previewUrl: "https://other.example/s/token",
    } as never);
    await expect(service.open(actor, projectId)).rejects.toMatchObject({
      code: "preview.unavailable",
    });
    expect(runtime.acquire).not.toHaveBeenCalled();
  });
});

it("rejects known unavailable preview before acquiring a browser slot or session, without retries", async () => {
  const f = setup();
  vi.mocked(f.ide.ensureForBrowser).mockResolvedValueOnce({
    readiness: {
      workspace: { status: "ready" },
      development_process: { status: "running" },
      preview: { status: "unavailable", reason: "preview_route_unavailable" },
    },
    previewUrl: "https://preview.example/s/token",
  });
  await expect(f.service.open(actor, projectId)).rejects.toMatchObject({
    code: "preview.unavailable",
  });
  expect(f.ide.ensureForBrowser).toHaveBeenCalledOnce();
  expect(f.runtime.acquire).not.toHaveBeenCalled();
  expect(f.quota.claim).not.toHaveBeenCalled();
});

describe("initial navigation observation handoff", () => {
  it("retains startup events through actual runtime, observer and service inspection exactly once", async () => {
    const origin = `https://${host}`;
    let url = "about:blank";
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const page = {
      url: () => url,
      isClosed: () => false,
      context: () => context,
      on: vi.fn((kind: string, handler: (...args: unknown[]) => void) => {
        expect(handlers.has(kind)).toBe(false);
        handlers.set(kind, handler);
      }),
      off: vi.fn((kind: string, handler: (...args: unknown[]) => void) => {
        if (handlers.get(kind) === handler) handlers.delete(kind);
      }),
      evaluate: vi.fn(async (script: string) =>
        script.includes("document.title")
          ? "Fixture"
          : { elements: [], elements_truncated: false },
      ),
      goto: vi.fn(async () => {
        expect(context.route).toHaveBeenCalledOnce();
        expect(context.on).toHaveBeenCalledWith("page", expect.any(Function));
        url = `${origin}/`;
        handlers.get("pageerror")?.(new Error("private inline error"));
        handlers.get("requestfailed")?.({
          resourceType: () => "script",
          url: () => "private-token",
        });
        handlers.get("response")?.({
          status: () => 503,
          url: () => "private-token",
        });
        return { status: () => 200 };
      }),
    };
    const context = {
      pages: () => [page],
      route: vi.fn(async () => {}),
      unroute: vi.fn(async () => {}),
      on: vi.fn(),
      off: vi.fn(),
    };
    const connections: Array<{ close: ReturnType<typeof vi.fn> }> = [];
    playwright.connect.mockImplementation(async () => {
      const connection = {
        contexts: () => [context],
        isConnected: () => true,
        on: vi.fn(),
        close: vi.fn(async () => {}),
      };
      connections.push(connection);
      return connection;
    });
    let record: BrowserSessionRecord | null = null;
    let observer: BrowserObserver | undefined;
    const coordinator: BrowserSessionCoordinator = {
      withBrowserLease: async (_id, action) =>
        action({
          get: async () => record,
          put: async (next) => {
            record = next;
          },
          clear: async (generation) => {
            if (record?.generation === generation) {
              record = null;
              await observer?.close();
            }
          },
          stopObserver: async () => {
            await observer?.close();
            return true;
          },
          startObserver: async (generation, initial) => {
            if (observer?.active) return true;
            observer = new BrowserObserver(
              generation,
              DEFAULT_QUOTA_POLICY.observation,
              DEFAULT_RUNTIME_CONFIG.browser,
            );
            if (!record) throw new Error("missing record");
            await observer.attach({} as never, record, initial);
            return true;
          },
          inspect: async (_generation, cursor, maxEvents) =>
            (await observer?.inspect(cursor, maxEvents)) ?? null,
        }),
    };
    const f = setup(true, false, DEFAULT_QUOTA_POLICY.observation, coordinator);
    const runtime = new CloudflareBrowserRuntime(
      {} as never,
      DEFAULT_RUNTIME_CONFIG.browser,
      DEFAULT_QUOTA_POLICY.observation,
      async () => true,
    );
    f.runtime.openPreview = runtime.openPreview.bind(runtime);
    try {
      await f.service.open(actor, projectId);
      expect(connections[0]?.close).toHaveBeenCalledOnce();
      expect(connections[1]?.close).not.toHaveBeenCalled();
      const first = await f.service.inspect(actor, projectId);
      expect(first.events).toEqual([
        { sequence: 1, kind: "page_error", detail: "Uncaught page error" },
        { sequence: 2, kind: "request_failed", detail: "script" },
        {
          sequence: 3,
          kind: "http_error",
          detail: "HTTP response",
          status: 503,
        },
      ]);
      expect(JSON.stringify(first)).not.toContain("private");
      await f.service.open(actor, projectId);
      expect(page.goto).toHaveBeenCalledOnce();
      expect(playwright.connect).toHaveBeenCalledTimes(2);
      const next = await f.service.inspect(actor, projectId, first.next_cursor);
      expect(next.events).toEqual([]);
      expect(next.gap).toBe(false);
    } finally {
      await observer?.close();
      expect(handlers.size).toBe(0);
    }
  });
});
