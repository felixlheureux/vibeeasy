import { type ChildProcess, execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { CloudTestConfig } from "../config.js";

const execFileAsync = promisify(execFile);
const operatorStartupTimeoutMs = 30_000;

export interface ContainerInstanceObservation {
  durableObjectId: string | null;
  name: string | null;
  state: string;
  location: string | null;
  version: string | null;
  created: string | null;
}

export interface RuntimeIdentity {
  bootId: string;
  deploymentId: string | null;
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
        timeout: 15_000,
      },
    );
    return stdout;
  }

  private async instances(
    sandboxName?: string,
  ): Promise<ContainerInstanceObservation[]> {
    try {
      const parsed: unknown = JSON.parse(
        await this.wrangler([
          "containers",
          "instances",
          this.config.containerApplicationId,
          "--json",
          // Exact search makes Wrangler join all pages before selecting this DO.
          ...(sandboxName ? ["--search", sandboxName] : []),
        ]),
      );
      if (!Array.isArray(parsed)) throw new Error("invalid Wrangler JSON");
      return parsed.map((row: unknown) => {
        if (
          !row ||
          typeof row !== "object" ||
          !("state" in row) ||
          typeof row.state !== "string"
        ) {
          throw new Error("invalid Wrangler observation");
        }
        const raw = row as Record<string, unknown>;
        const nullableString = (key: string): string | null => {
          const value = raw[key];
          if (value == null) return null;
          if (typeof value !== "string")
            throw new Error(`invalid Wrangler ${key}`);
          return value;
        };
        return {
          // Wrangler's DO-backed JSON id is the Durable Object ID, not the
          // physical container placement/deployment ID. Nameless rows lack a DO.
          durableObjectId: raw.name == null ? null : nullableString("id"),
          name: nullableString("name"),
          state: row.state,
          location: nullableString("location"),
          version:
            typeof raw.version === "number"
              ? String(raw.version)
              : nullableString("version"),
          created: nullableString("created"),
        };
      });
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

  async observeProviderTelemetry(
    sandboxName: string,
    phase: string,
  ): Promise<ContainerInstanceObservation | undefined> {
    try {
      const observation = (await this.instances(sandboxName)).find(
        (row) => row.name === sandboxName,
      );
      console.info(
        "CLOUD_PLACEMENT",
        JSON.stringify({
          observedAt: new Date().toISOString(),
          phase,
          sandboxName,
          observation: observation ?? null,
        }),
      );
      return observation;
    } catch (error) {
      console.warn(
        "CLOUD_PROVIDER_TELEMETRY_LAG",
        error instanceof Error ? error.message : String(error),
      );
      return undefined;
    }
  }

  private assertDestructiveAllowed(): void {
    if (this.config.destructiveTestsAllowed !== true) {
      throw new Error(
        "SAFETY: Destructive Cloudflare action attempted when destructiveTestsAllowed is not true",
      );
    }
  }

  private async destroy(
    sandboxName: string,
    purpose: "owned_test_reset" | "cleanup",
  ): Promise<void> {
    this.assertDestructiveAllowed();
    const operator = await this.ensureOperator();
    const response = await fetch(`${operator.url}/destroy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_id: sandboxName,
        purpose,
        correlation_id: crypto.randomUUID(),
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(
        `PROVIDER_ASSERTION: internal Sandbox destroy RPC failed with status ${response.status}`,
      );
    }
  }

  async destroyPhysicalState(sandboxName: string): Promise<void> {
    this.assertDestructiveAllowed();
    await this.destroy(sandboxName, "owned_test_reset");
    console.info(
      "CLOUD_DESTROY",
      JSON.stringify({ sandboxName, returnedAt: new Date().toISOString() }),
    );
  }

  async inspectDiagnostics(sandboxName?: string): Promise<{
    instances?: ContainerInstanceObservation[] | undefined;
    matchedInstance?: ContainerInstanceObservation | undefined;
    error?: string | undefined;
  }> {
    try {
      const instances = await this.instances(sandboxName);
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
        await this.destroy(sandboxName, "cleanup");
        console.info(
          "CLOUD_CLEANUP",
          JSON.stringify({ sandboxName, cleanedAt: new Date().toISOString() }),
        );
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
