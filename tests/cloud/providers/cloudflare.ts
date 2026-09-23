import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { CloudTestConfig } from "../config.js";

const execFileAsync = promisify(execFile);
const instanceDiscoveryTimeoutMs = 60_000;
const stateLossTimeoutMs = 60_000;
const pollIntervalMs = 2_000;

interface ContainerInstance {
  id: string | null;
  name: string | null;
  state: string;
}

interface CloudflareResponse<T> {
  success?: unknown;
  result?: T;
}

interface Destructor {
  configPath: string;
  name: string;
  token: string;
  url: string;
}

export class CloudflareFixture {
  private configHome: string | undefined;
  private destructor: Destructor | undefined;
  private destructorDeployed = false;
  private temporaryDirectory: string | undefined;

  constructor(private readonly config: CloudTestConfig["cloudflare"]) {}

  private async wrangler(args: string[]): Promise<string> {
    this.configHome ??= await mkdtemp(
      join(tmpdir(), "vibeeasy-cloud-wrangler-"),
    );
    await mkdir(this.configHome, { recursive: true });
    const { stdout } = await execFileAsync(
      process.execPath,
      [join(process.cwd(), "node_modules/wrangler/bin/wrangler.js"), ...args],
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

  private async workersSubdomain(): Promise<string> {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${this.config.accountId}/workers/subdomain`,
      { headers: { Authorization: `Bearer ${this.config.apiToken}` } },
    );
    const body = (await response.json()) as CloudflareResponse<{
      subdomain?: unknown;
    }>;
    if (
      !response.ok ||
      body.success !== true ||
      typeof body.result?.subdomain !== "string"
    ) {
      throw new Error(
        "PROVIDER_ASSERTION: Cloudflare Workers subdomain lookup failed",
      );
    }
    return body.result.subdomain;
  }

  private async ensureDestructor(): Promise<Destructor> {
    if (this.destructor) return this.destructor;

    const application = JSON.parse(
      await this.wrangler([
        "containers",
        "info",
        this.config.containerApplicationId,
        "--json",
      ]),
    ) as { name?: unknown };
    if (
      typeof application.name !== "string" ||
      !application.name.endsWith("-sandbox")
    ) {
      throw new Error(
        "PROVIDER_ASSERTION: Cloudflare container application did not identify its Sandbox Worker",
      );
    }

    const ownerScript = application.name.slice(0, -"-sandbox".length);
    const name = `vibeeasy-cloud-destroy-${this.config.containerApplicationId.slice(0, 8)}`;
    const token = randomUUID();
    const subdomain = await this.workersSubdomain();
    this.temporaryDirectory ??= await mkdtemp(
      join(tmpdir(), "vibeeasy-cloud-destroyer-"),
    );
    const configPath = join(this.temporaryDirectory, "wrangler.jsonc");
    await writeFile(
      configPath,
      JSON.stringify({
        name,
        main: resolve("tests/cloud/providers/destructor-worker.ts"),
        compatibility_date: "2026-09-21",
        workers_dev: true,
        vars: { DESTRUCTOR_TOKEN: token },
        durable_objects: {
          bindings: [
            {
              name: "Sandbox",
              class_name: "Sandbox",
              script_name: ownerScript,
            },
          ],
        },
      }),
      { mode: 0o600 },
    );
    this.destructor = {
      configPath,
      name,
      token,
      url: `https://${name}.${subdomain}.workers.dev`,
    };
    await this.wrangler(["deploy", "--config", configPath]);
    this.destructorDeployed = true;
    return this.destructor;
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

  private async destroy(sandboxName: string): Promise<void> {
    const destructor = await this.ensureDestructor();
    const response = await fetch(destructor.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${destructor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sandbox_name: sandboxName }),
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(
        `PROVIDER_ASSERTION: Sandbox destroy request failed with status ${response.status}`,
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

    try {
      if (this.destructorDeployed && this.destructor) {
        await this.wrangler(["delete", this.destructor.name, "--force"]);
      }
    } catch (error) {
      errors.push(error);
    } finally {
      if (this.temporaryDirectory) {
        await rm(this.temporaryDirectory, { recursive: true, force: true });
      }
      if (this.configHome) {
        await rm(this.configHome, { recursive: true, force: true });
      }
      this.destructor = undefined;
      this.destructorDeployed = false;
      this.temporaryDirectory = undefined;
      this.configHome = undefined;
    }

    if (errors.length) {
      throw new AggregateError(
        errors,
        `CLEANUP: ${errors.length} Cloudflare cleanup action(s) failed`,
      );
    }
  }
}
