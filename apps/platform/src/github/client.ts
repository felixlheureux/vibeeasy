import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/core";
import { retry } from "@octokit/plugin-retry";
import { throttling } from "@octokit/plugin-throttling";
import { enrichError } from "../errors.js";

export interface GitHubConfig {
  GITHUB_APP_ID: string;
  GITHUB_APP_INSTALLATION_ID: string;
  GITHUB_APP_PRIVATE_KEY_PKCS8: string;
  GITHUB_ORGANIZATION: string;
}

export interface ManagedRepository {
  id: number;
  fullName: string;
  mainSha: string;
  developmentSha: string;
}

interface GitHubRepositoryResponse {
  id: number;
  full_name: string;
  private: boolean;
  is_template: boolean;
}

interface GitHubRefResponse {
  object: { sha: string };
}

type Requester = {
  request: (
    route: string,
    parameters: Record<string, unknown>,
  ) => Promise<{ data: unknown }>;
};

const ManagedOctokit = Octokit.plugin(throttling, retry);
const SHA = /^[0-9a-f]{40}$/;

function positiveInteger(value: string, name: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0)
    throw new Error(`${name} must be a positive safe integer`);
  return parsed;
}

function repositoryParts(fullName: string): { owner: string; repo: string } {
  const match = /^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/.exec(fullName);
  if (!match?.[1] || !match[2])
    throw new Error("Invalid GitHub repository name");
  return { owner: match[1], repo: match[2] };
}

function isNotFound(error: unknown): boolean {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 404
  ) {
    if (
      "message" in error &&
      typeof error.message === "string" &&
      error.message.includes("Integration not found")
    ) {
      return false;
    }
    return true;
  }
  return false;
}

function isRepositoryEmptyOrNotFound(error: unknown): boolean {
  if (isNotFound(error)) return true;
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 409
  ) {
    if (
      "message" in error &&
      typeof error.message === "string" &&
      error.message.toLowerCase().includes("git repository is empty")
    ) {
      return true;
    }
  }
  return false;
}

function validSha(value: string): string {
  if (!SHA.test(value))
    throw new Error("GitHub returned an invalid commit SHA");
  return value;
}

function githubRequestId(error: unknown): string | undefined {
  try {
    const headers = (
      error as { response?: { headers?: Record<string, unknown> } }
    )?.response?.headers;
    const value = headers?.["x-github-request-id"];
    return typeof value === "string" &&
      value.length <= 128 &&
      /^[A-Za-z0-9:-]+$/.test(value)
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

export class GitHubClient {
  constructor(
    private readonly request: Requester,
    private readonly config: GitHubConfig,
    private readonly appAuth: ReturnType<typeof createAppAuth>,
  ) {}

  private async getRepository(
    fullName: string,
  ): Promise<GitHubRepositoryResponse | null> {
    try {
      const response = await this.request.request(
        "GET /repos/{owner}/{repo}",
        repositoryParts(fullName),
      );
      return response.data as GitHubRepositoryResponse;
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  private async getRef(
    fullName: string,
    branch: string,
  ): Promise<string | null> {
    try {
      const response = await this.request.request(
        "GET /repos/{owner}/{repo}/git/ref/{ref}",
        {
          ...repositoryParts(fullName),
          ref: `heads/${branch}`,
        },
      );
      return validSha((response.data as GitHubRefResponse).object.sha);
    } catch (error) {
      if (isRepositoryEmptyOrNotFound(error)) return null;
      throw error;
    }
  }

  private async createRef(
    fullName: string,
    branch: string,
    sha: string,
  ): Promise<void> {
    try {
      await this.request.request("POST /repos/{owner}/{repo}/git/refs", {
        ...repositoryParts(fullName),
        ref: `refs/heads/${branch}`,
        sha: validSha(sha),
      });
    } catch (error) {
      // Another concurrent request or lost response may have created the ref. Never reset it.
      if (await this.getRef(fullName, branch)) return;
      throw error;
    }
  }

  private async waitForMain(fullName: string): Promise<string> {
    for (const delay of [0, 500, 1000, 2000, 3000, 5000]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      const sha = await this.getRef(fullName, "main");
      if (sha) return sha;
    }
    throw new Error("Generated GitHub repository has no ready main branch");
  }

  async ensureRepository(
    projectId: string,
    projectName: string,
    sourceRepository: string,
  ): Promise<ManagedRepository> {
    try {
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
          projectId,
        )
      ) {
        throw new Error("Project ID must be a full UUID");
      }
      const name = `project-${projectId}`;
      const fullName = `${this.config.GITHUB_ORGANIZATION}/${name}`;
      let repository = await this.getRepository(fullName);
      if (!repository) {
        const source = repositoryParts(sourceRepository);
        const template = await this.getRepository(sourceRepository);
        if (!template?.is_template || !template.private) {
          throw new Error(
            "GitHub source must exist as a private template repository",
          );
        }
        try {
          const response = await this.request.request(
            "POST /repos/{template_owner}/{template_repo}/generate",
            {
              template_owner: source.owner,
              template_repo: source.repo,
              owner: this.config.GITHUB_ORGANIZATION,
              name,
              description: `VibeEasy source storage for ${projectName}`,
              private: true,
              include_all_branches: false,
            },
          );
          repository = response.data as GitHubRepositoryResponse;
        } catch (error) {
          // Concurrent request or lost response: re-read deterministic repository identity.
          // Never assume 422 or any status proves existence without verifying provider truth.
          const reconciled = await this.getRepository(fullName);
          if (reconciled) {
            repository = reconciled;
          } else {
            throw error;
          }
        }
      }
      if (
        !repository.private ||
        repository.full_name !== fullName ||
        !Number.isSafeInteger(repository.id)
      ) {
        throw new Error(
          "Managed GitHub repository is not private or has an invalid identity",
        );
      }
      const mainSha = await this.waitForMain(fullName);
      let developmentSha = await this.getRef(fullName, "vibeeasy/dev");
      if (!developmentSha) {
        await this.createRef(fullName, "vibeeasy/dev", mainSha);
        developmentSha = await this.getRef(fullName, "vibeeasy/dev");
      }
      if (!developmentSha)
        throw new Error("GitHub development branch was not created");
      return { id: repository.id, fullName, mainSha, developmentSha };
    } catch (error) {
      throw enrichError(error, {
        provider: "github",
        provider_operation: "github.ensure_repository",
        phase: "repository_provisioning",
        project_id: projectId,
        provider_request_id: githubRequestId(error),
      });
    }
  }

  async getScopedInstallationToken(repositoryId: number): Promise<string> {
    try {
      if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0)
        throw new Error("Repository ID is invalid");
      const result = await this.appAuth({
        type: "installation",
        installationId: positiveInteger(
          this.config.GITHUB_APP_INSTALLATION_ID,
          "GITHUB_APP_INSTALLATION_ID",
        ),
        repositoryIds: [repositoryId],
        permissions: { contents: "write" },
      });
      if (!result.token)
        throw new Error("GitHub returned an empty installation token");
      return result.token;
    } catch (error) {
      throw enrichError(error, {
        provider: "github",
        provider_operation: "github.installation_token",
        phase: "github_auth",
        provider_request_id: githubRequestId(error),
      });
    }
  }

  async getScopedInstallationTokenForRepository(
    fullName: string,
  ): Promise<string> {
    const { owner } = repositoryParts(fullName);
    if (owner !== this.config.GITHUB_ORGANIZATION)
      throw new Error("Repository is outside the managed organization");
    const repository = await this.getRepository(fullName);
    if (!repository?.private || repository.full_name !== fullName)
      throw new Error("Managed repository is missing or invalid");
    return this.getScopedInstallationToken(repository.id);
  }

  async mergeDevelopmentToMain(fullName: string): Promise<string> {
    await this.request.request("POST /repos/{owner}/{repo}/merges", {
      ...repositoryParts(fullName),
      base: "main",
      head: "vibeeasy/dev",
    });
    const sha = await this.getRef(fullName, "main");
    if (!sha) throw new Error("GitHub main branch missing after merge");
    return sha;
  }
}

export function createGitHubClient(config: GitHubConfig): GitHubClient {
  const appId = positiveInteger(config.GITHUB_APP_ID, "GITHUB_APP_ID");
  positiveInteger(
    config.GITHUB_APP_INSTALLATION_ID,
    "GITHUB_APP_INSTALLATION_ID",
  );
  if (!/^[A-Za-z0-9-]+$/.test(config.GITHUB_ORGANIZATION))
    throw new Error("GITHUB_ORGANIZATION is invalid");
  if (
    !config.GITHUB_APP_PRIVATE_KEY_PKCS8.includes("-----BEGIN PRIVATE KEY-----")
  ) {
    throw new Error("GITHUB_APP_PRIVATE_KEY_PKCS8 is missing or invalid");
  }
  const privateKey = config.GITHUB_APP_PRIVATE_KEY_PKCS8.replaceAll(
    "\\n",
    "\n",
  );
  const appAuth = createAppAuth({ appId, privateKey });
  const client = new ManagedOctokit({
    authStrategy: createAppAuth,
    auth: {
      appId,
      privateKey,
      installationId: positiveInteger(
        config.GITHUB_APP_INSTALLATION_ID,
        "GITHUB_APP_INSTALLATION_ID",
      ),
    },
    throttle: {
      onRateLimit: (_retryAfter, _options, _octokit, retryCount) =>
        retryCount < 1,
      onSecondaryRateLimit: () => false,
    },
    retry: { doNotRetry: [400, 401, 403, 404, 409, 422] },
  });
  return new GitHubClient(client, config, appAuth);
}
