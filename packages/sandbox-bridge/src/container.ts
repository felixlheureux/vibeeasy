import { ValidationError, ContainerExecutionError } from "./types.js";

/**
 * ContainerManager encapsulates interactions with the disposable sandbox container.
 * 
 * Rules:
 * 1. Stateless across requests.
 * 2. Revisions are materialized in isolated directories: /workspace/revisions/<revision_id>/
 * 3. Never destructively overwrites the active revision until the new revision passes
 *    extraction, strict lockfile validation, dependency installation, and health checks.
 */
export class ContainerManager {
  revisionDir(revisionId: string): string {
    return `/workspace/revisions/${revisionId}`;
  }

  async unpackRevision(
    sandbox: any,
    revisionId: string,
    tarBytes: Uint8Array
  ): Promise<void> {
    const revPath = this.revisionDir(revisionId);

    // 1. Prepare directory structure in container
    await sandbox.mkdir(revPath, { recursive: true });
    await sandbox.mkdir("/workspace/.data", { recursive: true });

    // 2. Stream and extract snapshot archive into the isolated revision directory
    const tarStream = new Response(tarBytes).body;
    if (!tarStream) {
      throw new ValidationError("empty snapshot archive payload");
    }

    const archivePath = `${revPath}/snapshot.tar.gz`;
    await sandbox.writeFile(archivePath, tarStream);

    const extractProc = await sandbox.exec([
      "tar",
      "-xzf",
      archivePath,
      "-C",
      revPath,
    ]);
    const extractOut = await extractProc.output({ encoding: "utf8" });
    if (extractOut.exitCode !== 0) {
      throw new ContainerExecutionError(
        "ARCHIVE_EXTRACTION_FAILED",
        `failed to extract revision snapshot: ${extractOut.stderr || extractOut.stdout}`
      );
    }
  }

  async validateLockfile(sandbox: any, revisionId: string): Promise<void> {
    const revPath = this.revisionDir(revisionId);
    const lockCheckProc = await sandbox.exec([
      "test",
      "-f",
      `${revPath}/pnpm-lock.yaml`,
    ]);
    const lockCheckOut = await lockCheckProc.output({ encoding: "utf8" });
    if (lockCheckOut.exitCode !== 0) {
      throw new ValidationError(
        "strict App Standard requires pnpm-lock.yaml in source root"
      );
    }
  }

  async installDependencies(sandbox: any, revisionId: string): Promise<void> {
    const revPath = this.revisionDir(revisionId);
    const installProc = await sandbox.exec(
      ["pnpm", "install", "--frozen-lockfile"],
      { cwd: revPath }
    );
    const installOut = await installProc.output({ encoding: "utf8" });
    if (installOut.exitCode !== 0) {
      throw new ContainerExecutionError(
        "DEPENDENCY_INSTALLATION_FAILED",
        `pnpm install failed: ${installOut.stderr || installOut.stdout}`
      );
    }
  }

  async startDevServer(
    sandbox: any,
    revisionId: string
  ): Promise<{ processId: string }> {
    const revPath = this.revisionDir(revisionId);
    const proc = await sandbox.exec(
      ["pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"],
      { cwd: revPath }
    );

    // Wait for native port readiness probe via SDK
    try {
      await proc.waitForPort(5173, {
        mode: "http",
        path: "/health",
        status: 200,
        timeout: 15000,
      });
    } catch (err: any) {
      // Capture error log excerpt if available
      throw new ContainerExecutionError(
        "DEV_SERVER_START_FAILED",
        `dev server health check failed on port 5173 (/health): ${err.message || String(err)}`
      );
    }

    return { processId: proc.id };
  }

  async stopProcess(sandbox: any, processId: string | null): Promise<void> {
    if (!processId) return;
    try {
      const proc = await sandbox.getProcess(processId);
      if (proc) {
        await proc.kill(15);
      }
    } catch (_) {
      // Process or container already terminated
    }
  }

  async wipeDisposableData(sandbox: any): Promise<void> {
    const rmProc = await sandbox.exec(["rm", "-rf", "/workspace/.data"]);
    await rmProc.output({ encoding: "utf8" });
    await sandbox.mkdir("/workspace/.data", { recursive: true });
  }
}
