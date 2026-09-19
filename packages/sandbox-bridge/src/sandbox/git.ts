import type { ISandbox } from "@cloudflare/sandbox";

export const APP_DIR = "/workspace/app";

export interface CheckpointResult {
  commit_sha: string;
  branch: string;
}

export class GitManager {
  async ensureRepo(sandbox: ISandbox, repoUrl: string, branch: string): Promise<void> {
    await sandbox.mkdir(APP_DIR, { recursive: true });

    const checkGit = await sandbox.exec(["test", "-d", `${APP_DIR}/.git`]);
    const checkOut = await checkGit.output({ encoding: "utf8" });

    if (checkOut.exitCode !== 0) {
      if (repoUrl && repoUrl.trim() !== "") {
        const cloneProc = await sandbox.exec([
          "git", "clone", "--branch", branch, repoUrl, APP_DIR
        ]);
        const cloneOut = await cloneProc.output({ encoding: "utf8" });
        if (cloneOut.exitCode !== 0) {
          throw new Error(`git clone failed: ${cloneOut.stderr || cloneOut.stdout}`);
        }
      } else {
        await sandbox.exec(["git", "init", "-b", branch], { cwd: APP_DIR });
      }
    } else {
      // Ensure we are on the expected branch
      const branchProc = await sandbox.exec(["git", "branch", "--show-current"], { cwd: APP_DIR });
      const branchOut = await branchProc.output({ encoding: "utf8" });
      const currentBranch = branchOut.stdout.trim();
      if (currentBranch !== branch) {
        await sandbox.exec(["git", "checkout", branch], { cwd: APP_DIR });
      }
    }
  }

  async getHeadSha(sandbox: ISandbox): Promise<string | null> {
    try {
      const shaProc = await sandbox.exec(["git", "rev-parse", "HEAD"], { cwd: APP_DIR });
      const shaOut = await shaProc.output({ encoding: "utf8" });
      if (shaOut.exitCode === 0 && shaOut.stdout.trim().length > 0) {
        return shaOut.stdout.trim();
      }
    } catch {
      // May be empty repo
    }
    return null;
  }

  async checkpoint(
    sandbox: ISandbox,
    message: string | undefined,
    branch: string
  ): Promise<CheckpointResult> {
    const statusProc = await sandbox.exec(["git", "status", "--porcelain"], { cwd: APP_DIR });
    const statusOut = await statusProc.output({ encoding: "utf8" });

    if (statusOut.stdout.trim().length > 0) {
      const addProc = await sandbox.exec(["git", "add", "-A"], { cwd: APP_DIR });
      const addOut = await addProc.output({ encoding: "utf8" });
      if (addOut.exitCode !== 0) {
        throw new Error(`git add failed: ${addOut.stderr || addOut.stdout}`);
      }

      const commitMsg = message && message.trim().length > 0 ? message : "Workspace checkpoint";
      const commitProc = await sandbox.exec(["git", "commit", "-m", commitMsg], { cwd: APP_DIR });
      await commitProc.output({ encoding: "utf8" });

      try {
        const pushProc = await sandbox.exec(["git", "push", "origin", `HEAD:${branch}`], { cwd: APP_DIR });
        await pushProc.output({ encoding: "utf8" });
      } catch {
        // origin push might not be configured in testing
      }
    }

    const sha = (await this.getHeadSha(sandbox)) || "0000000000000000000000000000000000000000";
    return { commit_sha: sha, branch };
  }
}
