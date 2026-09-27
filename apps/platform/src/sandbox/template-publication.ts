import type { ISandbox } from "@cloudflare/sandbox";
import type { Env } from "../env.js";
import { getRuntimeConfig } from "../env.js";
import type { TemplatePublicationRuntime } from "../templates/publication.js";
import { CloudflareWorkspaceBackupStore } from "./backups.js";
import { PROJECT_DIR, runCommand } from "./processes.js";
import { getSandboxInstance } from "./runtime.js";
import { RUNTIME_COMPATIBILITY_VERSION } from "./workspace.js";

async function command(
  sandbox: ISandbox,
  argv: [string, ...string[]],
  timeoutMs: number,
  cwd = PROJECT_DIR,
) {
  const result = await runCommand(sandbox, argv, { cwd, timeoutMs });
  if (result.exit_code !== 0 || result.timed_out || result.truncated)
    throw new Error(`Template preparation failed at ${argv[0]}`);
  return result.stdout.trim();
}

async function verifyPrepared(sandbox: ISandbox, timeoutMs: number) {
  for (const path of ["package.json", "pnpm-lock.yaml", "node_modules"])
    await command(sandbox, ["test", "-e", `${PROJECT_DIR}/${path}`], timeoutMs);
  for (const path of [".git", "node_modules/.vite"]) {
    const result = await runCommand(
      sandbox,
      ["test", "-e", `${PROJECT_DIR}/${path}`],
      { timeoutMs },
    );
    if (result.exit_code !== 1 || result.timed_out)
      throw new Error("Template snapshot contains forbidden state");
  }
}

export function createTemplatePublicationRuntime(
  env: Env,
  sourceRepositoryId: (repository: string) => Promise<number>,
): TemplatePublicationRuntime {
  const backups = new CloudflareWorkspaceBackupStore(env);
  return {
    async prepare(sourceRepository, sourceSha) {
      const repositoryId = await sourceRepositoryId(sourceRepository);
      const timing = getRuntimeConfig(env).workspace;
      const build = getSandboxInstance(
        env,
        `template-build-${crypto.randomUUID()}`,
      );
      const restore = getSandboxInstance(
        env,
        `template-verify-${crypto.randomUUID()}`,
      );
      try {
        const outbound = build as ISandbox & {
          setOutboundByHost?: (
            host: string,
            handler: string,
            params: { allowedRepository: string; repositoryId: number },
          ) => Promise<void>;
        };
        if (!outbound.setOutboundByHost)
          throw new Error("Template Git policy unavailable");
        await outbound.setOutboundByHost("github.com", "authenticatedGithub", {
          allowedRepository: sourceRepository,
          repositoryId,
        });
        await command(
          build,
          [
            "git",
            "clone",
            `http://github.com/${sourceRepository}.git`,
            PROJECT_DIR,
          ],
          timing.gitCloneTimeoutMs,
          "/workspace",
        );
        await command(
          build,
          ["git", "checkout", "--detach", sourceSha],
          timing.gitOperationTimeoutMs,
        );
        const actualSha = await command(
          build,
          ["git", "rev-parse", "HEAD"],
          timing.gitOperationTimeoutMs,
        );
        if (actualSha !== sourceSha)
          throw new Error("Template source revision mismatch");
        await command(
          build,
          [
            "pnpm",
            "install",
            "--prefer-offline",
            "--frozen-lockfile",
            "--store-dir",
            "/pnpm/store",
          ],
          timing.pnpmInstallTimeoutMs,
        );
        await command(
          build,
          [
            "rm",
            "-rf",
            `${PROJECT_DIR}/.git`,
            `${PROJECT_DIR}/node_modules/.vite`,
          ],
          timing.commandTimeoutMs,
        );
        await verifyPrepared(build, timing.commandTimeoutMs);
        const backupHandle = await backups.createPreparedTemplate(build);
        const result = await backups.restore(restore, backupHandle);
        if (result.status !== "restored")
          throw new Error("Template backup restore verification failed");
        await verifyPrepared(restore, timing.commandTimeoutMs);
        return {
          backupHandle,
          runtimeCompatibilityVersion: RUNTIME_COMPATIBILITY_VERSION,
        };
      } finally {
        await Promise.allSettled([build.destroy(), restore.destroy()]);
      }
    },
  };
}
