import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { formatProjectId } from "@vibeeasy/contracts";
import { z } from "zod";
import type { CloudTestConfig } from "../config.js";

const operatorStartupTimeoutMs = 30_000;
const nativeInstancePageSchema = z.object({
  success: z.literal(true),
  result: z
    .array(
      z.object({
        id: z.string().regex(/^[0-9a-f]{64}$/),
        application_id: z.string().max(128),
        name: z.string().max(1024).optional(),
        image: z.string().max(2048).optional(),
        status: z.object({
          state: z.enum([
            "provisioning",
            "running",
            "failed",
            "stopping",
            "stopped",
            "unhealthy",
            "inactive",
            "unknown",
          ]),
        }),
        location: z.object({ name: z.string().max(128) }).optional(),
        started_at: z.string().max(128).optional(),
      }),
    )
    .max(100),
  result_info: z
    .object({ next_page_token: z.string().max(4096).optional() })
    .optional(),
});

export interface ContainerInstanceObservation {
  durableObjectId: string | null;
  name: string | null;
  state: string;
  location: string | null;
  version: string | null;
  created: string | null;
  image: string | null;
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
  private sourceControlName: string | undefined;

  constructor(private readonly config: CloudTestConfig["cloudflare"]) {}

  sourceControlWorker(name: string): void {
    if (this.operator || !/^e2e-[a-f0-9]{12}-source-control$/.test(name))
      throw new Error(
        "FIXTURE: private source control must precede operator startup",
      );
    this.sourceControlName = name;
  }

  async sourceControl(
    action: "writeB" | "inspect" | "reconcile" | "stale",
    argument?: unknown,
  ) {
    if (!this.sourceControlName)
      throw new Error("FIXTURE: source control unavailable");
    const operator = await this.ensureOperator();
    const response = await fetch(`${operator.url}/source-control`, {
      method: "POST",
      body: JSON.stringify({ action, argument }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok)
      throw new Error(`FIXTURE: source control HTTP ${response.status}`);
    const { publicationBytes } = await import(
      "../../../apps/platform/src/deployments/publication.js"
    );
    return JSON.parse(
      new TextDecoder().decode(
        await publicationBytes(
          response.body,
          4096,
          AbortSignal.timeout(30_000),
        ),
      ),
    );
  }

  /** Fail before creating fixtures if credentials still select the old runtime. */
  async verifyNativeTarget(): Promise<void> {
    const read = async (path: string): Promise<Record<string, unknown>> => {
      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${this.config.accountId}/${path}`,
        {
          headers: { Authorization: `Bearer ${this.config.apiToken}` },
          signal: AbortSignal.timeout(15_000),
        },
      );
      const data = (await response.json()) as {
        success?: boolean;
        result?: Record<string, unknown>;
      };
      if (!response.ok || data.success !== true || !data.result)
        throw new Error(
          `PREFLIGHT: native target inventory HTTP ${response.status}`,
        );
      return data.result;
    };
    const [application, settings] = await Promise.all([
      read(`containers/applications/${this.config.containerApplicationId}`),
      read(`workers/scripts/${this.config.platformServiceName}/settings`),
    ]);
    const ownership = application.durable_objects as
      | { namespace_id?: unknown }
      | undefined;
    const bindings = settings.bindings;
    if (
      application.id !== this.config.containerApplicationId ||
      application.account_id !== this.config.accountId ||
      application.scheduling_policy !== "durable_object" ||
      typeof ownership?.namespace_id !== "string" ||
      !Array.isArray(bindings) ||
      !bindings.some(
        (binding) =>
          binding?.type === "durable_object_namespace" &&
          binding.name === "PROJECT_SANDBOX" &&
          binding.class_name === "ProjectSandbox" &&
          binding.namespace_id === ownership.namespace_id,
      )
    )
      throw new Error(
        "PREFLIGHT: container application/account/native scheduling and Platform PROJECT_SANDBOX namespace must agree",
      );
  }

  private wranglerBin() {
    return join(process.cwd(), "node_modules/wrangler/bin/wrangler.js");
  }

  private async instances(
    sandboxName?: string,
  ): Promise<ContainerInstanceObservation[]> {
    // Wrangler 4.136.2's instances command rejects native 32-hex application IDs.
    // Use the documented instances-v2 API; observation never contacts compute.
    const observations: ContainerInstanceObservation[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 10; page++) {
      const query = new URLSearchParams({ per_page: "100" });
      if (sandboxName) query.set("name_prefix", sandboxName);
      if (pageToken) query.set("page_token", pageToken);
      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${this.config.accountId}/containers/applications/${this.config.containerApplicationId}/instances-v2?${query}`,
        {
          headers: { Authorization: `Bearer ${this.config.apiToken}` },
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok)
        throw new Error(
          `PROVIDER_ASSERTION: native instance inventory HTTP ${response.status}`,
        );
      const parsed = nativeInstancePageSchema.safeParse(await response.json());
      if (!parsed.success)
        throw new Error(
          "PROVIDER_ASSERTION: invalid native instance identity/state page",
        );
      const data = parsed.data;
      for (const row of data.result) {
        if (
          row.application_id !== this.config.containerApplicationId ||
          !/^[0-9a-f]{64}$/.test(row.id) ||
          typeof row.status?.state !== "string"
        )
          throw new Error(
            "PROVIDER_ASSERTION: invalid native instance identity/state",
          );
        if (sandboxName && row.name !== sandboxName) continue;
        observations.push({
          durableObjectId: row.id,
          name: row.name ?? null,
          state: row.status.state,
          location: row.location?.name ?? null,
          version: null,
          created: row.started_at ?? null,
          image: row.image ?? null,
        });
      }
      pageToken = data.result_info?.next_page_token;
      if (!pageToken) return observations;
    }
    throw new Error(
      "PROVIDER_ASSERTION: native instance inventory exceeded ten pages",
    );
  }

  private async ensureOperator(): Promise<Operator> {
    if (this.operator) return this.operator;
    const settingsResponse = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${this.config.accountId}/workers/scripts/${this.config.platformServiceName}/settings`,
      {
        headers: { Authorization: `Bearer ${this.config.apiToken}` },
        signal: AbortSignal.timeout(15_000),
      },
    );
    const settings = (await settingsResponse.json()) as {
      success?: boolean;
      result?: {
        bindings?: Array<{ type: string; name: string; bucket_name?: string }>;
      };
    };
    const bucket = settings.result?.bindings?.find(
      (binding) =>
        binding.type === "r2_bucket" &&
        binding.name === "DEVELOPMENT_DB_SNAPSHOTS",
    )?.bucket_name;
    const sourceBucket = settings.result?.bindings?.find(
      (binding) =>
        binding.type === "r2_bucket" &&
        binding.name === "DEVELOPMENT_SOURCE_BACKUPS",
    )?.bucket_name;
    const artifactBucket = settings.result?.bindings?.find(
      (binding) =>
        binding.type === "r2_bucket" && binding.name === "DEPLOYMENT_ARTIFACTS",
    )?.bucket_name;
    if (
      !settingsResponse.ok ||
      settings.success !== true ||
      typeof bucket !== "string" ||
      !/^[a-z0-9-]{3,63}$/.test(bucket) ||
      typeof sourceBucket !== "string" ||
      !/^[a-z0-9-]{3,63}$/.test(sourceBucket)
    )
      throw new Error(
        "FIXTURE: cannot verify the target snapshot bucket binding",
      );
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
        r2_buckets: [
          { binding: "SNAPSHOTS", bucket_name: bucket, remote: true },
          {
            binding: "SOURCE_BACKUPS",
            bucket_name: sourceBucket,
            remote: true,
          },
          ...(artifactBucket
            ? [
                {
                  binding: "ARTIFACTS",
                  bucket_name: artifactBucket,
                  remote: true,
                },
              ]
            : []),
        ],
        services: [
          ...(this.sourceControlName
            ? [
                {
                  binding: "SOURCE_CONTROL",
                  service: this.sourceControlName,
                  entrypoint: "SourceControl",
                  remote: true,
                },
              ]
            : []),
          {
            binding: "PLATFORM_OPERATIONS",
            service: this.config.platformServiceName,
            entrypoint: "WorkspaceOperations",
            remote: true,
          },
          {
            binding: "MAINTENANCE",
            service: this.config.platformServiceName,
            entrypoint: "WorkspaceMaintenance",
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

  async inspectSnapshot(
    projectId: string,
    key: string,
    marker: string,
  ): Promise<unknown> {
    const operator = await this.ensureOperator();
    const response = await fetch(`${operator.url}/inspect-snapshot`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: projectId, key, marker }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok)
      throw new Error(
        `PROVIDER_ASSERTION: owned snapshot inspection HTTP ${response.status}`,
      );
    return response.json();
  }

  async inspectSnapshotAbsence(projectId: string): Promise<void> {
    const operator = await this.ensureOperator();
    const response = await fetch(`${operator.url}/inspect-snapshot-absence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: projectId }),
      signal: AbortSignal.timeout(30_000),
    });
    if (
      !response.ok ||
      ((await response.json()) as { absent?: boolean }).absent !== true
    )
      throw new Error(
        "PROVIDER_ASSERTION: never-DB snapshot objects are not absent",
      );
  }

  async inspectSourceObject(projectId: string, key: string): Promise<unknown> {
    const operator = await this.ensureOperator();
    const response = await fetch(`${operator.url}/inspect-source`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: projectId, key }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok)
      throw new Error(
        `PROVIDER_ASSERTION: source inspection HTTP ${response.status}`,
      );
    return response.json();
  }

  async safetyCheckpoint(
    projectId: string,
    intentId: string,
  ): Promise<unknown> {
    const operator = await this.ensureOperator();
    const response = await fetch(`${operator.url}/safety-checkpoint`, {
      method: "POST",
      body: JSON.stringify({ project_id: projectId, intent_id: intentId }),
      signal: AbortSignal.timeout(150_000),
    });
    if (!response.ok)
      throw new Error(
        `PROVIDER_ASSERTION: safety checkpoint HTTP ${response.status}`,
      );
    return response.json();
  }

  /** Exact PostgreSQL-owned archive copy; never touches Project compute. */
  async copySourceObject(projectId: string, key: string): Promise<Uint8Array> {
    const operator = await this.ensureOperator();
    const signal = AbortSignal.timeout(30_000);
    const response = await fetch(`${operator.url}/copy-source`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: projectId, key }),
      signal,
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(
        `PROVIDER_ASSERTION: source copy HTTP ${response.status}`,
      );
    }
    const { publicationBytes } = await import(
      "../../../apps/platform/src/deployments/publication.js"
    );
    return publicationBytes(
      response.body,
      DEFAULT_QUOTA_POLICY.workspace.maxSourceArchiveBytes,
      signal,
    );
  }

  async copyBuildArtifact(key: string): Promise<Uint8Array> {
    const operator = await this.ensureOperator();
    const signal = AbortSignal.timeout(30_000);
    const response = await fetch(`${operator.url}/copy-build`, {
      method: "POST",
      body: JSON.stringify({ key }),
      signal,
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`PROVIDER_ASSERTION: build copy HTTP ${response.status}`);
    }
    const { publicationBytes } = await import(
      "../../../apps/platform/src/deployments/publication.js"
    );
    return publicationBytes(
      response.body,
      DEFAULT_QUOTA_POLICY.deployments.maxBuildArtifactBytes * 2,
      signal,
    );
  }

  async deleteBuildArtifacts(keys: string[]): Promise<void> {
    this.assertDestructiveAllowed();
    if (!keys.length) return;
    const operator = await this.ensureOperator();
    const response = await fetch(`${operator.url}/delete-build-artifacts`, {
      method: "POST",
      body: JSON.stringify({ keys }),
      signal: AbortSignal.timeout(30_000),
    });
    if (
      !response.ok ||
      ((await response.json()) as { deleted?: number }).deleted !== keys.length
    )
      throw new Error("CLEANUP: build artifact deletion unverified");
  }

  async deleteSourceObjects(projectId: string, keys: string[]): Promise<void> {
    this.assertDestructiveAllowed();
    try {
      const operator = await this.ensureOperator();
      const response = await fetch(`${operator.url}/delete-source`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: projectId, keys }),
        signal: AbortSignal.timeout(30_000),
      });
      if (
        !response.ok ||
        ((await response.json()) as { deleted?: number }).deleted !==
          keys.length
      )
        throw new Error(
          `PROVIDER_ASSERTION: source deletion not verified (HTTP ${response.status})`,
        );
    } finally {
      await this.cleanup(undefined);
    }
  }

  async deleteSnapshotObjects(
    projectId: string,
    keys: string[],
  ): Promise<void> {
    this.assertDestructiveAllowed();
    try {
      const operator = await this.ensureOperator();
      const response = await fetch(`${operator.url}/delete-snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: projectId, keys }),
        signal: AbortSignal.timeout(30_000),
      });
      if (
        !response.ok ||
        ((await response.json()) as { deleted?: number }).deleted !==
          keys.length
      )
        throw new Error(
          `PROVIDER_ASSERTION: owned snapshot deletion not verified (HTTP ${response.status})`,
        );
      console.info(
        "CLOUD_SNAPSHOT_CLEANUP",
        JSON.stringify({
          projectId: formatProjectId(projectId),
          objects: keys.length,
        }),
      );
    } finally {
      await this.cleanup(undefined);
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
          JSON.stringify({
            projectId: formatProjectId(sandboxName),
            cleanedAt: new Date().toISOString(),
          }),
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
