import type { createAppAuth } from "@octokit/auth-app";
import { describe, expect, it, vi } from "vitest";
import { getDiagnosticContext } from "../errors.js";
import { GitHubClient, type GitHubConfig } from "./client.js";

const projectId = "01995b6f-9999-7999-8999-999999999999";
const mainSha = "a".repeat(40);
const devSha = "b".repeat(40);
const name = `project-${projectId}`;
const fullName = `vibeeasy/${name}`;
const config: GitHubConfig = {
  GITHUB_APP_ID: "123",
  GITHUB_APP_INSTALLATION_ID: "456",
  GITHUB_APP_PRIVATE_KEY_PKCS8: "unused-in-unit-test",
  GITHUB_ORGANIZATION: "vibeeasy",
};

function notFound(): never {
  throw Object.assign(new Error("Not Found"), { status: 404 });
}

function clientWith(
  request: (
    route: string,
    parameters: Record<string, unknown>,
  ) => Promise<{ data: unknown }>,
) {
  const appAuth = vi
    .fn()
    .mockResolvedValue({ token: "scoped-token" }) as unknown as ReturnType<
    typeof createAppAuth
  >;
  return {
    client: new GitHubClient({ request }, config, appAuth),
    appAuth,
  };
}

describe("managed GitHub repository", () => {
  it("generates a private repository and initializes vibeeasy/dev from main", async () => {
    let created = false;
    let dev: string | null = null;
    const request = vi.fn(
      async (route: string, params: Record<string, unknown>) => {
        if (route === "GET /repos/{owner}/{repo}" && params.repo === name) {
          if (!created) notFound();
          return { data: { id: 99, full_name: fullName, private: true } };
        }
        if (
          route === "GET /repos/{owner}/{repo}" &&
          params.repo === "alternate"
        ) {
          return {
            data: {
              id: 1,
              full_name: "vibeeasy/alternate",
              private: true,
              is_template: true,
            },
          };
        }
        if (route === "POST /repos/{template_owner}/{template_repo}/generate") {
          expect(params).toMatchObject({
            name,
            private: true,
            include_all_branches: false,
            template_owner: "vibeeasy",
            template_repo: "alternate",
          });
          created = true;
          return { data: { id: 99, full_name: fullName, private: true } };
        }
        if (route === "GET /repos/{owner}/{repo}/git/ref/{ref}") {
          if (params.ref === "heads/main")
            return { data: { object: { sha: mainSha } } };
          if (!dev) notFound();
          return { data: { object: { sha: dev } } };
        }
        if (route === "POST /repos/{owner}/{repo}/git/refs") {
          expect(params).toMatchObject({
            ref: "refs/heads/vibeeasy/dev",
            sha: mainSha,
          });
          dev = mainSha;
          return { data: {} };
        }
        throw new Error(`Unexpected GitHub route ${route}`);
      },
    );
    const { client } = clientWith(request);

    expect(
      await client.ensureRepository(
        projectId,
        "Test app",
        "vibeeasy/alternate",
      ),
    ).toEqual({
      id: 99,
      fullName,
      mainSha,
      developmentSha: mainSha,
    });
    expect(request).toHaveBeenCalledWith(
      "POST /repos/{template_owner}/{template_repo}/generate",
      expect.any(Object),
    );
  });

  it("preserves an existing divergent development ref", async () => {
    const request = vi.fn(
      async (route: string, params: Record<string, unknown>) => {
        if (route === "GET /repos/{owner}/{repo}") {
          return { data: { id: 99, full_name: fullName, private: true } };
        }
        if (route === "GET /repos/{owner}/{repo}/git/ref/{ref}") {
          return {
            data: {
              object: { sha: params.ref === "heads/main" ? mainSha : devSha },
            },
          };
        }
        throw new Error(`Unexpected mutation ${route}`);
      },
    );
    const { client } = clientWith(request);

    expect(
      (await client.ensureRepository(projectId, "Test app", "vibeeasy/starter"))
        .developmentSha,
    ).toBe(devSha);
    expect(request.mock.calls.some(([route]) => route.startsWith("POST"))).toBe(
      false,
    );
  });

  it("repairs only a missing development ref on an existing repository", async () => {
    let dev: string | null = null;
    const request = vi.fn(
      async (route: string, params: Record<string, unknown>) => {
        if (route === "GET /repos/{owner}/{repo}") {
          return { data: { id: 99, full_name: fullName, private: true } };
        }
        if (route === "GET /repos/{owner}/{repo}/git/ref/{ref}") {
          if (params.ref === "heads/main")
            return { data: { object: { sha: mainSha } } };
          if (!dev) notFound();
          return { data: { object: { sha: dev } } };
        }
        if (route === "POST /repos/{owner}/{repo}/git/refs") {
          dev = params.sha as string;
          return { data: {} };
        }
        throw new Error(`Unexpected GitHub route ${route}`);
      },
    );
    const { client } = clientWith(request);

    expect(
      (await client.ensureRepository(projectId, "Test app", "vibeeasy/starter"))
        .developmentSha,
    ).toBe(mainSha);
    expect(
      request.mock.calls.filter(([route]) => route.startsWith("POST")),
    ).toHaveLength(1);
  });

  it("requests a contents-write token restricted to the repository ID", async () => {
    const { client, appAuth } = clientWith(vi.fn(async () => ({ data: {} })));
    expect(await client.getScopedInstallationToken(99)).toBe("scoped-token");
    expect(appAuth).toHaveBeenCalledWith({
      type: "installation",
      installationId: 456,
      repositoryIds: [99],
      permissions: { contents: "write" },
    });
  });

  it("resolves only a private repository in the managed organization before minting", async () => {
    const request = vi.fn(async () => ({
      data: { id: 99, full_name: fullName, private: true },
    }));
    const { client, appAuth } = clientWith(request);
    expect(await client.getScopedInstallationTokenForRepository(fullName)).toBe(
      "scoped-token",
    );
    expect(request).toHaveBeenCalledWith("GET /repos/{owner}/{repo}", {
      owner: "vibeeasy",
      repo: name,
    });
    expect(appAuth).toHaveBeenCalledTimes(1);
    await expect(
      client.getScopedInstallationTokenForRepository(`other/${name}`),
    ).rejects.toThrow();
    expect(appAuth).toHaveBeenCalledTimes(1);
  });

  it("enriches failures with GitHub provider diagnostic context without logging", async () => {
    const providerError = Object.assign(new Error("GitHub API unavailable"), {
      response: { headers: { "x-github-request-id": "ABC1:DEF2" } },
    });
    const request = vi.fn(async () => {
      throw providerError;
    });
    const { client } = clientWith(request);
    let caught: unknown;
    try {
      await client.ensureRepository(projectId, "Test app", "vibeeasy/starter");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBe(providerError);
    const diagnostic = getDiagnosticContext(caught);
    expect(diagnostic).toMatchObject({
      provider: "github",
      provider_operation: "github.ensure_repository",
      phase: "repository_provisioning",
      project_id: projectId,
      provider_request_id: "ABC1:DEF2",
    });
  });

  it("reconciles deterministic provider identity after ambiguous template generation failure", async () => {
    let callCount = 0;
    const request = vi.fn(
      async (route: string, params: Record<string, unknown>) => {
        if (route === "GET /repos/{owner}/{repo}" && params.repo === name) {
          callCount++;
          // First check: does not exist
          if (callCount === 1) notFound();
          // Subsequent checks (reconciliation after ambiguous generate or ref check): exists
          return { data: { id: 99, full_name: fullName, private: true } };
        }
        if (
          route === "GET /repos/{owner}/{repo}" &&
          params.repo === "starter"
        ) {
          return {
            data: {
              id: 1,
              full_name: "vibeeasy/starter",
              private: true,
              is_template: true,
            },
          };
        }
        if (route === "POST /repos/{template_owner}/{template_repo}/generate") {
          // Simulate lost response or concurrent create race returning 422
          throw Object.assign(
            new Error("Repository creation failed or timed out"),
            {
              status: 422,
            },
          );
        }
        if (route === "GET /repos/{owner}/{repo}/git/ref/{ref}") {
          if (params.ref === "heads/main")
            return { data: { object: { sha: mainSha } } };
          return { data: { object: { sha: devSha } } };
        }
        throw new Error(`Unexpected GitHub route ${route}`);
      },
    );
    const { client } = clientWith(request);

    const result = await client.ensureRepository(
      projectId,
      "Test app",
      "vibeeasy/starter",
    );
    expect(result).toEqual({
      id: 99,
      fullName,
      mainSha,
      developmentSha: devSha,
    });
  });

  it("does not treat 422 as success when repository is still absent", async () => {
    const request = vi.fn(
      async (route: string, params: Record<string, unknown>) => {
        if (route === "GET /repos/{owner}/{repo}" && params.repo === name) {
          notFound();
        }
        if (
          route === "GET /repos/{owner}/{repo}" &&
          params.repo === "starter"
        ) {
          return {
            data: {
              id: 1,
              full_name: "vibeeasy/starter",
              private: true,
              is_template: true,
            },
          };
        }
        if (route === "POST /repos/{template_owner}/{template_repo}/generate") {
          throw Object.assign(
            new Error("Validation failed or spam limit exceeded"),
            {
              status: 422,
            },
          );
        }
        throw new Error(`Unexpected GitHub route ${route}`);
      },
    );
    const { client } = clientWith(request);

    await expect(
      client.ensureRepository(projectId, "Test app", "vibeeasy/starter"),
    ).rejects.toThrow("Validation failed or spam limit exceeded");
  });

  it("reconciles concurrent ref creation when POST /git/refs throws 409 or 422", async () => {
    let refCreatedOnServer = false;
    const request = vi.fn(
      async (route: string, params: Record<string, unknown>) => {
        if (route === "GET /repos/{owner}/{repo}" && params.repo === name) {
          return { data: { id: 99, full_name: fullName, private: true } };
        }
        if (route === "GET /repos/{owner}/{repo}/git/ref/{ref}") {
          if (params.ref === "heads/main")
            return { data: { object: { sha: mainSha } } };
          if (!refCreatedOnServer) notFound();
          return { data: { object: { sha: devSha } } };
        }
        if (route === "POST /repos/{owner}/{repo}/git/refs") {
          // Another concurrent request created the ref first
          refCreatedOnServer = true;
          throw Object.assign(new Error("Reference already exists"), {
            status: 409,
          });
        }
        throw new Error(`Unexpected GitHub route ${route}`);
      },
    );
    const { client } = clientWith(request);

    const result = await client.ensureRepository(
      projectId,
      "Test app",
      "vibeeasy/starter",
    );
    expect(result.developmentSha).toBe(devSha);
  });
});
