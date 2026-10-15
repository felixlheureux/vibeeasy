import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  formatProjectId,
  parseProductionRoute,
  productionRouteKey,
} from "@vibeeasy/contracts";
import {
  type ConnectedDatabaseHandle,
  createConnectedDatabase,
  type Database,
  schema,
} from "@vibeeasy/db";
import { eq, sql } from "drizzle-orm";
import { publicationBytes } from "../../../apps/platform/src/deployments/publication.js";
import type { CloudTestConfig } from "../config.js";
import type { CloudflareFixture } from "./cloudflare.js";

// Acceptance-only request/allocation bounds; no product clocks are overridden.
const requestMs = 15_000;
const controlBytes = 256 * 1024;

export class ProductionReleaseFixture {
  private handle?: ConnectedDatabaseHandle;
  private handlePromise?: Promise<ConnectedDatabaseHandle>;

  get db(): Database {
    if (!this.handle) throw new Error("PostgreSQL fixture is not connected");
    return this.handle.db;
  }

  async connect(): Promise<void> {
    if (!this.handlePromise)
      this.handlePromise = createConnectedDatabase(this.config.databaseUrl);
    this.handle = await this.handlePromise;
  }
  private workflowName = "";
  private routeNamespace = "";
  private dispatchNamespace = "";
  private directory = "";
  private workerName = "";
  private workerTag = "";
  private workerAttempted = false;
  private controlUrl = "";
  private readonly buildAccess = randomBytes(24).toString("hex");
  private readonly controlAccess = randomBytes(24).toString("hex");
  private runId = "";
  private readonly ownedProjects = new Set<string>();

  constructor(private readonly config: CloudTestConfig) {}

  /** No automatic retry of any mutation, including fixture creation/deletion. */
  async request(
    path: string,
    method = "GET",
    body?: BodyInit,
  ): Promise<unknown | null> {
    const signal = AbortSignal.timeout(requestMs);
    let response: Response;
    try {
      response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${this.config.cloudflare.accountId}${path}`,
        {
          method,
          ...(body === undefined ? {} : { body }),
          headers: {
            Authorization: `Bearer ${this.config.cloudflare.apiToken}`,
            ...(typeof body === "string"
              ? { "Content-Type": "application/json" }
              : {}),
          },
          signal,
          redirect: "manual",
        },
      );
    } catch {
      throw new Error(
        `PROVIDER_ASSERTION: ${method} transport outcome unknown`,
      );
    }
    if (response.status === 404) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`PROVIDER_ASSERTION: ${method} HTTP ${response.status}`);
    }
    const bytes = await publicationBytes(response.body, controlBytes, signal);
    if (!bytes.length) return {};
    const value = JSON.parse(new TextDecoder().decode(bytes)) as {
      success?: boolean;
      result?: unknown;
    };
    if (value.success !== true)
      throw new Error("PROVIDER_ASSERTION: invalid control envelope");
    return value.result ?? {};
  }

  async preflight(): Promise<void> {
    if (
      !this.config.destructiveTestsAllowed ||
      this.config.environment !== "test"
    )
      throw new Error(
        "PREFLIGHT: production release acceptance requires the explicit test target",
      );
    // Query the required schema before creating any resource; old deployed DBs fail.
    try {
      await this.db.execute(
        sql`select restart_requested_at, restart_confirmed_at from deployment_steps limit 0`,
      );
    } catch {
      throw new Error(
        "PREFLIGHT: deployment database/schema unavailable; migration 0010 is required",
      );
    }
    const envelope = (await this.request(
      `/workers/scripts/${this.config.cloudflare.platformServiceName}/settings`,
    )) as {
      settings?: {
        bindings?: {
          type: string;
          name: string;
          namespace_id?: string;
          namespace?: string;
          workflow_name?: string;
        }[];
      };
      bindings?: {
        type: string;
        name: string;
        namespace_id?: string;
        namespace?: string;
        workflow_name?: string;
      }[];
    } | null;
    const settings = envelope?.settings ?? envelope;
    const bindings = settings?.bindings ?? [];
    const vars = bindings.filter((b) => b.type === "plain_text") as unknown as {
      name: string;
      text: string;
    }[];
    const concurrency = vars.find(
      (v) => v.name === "VIBEEASY_QUOTA_MAX_CONCURRENT_DEPLOYMENTS",
    )?.text;
    if (
      vars.find((v) => v.name === "VIBEEASY_APPS_DOMAIN")?.text !==
      getEnvironmentConfig(this.config.environment).appsDomain
    )
      throw new Error(
        "PREFLIGHT: deployed application domain differs from the canonical environment",
      );
    if (concurrency !== undefined && concurrency !== "1")
      throw new Error(
        "PREFLIGHT: this bounded beta acceptance requires deployment concurrency one",
      );
    this.workflowName =
      bindings.find((b) => b.name === "DEPLOYMENT_WORKFLOW")?.workflow_name ??
      "";
    this.routeNamespace =
      bindings.find((b) => b.name === "PRODUCTION_ROUTES")?.namespace_id ?? "";
    this.dispatchNamespace =
      bindings.find((b) => b.name === "DISPATCHER")?.namespace ?? "";
    for (const name of [
      "DEPLOYMENT_BUILD_RUNNER",
      "PRODUCTION_MIGRATION_RUNNER",
      "DEPLOYMENT_ARTIFACTS",
      "PRODUCTION_D1_API_TOKEN",
      "PRODUCTION_WFP_API_TOKEN",
    ])
      if (!bindings.some((b) => b.name === name))
        throw new Error(`PREFLIGHT: missing deployment binding ${name}`);
    if (!this.workflowName || !this.routeNamespace || !this.dispatchNamespace)
      throw new Error(
        "PREFLIGHT: deployment Workflow/route/dispatch coordinates missing",
      );
    for (const path of [
      `/workflows/${this.workflowName}`,
      `/workers/dispatch/namespaces/${this.dispatchNamespace}`,
      `/storage/kv/namespaces/${this.routeNamespace}`,
      "/d1/database?per_page=1",
    ])
      if ((await this.request(path)) === null)
        throw new Error(
          "PREFLIGHT: required deployment provider resource absent",
        );
  }

  async createControl(runId: string): Promise<void> {
    this.runId = runId;
    this.workerName = `e2e-${runId.slice(6)}-release-control`;
    this.directory = await mkdtemp(
      join(tmpdir(), "vibeeasy-release-acceptance-"),
    );
    await this.receipt([]);
    if (await this.request(`/workers/scripts/${this.workerName}/settings`))
      throw new Error("FIXTURE: control identity already exists");
    const subdomain = (
      (await this.request("/workers/subdomain")) as { subdomain?: string }
    ).subdomain;
    if (!subdomain || !/^[a-z0-9-]+$/.test(subdomain))
      throw new Error("PREFLIGHT: workers.dev subdomain missing");
    const form = new FormData();
    form.set(
      "metadata",
      new Blob(
        [
          JSON.stringify({
            main_module: "index.js",
            compatibility_date: "2026-09-21",
            tags: [`e2e-run:${runId}`],
            bindings: [
              {
                type: "plain_text",
                name: "BUILD_ACCESS",
                text: this.buildAccess,
              },
              {
                type: "plain_text",
                name: "CONTROL_ACCESS",
                text: this.controlAccess,
              },
              {
                type: "durable_object_namespace",
                name: "CONTROL",
                class_name: "ReleaseControl",
              },
            ],
            migrations: {
              new_tag: "v1",
              new_sqlite_classes: ["ReleaseControl"],
            },
          }),
        ],
        { type: "application/json" },
      ),
    );
    form.set(
      "index.js",
      new Blob(
        [
          await readFile(
            "tests/cloud/providers/release-control-worker.mjs",
            "utf8",
          ),
        ],
        { type: "application/javascript+module" },
      ),
      "index.js",
    );
    this.workerAttempted = true;
    await this.receipt([]);
    const uploaded = (await this.request(
      `/workers/scripts/${this.workerName}`,
      "PUT",
      form,
    )) as { tag?: string };
    if (!uploaded.tag)
      throw new Error("FIXTURE: control creation outcome unknown");
    this.workerTag = uploaded.tag;
    await this.receipt([]);
    await this.request(
      `/workers/scripts/${this.workerName}/subdomain`,
      "POST",
      JSON.stringify({ enabled: true }),
    );
    this.controlUrl = `https://${this.workerName}.${subdomain}.workers.dev`;
  }

  private async receipt(projects: string[]) {
    if (!this.directory) return;
    await writeFile(
      join(this.directory, "ownership.json"),
      JSON.stringify({
        runId: this.runId,
        projects,
        workerName: this.workerName,
        workerTag: this.workerTag,
        workerAttempted: this.workerAttempted,
      }),
      { mode: 0o600 },
    );
  }

  async recordProjects(projects: string[]): Promise<void> {
    if (!this.directory)
      this.directory = await mkdtemp(join(tmpdir(), "vibeeasy-release-"));
    for (const id of projects) this.ownedProjects.add(id);
    await this.receipt(projects);
  }

  private assertOwned(projectId: string): void {
    if (!this.ownedProjects.has(projectId))
      throw new Error(
        "SAFETY: Project is absent from this run's ownership receipt",
      );
  }

  async route(projectId: string) {
    this.assertOwned(projectId);
    const publicId = formatProjectId(projectId);
    const key = productionRouteKey(publicId);
    const signal = AbortSignal.timeout(requestMs);
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${this.config.cloudflare.accountId}/storage/kv/namespaces/${this.routeNamespace}/values/${encodeURIComponent(key)}`,
      {
        headers: { Authorization: `Bearer ${this.config.cloudflare.apiToken}` },
        signal,
        redirect: "manual",
      },
    );
    if (response.status === 404) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(
        `PROVIDER_ASSERTION: route inspection HTTP ${response.status}`,
      );
    }
    const bytes = await publicationBytes(response.body, 4096, signal);
    try {
      return parseProductionRoute(new TextDecoder().decode(bytes), publicId);
    } catch {
      throw new Error(
        "CLEANUP: recorded Project route is malformed; ownership retained",
      );
    }
  }

  async control(slot: string, action?: "hold" | "release" | "fail") {
    const response = await fetch(`${this.controlUrl}/${slot}`, {
      method: action ? "POST" : "GET",
      ...(action === undefined ? {} : { body: action }),
      headers: { Authorization: `Bearer ${this.controlAccess}` },
      signal: AbortSignal.timeout(requestMs),
      redirect: "manual",
    });
    if (!response.ok)
      throw new Error(`FIXTURE: build control HTTP ${response.status}`);
    return action
      ? null
      : ((await response.json()) as { action: string; visits: number });
  }

  /** Test code runs inside a real clean Vite build, with no Platform credentials. */
  healthHandler(slot: string): string {
    return `app.get('/health', async c => {
      const response = await fetch(${JSON.stringify(`${this.controlUrl}/${slot}`)}, { headers: { Authorization: ${JSON.stringify(`Bearer ${this.buildAccess}`)} }, signal: AbortSignal.timeout(10000) });
      if (!response.ok || (await response.json()).action !== 'release') return c.json({ status: 'unavailable' }, 503);
      return c.json({ status: 'ok' });
    });`;
  }

  buildPlugin(slot: string): string {
    return `\nconst acceptanceBarrier = { name: 'release-acceptance', apply: 'build', async buildStart() {
      const deadline = Date.now() + 240000;
      while (Date.now() < deadline) {
        const response = await fetch(${JSON.stringify(`${this.controlUrl}/${slot}`)}, { headers: { Authorization: ${JSON.stringify(`Bearer ${this.buildAccess}`)} }, signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw Error('acceptance_control_unavailable');
        const { action } = await response.json();
        if (action === 'release') return;
        if (action === 'fail') throw Error('acceptance_transient_compile_failure');
        if (action !== 'hold') throw Error('acceptance_control_invalid');
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      throw Error('acceptance_control_deadline');
    }};\n`;
  }

  async inventory(projectId: string) {
    const releases = await this.db.query.deployments.findMany({
      where: eq(schema.deployments.projectId, projectId),
      limit: 101,
    });
    const candidates = await this.db.query.deploymentCandidates.findMany({
      where: eq(schema.deploymentCandidates.projectId, projectId),
      limit: 101,
    });
    const artifacts = await this.db.query.deploymentBuildArtifacts.findMany({
      where: eq(schema.deploymentBuildArtifacts.projectId, projectId),
      limit: 101,
    });
    const databases = await this.db.query.productionDatabases.findMany({
      where: eq(schema.productionDatabases.projectId, projectId),
      limit: 2,
    });
    const activations = await this.db.query.deploymentActivations.findMany({
      where: eq(schema.deploymentActivations.projectId, projectId),
      limit: 101,
    });
    if (
      [releases, candidates, artifacts, activations].some(
        (rows) => rows.length > 100,
      ) ||
      databases.length > 1
    )
      throw new Error("FIXTURE: production inventory exceeds bound");
    return { releases, candidates, artifacts, databases, activations };
  }

  async execution(deploymentId: string) {
    return (await this.request(
      `/workflows/${this.workflowName}/instances/deployment-${deploymentId}`,
    )) as { status: string } | null;
  }

  async cleanupProject(
    projectId: string,
    cloudflare: CloudflareFixture,
  ): Promise<void> {
    this.assertOwned(projectId);
    const owned = await this.inventory(projectId);
    // Never terminate blindly then remove ownership while a native callback may run.
    for (const deployment of owned.releases) {
      const execution = await this.execution(deployment.id);
      if (
        execution &&
        !["complete", "errored", "terminated"].includes(execution.status)
      )
        throw new Error("CLEANUP: Workflow still active; ownership retained");
      if (["building", "deploying", "reconciling"].includes(deployment.status))
        throw new Error(
          "CLEANUP: deployment effect unresolved; ownership retained",
        );
    }
    const key = productionRouteKey(formatProjectId(projectId));
    const routePath = `/storage/kv/namespaces/${this.routeNamespace}/values/${encodeURIComponent(key)}`;
    const observed = await this.route(projectId);
    if (
      observed &&
      !owned.candidates.some((c) => c.scriptName === observed.script)
    )
      throw new Error("CLEANUP: Project route candidate ownership conflict");
    // Only this newly created receipt-owned Project's route can be removed.
    await this.request(routePath, "DELETE");
    const deadline = Date.now() + 120_000;
    while (await this.route(projectId)) {
      if (Date.now() >= deadline)
        throw new Error(
          "CLEANUP: route deletion has not converged; ownership retained",
        );
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    for (const candidate of owned.candidates) {
      if (
        candidate.accountId !== this.config.cloudflare.accountId ||
        candidate.namespace !== this.dispatchNamespace
      )
        throw new Error("CLEANUP: candidate account/namespace conflict");
      const path = `/workers/dispatch/namespaces/${candidate.namespace}/scripts/${candidate.scriptName}`;
      const detail = (await this.request(path)) as {
        script?: { tag?: string; etag?: string } | null;
      } | null;
      if (detail?.script) {
        if (
          !candidate.providerTag ||
          detail.script.tag !== candidate.providerTag ||
          detail.script.etag !== candidate.providerEtag
        )
          throw new Error("CLEANUP: candidate ownership unresolved");
        await this.request(path, "DELETE");
        const remaining = (await this.request(path)) as {
          script?: unknown;
        } | null;
        if (remaining?.script) throw new Error("CLEANUP: candidate remains");
      }
    }
    for (const database of owned.databases) {
      if (
        database.accountId !== this.config.cloudflare.accountId ||
        !database.providerId
      )
        throw new Error("CLEANUP: database ownership unresolved");
      const path = `/d1/database/${database.providerId}`;
      const detail = (await this.request(path)) as {
        uuid?: string;
        name?: string;
      } | null;
      if (detail) {
        if (
          detail.uuid !== database.providerId ||
          detail.name !== database.name
        )
          throw new Error("CLEANUP: database ownership conflict");
        await this.request(path, "DELETE");
        if (await this.request(path))
          throw new Error("CLEANUP: database remains");
      }
    }
    await cloudflare.deleteBuildArtifacts(
      owned.artifacts.map((a) => a.objectKey),
    );
    // Provider absence precedes durable ownership removal. Project deletion later
    // cascades releases/artifacts/migrations; these restrictive FKs go first.
    await this.db.transaction(async (tx) => {
      await tx
        .delete(schema.deploymentActivations)
        .where(eq(schema.deploymentActivations.projectId, projectId));
      await tx
        .delete(schema.deploymentCandidates)
        .where(eq(schema.deploymentCandidates.projectId, projectId));
      await tx
        .delete(schema.productionDatabases)
        .where(eq(schema.productionDatabases.projectId, projectId));
    });
  }

  async closeControl(): Promise<void> {
    if (this.workerAttempted && !this.workerTag)
      throw new Error(
        `CLEANUP: control creation unknown; private receipt retained at ${this.directory}`,
      );
    if (this.workerTag) {
      const envelope = (await this.request(
        `/workers/scripts/${this.workerName}/settings`,
      )) as { settings?: { tags?: string[] }; tags?: string[] } | null;
      const settings = envelope?.settings ?? envelope;
      if (settings) {
        if (!settings.tags?.includes(`e2e-run:${this.runId}`))
          throw new Error("CLEANUP: control ownership conflict");
        await this.request(`/workers/scripts/${this.workerName}`, "DELETE");
        if (await this.request(`/workers/scripts/${this.workerName}/settings`))
          throw new Error("CLEANUP: control remains");
      }
    }
  }

  async close(): Promise<void> {
    await this.handle?.close();
  }

  /** Explicit acceptance cleanup only, after provider/Project teardown succeeded. */
  async discardReceipt(): Promise<void> {
    if (!this.directory) return;
    if (
      this.workerAttempted &&
      (await this.request(`/workers/scripts/${this.workerName}/settings`))
    )
      throw new Error("CLEANUP: control still exists; receipt retained");
    const inspectionHandle = await createConnectedDatabase(
      this.config.databaseUrl,
    );
    const inspection = inspectionHandle.db;
    try {
      for (const id of this.ownedProjects)
        if (
          await inspection.query.projects.findFirst({
            where: eq(schema.projects.id, id),
          })
        )
          throw new Error("CLEANUP: Project still exists; receipt retained");
    } finally {
      await inspectionHandle.close();
    }
    await rm(this.directory, { recursive: true, force: true });
    this.directory = "";
  }
}
