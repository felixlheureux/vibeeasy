import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { deriveGeneratedAppAuthSecret } from "../projects/generated-app-auth-secret.js";
import { CloudflareAccountRuntime } from "./cloudflare-runtime.js";
import {
  type AppAccountReply,
  accountVerifier,
  workingAccountRuntimeIdentity,
} from "./protocol.js";

const root = "0123456789abcdef0123456789abcdef";
const project = {
  id: parseProjectId(formatProjectId("01995b6f-0000-7000-8000-000000000004")),
  accountsEnabled: true,
  databaseEnabled: true,
};
const signal = () => new AbortController().signal;
const role = {
  id: "dev-id",
  generation: "generation-id",
  state: "running" as const,
  pid: 1,
  cwd: "/workspace/project",
  command: ["pnpm", "dev"],
};
function fixture(timeoutMs = 1000) {
  const inspectRole = vi.fn().mockResolvedValue(role);
  const fetchAccounts = vi
    .fn()
    .mockResolvedValue(Response.json({ state: "available" }));
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ state: "available" }));
  const get = vi.fn(() => ({ fetch }));
  const runtime = new CloudflareAccountRuntime(
    root,
    () => ({ inspectRole, fetchAccounts, fetchAccountStatus: fetchAccounts }),
    { get },
    { baseHost: "preview.test", prefix: "prj-" },
    timeoutMs,
  );
  return { runtime, inspectRole, fetchAccounts, fetch, get };
}
async function selected(f: ReturnType<typeof fixture>) {
  const origin = `https://prj-${formatProjectId(project.id).slice(4)}.preview.test`;
  const verifier = await accountVerifier(root, {
    projectId: project.id,
    target: "working",
    origin,
  });
  f.inspectRole.mockResolvedValue({
    ...role,
    runtimeIdentity: await workingAccountRuntimeIdentity(
      await deriveGeneratedAppAuthSecret(root, project.id, "working"),
      origin,
      verifier,
    ),
  });
  const selection = await f.runtime.working(project, signal());
  if (!("target" in selection)) throw new Error("Missing fixture target");
  return selection.target;
}
describe("bounded exact App account invocation", () => {
  it("only observes cold/exited Working and does not invoke or ensure it", async () => {
    const f = fixture();
    f.inspectRole.mockResolvedValue(null);
    expect(await f.runtime.working(project, signal())).toEqual({
      reason: "not_ready",
    });
    f.inspectRole.mockResolvedValue({ ...role, state: "exited" });
    expect(await f.runtime.working(project, signal())).toEqual({
      reason: "not_ready",
    });
    expect(f.fetchAccounts).not.toHaveBeenCalled();
    expect(f.get).not.toHaveBeenCalled();
    f.inspectRole.mockResolvedValue(role);
    expect(await f.runtime.working(project, signal())).toEqual({
      reason: "target_mismatch",
    });
  });
  it("pins Working invocation to the observed role/generation and sends no caller credentials", async () => {
    const f = fixture();
    const target = await selected(f);
    expect(await target.invoke("status", {}, signal())).toEqual({
      state: "available",
    });
    const [request, id, generation] = f.fetchAccounts.mock.calls[0] as [
      Request,
      string,
      string,
    ];
    expect(request.url).toBe(
      `https://prj-${formatProjectId(project.id).slice(4)}.preview.test/api/internal/accounts/first-user`,
    );
    expect(request.headers.has("cookie")).toBe(false);
    expect(request.headers.has("authorization")).toBe(false);
    expect(id).toBe(role.id);
    expect(generation).toBe(role.generation);
    expect(f.get).not.toHaveBeenCalled();
  });
  it("uses exactly one immutable Live dispatcher and follows no redirect", async () => {
    const f = fixture();
    const selection = f.runtime.live(
      project,
      "exact-candidate",
      "https://live.test",
    );
    if (!("target" in selection)) throw new Error();
    f.fetch.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: "https://evil.test" },
      }),
    );
    await expect(
      selection.target.invoke("status", {}, signal()),
    ).rejects.toThrow();
    expect(f.get.mock.calls).toEqual([["exact-candidate"]]);
    expect(f.fetch).toHaveBeenCalledTimes(1);
    expect((f.fetch.mock.calls[0]?.[0] as Request | undefined)?.redirect).toBe(
      "manual",
    );
  });
  it.each(["headers", "body"])(
    "bounds stalled %s without automatic retry",
    async (phase) => {
      const f = fixture(50);
      const target = await selected(f);
      let cancel = false;
      if (phase === "headers")
        f.fetchAccounts.mockImplementation(
          () => new Promise<Response>(() => {}),
        );
      else
        f.fetchAccounts.mockResolvedValue(
          new Response(
            new ReadableStream({
              cancel() {
                cancel = true;
              },
            }),
            { headers: { "Content-Type": "application/json" } },
          ),
        );
      await expect(target.invoke("status", {}, signal())).rejects.toThrow();
      expect(f.fetchAccounts).toHaveBeenCalledTimes(1);
      if (phase === "body") expect(cancel).toBe(true);
    },
  );
  it("cancels a late response and rejects oversized or credential-echoed App output before public projection", async () => {
    const f = fixture();
    const target = await selected(f);
    let resolve!: (response: Response) => void;
    f.fetchAccounts.mockImplementationOnce(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    );
    const controller = new AbortController();
    const pending = target.invoke("status", {}, controller.signal);
    await vi.waitFor(() => expect(f.fetchAccounts).toHaveBeenCalledTimes(1));
    controller.abort();
    await expect(pending).rejects.toThrow();
    const cancel = vi.fn();
    resolve(new Response(new ReadableStream({ cancel })));
    await vi.waitFor(() => expect(cancel).toHaveBeenCalled());
    for (const body of [
      { state: "available", password: "should-not-return" },
      {
        state: "created",
        user: { id: "x".repeat(5000), email: "first@example.com" },
      },
    ]) {
      f.fetchAccounts.mockResolvedValueOnce(Response.json(body));
      await expect(target.invoke("status", {}, signal())).rejects.toThrow();
    }
    f.fetchAccounts.mockResolvedValueOnce(
      Response.json({ state: "available" } satisfies AppAccountReply),
    );
    expect(await target.invoke("status", {}, signal())).toEqual({
      state: "available",
    });
  });
});
