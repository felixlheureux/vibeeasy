import { type ChildProcess, execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { CloudTestConfig } from "../config.js";

const execFileAsync = promisify(execFile);
const instanceDiscoveryTimeoutMs = 60_000;
const stateLossTimeoutMs = 60_000;
const operatorStartupTimeoutMs = 30_000;
const pollIntervalMs = 2_000;

export interface ContainerInstance {
  id: string | null;
  name: string | null;
  state: string;
}

interface Operator {
  child: ChildProcess;
  url: string;
}

async function availableLoopbackPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  if (!port) throw new Error("FIXTURE: failed to reserve operator port");
  return port;
}

export class CloudflareFixture {
  private configHome: string | undefined;
  private temporaryDirectory: string | undefined;
  private operator: Operator | undefined;

  constructor(private readonly config: CloudTestConfig["cloudflare"]) {}

  private wranglerBin() {
    return join(process.cwd(), "node_modules/wrangler/bin/wrangler.js");
  }

  private async wrangler(args: string[]): Promise<string> {
    this.configHome ??= await mkdtemp(
      join(tmpdir(), "vibeeasy-cloud-wrangler-"),
    );
    await mkdir(this.configHome, { recursive: true });
    const { stdout } = await execFileAsync(
      process.execPath,
      [this.wranglerBin(), ...args],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          CLOUDFLARE_ACCOUNT_ID: this.config.accountId,
          CLOUDFLARE_API_TOKEN: this.config.apiToken,
          XDG_CONFIG_HOME: this.configHome,
        },
        maxBuffer: 1024 * 1024,
      },
    );
    return stdout;
  }

  private async instances(): Promise<ContainerInstance[]> {
    try {
      const parsed: unknown = JSON.parse(
        await this.wrangler([
          "containers",
          "instances",
          this.config.containerApplicationId,
          "--json",
        ]),
      );
      if (!Array.isArray(parsed)) throw new Error("invalid Wrangler JSON");
      return parsed as ContainerInstance[];
    } catch (error) {
      throw new Error(
        `PROVIDER_ASSERTION: Cloudflare instance query failed (${error instanceof Error ? error.message.slice(0, 500) : "unknown error"})`,
      );
    }
  }

  private async ensureOperator(): Promise<Operator> {
    if (this.operator) return this.operator;
    this.configHome ??= await mkdtemp(
      join(tmpdir(), "vibeeasy-cloud-wrangler-"),
    );
    this.temporaryDirectory ??= await mkdtemp(
      join(tmpdir(), "vibeeasy-cloud-operator-"),
    );
    const port = await availableLoopbackPort();
    const configPath = join(this.temporaryDirectory, "wrangler.jsonc");
    await writeFile(
      configPath,
      JSON.stringify({
        name: "vibeeasy-cloud-operator-local",
        main: resolve("tests/cloud/providers/operator-worker.ts"),
        compatibility_date: "2026-09-21",
        services: [
          {
            binding: "PLATFORM_OPERATIONS",
            service: this.config.platformServiceName,
            entrypoint: "WorkspaceOperations",
            remote: true,
          },
        ],
      }),
      { mode: 0o600 },
    );
    const child = spawn(
      process.execPath,
      [
        this.wranglerBin(),
        "dev",
        "--config",
        configPath,
        "--ip",
        "127.0.0.1",
        "--port",
        String(port),
        "--show-interactive-dev-session=false",
        "--log-level",
        "error",
      ],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          CLOUDFLARE_ACCOUNT_ID: this.config.accountId,
          CLOUDFLARE_API_TOKEN: this.config.apiToken,
          XDG_CONFIG_HOME: this.configHome,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const operator = { child, url: `http://127.0.0.1:${port}` };
    this.operator = operator;

    const deadline = Date.now() + operatorStartupTimeoutMs;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(
          `FIXTURE: local Cloudflare operator exited with code ${child.exitCode}`,
        );
      }
      try {
        const response = await fetch(`${operator.url}/health`, {
          signal: AbortSignal.timeout(1_000),
        });
        if (response.ok) return operator;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error("FIXTURE: local Cloudflare operator did not start");
  }

  private async waitForPhysicalStateLoss(
    sandboxName: string,
    generation: string,
  ): Promise<void> {
    const deadline = Date.now() + stateLossTimeoutMs;
    while (Date.now() < deadline) {
      const instance = (await this.instances()).find(
        (candidate) =>
          candidate.id === generation && candidate.name === sandboxName,
      );
      if (!instance || ["inactive", "stopped"].includes(instance.state)) return;
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    throw new Error(
      "PROVIDER_ASSERTION: Sandbox generation was not destroyed within the bounded cleanup window",
    );
  }

  private assertDestructiveAllowed(): void {
    if (this.config.destructiveTestsAllowed !== true) {
      throw new Error(
        "SAFETY: Destructive Cloudflare action attempted when destructiveTestsAllowed is not true",
      );
    }
  }

  private async destroy(sandboxName: string): Promise<void> {
    this.assertDestructiveAllowed();
    const operator = await this.ensureOperator();
    const response = await fetch(`${operator.url}/destroy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: sandboxName }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(
        `PROVIDER_ASSERTION: internal Sandbox destroy RPC failed with status ${response.status}`,
      );
    }
  }

  async runningGeneration(sandboxName: string): Promise<string> {
    const deadline = Date.now() + instanceDiscoveryTimeoutMs;
    while (Date.now() < deadline) {
      const instance = (await this.instances()).find(
        (candidate) =>
          candidate.name === sandboxName && candidate.state === "running",
      );
      if (instance?.id) return instance.id;
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    throw new Error(
      "PROVIDER_ASSERTION: Cloudflare did not report the app Sandbox as running within the bounded discovery window",
    );
  }

  async destroyPhysicalState(
    sandboxName: string,
    generation: string,
  ): Promise<void> {
    await this.destroy(sandboxName);
    await this.waitForPhysicalStateLoss(sandboxName, generation);
  }

  async assertReplacementRunning(
    sandboxName: string,
    priorGeneration: string,
  ): Promise<string> {
    const replacement = await this.runningGeneration(sandboxName);
    if (replacement === priorGeneration) {
      throw new Error(
        "PROVIDER_ASSERTION: Cloudflare reused the pre-loss container generation",
      );
    }
    return replacement;
  }

  async inspectDiagnostics(sandboxName?: string): Promise<{
    instances?: ContainerInstance[] | undefined;
    matchedInstance?: ContainerInstance | undefined;
    error?: string | undefined;
  }> {
    try {
      const instances = await this.instances();
      const matched = sandboxName
        ? instances.find((candidate) => candidate.name === sandboxName)
        : undefined;
      return { instances, matchedInstance: matched };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async cleanup(sandboxName: string | undefined): Promise<void> {
    const errors: unknown[] = [];
    try {
      if (sandboxName) {
        const running = (await this.instances()).find(
          (candidate) =>
            candidate.name === sandboxName && candidate.state === "running",
        );
        if (running?.id) {
          await this.destroy(sandboxName);
          await this.waitForPhysicalStateLoss(sandboxName, running.id);
        }
      }
    } catch (error) {
      errors.push(error);
    }

    if (this.operator) {
      this.operator.child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        if (this.operator?.child.exitCode !== null) return resolve();
        this.operator?.child.once("exit", () => resolve());
        setTimeout(resolve, 5_000);
      });
    }
    if (this.temporaryDirectory) {
      await rm(this.temporaryDirectory, { recursive: true, force: true });
    }
    if (this.configHome) {
      await rm(this.configHome, { recursive: true, force: true });
    }
    this.operator = undefined;
    this.temporaryDirectory = undefined;
    this.configHome = undefined;

    if (errors.length) {
      throw new AggregateError(
        errors,
        `CLEANUP: ${errors.length} Cloudflare cleanup action(s) failed`,
      );
    }
  }
}
