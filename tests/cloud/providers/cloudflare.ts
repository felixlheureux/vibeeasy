import { execFile } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { CloudTestConfig } from "../config.js";

const execFileAsync = promisify(execFile);
const stateLossTimeoutMs = 6 * 60_000;
const instanceDiscoveryTimeoutMs = 60_000;
const pollIntervalMs = 2_000;

interface ContainerInstance {
  id: string | null;
  name: string | null;
  state: string;
}

export class CloudflareFixture {
  private configHome: string | undefined;

  constructor(private readonly config: CloudTestConfig["cloudflare"]) {}

  private async instances(): Promise<ContainerInstance[]> {
    this.configHome ??= await mkdtemp(
      join(tmpdir(), "vibeeasy-cloud-wrangler-"),
    );
    await mkdir(this.configHome, { recursive: true });
    try {
      const { stdout } = await execFileAsync(
        process.execPath,
        [
          join(process.cwd(), "node_modules/wrangler/bin/wrangler.js"),
          "containers",
          "instances",
          this.config.containerApplicationId,
          "--json",
        ],
        {
          cwd: process.cwd(),
          env: {
            PATH: process.env.PATH,
            CLOUDFLARE_ACCOUNT_ID: this.config.accountId,
            CLOUDFLARE_API_TOKEN: this.config.apiToken,
            XDG_CONFIG_HOME: this.configHome,
          },
          maxBuffer: 1024 * 1024,
        },
      );
      const parsed: unknown = JSON.parse(stdout);
      if (!Array.isArray(parsed)) throw new Error("invalid Wrangler JSON");
      return parsed as ContainerInstance[];
    } catch (error) {
      throw new Error(
        `PROVIDER_ASSERTION: Cloudflare instance query failed (${error instanceof Error ? error.message.slice(0, 500) : "unknown error"})`,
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

  async waitForPhysicalStateLoss(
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
      "PROVIDER_ASSERTION: Sandbox generation did not stop within the bounded idle-loss window",
    );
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
}
