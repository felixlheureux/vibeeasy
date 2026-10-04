import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/core";
import type { CloudTestConfig } from "../config.js";

export class GitHubRepositoryFixture {
  readonly fullName: string;

  private constructor(
    organization: string,
    repositoryName: string,
    private readonly octokit: Octokit,
    private readonly destructiveTestsAllowed: boolean,
  ) {
    this.fullName = `${organization}/${repositoryName}`;
  }

  static async connect(
    config: CloudTestConfig["github"],
    repositoryName: string,
  ): Promise<GitHubRepositoryFixture> {
    const auth = createAppAuth({
      appId: config.appId,
      installationId: config.installationId,
      privateKey: config.privateKey,
    });
    const installation = await auth({
      type: "installation",
      repositoryNames: [repositoryName],
      permissions: { contents: "read", administration: "write" },
    });
    return new GitHubRepositoryFixture(
      config.organization,
      repositoryName,
      new Octokit({ auth: installation.token }),
      config.destructiveTestsAllowed,
    );
  }

  async branchSha(): Promise<string> {
    const [owner, repo] = this.fullName.split("/") as [string, string];
    try {
      const repository = await this.octokit.request(
        "GET /repos/{owner}/{repo}",
        {
          owner,
          repo,
        },
      );
      if (
        !repository.data.private ||
        repository.data.full_name !== this.fullName
      ) {
        throw new Error("identity or visibility did not match");
      }
      const ref = await this.octokit.request(
        "GET /repos/{owner}/{repo}/git/ref/{ref}",
        { owner, repo, ref: "heads/vibeeasy/dev" },
      );
      const sha = ref.data.object.sha;
      if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("non-canonical SHA");
      return sha;
    } catch (error) {
      throw new Error(
        `PROVIDER_ASSERTION: GitHub repository check failed (${error instanceof Error ? error.message : "unknown error"})`,
      );
    }
  }

  async sourceAt(sha: string, path: string): Promise<string> {
    if (!/^[0-9a-f]{40}$/.test(sha) || path !== "src/App.tsx") {
      throw new Error("FIXTURE: invalid source selector");
    }
    const [owner, repo] = this.fullName.split("/") as [string, string];
    try {
      const response = await this.octokit.request(
        "GET /repos/{owner}/{repo}/contents/{path}",
        { owner, repo, path, ref: sha },
      );
      const file = response.data;
      if (
        Array.isArray(file) ||
        file.type !== "file" ||
        file.encoding !== "base64"
      ) {
        throw new Error("expected a base64 source file");
      }
      return Buffer.from(file.content, "base64").toString("utf8");
    } catch (error) {
      throw new Error(
        `PROVIDER_ASSERTION: GitHub source check failed (${error instanceof Error ? error.message : "unknown error"})`,
      );
    }
  }

  async delete(): Promise<void> {
    if (this.destructiveTestsAllowed !== true) {
      throw new Error(
        "SAFETY: Destructive GitHub action attempted when destructiveTestsAllowed is not true",
      );
    }
    const [owner, repo] = this.fullName.split("/") as [string, string];
    try {
      await this.octokit.request("DELETE /repos/{owner}/{repo}", {
        owner,
        repo,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        error.status === 404
      ) {
        return;
      }
      throw new Error(
        `CLEANUP: GitHub repository deletion failed (${error instanceof Error ? error.message : "unknown error"})`,
      );
    }
  }

  async verifyAbsent(): Promise<void> {
    const [owner, repo] = this.fullName.split("/") as [string, string];
    try {
      await this.octokit.request("GET /repos/{owner}/{repo}", { owner, repo });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        error.status === 404
      )
        return;
      throw new Error("CLEANUP: owned repository absence is unknown");
    }
    throw new Error("CLEANUP: owned repository still exists");
  }
}
