import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const github = vi.hoisted(() => ({
  getScopedInstallationToken: vi.fn(
    async (_repositoryId: number) => "scoped-token",
  ),
  getScopedInstallationTokenForRepository: vi.fn(async () => "lookup-token"),
}));

vi.mock("../github/client.js", () => ({
  createGitHubClient: () => github,
}));

import type { Env } from "../env.js";
import { authenticatedGithubHandler } from "./container.js";

const repository = "vibeeasy/app-01995b6f-9999-7999-8999-999999999999";
const repositoryId = 99;
const env = {} as Env;
const requestPath = `http://github.com/${repository}.git/info/refs?service=git-upload-pack`;

function context(params: Record<string, unknown>) {
  return params;
}

describe("Sandbox outbound Git policy", () => {
  const outboundFetch = vi.fn(async (_request: Request) => new Response("ok"));

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", outboundFetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("mints a token for the trusted numeric ID and forwards the exact repository path", async () => {
    const response = await authenticatedGithubHandler(
      new Request(requestPath),
      env,
      context({ allowedRepository: repository, repositoryId }),
    );

    expect(response.status).toBe(200);
    expect(github.getScopedInstallationToken).toHaveBeenCalledExactlyOnceWith(
      repositoryId,
    );
    expect(
      github.getScopedInstallationTokenForRepository,
    ).not.toHaveBeenCalled();
    expect(outboundFetch).toHaveBeenCalledTimes(1);
    const forwarded = outboundFetch.mock.calls[0]?.[0];
    expect(forwarded?.url).toBe(requestPath.replace("http:", "https:"));
    expect(forwarded?.headers.get("authorization")).toBe(
      `Basic ${btoa("x-access-token:scoped-token")}`,
    );
    expect(forwarded?.redirect).toBe("manual");
  });

  it("fails closed when the repository ID is missing", async () => {
    const response = await authenticatedGithubHandler(
      new Request(requestPath),
      env,
      context({ allowedRepository: repository }),
    );

    expect(response.status).toBe(403);
    expect(github.getScopedInstallationToken).not.toHaveBeenCalled();
    expect(
      github.getScopedInstallationTokenForRepository,
    ).not.toHaveBeenCalled();
    expect(outboundFetch).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, "99", null])(
    "fails closed for invalid repository ID %s",
    async (invalidId) => {
      const response = await authenticatedGithubHandler(
        new Request(requestPath),
        env,
        context({ allowedRepository: repository, repositoryId: invalidId }),
      );

      expect(response.status).toBe(403);
      expect(github.getScopedInstallationToken).not.toHaveBeenCalled();
      expect(
        github.getScopedInstallationTokenForRepository,
      ).not.toHaveBeenCalled();
      expect(outboundFetch).not.toHaveBeenCalled();
    },
  );

  it("rejects a different repository path before minting a token", async () => {
    const response = await authenticatedGithubHandler(
      new Request(`http://github.com/${repository}-other.git/info/refs`),
      env,
      context({ allowedRepository: repository, repositoryId }),
    );

    expect(response.status).toBe(403);
    expect(github.getScopedInstallationToken).not.toHaveBeenCalled();
    expect(
      github.getScopedInstallationTokenForRepository,
    ).not.toHaveBeenCalled();
    expect(outboundFetch).not.toHaveBeenCalled();
  });

  it.each([
    "https://github.com",
    "http://github.com:8080",
    "http://github.com.",
    "http://github.com.attacker.example",
    "http://attacker.example",
  ])("rejects origin %s before credential lookup", async (origin) => {
    const response = await authenticatedGithubHandler(
      new Request(
        `${origin}/${repository}.git/info/refs?service=git-upload-pack`,
      ),
      env,
      context({ allowedRepository: repository, repositoryId }),
    );
    expect(response.status).toBe(403);
    expect(github.getScopedInstallationToken).not.toHaveBeenCalled();
    expect(outboundFetch).not.toHaveBeenCalled();
  });

  it.each([
    `${repository}.git-other/info/refs?service=git-upload-pack`,
    `${repository}.git/%67it-upload-pack`,
    `${repository}.git/info%2frefs?service=git-upload-pack`,
    `${repository}.git/info/refs?service=git-upload-pack&service=git-receive-pack`,
    `${repository}.git/info/refs?service=anything`,
    `${repository}.git/config`,
  ])("rejects malformed smart HTTP path %s", async (path) => {
    expect(
      (
        await authenticatedGithubHandler(
          new Request(`http://github.com/${path}`),
          env,
          context({ allowedRepository: repository, repositoryId }),
        )
      ).status,
    ).toBe(403);
    expect(github.getScopedInstallationToken).not.toHaveBeenCalled();
  });

  it("streams a push body once and does not replay a lost response", async () => {
    let sent = "";
    outboundFetch.mockImplementationOnce(async (request) => {
      sent = await request.text();
      throw new Error("lost response after publication");
    });
    const response = await authenticatedGithubHandler(
      new Request(`http://github.com/${repository}.git/git-receive-pack`, {
        method: "POST",
        body: "pack data",
        headers: {
          "git-protocol": "version=2",
          "content-type": "application/x-git-receive-pack-request",
        },
      }),
      env,
      context({ allowedRepository: repository, repositoryId }),
    );
    expect(response.status).toBe(502);
    expect(sent).toBe("pack data");
    expect(outboundFetch).toHaveBeenCalledOnce();
    expect(outboundFetch.mock.lastCall?.[0].headers.get("git-protocol")).toBe(
      "version=2",
    );
    expect(await response.text()).not.toContain("scoped-token");
  });

  it("refuses redirects without forwarding credentials to the destination", async () => {
    outboundFetch.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { Location: "https://elsewhere.example/collect" },
      }),
    );
    const response = await authenticatedGithubHandler(
      new Request(requestPath),
      env,
      context({ allowedRepository: repository, repositoryId }),
    );

    expect(response.status).toBe(502);
    expect(await response.text()).toBe("GitHub redirect refused");
    expect(outboundFetch).toHaveBeenCalledTimes(1);
    expect(outboundFetch.mock.calls[0]?.[0].redirect).toBe("manual");
  });

  it("retries only a 404 on the read-only Git advertisement", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    outboundFetch
      .mockResolvedValueOnce(
        new Response(new ReadableStream({ cancel }), { status: 404 }),
      )
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    const result = authenticatedGithubHandler(
      new Request(requestPath),
      env,
      context({ allowedRepository: repository, repositoryId }),
    );
    await vi.advanceTimersByTimeAsync(500);
    expect((await result).status).toBe(200);
    expect(cancel).toHaveBeenCalledOnce();
    expect(outboundFetch).toHaveBeenCalledTimes(2);
    expect(outboundFetch.mock.calls[1]?.[0].url).toBe(
      requestPath.replace("http:", "https:"),
    );

    outboundFetch
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    const uploadPack = authenticatedGithubHandler(
      new Request(`http://github.com/${repository}.git/git-upload-pack`, {
        method: "POST",
        body: new Uint8Array([1, 2, 3]),
      }),
      env,
      context({ allowedRepository: repository, repositoryId }),
    );
    await vi.advanceTimersByTimeAsync(500);
    expect((await uploadPack).status).toBe(404);
    expect(outboundFetch).toHaveBeenCalledTimes(3);

    outboundFetch.mockReset();
    outboundFetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
    const push = await authenticatedGithubHandler(
      new Request(`http://github.com/${repository}.git/git-receive-pack`, {
        method: "POST",
      }),
      env,
      context({ allowedRepository: repository, repositoryId }),
    );
    expect(push.status).toBe(404);
    expect(outboundFetch).toHaveBeenCalledTimes(1);
  });
});
