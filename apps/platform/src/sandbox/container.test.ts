import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const github = vi.hoisted(() => ({
  getScopedInstallationToken: vi.fn(
    async (_repositoryId: number) => "scoped-token",
  ),
  getScopedInstallationTokenForRepository: vi.fn(async () => "lookup-token"),
}));

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
}));
vi.mock("../github/client.js", () => ({
  createGitHubClient: () => github,
}));

import type { Env } from "../env.js";
import {
  authenticatedGithubHandler,
  createCloudflareSandboxEnv,
} from "./container.js";

const repository = "vibeeasy/app-01995b6f-9999-7999-8999-999999999999";
const repositoryId = 99;
const env = {} as Env;
const requestPath = `https://github.com/${repository}.git/info/refs?service=git-upload-pack`;

function context(params: Record<string, unknown>) {
  return { containerId: "untrusted-container-id", params };
}

describe("Sandbox provider environment adapter", () => {
  it("maps canonical workspace-backup credentials only at the Cloudflare SDK boundary", () => {
    const canonical = {
      R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID: "scoped-access",
      R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY: "scoped-secret",
      SANDBOX_ACCESS_SECRET: "sandbox-secret",
    } as Env;

    const provider = createCloudflareSandboxEnv(canonical);

    expect(provider.R2_ACCESS_KEY_ID).toBe("scoped-access");
    expect(provider.R2_SECRET_ACCESS_KEY).toBe("scoped-secret");
    expect(provider.R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID).toBe("scoped-access");
    expect(provider.R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY).toBe(
      "scoped-secret",
    );
    expect(provider.SANDBOX_ACCESS_SECRET).toBe("sandbox-secret");
  });
});

describe("Sandbox outbound Git policy", () => {
  const outboundFetch = vi.fn(async (_request: Request) => new Response("ok"));

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", outboundFetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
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
    expect(forwarded?.url).toBe(requestPath);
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
      new Request(`https://github.com/${repository}-other.git/info/refs`),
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
});
