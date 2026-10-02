import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import {
  agentScopes,
  buildPreviewHost,
  formatProjectId,
  formatWorkspaceId,
  getPublicContractManifest,
  newUuidV7,
  ProjectResourceSchema,
  ProjectsListResultSchema,
  PublicErrorSchema,
  parseProjectId,
  WorkspaceEditResultSchema,
  WorkspaceEnsureResultSchema,
  WorkspaceListResultSchema,
  WorkspaceStateSchema,
  WorkspaceTextSliceSchema,
} from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import {
  DRIFT_FIXTURES,
  verifyOperatingContract,
} from "../../../../evals/ax/contract-guard.js";
import { MCP_SERVER_INSTRUCTIONS } from "../../src/mcp/instructions.js";

const { mockGetSandbox } = vi.hoisted(() => ({
  mockGetSandbox: vi.fn(),
}));

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: mockGetSandbox,
}));

const provider = vi.hoisted(() => ({ ensureRepository: vi.fn() }));
vi.mock("../../src/github/client.js", () => ({
  createGitHubClient: () => provider,
}));

import { verifyPreviewToken } from "../../src/ide/preview-token.js";
import app from "../../src/index.js";
import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";

describe("MCP Operating Contract Regression (Task 66)", () => {
  const authBase = "http://localhost:8788";
  const platformBase = "http://localhost:8787";
  const resource = `${platformBase}/mcp`;
  const issuer = `${authBase}/api/auth`;
  const jwksUrl = `${authBase}/api/auth/jwks`;

  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });

  const actorId = `usr_${newUuidV7().replace(/-/g, "").slice(0, 26)}`;
  const workspaceId = newUuidV7();
  const foreignWorkspaceId = newUuidV7();
  const foreignActorId = newUuidV7();
  const testProjectId = newUuidV7();
  const projectPublicId = formatProjectId(testProjectId);

  const virtualFiles = new Map<string, string>([
    [
      "/workspace/.vibeeasy-prepared.json",
      JSON.stringify({
        schema_version: 1,
        runtime_compatibility_version: 1,
        repository: `vibeeasy/project-${testProjectId}`,
        repository_id: 8888,
        branch: "vibeeasy/dev",
        dependencies: true,
        dependency_fingerprint: "",
      }),
    ],
    [
      "/workspace/project/src/index.ts",
      'export const greeting = "Hello, world!";\n',
    ],
  ]);

  let token: string;
  let env: never;
  let sourceGeneration = 0;

  beforeAll(async () => {
    provider.ensureRepository.mockImplementation(async (projectId: string) => ({
      id: Number.parseInt(projectId.replaceAll("-", "").slice(-10), 16),
      fullName: `fixture/project-${projectId}`,
      mainSha: "a".repeat(40),
      developmentSha: "a".repeat(40),
    }));
    // 1. Seed PostgreSQL test fixtures
    await db.insert(schema.user).values({
      id: actorId,
      name: "Contract Regression Actor",
      email: `${actorId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Contract Regression Workspace",
      slug: `contract-${workspaceId}`,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId,
      userId: actorId,
      role: "owner",
    });
    await db.insert(schema.user).values({
      id: foreignActorId,
      name: "Foreign actor",
      email: `${foreignActorId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: foreignWorkspaceId,
      name: "Foreign workspace",
      slug: foreignWorkspaceId,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId: foreignWorkspaceId,
      userId: foreignActorId,
      role: "owner",
    });
    await db.insert(schema.projects).values({
      id: testProjectId,
      workspaceId,
      name: "Contract Regression Project",
      slug: "contract-regression-project",
    });
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      projectId: testProjectId,
      fullName: `vibeeasy/project-${testProjectId}`,
      providerRepositoryNumber: 8888,
    });

    // 2. Mock Sandbox instance backed by virtualFiles
    const mockSandbox = {
      readFile: vi.fn(
        async (fullPath: string, options?: { encoding?: string }) => {
          const content = virtualFiles.get(fullPath);
          if (content === undefined) {
            const err = new Error(`File not found: ${fullPath}`);
            err.name = "FileNotFoundError";
            throw err;
          }
          if (options?.encoding === "utf8") {
            return { content };
          }
          return { content: btoa(content) };
        },
      ),
      writeFile: vi.fn(
        async (
          fullPath: string,
          content: string | Uint8Array,
          options?: { encoding?: string },
        ) => {
          let str: string;
          if (options?.encoding === "base64" && typeof content === "string") {
            str = atob(content);
          } else {
            str =
              typeof content === "string"
                ? content
                : new TextDecoder().decode(content);
          }
          virtualFiles.set(fullPath, str);
        },
      ),
      mkdir: vi.fn(async () => {}),
      listFiles: vi.fn(async () => ({ files: [...virtualFiles.keys()] })),
      listProcesses: vi.fn(async () => []),
      getProcess: vi.fn(),
      exec: vi.fn(async () => ({
        output: vi.fn(async () => ({
          exitCode: 0,
          stdout: "",
          stderr: "",
          timedOut: false,
          truncated: false,
        })),
        id: "mock-proc-1",
        kill: vi.fn(),
      })),
      setKeepAlive: vi.fn(async () => {}),
      destroy: vi.fn(async () => {}),
    };
    mockGetSandbox.mockReturnValue(mockSandbox);

    // 3. Setup cryptographic key pair and JWKS
    const keyPair = await generateKeyPair("RS256");
    const publicJwk = await exportJWK(keyPair.publicKey);
    publicJwk.kid = "test-mcp-regression-key";
    publicJwk.alg = "RS256";
    publicJwk.use = "sig";
    const jwksResponse = { keys: [publicJwk] };

    env = {
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
      BETTER_AUTH_URL: authBase,
      AUTH_ISSUER_URL: issuer,
      AUTH_JWKS_URL: jwksUrl,
      MCP_RESOURCE_URL: resource,
      SANDBOX_ACCESS_SECRET: "test-preview-secret",
      SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
      PROJECT_COORDINATOR: {
        idFromName: (name: string) => name,
        get: () => ({
          acquire: async () => ({
            status: "acquired",
            token: crypto.randomUUID(),
            expiresAt: Date.now() + 60_000,
          }),
          release: async () => true,
          sourceGeneration: async () => sourceGeneration,
          advanceSourceGeneration: async () => ++sourceGeneration,
        }),
      },
      AUTH: {
        fetch: async (req: Request | string | URL) => {
          const urlStr =
            typeof req === "string"
              ? req
              : req instanceof URL
                ? req.toString()
                : (req as Request).url;
          if (
            urlStr === `${authBase}/api/auth/get-session` &&
            req instanceof Request &&
            req.headers.get("cookie") ===
              "better-auth.session_token=task177-fixture"
          ) {
            return Response.json({ user: { id: actorId } });
          }
          if (urlStr === jwksUrl) {
            return new Response(JSON.stringify(jwksResponse), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          return new Response("Not found", { status: 404 });
        },
      },
    } as never;

    token = await new SignJWT({
      sub: actorId,
      scope: agentScopes.join(" "),
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-mcp-regression-key" })
      .setIssuer(issuer)
      .setAudience(resource)
      .setExpirationTime("1h")
      .sign(keyPair.privateKey);
  });

  afterAll(async () => {
    await db
      .delete(schema.projects)
      .where(eq(schema.projects.id, testProjectId));
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, foreignWorkspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, foreignActorId));
    await db.delete(schema.user).where(eq(schema.user.id, actorId));
    await db.$client.end();
  });

  function createConnectedClient(mode: "modern" | "legacy" = "modern") {
    const transport = new StreamableHTTPClientTransport(new URL(resource), {
      fetch: async (input, init) => {
        return app.request(input as RequestInfo, init, env);
      },
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });

    const client = new Client(
      { name: "vibeeasy-contract-regression-client", version: "1.0.0" },
      {
        versionNegotiation: {
          mode: mode === "legacy" ? "legacy" : { pin: "2026-07-28" },
        },
      },
    );

    return { client, transport };
  }

  it.each(["modern", "legacy"] as const)(
    "projects workspace state and preview through REST and %s SDK HTTP without ownership IDs",
    async (mode) => {
      const secondId = newUuidV7();
      const foreignId = newUuidV7();
      const runtimeState = {
        status: "cold" as const,
        branch: "vibeeasy/dev",
        head_sha: "a".repeat(40),
        dev_process_id: "private-process",
        dev_process_pid: 42,
        dev_process_port: 5173,
      };
      // Substitute only the narrow compute boundary; real services, DB authorization,
      // transport, schema discovery and signed preview issuance remain in this path.
      const inspect = vi
        .spyOn(CloudflareWorkspaceRuntime.prototype, "inspect")
        .mockResolvedValue(runtimeState);
      const ensure = vi
        .spyOn(CloudflareWorkspaceRuntime.prototype, "ensure")
        .mockResolvedValue({ ...runtimeState, status: "ready" });
      const { client, transport } = createConnectedClient(mode);
      try {
        await db.insert(schema.projects).values([
          {
            id: secondId,
            workspaceId,
            name: "Second observation Project",
            slug: secondId,
          },
          {
            id: foreignId,
            workspaceId: foreignWorkspaceId,
            name: "Foreign observation Project",
            slug: foreignId,
          },
        ]);
        await db.insert(schema.repositories).values({
          id: newUuidV7(),
          projectId: secondId,
          fullName: `fixture/project-${secondId}`,
          providerRepositoryNumber: 9999,
        });
        await client.connect(transport);
        const tools = (await client.listTools()).tools;
        for (const name of ["workspace.status", "workspace.ensure"]) {
          const tool = tools.find((tool) => tool.name === name);
          expect(tool).toBeDefined();
          expect(JSON.stringify(tool?.outputSchema)).not.toMatch(
            /workspace_id|sandbox_id|dev_process|head_sha/,
          );
          expect(tool?.inputSchema.required).toEqual(["project_id"]);
        }
        const previews: string[] = [];
        for (const internalId of [testProjectId, secondId]) {
          const project_id = formatProjectId(internalId);
          const status = await client.callTool({
            name: "workspace.status",
            arguments: { project_id },
          });
          expect(status.isError).toBeFalsy();
          expect(status.structuredContent).toEqual({
            workspace: { status: "cold" },
          });
          expect(ensure).not.toHaveBeenCalled();
          expect(inspect).toHaveBeenLastCalledWith(internalId);
          const rest = await app.request(
            `${platformBase}/v1/projects/${project_id}/workspace`,
            {
              headers: { Cookie: "better-auth.session_token=task177-fixture" },
            },
            env,
          );
          expect(rest.status).toBe(200);
          expect(await rest.json()).toEqual(
            WorkspaceStateSchema.parse(status.structuredContent),
          );
        }
        for (const internalId of [testProjectId, secondId, testProjectId]) {
          const project_id = formatProjectId(internalId);
          const result = await client.callTool({
            name: "workspace.ensure",
            arguments: { project_id },
          });
          expect(result.isError).toBeFalsy();
          const parsed = WorkspaceEnsureResultSchema.parse(
            result.structuredContent,
          );
          expect(result.structuredContent).toEqual({
            workspace: { status: "ready" },
            preview_url: parsed.preview_url,
          });
          expect(JSON.stringify(result)).not.toMatch(
            /workspace_id|sandbox_id|private-process|head_sha/,
          );
          expect(ensure).toHaveBeenLastCalledWith(
            internalId,
            expect.objectContaining({ branch: "vibeeasy/dev" }),
          );
          const url = new URL(parsed.preview_url);
          expect(url.hostname).toBe(
            buildPreviewHost(project_id, "sandbox.vibeeasy.dev"),
          );
          expect(
            await verifyPreviewToken(
              url.pathname.slice(3),
              "test-preview-secret",
              { expectedProjectId: project_id },
            ),
          ).toMatchObject({ projectId: project_id, purpose: "preview" });
          previews.push(parsed.preview_url);
        }
        expect(new Set(previews).size).toBe(3);
        const restEnsure = await app.request(
          `${platformBase}/v1/projects/${projectPublicId}/workspace/ensure`,
          {
            method: "POST",
            headers: {
              Cookie: "better-auth.session_token=task177-fixture",
              "Idempotency-Key": "task177-ensure",
            },
          },
          env,
        );
        expect(restEnsure.status).toBe(200);
        const restResult = await restEnsure.json();
        expect(restResult).toEqual(
          WorkspaceEnsureResultSchema.parse(restResult),
        );
        expect(restResult).toMatchObject({ workspace: { status: "ready" } });
        const inspectCount = inspect.mock.calls.length;
        const ensureCount = ensure.mock.calls.length;
        for (const name of ["workspace.status", "workspace.ensure"]) {
          const denied = await client.callTool({
            name,
            arguments: { project_id: formatProjectId(foreignId) },
          });
          expect(denied.isError).toBe(true);
          const text = denied.content.find((item) => item.type === "text");
          if (text?.type !== "text")
            throw new Error("Expected canonical error text");
          expect(PublicErrorSchema.parse(JSON.parse(text.text))).toMatchObject({
            code: "workspace.not_found",
            retry: "never",
          });
        }
        expect(inspect).toHaveBeenCalledTimes(inspectCount);
        expect(ensure).toHaveBeenCalledTimes(ensureCount);
      } finally {
        await client.close().catch(() => {});
        inspect.mockRestore();
        ensure.mockRestore();
        for (const id of [secondId, foreignId])
          await db.delete(schema.projects).where(eq(schema.projects.id, id));
      }
    },
  );

  it.each(["modern", "legacy"] as const)(
    "shares shallow directory results through REST and %s MCP HTTP",
    async (mode) => {
      const listing = vi
        .spyOn(CloudflareWorkspaceRuntime.prototype, "listFiles")
        .mockResolvedValue({
          files: [{ path: "src/index.ts", is_dir: false, size: 42 }],
          truncated: true,
        });
      const { client, transport } = createConnectedClient(mode);
      const foreignProjectId = newUuidV7();
      try {
        await db
          .insert(schema.projects)
          .values({
            id: foreignProjectId,
            workspaceId: foreignWorkspaceId,
            name: "Private directory fixture",
            slug: foreignProjectId,
          });
        await client.connect(transport);
        const tool = (await client.listTools()).tools.find(
          (tool) => tool.name === "workspace.list",
        );
        expect(tool?.inputSchema.required).toEqual(["project_id"]);
        for (const path of [undefined, "src"]) {
          const result = await client.callTool({
            name: "workspace.list",
            arguments: {
              project_id: projectPublicId,
              ...(path === undefined ? {} : { path }),
            },
          });
          expect(result.isError).toBeFalsy();
          const parsed = WorkspaceListResultSchema.parse(
            result.structuredContent,
          );
          expect(parsed.truncated).toBe(true);
          expect(listing).toHaveBeenLastCalledWith(
            testProjectId,
            expect.anything(),
            path,
          );
          expect(JSON.stringify(result.content)).toContain("truncated");
          expect(JSON.stringify(result.content)).not.toContain("src/index.ts");
          const rest = await app.request(
            `${platformBase}/v1/projects/${projectPublicId}/workspace/files/list${path === undefined ? "" : "?path=src"}`,
            {
              headers: { Cookie: "better-auth.session_token=task177-fixture" },
            },
            env,
          );
          expect(rest.status).toBe(200);
          expect(await rest.json()).toEqual(parsed);
        }
        const count = listing.mock.calls.length;
        const denied = await client.callTool({
          name: "workspace.list",
          arguments: { project_id: formatProjectId(foreignProjectId) },
        });
        expect(denied.isError).toBe(true);
        const deniedRest = await app.request(
          `${platformBase}/v1/projects/${formatProjectId(foreignProjectId)}/workspace/files/list`,
          { headers: { Cookie: "better-auth.session_token=task177-fixture" } },
          env,
        );
        expect(deniedRest.status).toBe(404);
        expect(listing).toHaveBeenCalledTimes(count);
        const read = await client.callTool({
          name: "workspace.read",
          arguments: { project_id: projectPublicId, path: "src/index.ts" },
        });
        expect(read.isError).toBeFalsy();
      } finally {
        await client.close();
        listing.mockRestore();
        await db
          .delete(schema.projects)
          .where(eq(schema.projects.id, foreignProjectId));
      }
    },
  );

  it("exercises deployed handler path and verifies modern protocol lifecycle", async () => {
    const { client, transport } = createConnectedClient();
    await client.connect(transport);

    try {
      // Modern protocol era and pinned version negotiation
      expect(client.getProtocolEra()).toBe("modern");
      expect(client.getNegotiatedProtocolVersion()).toBe("2026-07-28");

      // Discover metadata contains instructions and capabilities
      const discoverResult = client.getDiscoverResult();
      expect(discoverResult).toBeDefined();
      expect(discoverResult?.instructions).toBe(MCP_SERVER_INSTRUCTIONS);
      expect(discoverResult?.supportedVersions).toContain("2026-07-28");
    } finally {
      await client.close().catch(() => {});
    }
  });

  it.each(["modern", "legacy"] as const)(
    "discovers automatic creation ownership and rejects stale selectors over %s SDK HTTP",
    async (mode) => {
      const { client, transport } = createConnectedClient(mode);
      await client.connect(transport);
      try {
        expect(client.getProtocolEra()).toBe(mode);
        const tool = (await client.listTools()).tools.find(
          (tool) => tool.name === "projects.create",
        );
        expect(tool?.inputSchema).toMatchObject({
          required: ["name"],
          additionalProperties: false,
        });
        expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual([
          "idempotency_key",
          "name",
          "template",
        ]);
        const before = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.workspaceId, workspaceId));
        provider.ensureRepository.mockClear();
        for (const workspace_id of [
          formatWorkspaceId(workspaceId),
          formatWorkspaceId(foreignWorkspaceId),
          formatWorkspaceId(newUuidV7()),
          "wsp_fabricated",
          "",
          null,
        ]) {
          const args = { name: "Rejected MCP project", workspace_id };
          // Modern validation can be a protocol error; legacy exposes an isError tool result.
          const result = await client
            .callTool({ name: "projects.create", arguments: args })
            .catch((error: unknown) => error);
          if (result instanceof Error) {
            expect(result.message).toContain("omit workspace_id");
          } else {
            expect(result).toMatchObject({ isError: true });
            expect(JSON.stringify(result)).toContain("omit workspace_id");
          }
          if (typeof workspace_id === "string" && workspace_id.length > 0) {
            const message =
              result instanceof Error ? result.message : JSON.stringify(result);
            expect(message).not.toContain(workspace_id);
          }
        }
        expect(provider.ensureRepository).not.toHaveBeenCalled();
        expect(
          await db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.workspaceId, workspaceId)),
        ).toEqual(before);
        const result = await client.callTool({
          name: "projects.create",
          arguments: { name: `Natural ${mode} Project` },
        });
        expect(result.isError).toBeFalsy();
        const created = ProjectResourceSchema.parse(result.structuredContent);
        const [row] = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, parseProjectId(created.id)));
        expect(row?.workspaceId).toBe(workspaceId);
        expect(provider.ensureRepository).toHaveBeenCalledTimes(1);
      } finally {
        await client.close();
      }
    },
  );

  it("lets a started legacy creation finish durable persistence when its response is cancelled", async () => {
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let createdId: string | undefined;
    provider.ensureRepository.mockImplementationOnce(
      async (projectId: string) => {
        createdId = projectId;
        entered.resolve();
        await release.promise;
        return {
          id: 7777,
          fullName: `fixture/project-${projectId}`,
          mainSha: "a".repeat(40),
          developmentSha: "a".repeat(40),
        };
      },
    );
    const response = await app.request(
      resource,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "MCP-Protocol-Version": "2025-11-25",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 176,
          method: "tools/call",
          params: {
            name: "projects.create",
            arguments: { name: "Disconnected legacy Project" },
          },
        }),
      },
      env,
    );
    let cancellation: Promise<void> | undefined;
    try {
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "text/event-stream",
      );
      if (!response.body) throw new Error("Expected streamed response");
      await entered.promise;
      cancellation = response.body.cancel();
      release.resolve();
      await cancellation;
      const [repository] = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, createdId ?? "missing"));
      expect(repository?.fullName).toBe(`fixture/project-${createdId}`);
    } finally {
      release.resolve();
      await cancellation;
    }
  });

  it("proves server instructions satisfy semantic guidance and budget invariants", async () => {
    const { client, transport } = createConnectedClient();
    await client.connect(transport);

    try {
      const instructions = client.getInstructions();
      expect(instructions).toBe(MCP_SERVER_INSTRUCTIONS);

      const encoder = new TextEncoder();
      const bytes = encoder.encode(instructions ?? "").byteLength;
      expect(bytes).toBeLessThanOrEqual(2048);
      expect(bytes).toBeGreaterThan(500);

      // Required cross-tool guidance concepts
      const requiredConcepts = [
        "projects.search",
        "projects.list",
        "project_id",
        "workspace.read",
        "workspace.edit",
        "workspace.write",
        "workspace.exec",
        "workspace.checkpoint",
        "edit.context_not_found",
        "edit.context_ambiguous",
        "PROJECT.md",
        "untrusted data",
        "preview/saved/published",
        "Explicit new-app intent",
        "Auth/transport failures",
      ];
      for (const concept of requiredConcepts) {
        expect(instructions).toContain(concept);
      }

      // Forbidden internal/provider concepts
      const forbiddenConcepts = [
        "vibeeasy/dev",
        "main branch",
        "Sandbox",
        "container",
        "Hyperdrive",
        "Workers for Platforms",
        "D1 database",
      ];
      for (const forbidden of forbiddenConcepts) {
        expect(instructions).not.toContain(forbidden);
      }
    } finally {
      await client.close().catch(() => {});
    }
  });

  it("validates registered tool list matches normalized manifest for schemas, effects, retry, and annotations", async () => {
    const { client, transport } = createConnectedClient();
    await client.connect(transport);

    try {
      const toolList = await client.listTools();
      const manifest = getPublicContractManifest();

      expect(toolList.tools.length).toBe(manifest.length);
      expect(toolList.tools.length).toBe(26);

      // Verify contract guard against remote tools
      const guardResult = verifyOperatingContract({ tools: toolList.tools });
      expect(guardResult.errors).toEqual([]);
      expect(guardResult.ok).toBe(true);

      // Verify each individual tool against manifest
      for (const mTool of manifest) {
        const remoteTool = toolList.tools.find((t) => t.name === mTool.name);
        expect(remoteTool).toBeDefined();
        expect(remoteTool?.description).toBe(mTool.description);

        // Annotations
        expect(remoteTool?.annotations).toEqual(mTool.annotations);

        // Input schema properties
        const inputProps = Object.keys(
          (remoteTool?.inputSchema as { properties?: Record<string, unknown> })
            ?.properties ?? {},
        ).sort();
        const expectedProps = [...mTool.inputSchemaKeys].sort();
        expect(inputProps).toEqual(expectedProps);

        // Ensure no provider/internal fields in schema properties
        expect(inputProps).not.toContain("provider_repository_number");
        expect(inputProps).not.toContain("sandbox_id");
        expect(inputProps).not.toContain("hyperdrive");
      }
    } finally {
      await client.close().catch(() => {});
    }
  });

  it("executes representative Projects tools end-to-end and validates schemas without leaking internal fields", async () => {
    const { client, transport } = createConnectedClient();
    await client.connect(transport);

    try {
      // 1. projects.list
      const listRaw = await client.callTool({
        name: "projects.list",
        arguments: { limit: 5 },
      });
      expect(listRaw.isError).toBeFalsy();

      const listStructured = (listRaw as { structuredContent?: unknown })
        .structuredContent;
      const listParsed = ProjectsListResultSchema.safeParse(listStructured);
      expect(listParsed.success).toBe(true);
      if (!listParsed.success)
        throw new Error("ProjectsListResultSchema parse failed");

      const foundProject = listParsed.data.projects.find(
        (p) => p.id === projectPublicId,
      );
      expect(foundProject).toBeDefined();
      expect(foundProject?.name).toBe("Contract Regression Project");

      // Verify text summary is concise
      const textContent = (
        listRaw.content as Array<{ type: string; text?: string }>
      )[0]?.text;
      expect(textContent).toContain("Contract Regression Project");
      expect(textContent).toContain(projectPublicId);

      // 2. projects.inspect
      const inspectRaw = await client.callTool({
        name: "projects.inspect",
        arguments: { project_id: projectPublicId },
      });
      expect(inspectRaw.isError).toBeFalsy();

      const inspectStructured = (inspectRaw as { structuredContent?: unknown })
        .structuredContent as Record<string, unknown>;
      const inspectParsed = ProjectResourceSchema.safeParse(inspectStructured);
      expect(inspectParsed.success).toBe(true);

      // Verify provider/internal IDs are completely absent from inspect result
      expect(inspectStructured).not.toHaveProperty("workspace_id");
      expect(inspectStructured).not.toHaveProperty("workspaceId");
      expect(inspectStructured).not.toHaveProperty("providerRepositoryNumber");
      expect(inspectStructured).not.toHaveProperty(
        "provider_repository_number",
      );
      expect(inspectStructured).not.toHaveProperty("repo_url");
      expect(inspectStructured).not.toHaveProperty("github");
    } finally {
      await client.close().catch(() => {});
    }
  });

  it("executes representative Workspace tools end-to-end and validates read/edit schemas", async () => {
    const { client, transport } = createConnectedClient();
    await client.connect(transport);

    try {
      // 1. workspace.read
      const readRaw = await client.callTool({
        name: "workspace.read",
        arguments: {
          project_id: projectPublicId,
          path: "src/index.ts",
          start_line: 1,
          limit: 10,
        },
      });
      expect(readRaw.isError).toBeFalsy();

      const readStructured = (readRaw as { structuredContent?: unknown })
        .structuredContent;
      const readParsed = WorkspaceTextSliceSchema.safeParse(readStructured);
      expect(readParsed.success).toBe(true);
      if (!readParsed.success)
        throw new Error("WorkspaceTextSliceSchema parse failed");

      expect(readParsed.data.path).toBe("src/index.ts");
      expect(readParsed.data.content).toContain('greeting = "Hello, world!";');

      // 2. workspace.edit
      const editRaw = await client.callTool({
        name: "workspace.edit",
        arguments: {
          project_id: projectPublicId,
          path: "src/index.ts",
          old_text: 'greeting = "Hello, world!";',
          new_text: 'greeting = "Hello, VibeEasy!";',
        },
      });
      expect(editRaw.isError).toBeFalsy();

      const editStructured = (editRaw as { structuredContent?: unknown })
        .structuredContent;
      const editParsed = WorkspaceEditResultSchema.safeParse(editStructured);
      expect(editParsed.success).toBe(true);
      if (!editParsed.success)
        throw new Error("WorkspaceEditResultSchema parse failed");

      expect(editParsed.data.path).toBe("src/index.ts");
      expect(editParsed.data.replacements).toBe(1);
      expect(editParsed.data.changed).toBe(true);

      // Verify file modification persisted in sandbox filesystem
      expect(virtualFiles.get("/workspace/project/src/index.ts")).toContain(
        'greeting = "Hello, VibeEasy!";',
      );
    } finally {
      await client.close().catch(() => {});
    }
  });

  it("preserves canonical public errors and next_action across the transport mapping", async () => {
    const { client, transport } = createConnectedClient();
    await client.connect(transport);

    try {
      // 1. projects.inspect with non-existent project public ID (valid format, not in DB)
      const nonExistentProjectId = formatProjectId(newUuidV7());
      const notFoundRaw = await client.callTool({
        name: "projects.inspect",
        arguments: { project_id: nonExistentProjectId },
      });
      expect(notFoundRaw.isError).toBe(true);

      const notFoundContent = (
        notFoundRaw.content as Array<{ type: string; text?: string }>
      )[0]?.text;
      expect(notFoundContent).toBeDefined();
      if (!notFoundContent) throw new Error("Expected notFoundContent");
      const notFoundError = JSON.parse(notFoundContent);
      const parsedNotFoundError = PublicErrorSchema.safeParse(notFoundError);
      expect(parsedNotFoundError.success).toBe(true);
      expect(notFoundError.code).toBe("project.not_found");
      expect(notFoundError.retry).toBe("never");

      // Verify no SQL, stack trace, or database internals leaked
      expect(notFoundContent).not.toContain("SELECT");
      expect(notFoundContent).not.toContain("Hyperdrive");
      expect(notFoundContent).not.toContain("node_modules");

      // 2. workspace.edit conflict (expected old_text not found)
      const conflictRaw = await client.callTool({
        name: "workspace.edit",
        arguments: {
          project_id: projectPublicId,
          path: "src/index.ts",
          old_text: "MISSING_OLD_TEXT_SNIPPET",
          new_text: "NEW_SNIPPET",
        },
      });
      expect(conflictRaw.isError).toBe(true);

      const conflictContent = (
        conflictRaw.content as Array<{ type: string; text?: string }>
      )[0]?.text;
      expect(conflictContent).toBeDefined();
      if (!conflictContent) throw new Error("Expected conflictContent");
      const conflictError = JSON.parse(conflictContent);
      const parsedConflictError = PublicErrorSchema.safeParse(conflictError);
      expect(parsedConflictError.success).toBe(true);
      expect(conflictError.code).toBe("edit.context_not_found");
      expect(conflictError.retry).toBe("inspect_first");
      expect(conflictError.next_action).toBeDefined();
      expect(conflictError.next_action.length).toBeGreaterThan(0);
    } finally {
      await client.close().catch(() => {});
    }
  });

  it("detects deliberate contract drift fixtures rather than normalizing them away", () => {
    // 1. Internal output field drift
    const internalFieldResult = verifyOperatingContract(
      DRIFT_FIXTURES.internalOutputField(),
    );
    expect(internalFieldResult.ok).toBe(false);
    expect(
      internalFieldResult.errors.some((e) =>
        e.includes("exposes forbidden internal/provider field"),
      ),
    ).toBe(true);

    // 2. Retry guidance contradiction
    const retryResult = verifyOperatingContract(
      DRIFT_FIXTURES.retryContradiction(),
    );
    expect(retryResult.ok).toBe(false);
    expect(
      retryResult.errors.some((e) =>
        e.includes('must be classified as "inspect_first"'),
      ),
    ).toBe(true);

    // 3. Annotation mismatch
    const annotationResult = verifyOperatingContract(
      DRIFT_FIXTURES.annotationMismatch(),
    );
    expect(annotationResult.ok).toBe(false);
    expect(
      annotationResult.errors.some((e) => e.includes("readOnlyHint is true")),
    ).toBe(true);

    // 4. Context budget bloat
    const bloatResult = verifyOperatingContract(DRIFT_FIXTURES.contextBloat());
    expect(bloatResult.ok).toBe(false);
    expect(
      bloatResult.errors.some((e) => e.includes("exceed context budget")),
    ).toBe(true);

    // 5. Missing required tool
    const missingToolResult = verifyOperatingContract(
      DRIFT_FIXTURES.missingTool(),
    );
    expect(missingToolResult.ok).toBe(false);
    expect(
      missingToolResult.errors.some((e) =>
        e.includes("Manifest tool count mismatch"),
      ),
    ).toBe(true);
  });
});
