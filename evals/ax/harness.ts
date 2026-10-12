import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { McpServer } from "@modelcontextprotocol/server";
import {
  type DeploymentResource,
  deploymentStepKeys,
  type ProjectInclusion,
} from "@vibeeasy/contracts";
import { registerBrowserMcpTools } from "../../apps/platform/src/browser/mcp.js";
import { registerDeploymentsMcpTools } from "../../apps/platform/src/deployments/mcp.js";
import type { DevelopmentSourceBackupService } from "../../apps/platform/src/development-source-backups/service.js";
import { VibeEasyError } from "../../apps/platform/src/errors.js";
import { AdmittedIdeOperations } from "../../apps/platform/src/ide/admitted-operations.js";
import type { SourceGenerationLease } from "../../apps/platform/src/ide/coordinator-client.js";
import { registerIdeMcpTools } from "../../apps/platform/src/ide/mcp.js";
import { HeadlessIdeService } from "../../apps/platform/src/ide/service.js";
import { MCP_SERVER_INSTRUCTIONS } from "../../apps/platform/src/mcp/instructions.js";
import { createMcpToolRunner } from "../../apps/platform/src/mcp/runner.js";
import type { Principal } from "../../apps/platform/src/principal.js";
import { registerProjectsMcpTools } from "../../apps/platform/src/projects/mcp.js";
import {
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
} from "../../apps/platform/src/projects/templates/registry.js";
import { ScriptedAxAgent } from "./client.js";
import {
  DEFAULT_FIXTURE_FILES,
  FIXTURE_CREATION_CATALOG,
  FixtureWorkspaceRuntime,
} from "./fixtures.js";
import { MetricCollector } from "./metrics.js";

export const FIXTURE_PROJECT_ID = "prj_01m39z16jyecrtbqaa3803s7gj";
export const FIXTURE_APP_ID = FIXTURE_PROJECT_ID;
export const FIXTURE_WORKSPACE_ID = "wsp_01m39z16jyecrtbqaa3803s7gj";

export class AxHarness {
  public readonly runtime: FixtureWorkspaceRuntime;
  public readonly metrics: MetricCollector;
  public readonly agent: ScriptedAxAgent;
  public readonly projectId = FIXTURE_PROJECT_ID;
  public readonly actor: Principal = {
    userId: "usr_01933f7b687e7c59a29d54188078f111",
  };

  private readonly server: McpServer;
  private readonly client: Client;

  private constructor(
    runtime: FixtureWorkspaceRuntime,
    metrics: MetricCollector,
    agent: ScriptedAxAgent,
    server: McpServer,
    client: Client,
    private readonly resetRelease: () => void,
    public readonly observeSourceOnlyRelease: () => void,
    public readonly setProjectAvailable: (available: boolean) => void,
    public readonly denyCreation: (
      code:
        | "project.entitlement_required"
        | "project.entitlement_unknown"
        | "project.quota_exceeded"
        | null,
    ) => void,
    public readonly denyBrowserOpen: () => void,
  ) {
    this.runtime = runtime;
    this.metrics = metrics;
    this.agent = agent;
    this.server = server;
    this.client = client;
  }

  static async create(
    initialFiles: Record<string, string> = DEFAULT_FIXTURE_FILES,
    includeServerInstructions = true,
    databaseInclusion: ProjectInclusion = "included",
  ): Promise<AxHarness> {
    const runtime = new FixtureWorkspaceRuntime(initialFiles);
    const metrics = new MetricCollector();

    let projectAvailable = true;
    let browserUnavailable = false;
    let creationDenial:
      | "project.entitlement_required"
      | "project.entitlement_unknown"
      | "project.quota_exceeded"
      | null = null;
    const mockProjects = {
      creationCatalog: async () => FIXTURE_CREATION_CATALOG,
      create: async (
        _principal: Principal,
        input: { name: string; database_enabled: boolean },
      ) => {
        if (creationDenial) throw new VibeEasyError(creationDenial);
        projectAvailable = true;
        return {
          ...(await mockProjects.get(_principal, FIXTURE_PROJECT_ID)),
          name: input.name,
          database_enabled: input.database_enabled,
        };
      },
      markDevelopmentStarted: async () => {}, // AX fixture; real PostgreSQL admission owns history proof.
      getAuthorizedProject: async (
        _principal: Principal,
        projectPublicId: string,
      ) => ({
        databaseEnabled: true,
        developmentState: null,
        id: "01933f7b-687e-7c59-a29d-54188078f111",
        publicId: projectPublicId,
        workspaceId: "01933f7b-687e-7c59-a29d-54188078f222",
        name: "Fixture Project",
        slug: "fixture-project",
      }),
      getAuthorizedActiveProject: async (
        _principal: Principal,
        projectPublicId: string,
      ) => ({
        databaseEnabled: true,
        developmentState: null,
        id: "01933f7b-687e-7c59-a29d-54188078f111",
        publicId: projectPublicId,
        workspaceId: "01933f7b-687e-7c59-a29d-54188078f222",
        name: "Fixture Project",
        slug: "fixture-project",
      }),
      get: async (_principal: Principal, projectPublicId: string) => ({
        database_enabled: true,
        development_state: "unknown" as const,
        id: projectPublicId,
        object: "project" as const,
        name: "Fixture Project",
        slug: "fixture-project",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        last_activity_at: "2026-01-01T00:00:00.000Z",
      }),
      list: async () => ({
        projects: projectAvailable
          ? [
              {
                database_enabled: true,
                development_state: "unknown" as const,
                id: FIXTURE_PROJECT_ID,
                object: "project" as const,
                name: "Fixture Project",
                slug: "fixture-project",
                created_at: "2026-01-01T00:00:00.000Z",
                updated_at: "2026-01-01T00:00:00.000Z",
                last_activity_at: "2026-01-01T00:00:00.000Z",
              },
            ]
          : [],
        has_more: false,
        next_cursor: null,
      }),
      search: async () => ({
        projects: projectAvailable
          ? [
              {
                database_enabled: true,
                development_state: "unknown" as const,
                id: FIXTURE_PROJECT_ID,
                object: "project" as const,
                name: "Fixture Project",
                slug: "fixture-project",
                created_at: "2026-01-01T00:00:00.000Z",
                updated_at: "2026-01-01T00:00:00.000Z",
                last_activity_at: "2026-01-01T00:00:00.000Z",
              },
            ]
          : [],
        has_more: false,
        next_cursor: null,
      }),
      enableDatabase: async (
        _principal: Principal,
        projectPublicId: string,
      ) => {
        if (databaseInclusion !== "included") {
          throw new VibeEasyError(
            databaseInclusion === "not_included"
              ? "project.entitlement_required"
              : "project.entitlement_unknown",
          );
        }
        return {
          database_enabled: true,
          development_state: "unknown" as const,
          id: projectPublicId,
          object: "project" as const,
          name: "Fixture Project",
          slug: "fixture-project",
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-01T00:00:00.000Z",
          last_activity_at: "2026-01-01T00:00:00.000Z",
        };
      },
    };

    let sourceGeneration = 0;
    const coordinator = {
      withProjectLease: async <T>(
        _projectId: string,
        action: (lease: SourceGenerationLease) => Promise<T>,
      ) =>
        action({
          signal: new AbortController().signal,
          effect: async (_kind, action) => action(),
          current: async () => sourceGeneration,
          advance: async () => ++sourceGeneration,
          rejectSettled: (error) => {
            throw error;
          },
        }),
    };

    const previewIssuer = {
      issuePreviewUrl: async (_projectId: string) =>
        "https://preview.vibeeasy.dev",
    };

    const actor: Principal = {
      userId: "usr_01933f7b687e7c59a29d54188078f111",
    };

    const sourceBackups = new Map<
      string,
      Awaited<ReturnType<DevelopmentSourceBackupService["register"]>>
    >();
    const ide = new HeadlessIdeService(
      async (action) =>
        action({
          projects: mockProjects as never,
          operations: (lease) =>
            new AdmittedIdeOperations(
              undefined as never, // Durable selection/checkpoint capabilities below are explicit AX fixtures.
              mockProjects as never,
              runtime,
              lease,
              previewIssuer,
              undefined,
              undefined,
              undefined,
              undefined,
              {
                create: async () => ({
                  id: "01933f7b-687e-7c59-a29d-54188078f333",
                }),
                verify: async () => {},
              },
              {
                stage: async (_projectId, sourceBackupId) =>
                  ({
                    id: "01933f7b-687e-7c59-a29d-54188078f444",
                    sourceBackupId,
                  }) as never,
                finalize: async () => {
                  runtime.recordFinalizedCheckpoint();
                  return {} as never;
                },
                inspectStaged: async () => null,
                inspectFinalized: async () => null,
                // Public manual calls always supply a fresh intent. Durable
                // replay is proven by the real PostgreSQL integration lane.
                inspectIntent: async () => null,
                inspectDeployment: async () => ({
                  deployment_id: "dep_01m39z16jyecrtbqaa3803s7gj",
                  status: "queued",
                  handoff: "pending",
                }),
              },
              {
                runtime,
                backups: {
                  register: async (projectId, id, gitCommitSha, record) => {
                    const row = {
                      id,
                      projectId,
                      gitCommitSha,
                      providerBackupId: record.id,
                      dir: record.dir,
                      sizeBytes: record.size,
                      sha256: record.sha256,
                      format: record.format,
                      createdAt: new Date(),
                    };
                    sourceBackups.set(id, row);
                    return row;
                  },
                  get: async (_projectId, id) => sourceBackups.get(id) ?? null,
                  verify: async () => {},
                },
              },
              {
                template: async () => ({
                  branch: "vibeeasy/dev",
                  databaseEnabled: true,
                  template: {
                    versionId: BASIC_VERSION_ID,
                    sourceRef: BASIC_SOURCE_REF,
                    bootstrapAllowed: false,
                  },
                }),
                currentCheckpoint: async () => null,
              },
              undefined,
              {
                observe: async () => ({ status: "available", reason: "none" }),
              },
            ),
        }),
      coordinator,
      async () => {}, // AX uses explicit runtime fixtures; DO scheduling has its own proof.
    );

    const runner = createMcpToolRunner(
      new Set([
        "projects:read",
        "projects:write",
        "workspace:read",
        "workspace:write",
        "workspace:exec",
      ]),
      {
        child: () => ({ capture: () => "err_test" }),
        capture: () => "err_test",
      } as never,
    );

    const server = new McpServer(
      {
        name: "vibeeasy-ax",
        version: "1.0.0",
      },
      {
        ...(includeServerInstructions
          ? { instructions: MCP_SERVER_INSTRUCTIONS }
          : {}),
      },
    );

    registerProjectsMcpTools(server, mockProjects as never, actor, runner);
    let release: DeploymentResource = {
      id: "dep_01m39z16jyecrtbqaa3803s7gj",
      object: "deployment" as const,
      project_id: FIXTURE_PROJECT_ID,
      status: "queued" as const,
      current: false,
      desired: true,
      created_at: "2026-10-05T00:00:00.000Z",
      started_at: null,
      finished_at: null,
      cancel_requested_at: null,
      error: null,
      steps: deploymentStepKeys.map((key) => ({
        key,
        status: "pending" as const,
        started_at: null,
        finished_at: null,
        error: null,
      })),
    };
    registerDeploymentsMcpTools(
      server,
      {
        production: async () => ({
          object: "production",
          project_id: FIXTURE_PROJECT_ID,
          production_url: null,
          current: null,
          desired: release,
          latest: release,
        }),
        inspect: async () => release,
        retry: async () => {
          if (release.status === "cancelled")
            throw new VibeEasyError("deployment.retry_not_allowed");
          return release;
        },
        cancel: async () => {
          release = {
            ...release,
            status: "cancelled",
            cancel_requested_at: new Date(0).toISOString(),
          };
          return release;
        },
        history: async () => ({
          deployments: [release],
          next_cursor: null,
          has_more: false,
        }),
      },
      actor,
      runner,
    );
    registerIdeMcpTools(server, ide, actor, runner);
    registerBrowserMcpTools(
      server,
      {
        open: async () => {
          if (browserUnavailable)
            throw new VibeEasyError("browser.unavailable", {
              cause: new Error("Synthetic Browser Run acquisition failure"),
            });
          return { status: "open" as const };
        },
        close: async () => ({ status: "closed" as const }),
        inspect: async () => ({
          url: "https://preview.example/",
          title: "Fixture",
          elements: [],
          elements_truncated: false,
          events: [],
          next_cursor: "fixture",
          gap: false,
          truncated: false,
        }),
      } as never,
      actor,
      runner,
    );

    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await server.connect(serverTransport);

    const client = new Client(
      { name: "vibeeasy-ax-client", version: "1.0.0" },
      { capabilities: {} },
    );

    await client.connect(clientTransport);

    const agent = new ScriptedAxAgent(client, metrics);

    const pendingRelease = release;
    return new AxHarness(
      runtime,
      metrics,
      agent,
      server,
      client,
      () => {
        release = pendingRelease;
        projectAvailable = true;
        creationDenial = null;
        browserUnavailable = false;
      },
      () => {
        release = {
          ...pendingRelease,
          status: "running",
          steps: pendingRelease.steps.map((step) => ({
            ...step,
            status:
              step.key === "build"
                ? "succeeded"
                : step.key === "database" || step.key === "migrate"
                  ? "skipped"
                  : "pending",
          })),
        };
      },
      (available) => {
        projectAvailable = available;
      },
      (code) => {
        creationDenial = code;
      },
      () => {
        browserUnavailable = true;
      },
    );
  }

  reset(initialFiles: Record<string, string> = DEFAULT_FIXTURE_FILES): void {
    this.resetRelease();
    this.runtime.reset(initialFiles);
    this.metrics.reset();
  }

  async close(): Promise<void> {
    await this.client.close().catch(() => {});
    await this.server.close().catch(() => {});
  }
}
