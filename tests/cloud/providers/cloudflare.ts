import { type ChildProcess, execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { CloudTestConfig } from "../config.js";

const execFileAsync = promisify(execFile);
const instanceDiscoveryTimeoutMs = 120_000;
const stateLossTimeoutMs = 60_000;
const operatorStartupTimeoutMs = 30_000;
const pollIntervalMs = 2_000;

export interface ContainerInstanceObservation {
  durableObjectId: string | null;
  name: string | null;
  state: string;
  location: string | null;
  version: string | null;
  created: string | null;
}

export interface ActivePlacementWitness {
  durableObjectId: string;
  sandboxName: string;
  // Linux boot ID from workspace.exec; Cloudflare runs each container in its own VM.
  bootId: string;
  // Provider diagnostic only: this timestamp can predate allocation to the DO.
  created: string;
  location: string | null;
  version: string | null;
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

  private async observe(sandboxName: string, phase: string) {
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
  }

  private async waitForNoActivePlacement(
    sandboxName: string,
    priorPlacement?: Pick<
      ActivePlacementWitness,
      "durableObjectId" | "created"
    >,
  ): Promise<void> {
    const started = Date.now();
    let last: ContainerInstanceObservation | undefined;
    while (Date.now() - started < stateLossTimeoutMs) {
      last = await this.observe(sandboxName, "post-destroy");
      if (!last || ["inactive", "stopped"].includes(last.state)) return;
      if (last.state === "running") {
        const active = this.placementWitness(last, sandboxName);
        if (priorPlacement && active.created !== priorPlacement.created) {
          throw new Error(
            `PROVIDER_ASSERTION: A new physical placement appeared before workspace recovery; prior=${JSON.stringify(priorPlacement)} observed=${JSON.stringify(last)}`,
          );
        }
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    throw new Error(
      `PROVIDER_ASSERTION: No physical state loss observed; sandbox=${sandboxName} phase=post-destroy elapsed_ms=${Date.now() - started} last=${JSON.stringify(last)}`,
    );
  }

  private placementWitness(
    row: ContainerInstanceObservation,
    sandboxName: string,
  ): Omit<ActivePlacementWitness, "bootId"> {
    if (
      !row.durableObjectId ||
      !row.created ||
      !Number.isFinite(Date.parse(row.created))
    ) {
      throw new Error(
        `PROVIDER_ASSERTION: Running placement lacks valid DO identity or physical-instance created timestamp; sandbox=${sandboxName} observed=${JSON.stringify(row)}`,
      );
    }
    return {
      durableObjectId: row.durableObjectId,
      sandboxName,
      created: row.created,
      location: row.location,
      version: row.version,
    };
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

  async activePlacement(
    sandboxName: string,
    readBootId: () => Promise<string>,
  ): Promise<ActivePlacementWitness> {
    const started = Date.now();
    let last: ContainerInstanceObservation | undefined;
    let firstBootId: string | undefined;
    while (Date.now() - started < instanceDiscoveryTimeoutMs) {
      // Probe through the product's command path while awaiting provider telemetry.
      // This also keeps the intended live runtime active; never called after destroy.
      const bootId = await readBootId();
      if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(bootId)) {
        throw new Error(
          "PROVIDER_ASSERTION: Runtime returned an invalid Linux boot ID",
        );
      }
      firstBootId ??= bootId;
      if (bootId !== firstBootId) {
        throw new Error(
          `PROVIDER_ASSERTION: Runtime boot changed while observing active placement; sandbox=${sandboxName}`,
        );
      }
      last = await this.observe(sandboxName, "active-placement");
      const hasPlacement =
        last &&
        (last.state === "running" ||
          (last.state === "stopped" && last.location !== null));
      if (hasPlacement) {
        const witness = { ...this.placementWitness(last, sandboxName), bootId };
        console.info("CLOUD_ACTIVE_PLACEMENT", JSON.stringify(witness));
        return witness;
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    throw new Error(
      `PROVIDER_ASSERTION: Sandbox never reached an observable active placement; sandbox=${sandboxName} elapsed_ms=${Date.now() - started} last=${JSON.stringify(last)}`,
    );
  }

  async destroyPhysicalState(
    sandboxName: string,
    priorPlacement: ActivePlacementWitness,
  ): Promise<void> {
    await this.destroy(sandboxName);
    console.info(
      "CLOUD_DESTROY",
      JSON.stringify({ sandboxName, returnedAt: new Date().toISOString() }),
    );
    await this.waitForNoActivePlacement(sandboxName, priorPlacement);
  }

  async assertReplacementPlacement(
    sandboxName: string,
    priorPlacement: ActivePlacementWitness,
    readBootId: () => Promise<string>,
  ): Promise<ActivePlacementWitness> {
    const replacement = await this.activePlacement(sandboxName, readBootId);
    const evidence = `prior=${JSON.stringify(priorPlacement)} replacement=${JSON.stringify(replacement)}`;
    if (replacement.durableObjectId !== priorPlacement.durableObjectId) {
      throw new Error(
        `PROVIDER_ASSERTION: Unexpected Durable Object identity change; ${evidence}`,
      );
    }
    if (replacement.bootId === priorPlacement.bootId) {
      throw new Error(
        `PROVIDER_ASSERTION: Physical runtime boot ID did not change; ${evidence}`,
      );
    }
    return replacement;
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
        const observed = await this.observe(sandboxName, "cleanup");
        await this.destroy(sandboxName);
        await this.waitForNoActivePlacement(
          sandboxName,
          observed?.state === "running" &&
            observed.created &&
            observed.durableObjectId
            ? this.placementWitness(observed, sandboxName)
            : undefined,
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
