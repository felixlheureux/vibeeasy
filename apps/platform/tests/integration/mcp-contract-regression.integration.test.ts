import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import {
  agentScopes,
  formatProjectId,
  getPublicContractManifest,
  newUuidV7,
  ProblemDetailsSchema,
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
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import {
  DRIFT_FIXTURES,
  verifyOperatingContract,
} from "../../../../evals/ax/contract-guard.js";
import { enrichError, VibeEasyError } from "../../src/errors.js";
import { MCP_SERVER_INSTRUCTIONS } from "../../src/mcp/instructions.js";
import * as projectEntitlements from "../../src/projects/entitlements.js";
import { ProjectsService } from "../../src/projects/service.js";
import {
  APP_SOURCE_REF,
  APP_VERSION_ID,
} from "../../src/projects/templates/registry.js";
import {
  PREPARED_STATE_SCHEMA_VERSION,
  RUNTIME_COMPATIBILITY_VERSION,
} from "../../src/sandbox/workspace.js";

const { mockProjectSandbox } = vi.hoisted(() => ({
  mockProjectSandbox: vi.fn(),
}));

import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";
import app from "./support/platform-request.js";

describe("MCP Operating Contract Regression (Task 66)", () => {
  const authBase = "http://localhost:8788";
  const platformBase = "http://localhost:8787";
  const resource = `${platformBase}/mcp`;
  const issuer = authBase;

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
        runtime_generation: "fixture-generation",
        schema_version: PREPARED_STATE_SCHEMA_VERSION,
        runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
        template_source_ref: APP_SOURCE_REF,
        template_version_id: APP_VERSION_ID,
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
      databaseEnabled: true,
      id: testProjectId,
      workspaceId,
      name: "Contract Regression Project",
      slug: "contract-regression-project",
    });

    // VibeEasy-owned native port; actual native runtime proof is a separate tier.
    const read = vi.fn(async (path: string) => {
      const value = virtualFiles.get(path);
      return value === undefined ? null : new TextEncoder().encode(value);
    });
    const write = vi.fn(async (path: string, content: Uint8Array) => {
      virtualFiles.set(path, new TextDecoder().decode(content));
    });
    const mockSandbox = {
      admitSourceContinuity: vi.fn(async () => {}),
      establishSourceContinuity: vi.fn(async () => {}),
      sourceContinuityRequiresBaseline: vi.fn(async () => false),
      exists: vi.fn(async () => ({ exists: true })),
      inspectGeneration: vi.fn(async () => "fixture-generation"),
      readFile: read,
      readSource: read,
      writeFile: write,
      writeSource: write,
      mkdir: vi.fn(async () => {}),
      inspectRole: vi.fn(async () => null),
      runCommand: vi.fn(async () => ({
        kind: "result",
        exit_code: 1,
        stdout: "",
        stderr: "",
        timed_out: false,
        truncated: false,
        execution_outcome: "completed",
      })),
    };
    mockProjectSandbox.mockReturnValue({
      ...mockSandbox,
      perform: async (
        _token: string,
        operation: keyof typeof mockSandbox,
        args: unknown[],
      ) => Reflect.apply(mockSandbox[operation], mockSandbox, args),
    });

    // 3. Compose the narrow Auth capability for protocol/domain regression.

    env = {
      // Durable scheduler semantics have their own real workerd alarm suite.
      PROJECT_MAINTENANCE: {
        getByName: () => ({ markMutableActivity: async () => {} }),
      },
      PROJECT_SANDBOX: { getByName: mockProjectSandbox },
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
      BETTER_AUTH_URL: authBase,
      AUTH_ISSUER_URL: issuer,
      MCP_RESOURCE_URL: resource,
      PROJECT_COORDINATOR: {
        idFromName: (name: string) => name,
        get: () => ({
          queueEpoch: async () => ({ epoch: 0, now: Date.now() }),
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
        // Narrow Auth capability fixture; real split-worker proof lives in mcp-auth.
        validateToken: async (audience: string, presented: string) =>
          presented === token
            ? {
                props: { userId: actorId },
                audience,
                scope: [...agentScopes],
              }
            : null,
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
          return new Response("Not found", { status: 404 });
        },
      },
    } as never;

    token = "owned-mcp-capability-fixture";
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

  function createConnectedClient(
    mode: "modern" | "legacy" = "modern",
    observe?: (response: Response) => Promise<void>,
  ) {
    const transport = new StreamableHTTPClientTransport(new URL(resource), {
      fetch: async (input, init) => {
        const response = await app.request(input as RequestInfo, init, env);
        if (observe) await observe(response.clone());
        return response;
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
    "carries actionable REST/%s MCP errors, capture correlation and opaque authorization (445)",
    async (mode) => {
      const records: {
        status: number;
        requestId: string | null;
        operationId: string | null;
        body: Record<string, unknown>;
      }[] = [];
      const { client, transport } = createConnectedClient(
        mode,
        async (response) => {
          const contentType = response.headers.get("content-type") ?? "";
          if (
            contentType.includes("application/json") ||
            contentType.includes("text/event-stream")
          ) {
            const text = await response.text();
            const serialized = contentType.includes("text/event-stream")
              ? text
                  .split("\n")
                  .find((line) => line.startsWith("data: "))
                  ?.slice(6)
              : text;
            if (!serialized)
              throw new Error("Expected an actual JSON-RPC response");
            records.push({
              status: response.status,
              requestId: response.headers.get("Request-Id"),
              operationId: response.headers.get("Operation-Id"),
              body: JSON.parse(serialized),
            });
          }
        },
      );
      const captured: Record<string, unknown>[] = [];
      const capture = (...args: unknown[]) => {
        if (args[0] && typeof args[0] === "object")
          captured.push(args[0] as Record<string, unknown>);
      };
      const errorLog = vi.spyOn(console, "error").mockImplementation(capture);
      const warnLog = vi.spyOn(console, "warn").mockImplementation(capture);
      const foreignId = newUuidV7();
      const foreignPublicId = formatProjectId(foreignId);
      const read = vi.spyOn(CloudflareWorkspaceRuntime.prototype, "readFile");
      try {
        await db.insert(schema.projects).values({
          id: foreignId,
          workspaceId: foreignWorkspaceId,
          name: "Private Project",
          slug: foreignId,
          databaseEnabled: false,
        });
        await client.connect(transport);
        await client.listTools(); // Activate actual SDK success output-schema validation.
        expect(client.getNegotiatedProtocolVersion()).toBe(
          mode === "modern" ? "2026-07-28" : "2025-11-25",
        );
        const failures = [
          new VibeEasyError("workspace.unavailable", {
            cause: Object.assign(
              new Error(
                "Native execution refused token=CANARY request_id=PRIVATE_PROVIDER_REQUEST",
              ),
              { code: "ECONNREFUSED", status: 503, exit_code: 7 },
            ),
            diagnostic: {
              phase: "native.supervisor.launch",
              provider_request_id: "PRIVATE_PROVIDER_REQUEST",
            },
          }),
          new VibeEasyError("workspace.unavailable", {
            cause: new Error("Development process exited"),
            diagnostic: {
              phase: "startup.readiness",
              startup_failure_reason:
                "Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/workspace/project/src/missing.ts'",
            },
          }),
          new VibeEasyError("execution.outcome_unknown", {
            cause: new VibeEasyError("workspace.outcome_unknown", {
              cause: new Error(
                "Provider connection closed after possible execution",
              ),
            }),
            diagnostic: { phase: "workspace_exec" },
          }),
          new VibeEasyError("workspace.source_continuity_unknown", {
            cause: new Error("Working source generation cannot be verified"),
            diagnostic: { phase: "source.continuity" },
          }),
          new VibeEasyError("workspace.recovery_required", {
            cause: new Error("source_preserving_recovery_blocked"),
            diagnostic: { phase: "lease_admission" },
          }),
          new VibeEasyError("workspace.checkpoint_completion_unknown", {
            cause: new Error("project_lease_completion_unconfirmed"),
            diagnostic: { phase: "lease_completion" },
          }),
        ];
        for (const failure of failures) {
          read.mockRejectedValue(failure);
          const response = await app.request(
            `/v1/projects/${projectPublicId}/workspace/files?path=src/index.ts`,
            {
              headers: {
                cookie: "better-auth.session_token=task177-fixture",
                Accept: "application/json",
              },
            },
            env,
          );
          expect(response.status).toBe(failure.status);
          expect(response.headers.get("content-type")).toBe(
            "application/problem+json",
          );
          const rest = ProblemDetailsSchema.parse(await response.json());
          expect(rest.request_id).toBe(response.headers.get("Request-Id"));
          expect(rest.operation_id).toBe(response.headers.get("Operation-Id"));
          const raw = await client.callTool({
            name: "workspace.read",
            arguments: { project_id: projectPublicId, path: "src/index.ts" },
          });
          expect(raw.isError).toBe(true);
          expect(raw.structuredContent).toBeUndefined();
          const text = raw.content
            .filter((item) => item.type === "text")
            .map((item) => item.text)
            .join("\n");
          const mcp = PublicErrorSchema.parse(JSON.parse(text)); // Content-only consumer.
          expect(mcp.explanation).toEqual(rest.explanation);
          if (
            failure.code === "workspace.recovery_required" ||
            failure.code === "workspace.checkpoint_completion_unknown"
          ) {
            expect(text).toContain(
              failure.code === "workspace.recovery_required"
                ? "source-preserving recovery barrier"
                : "checkpoint is durable",
            );
            expect(text).not.toMatch(
              /source_preserving_recovery_blocked|project_lease_completion_unconfirmed/,
            );
          }
          expect(mcp).toMatchObject({
            code: failure.code,
            retry: failure.definition.retry,
            next_action: failure.definition.next_action,
          });
          expect(text).not.toMatch(
            /CANARY|PRIVATE_PROVIDER_REQUEST|\/workspace\/project|"stack"|job_id|completion_time|INVALID_ARGUMENT/,
          );
          expect(mcp.error_id).toBeTruthy();
          expect(rest.error_id).toBeTruthy();
          const wire = records.at(-1);
          expect(wire?.status).toBe(200);
          expect(wire?.body).toHaveProperty("result.isError", true);
          expect(wire?.body).not.toHaveProperty("error");
          expect(mcp.request_id).toBe(wire?.requestId);
          expect(mcp.operation_id).toBe(wire?.operationId);
          if (
            failure.code === "workspace.recovery_required" ||
            failure.code === "workspace.checkpoint_completion_unknown"
          ) {
            for (const body of [rest, mcp]) {
              const record = captured.find(
                (record) => record.error_id === body.error_id,
              );
              expect(JSON.stringify(record?.["exception.evidence"])).toContain(
                failure.code === "workspace.recovery_required"
                  ? "source_preserving_recovery_blocked"
                  : "project_lease_completion_unconfirmed",
              );
            }
          }
          for (const body of [rest, mcp])
            expect(captured).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  event: "platform.error",
                  error_id: body.error_id,
                  request_id: body.request_id,
                  operation_id: body.operation_id,
                }),
              ]),
            );
        }
        // Verify distinctive text independently of the mapper-to-mapper comparison.
        expect(JSON.stringify(records)).toContain("Native execution refused");
        expect(JSON.stringify(records)).toContain(
          "Cannot find module 'src/missing.ts'",
        );
        expect(JSON.stringify(records)).toContain(
          "Provider connection closed after possible execution",
        );
        expect(JSON.stringify(records)).toContain(
          "Working source generation cannot be verified",
        );
        read.mockClear();
        const denial = await client.callTool({
          name: "workspace.read",
          arguments: { project_id: foreignPublicId, path: "src/index.ts" },
        });
        expect(denial.isError).toBe(true);
        const denied = PublicErrorSchema.parse(
          JSON.parse(
            String(
              denial.content[0]?.type === "text"
                ? denial.content[0].text
                : "null",
            ),
          ),
        );
        expect(denied.code).toBe("workspace.not_found");
        expect(denied).not.toHaveProperty("explanation");
        expect(read).not.toHaveBeenCalled();
        const restDenial = await app.request(
          `/v1/projects/${foreignPublicId}/workspace/files?path=src/index.ts`,
          {
            headers: {
              cookie: "better-auth.session_token=task177-fixture",
              Accept: "application/json",
            },
          },
          env,
        );
        expect(restDenial.status).toBe(404);
        expect(await restDenial.json()).not.toHaveProperty("explanation");
        expect(read).not.toHaveBeenCalled();
        const malformed = await client.callTool({
          name: "workspace.read",
          arguments: { project_id: projectPublicId },
        });
        expect(malformed.isError).toBe(true);
        expect(JSON.stringify(malformed)).toContain("path");
        expect(JSON.stringify(malformed)).not.toContain(
          "Native execution refused",
        );
        expect(read).not.toHaveBeenCalled();
        await expect(
          client.callTool({ name: "no.such.tool", arguments: {} }),
        ).rejects.toMatchObject({ code: -32602 });
      } finally {
        read.mockRestore();
        errorLog.mockRestore();
        warnLog.mockRestore();
        await client.close();
        await db
          .delete(schema.projects)
          .where(eq(schema.projects.id, foreignId));
      }
    },
  );

  it.each(["modern", "legacy"] as const)(
    "retains completed nonzero commands separately from %s MCP infrastructure errors (445)",
    async (mode) => {
      const { client, transport } = createConnectedClient(mode);
      const exec = vi.spyOn(CloudflareWorkspaceRuntime.prototype, "exec");
      const args = { project_id: projectPublicId, argv: ["pnpm", "test"] };
      const completed = {
        exit_code: 1,
        stdout: "one failed assertion",
        stderr: "test failed",
        timed_out: false,
        truncated: false,
        execution_outcome: "completed" as const,
      };
      try {
        exec.mockResolvedValue(completed);
        await client.connect(transport);
        await client.listTools();
        const success = await client.callTool({
          name: "workspace.exec",
          arguments: args,
        });
        expect(success.isError).toBeFalsy();
        expect(success.structuredContent).toMatchObject(completed);
        expect(JSON.stringify(success.content)).toContain("test failed");
        const response = await app.request(
          `/v1/projects/${projectPublicId}/workspace/exec`,
          {
            method: "POST",
            headers: {
              cookie: "better-auth.session_token=task177-fixture",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ argv: args.argv }),
          },
          env,
        );
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject(completed);
        exec.mockRejectedValue(
          enrichError(new Error("Native launch pipe closed"), {
            phase: "native.supervisor.launch",
          }),
        );
        const failure = await client.callTool({
          name: "workspace.exec",
          arguments: args,
        });
        expect(failure.isError).toBe(true);
        expect(JSON.stringify(failure.content)).toContain(
          "Native launch pipe closed",
        );
      } finally {
        exec.mockRestore();
        await client.close();
      }
    },
  );

  it("preserves unknown historical enablement timestamps and rejects archive/revocation between authorization and write", async () => {
    const service = new ProjectsService(db);
    const historicBefore = await service.get(
      { userId: actorId },
      projectPublicId,
    );
    expect(
      await service.enableDatabase({ userId: actorId }, projectPublicId),
    ).toEqual(historicBefore);
    const [historicRow] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, testProjectId));
    expect(historicRow?.databaseEnabledAt).toBeNull();

    const id = newUuidV7();
    const revokedActorId = newUuidV7();
    const selector = formatProjectId(id);
    try {
      await db.insert(schema.user).values({
        id: revokedActorId,
        name: "Revoked enable actor",
        email: `${revokedActorId}@example.invalid`,
      });
      await db
        .insert(schema.workspaceMembers)
        .values({ workspaceId, userId: revokedActorId, role: "member" });
      await db.insert(schema.projects).values({
        id,
        workspaceId,
        name: "Enable race fixture",
        slug: id,
        databaseEnabled: false,
      });
      const original = service.getAuthorizedActiveProject.bind(service);
      const admission = vi
        .spyOn(service, "getAuthorizedActiveProject")
        .mockImplementationOnce(async (...args) => {
          const authorized = await original(...args);
          await service.archive({ userId: actorId }, selector);
          return authorized;
        });
      try {
        await expect(
          service.enableDatabase({ userId: actorId }, selector),
        ).rejects.toMatchObject({ code: "project.archived" });
      } finally {
        admission.mockRestore();
      }
      await service.reopen({ userId: actorId }, selector);
      const revoked = vi
        .spyOn(service, "getAuthorizedActiveProject")
        .mockImplementationOnce(async (...args) => {
          const authorized = await original(...args);
          await db
            .delete(schema.workspaceMembers)
            .where(eq(schema.workspaceMembers.userId, revokedActorId));
          return authorized;
        });
      try {
        await expect(
          service.enableDatabase({ userId: revokedActorId }, selector),
        ).rejects.toMatchObject({ code: "workspace.not_found" });
      } finally {
        revoked.mockRestore();
      }
      const [row] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, id));
      expect(row?.databaseEnabled).toBe(false);
      expect(row?.databaseEnabledAt).toBeNull();
    } finally {
      await db.delete(schema.projects).where(eq(schema.projects.id, id));
      await db.delete(schema.user).where(eq(schema.user.id, revokedActorId));
    }
  });

  it.each(["modern", "legacy"] as const)(
    "enables database through shared REST/%s MCP with convergent PostgreSQL truth and no runtime/provider effects",
    async (mode) => {
      const id = newUuidV7();
      const foreignId = newUuidV7();
      const archivedId = newUuidV7();
      const publicId = formatProjectId(id);
      const service = new ProjectsService(db);
      // Each concurrent application request owns its own PostgreSQL Client.
      const concurrentDb = createDb(inject("databaseUrl"));
      const concurrentService = new ProjectsService(concurrentDb);
      const { client, transport } = createConnectedClient(mode);
      const network = vi
        .spyOn(globalThis, "fetch")
        .mockRejectedValue(
          new Error("Database enablement must not contact a provider"),
        );
      const sandboxCalls = mockProjectSandbox.mock.calls.length;
      const filesBefore = [...virtualFiles];
      const generationBefore = sourceGeneration;
      try {
        await db.insert(schema.projects).values([
          {
            id,
            workspaceId,
            name: "Enable fixture",
            slug: id,
            databaseEnabled: false,
          },
          {
            id: foreignId,
            workspaceId: foreignWorkspaceId,
            name: "Foreign enable fixture",
            slug: foreignId,
            databaseEnabled: false,
          },
          {
            id: archivedId,
            workspaceId,
            name: "Archived enable fixture",
            slug: archivedId,
            databaseEnabled: false,
            archivedAt: new Date(),
          },
        ]);
        await client.connect(transport);
        const discovery = await client.listTools();
        const tool = discovery.tools.find(
          (t) => t.name === "projects.database.enable",
        );
        expect(
          tool?.inputSchema.properties &&
            Object.keys(tool.inputSchema.properties),
        ).toEqual(["project_id"]);
        expect(tool?.inputSchema.required).toEqual(["project_id"]);
        expect(tool?.description).toContain(
          "If docs/database.md exists, read it before",
        );
        expect(tool?.annotations).toEqual({
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        });

        const rest = (selector: string, body?: string) =>
          app.request(
            `/v1/projects/${selector}/database/enable`,
            {
              method: "POST",
              headers: {
                cookie: "better-auth.session_token=task177-fixture",
                "content-type": "application/json",
              },
              body,
            },
            env,
          );
        for (const [selector, code] of [
          [formatProjectId(foreignId), "workspace.not_found"],
          [formatProjectId(archivedId), "project.archived"],
          ["prj_invalid", "request.invalid_id"],
        ]) {
          const denied = await client.callTool({
            name: "projects.database.enable",
            arguments: { project_id: selector },
          });
          expect(denied.isError).toBe(true);
          expect(JSON.stringify(denied.content)).toContain(code);
          const response = await rest(selector as string);
          expect(response.ok).toBe(false);
          expect(JSON.stringify(await response.json())).toContain(code);
        }
        for (const body of [
          '{"approved":true}',
          '{"database_id":"private"}',
          '{"project_id":"other"}',
          "null",
          "[]",
          "invalid",
          JSON.stringify({ padding: "x".repeat(1024) }),
        ]) {
          expect((await rest(publicId, body)).status).toBe(400);
        }
        const invalid = await client.callTool({
          name: "projects.database.enable",
          arguments: { project_id: publicId, confirm: true },
        });
        expect(invalid.isError).toBe(true);
        expect(
          (await service.get({ userId: actorId }, publicId)).database_enabled,
        ).toBe(false);

        const results = await Promise.all([
          service.enableDatabase({ userId: actorId }, publicId),
          concurrentService.enableDatabase({ userId: actorId }, publicId),
          rest(publicId, "{}").then(async (response) => {
            expect(response.status).toBe(200);
            return ProjectResourceSchema.parse(await response.json());
          }),
        ]);
        expect(results.every((result) => result.database_enabled)).toBe(true);
        expect(results[1]).toEqual(results[0]);
        expect(results[2]).toEqual(results[0]);
        const [row] = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, id));
        expect(row?.databaseEnabledAt).toBeInstanceOf(Date);
        const enabled = await client.callTool({
          name: "projects.database.enable",
          arguments: { project_id: publicId },
        });
        expect(enabled.isError).not.toBe(true);
        expect(enabled.structuredContent).toEqual(results[0]);
        const text = JSON.stringify(enabled.content);
        expect(text).toContain(publicId);
        expect(text).toContain("database_enabled: true");
        expect(text).toContain("workspace tools");
        expect(text).toContain("no Live DB created");
        expect(text).toContain("No source files were changed");
        expect(text).toContain(
          "If this Project contains docs/database.md, read it before",
        );
        expect(
          await service.enableDatabase({ userId: actorId }, publicId),
        ).toEqual(results[0]);
        const [repeated] = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, id));
        expect(repeated).toEqual(row);
        const inspected = await client.callTool({
          name: "projects.inspect",
          arguments: { project_id: publicId },
        });
        expect(inspected.structuredContent?.database_enabled).toBe(true);
        for (const forbiddenId of [foreignId, archivedId]) {
          const [unchanged] = await db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.id, forbiddenId));
          expect(unchanged?.databaseEnabled).toBe(false);
          expect(unchanged?.databaseEnabledAt).toBeNull();
        }
        const effects = await db.$client.query(
          `select (select count(*) from production_databases where project_id = $1) as databases,
          (select count(*) from development_checkpoints where project_id = $1) as checkpoints,
          (select count(*) from deployments where project_id = $1) as deployments`,
          [id],
        );
        expect(effects.rows).toEqual([
          { databases: "0", checkpoints: "0", deployments: "0" },
        ]);
        expect(network).not.toHaveBeenCalled();
        expect(mockProjectSandbox.mock.calls.length).toBe(sandboxCalls);
        expect([...virtualFiles]).toEqual(filesBefore);
        expect(sourceGeneration).toBe(generationBefore);
      } finally {
        network.mockRestore();
        await client.close();
        await concurrentDb.$client.end();
        for (const ownedId of [id, foreignId, archivedId]) {
          await db
            .delete(schema.projects)
            .where(eq(schema.projects.id, ownedId));
        }
      }
    },
  );

  it.each(["modern", "legacy"] as const)(
    "projects workspace source/process state through REST and %s SDK HTTP without ownership IDs",
    async (mode) => {
      const secondId = newUuidV7();
      const foreignId = newUuidV7();
      const probe = vi
        .spyOn(globalThis, "fetch")
        .mockRejectedValue(new Error("Unexpected external status probe"));
      const runtimeState = {
        status: "cold" as const,
        branch: "vibeeasy/dev",
        head_sha: "a".repeat(40),
        dev_process_id: "private-process",
        dev_process_pid: 42,
        dev_process_port: 5173,
      };
      // Substitute only the narrow compute boundary; real services, DB authorization,
      // transport and schema discovery remain in this path; ensure must not issue a capability.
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
            databaseEnabled: true,
            id: secondId,
            workspaceId,
            name: "Second observation Project",
            slug: secondId,
          },
          {
            databaseEnabled: true,
            id: foreignId,
            workspaceId: foreignWorkspaceId,
            name: "Foreign observation Project",
            slug: foreignId,
          },
        ]);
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
        for (const internalId of [testProjectId, secondId]) {
          const project_id = formatProjectId(internalId);
          const status = await client.callTool({
            name: "workspace.status",
            arguments: { project_id },
          });
          expect(status.isError).toBeFalsy();
          expect(status.structuredContent).toEqual({
            workspace: { status: "cold" },

            // Source readiness no longer masks the explicitly observed live role.
            development_process: { status: "running" },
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
        for (const [internalId, start] of [
          [testProjectId, undefined],
          [secondId, true],
          [testProjectId, false],
        ] as const) {
          const project_id = formatProjectId(internalId);
          const result = await client.callTool({
            name: "workspace.ensure",
            arguments: {
              project_id,
              ...(start === undefined
                ? {}
                : { start_development_process: start }),
            },
          });
          expect(result.isError).toBeFalsy();
          expect(result.structuredContent).toEqual(
            WorkspaceEnsureResultSchema.parse(result.structuredContent),
          );
          expect(result.structuredContent).toEqual({
            workspace: { status: "ready" },

            development_process: { status: "running" },
          });
          expect(JSON.stringify(result)).not.toMatch(
            /workspace_id|sandbox_id|private-process|head_sha/,
          );
          expect(ensure).toHaveBeenLastCalledWith(
            internalId,
            expect.objectContaining({ branch: "vibeeasy/dev" }),
            start ?? false,
          );
          expect(JSON.stringify(result)).not.toContain("sandbox.vibeeasy.dev");
          expect(result.structuredContent).not.toHaveProperty("preview_url");
          expect(probe).not.toHaveBeenCalled();
        }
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
        expect(JSON.stringify(restResult)).not.toContain(
          "sandbox.vibeeasy.dev",
        );
        expect(restResult).not.toHaveProperty("preview_url");
        expect(ensure).toHaveBeenLastCalledWith(
          testProjectId,
          expect.anything(),
          false,
        );
        const explicitRest = await app.request(
          `${platformBase}/v1/projects/${projectPublicId}/workspace/ensure`,
          {
            method: "POST",
            headers: {
              Cookie: "better-auth.session_token=task177-fixture",
              "Idempotency-Key": "explicit-start",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ start_development_process: true }),
          },
          env,
        );
        expect(explicitRest.status).toBe(200);
        expect(
          WorkspaceEnsureResultSchema.parse(await explicitRest.json()),
        ).toEqual({
          workspace: { status: "ready" },
          development_process: { status: "running" },
        });
        expect(ensure).toHaveBeenLastCalledWith(
          testProjectId,
          expect.anything(),
          true,
        );
        expect(probe).not.toHaveBeenCalled();
        const failure = new VibeEasyError("workspace.unavailable", {
          cause: new TypeError(
            "distinctive status inspection failure secret=status-canary",
          ),
          diagnostic: { phase: "workspace.observation.process_identity" },
        });
        inspect.mockRejectedValue(failure);
        const failedStatus = await client.callTool({
          name: "workspace.status",
          arguments: { project_id: projectPublicId },
        });
        expect(failedStatus.isError).toBe(true);
        const failureText = failedStatus.content.find(
          (item) => item.type === "text",
        );
        if (failureText?.type !== "text") throw Error("Missing status error");
        const publicFailure = PublicErrorSchema.parse(
          JSON.parse(failureText.text),
        );
        expect(publicFailure.code).toBe("workspace.unavailable");
        expect(JSON.stringify(publicFailure)).toContain(
          "distinctive status inspection failure",
        );
        expect(JSON.stringify(publicFailure)).toContain(
          "workspace.observation.process_identity",
        );
        expect(JSON.stringify(publicFailure)).not.toContain("status-canary");
        const failedRest = await app.request(
          `${platformBase}/v1/projects/${projectPublicId}/workspace`,
          {
            headers: { Cookie: "better-auth.session_token=task177-fixture" },
          },
          env,
        );
        expect(failedRest.status).toBe(503);
        const problem = ProblemDetailsSchema.parse(await failedRest.json());
        expect(JSON.stringify(problem)).toContain(
          "distinctive status inspection failure",
        );
        expect(JSON.stringify(problem)).not.toContain("status-canary");
        expect(probe).not.toHaveBeenCalled();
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
        probe.mockRestore();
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
        await db.insert(schema.projects).values({
          databaseEnabled: true,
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
          expect(JSON.stringify(result.content)).toContain("src/index.ts");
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

  it.each(["modern", "legacy"] as const)(
    "rechecks Database rights over REST/%s MCP and preserves committed grants without billing or runtime effects",
    async (mode) => {
      const id = newUuidV7();
      const publicId = formatProjectId(id);
      const included =
        await projectEntitlements.resolveIncludedBetaEntitlements(
          db,
          workspaceId as Parameters<
            typeof projectEntitlements.resolveIncludedBetaEntitlements
          >[1],
        );
      let rights = included;
      // Only the VibeEasy-owned policy seam is controlled; handlers/service/SQL are real.
      const policy = vi
        .spyOn(projectEntitlements, "resolveIncludedBetaEntitlements")
        .mockImplementation(async (_db, selectedWorkspace) => {
          expect(selectedWorkspace).toBe(workspaceId);
          return rights;
        });
      const { client, transport } = createConnectedClient(mode);
      const sandboxCalls = mockProjectSandbox.mock.calls.length;
      const filesBefore = [...virtualFiles];
      const row = () =>
        db.query.projects.findFirst({ where: eq(schema.projects.id, id) });
      const rest = (body = "{}") =>
        app.request(
          `/v1/projects/${publicId}/database/enable`,
          {
            method: "POST",
            headers: {
              cookie: "better-auth.session_token=task177-fixture",
              "content-type": "application/json",
            },
            body,
          },
          env,
        );
      try {
        await db.insert(schema.projects).values({
          id,
          workspaceId,
          name: "Entitled Database fixture",
          slug: id,
          databaseEnabled: false,
        });
        await client.connect(transport);
        const tools = (await client.listTools()).tools;
        expect(
          tools.find((t) => t.name === "projects.database.enable")?.description,
        ).toContain("human dashboard; never purchase/upgrade");
        expect(
          tools.some((t) =>
            /purchase|upgrade|checkout|multiplayer|accounts\.enable/.test(
              t.name,
            ),
          ),
        ).toBe(false);
        const before = await row();
        const catalog = await client.callTool({
          name: "projects.catalog",
          arguments: {},
        });
        expect(catalog.isError).not.toBe(true);
        expect(JSON.stringify(catalog.content)).toContain(
          "Database supported: true, inclusion: included",
        );
        for (const database of ["not_included", "unknown"] as const) {
          rights = { ...included, database };
          const denied = await client.callTool({
            name: "projects.database.enable",
            arguments: { project_id: publicId },
          });
          expect(denied.isError).toBe(true);
          expect(denied.structuredContent).toBeUndefined();
          const text = denied.content.find((block) => block.type === "text");
          const error = PublicErrorSchema.parse(
            JSON.parse(text?.type === "text" ? text.text : ""),
          );
          expect(error).toMatchObject({
            code:
              database === "unknown"
                ? "project.entitlement_unknown"
                : "project.entitlement_required",
            retry: "after_user_action",
            next_action: "open_dashboard",
          });
          expect(JSON.stringify(error)).toContain(
            "An agent cannot purchase or upgrade access",
          );
          expect(JSON.stringify(error)).not.toContain(workspaceId);
          expect(JSON.stringify(error)).not.toContain("https://");
          const response = await rest();
          expect(response.status).toBe(403);
          const {
            error_id: _errorId,
            request_id: _requestId,
            operation_id: _operationId,
            ...semantics
          } = error;
          const restError = ProblemDetailsSchema.parse(await response.json());
          expect(restError).toMatchObject(semantics);
          expect(restError.request_id).toBe(response.headers.get("Request-Id"));
          expect(restError.operation_id).toBe(
            response.headers.get("Operation-Id"),
          );
          expect(await row()).toEqual(before);
        }
        const policyCalls = policy.mock.calls.length;
        for (const extra of [
          { premium: true },
          { approved: true },
          { stripe_customer_id: "fake" },
          { capability: "accounts" },
          { capability: "multiplayer" },
        ]) {
          expect((await rest(JSON.stringify(extra))).status).toBe(400);
          const invalid = await client.callTool({
            name: "projects.database.enable",
            arguments: { project_id: publicId, ...extra },
          });
          expect(invalid.isError).toBe(true);
        }
        expect(policy).toHaveBeenCalledTimes(policyCalls);
        expect(await row()).toEqual(before);
        rights = included;
        const response = await rest();
        expect(response.status).toBe(200);
        const granted = ProjectResourceSchema.parse(await response.json());
        expect(granted.database_enabled).toBe(true);
        const enabled = await row();
        for (const database of ["not_included", "unknown"] as const) {
          rights = { ...included, database };
          const count = policy.mock.calls.length;
          const retry = await client.callTool({
            name: "projects.database.enable",
            arguments: { project_id: publicId },
          });
          expect(retry.isError).not.toBe(true);
          expect(retry.structuredContent).toEqual(granted);
          expect((await rest()).status).toBe(200);
          expect(await row()).toEqual(enabled);
          expect(policy).toHaveBeenCalledTimes(count);
        }
        const effects = await db.$client.query(
          `select (select count(*) from production_databases where project_id = $1) as databases,
          (select count(*) from development_checkpoints where project_id = $1) as checkpoints,
          (select count(*) from deployments where project_id = $1) as deployments,
          (select count(*) from development_source_backups where project_id = $1) as backups`,
          [id],
        );
        expect(effects.rows[0]).toEqual({
          databases: "0",
          checkpoints: "0",
          deployments: "0",
          backups: "0",
        });
        expect(mockProjectSandbox.mock.calls).toHaveLength(sandboxCalls);
        expect([...virtualFiles]).toEqual(filesBefore);
      } finally {
        await client.close();
        policy.mockRestore();
        await db.delete(schema.projects).where(eq(schema.projects.id, id));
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

  it("rejects bearer creation at general REST and cookie-only aliases without changing durable state", async () => {
    const before = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.workspaceId, workspaceId))
      .orderBy(schema.projects.id);
    for (const path of [
      "/v1/projects",
      "/v1/projects/",
      "/v1/projects/create",
      "/projects",
      "/v1/control-panel/projects",
    ]) {
      for (const mixed of [false, true]) {
        const response = await app.request(
          `${platformBase}${path}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              ...(mixed
                ? { Cookie: "better-auth.session_token=task177-fixture" }
                : {}),
              Origin: platformBase,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              name: "Machine creation denied",
              template: "app",
              database_enabled: true,
            }),
          },
          env,
        );
        expect(response.status).toBe(
          path === "/v1/control-panel/projects" ? 401 : 404,
        );
      }
    }
    expect(
      await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.workspaceId, workspaceId))
        .orderBy(schema.projects.id),
    ).toEqual(before);
  });

  it.each(["modern", "legacy"] as const)(
    "creates and recovers exact intent without provider effects over %s SDK HTTP",
    async (mode) => {
      const { client, transport } = createConnectedClient(mode);
      await client.connect(transport);
      try {
        expect(client.getProtocolEra()).toBe(mode);
        const tools = (await client.listTools()).tools;
        expect(tools.some((tool) => tool.name === "projects.create")).toBe(
          true,
        );
        for (const name of [
          "projects.catalog",
          "projects.list",
          "projects.search",
          "projects.inspect",
          "projects.database.enable",
        ])
          expect(tools.some((tool) => tool.name === name)).toBe(true);
        const catalogBefore = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.workspaceId, workspaceId))
          .orderBy(schema.projects.id);
        const runtimeCalls = mockProjectSandbox.mock.calls.length;
        const catalog = await client.callTool({
          name: "projects.catalog",
          arguments: {},
        });
        expect(catalog.isError).not.toBe(true);
        expect(mockProjectSandbox.mock.calls).toHaveLength(runtimeCalls);
        expect(catalog.structuredContent).toEqual(
          await new ProjectsService(db).creationCatalog({ userId: actorId }),
        );
        const text = catalog.content
          .filter((block) => block.type === "text")
          .map((block) => block.text)
          .join("\n");
        for (const key of ["app", "basic", "website", "game"])
          expect(text).toContain(`key: ${key}`);
        expect(text).toContain("best_for:");
        expect(text).toContain("available: true");
        expect(
          await db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.workspaceId, workspaceId))
            .orderBy(schema.projects.id),
        ).toEqual(catalogBefore);
        const before = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.workspaceId, workspaceId))
          .orderBy(schema.projects.id);
        const input = {
          name: `MCP create ${mode}`,
          template: "basic",
          database_enabled: false,
        };
        const second = createConnectedClient(mode);
        await second.client.connect(second.transport);
        let createdId: string | undefined;
        try {
          const results = await Promise.all(
            [client, second.client].map((caller) =>
              caller.callTool({ name: "projects.create", arguments: input }),
            ),
          );
          expect(results.every((result) => !result.isError)).toBe(true);
          const created = ProjectResourceSchema.parse(
            results[0]?.structuredContent,
          );
          createdId = parseProjectId(created.id);
          expect(results[1]?.structuredContent).toEqual(created);
          expect(created.database_enabled).toBe(false);
          expect(created.development_state).toBe("not_started");
          expect(results[0]?.content).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                type: "text",
                text: expect.stringContaining(created.id),
              }),
            ]),
          );
          // Simulate lost response: inspect durable intent via search, then replay unchanged.
          const found = await client.callTool({
            name: "projects.search",
            arguments: { query: input.name },
          });
          expect(
            ProjectsListResultSchema.parse(
              found.structuredContent,
            ).projects.map((row) => row.id),
          ).toEqual([created.id]);
          expect(
            (
              await client.callTool({
                name: "projects.create",
                arguments: input,
              })
            ).structuredContent,
          ).toEqual(created);
          // Creation replay preserves capability; it is never an enable operation.
          expect(
            (
              await client.callTool({
                name: "projects.create",
                arguments: { ...input, database_enabled: true },
              })
            ).structuredContent,
          ).toEqual(created);
          for (const conflict of [
            { ...input, template: "game" },
            { ...input, description: "Different intent" },
          ]) {
            expect(
              (
                await client.callTool({
                  name: "projects.create",
                  arguments: conflict,
                })
              ).isError,
            ).toBe(true);
          }
          await new ProjectsService(db).archive(
            { userId: actorId },
            created.id,
          );
          const archived = await client.callTool({
            name: "projects.create",
            arguments: input,
          });
          expect(archived.isError).toBe(true);
          expect(archived.content).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                text: expect.stringContaining("project.slug_conflict"),
              }),
            ]),
          );
          expect(mockProjectSandbox.mock.calls).toHaveLength(runtimeCalls);
          expect(
            await db
              .select()
              .from(schema.deployments)
              .where(eq(schema.deployments.projectId, createdId)),
          ).toEqual([]);
          expect(
            await db
              .select()
              .from(schema.developmentCheckpoints)
              .where(eq(schema.developmentCheckpoints.projectId, createdId)),
          ).toEqual([]);
        } finally {
          await second.client.close();
          if (createdId)
            await db
              .delete(schema.projects)
              .where(eq(schema.projects.id, createdId));
        }
        expect(
          await db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.workspaceId, workspaceId))
            .orderBy(schema.projects.id),
        ).toEqual(before);
      } finally {
        await client.close();
      }
    },
  );

  it("lets a started legacy rename finish durable persistence when its response is cancelled", async () => {
    const fixtureProject = await new ProjectsService(db).create(
      { userId: actorId },
      { name: `Disconnect fixture ${newUuidV7()}` },
    );
    const renamedId = parseProjectId(fixtureProject.id);
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let createdId: string | undefined;
    const originalRename = ProjectsService.prototype.rename;
    const pending = vi
      .spyOn(ProjectsService.prototype, "rename")
      .mockImplementationOnce(async function (actor, projectId, input) {
        const result = await originalRename.call(this, actor, projectId, input);
        createdId = parseProjectId(result.id);
        entered.resolve();
        await release.promise;
        return result;
      });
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
            name: "projects.rename",
            arguments: {
              project_id: formatProjectId(renamedId),
              name: "Disconnected legacy Project",
            },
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
      const [project] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, createdId ?? "missing"));
      expect(project?.name).toBe("Disconnected legacy Project");
    } finally {
      release.resolve();
      await cancellation;
      pending.mockRestore();
      await db.delete(schema.projects).where(eq(schema.projects.id, renamedId));
    }
  });

  it("recovers committed legacy creation after its response is cancelled", async () => {
    const input = {
      name: `Disconnected create ${newUuidV7()}`,
      template: "basic",
      database_enabled: false,
    };
    const runtimeCalls = mockProjectSandbox.mock.calls.length;
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let createdId: string | undefined;
    const originalCreate = ProjectsService.prototype.create;
    const pending = vi
      .spyOn(ProjectsService.prototype, "create")
      .mockImplementationOnce(async function (actor, command) {
        const result = await originalCreate.call(this, actor, command);
        createdId = parseProjectId(result.id);
        entered.resolve();
        await release.promise;
        return result;
      });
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
            arguments: input,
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
      const [project] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, createdId ?? "missing"));
      expect(project?.name).toBe(input.name);
      const { client, transport } = createConnectedClient("legacy");
      await client.connect(transport);
      try {
        const found = await client.callTool({
          name: "projects.search",
          arguments: { query: input.name },
        });
        expect(
          ProjectsListResultSchema.parse(found.structuredContent).projects.map(
            (row) => row.id,
          ),
        ).toEqual([formatProjectId(createdId ?? "missing")]);
        const replay = await client.callTool({
          name: "projects.create",
          arguments: input,
        });
        expect(ProjectResourceSchema.parse(replay.structuredContent).id).toBe(
          formatProjectId(createdId ?? "missing"),
        );
        expect(mockProjectSandbox.mock.calls).toHaveLength(runtimeCalls);
      } finally {
        await client.close();
      }
    } finally {
      release.resolve();
      await cancellation;
      pending.mockRestore();
      if (createdId)
        await db
          .delete(schema.projects)
          .where(eq(schema.projects.id, createdId));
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
        "local checks/saved/published",
        "VibeEasy dashboard",
        "No REST creation workaround",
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

  it.each(["modern", "legacy"] as const)(
    "rejects retired Project routes/tools/selectors over REST and %s MCP without effects",
    async (mode) => {
      const before = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, testProjectId));
      const { client, transport } = createConnectedClient(mode);
      await client.connect(transport);
      try {
        const tools = (await client.listTools()).tools;
        for (const action of ["archive", "reopen"]) {
          expect(tools.some((tool) => tool.name === `projects.${action}`)).toBe(
            false,
          );
          await expect(
            client.callTool({
              name: `projects.${action}`,
              arguments: { project_id: projectPublicId },
            }),
          ).rejects.toThrow();
          const response = await app.request(
            `/v1/projects/${projectPublicId}/${action}`,
            { method: "POST", headers: { Authorization: `Bearer ${token}` } },
            env,
          );
          expect(response.status).toBe(404);
        }
        for (const include_archived of ["true", "false", ""]) {
          for (const query of ["", "&q=Contract"]) {
            const response = await app.request(
              `/v1/projects?include_archived=${include_archived}${query}`,
              {
                headers: {
                  cookie: "better-auth.session_token=task177-fixture",
                },
              },
              env,
            );
            expect(response.status).toBe(400);
            expect(ProblemDetailsSchema.parse(await response.json()).code).toBe(
              "request.validation_failed",
            );
          }
        }
        for (const name of ["projects.list", "projects.search"]) {
          const result = await client.callTool({
            name,
            arguments: {
              include_archived: true,
              ...(name === "projects.search" ? { query: "Contract" } : {}),
            },
          });
          expect(result.isError).toBe(true);
        }
        const read = await client.callTool({
          name: "projects.inspect",
          arguments: { project_id: projectPublicId },
        });
        expect(read.isError).not.toBe(true);
        expect(read.structuredContent).not.toHaveProperty("archived_at");
        expect(
          await db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.id, testProjectId)),
        ).toEqual(before);
      } finally {
        await client.close();
      }
    },
  );

  it("validates registered tool list matches normalized manifest for schemas, effects, retry, and annotations", async () => {
    const { client, transport } = createConnectedClient();
    await client.connect(transport);

    try {
      const toolList = await client.listTools();
      const manifest = getPublicContractManifest();

      expect(toolList.tools.length).toBe(manifest.length);
      expect(toolList.tools.length).toBe(27);
      console.info("Task 283 SDK discovery", {
        tools: toolList.tools.length,
        jsonBytes: new TextEncoder().encode(JSON.stringify(toolList))
          .byteLength,
        descriptionCharacters: toolList.tools.reduce(
          (n, tool) => n + (tool.description?.length ?? 0),
          0,
        ),
        schemaBytes: toolList.tools.reduce(
          (n, tool) =>
            n +
            new TextEncoder().encode(
              JSON.stringify({
                input: tool.inputSchema,
                output: tool.outputSchema,
              }),
            ).byteLength,
          0,
        ),
      });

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
      expect(foundProject?.database_enabled).toBe(true);

      // The model can discover names/IDs without structuredContent.
      const textContent = (
        listRaw.content as Array<{ type: string; text?: string }>
      )[0]?.text;
      expect(textContent).toContain("Found");
      expect(textContent).toContain(projectPublicId);
      expect(textContent).toContain("Contract Regression Project");
      expect(textContent).toContain("next_cursor:");
      expect(textContent).toContain("database_enabled: true");

      // Discard structured data at the host boundary, before choosing the next
      // operation. PostgreSQL ownership and the REST/MCP service path are real.
      async function contentOnly(name: string, args: Record<string, unknown>) {
        const result = await client.callTool({ name, arguments: args });
        expect(result.isError).toBeFalsy();
        return result.content
          .filter((item) => item.type === "text")
          .map((item) => item.text)
          .join("\n");
      }
      const searchText = await contentOnly("projects.search", {
        query: "Contract Regression Project",
      });
      const discoveredId = searchText.match(/project_id: (prj_[^;\s]+)/)?.[1];
      expect(discoveredId).toBe(projectPublicId);
      const sourceText = await contentOnly("workspace.read", {
        project_id: discoveredId,
        path: "src/index.ts",
      });
      expect(sourceText).toContain('greeting = "Hello, world!";');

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

      expect(inspectStructured.database_enabled).toBe(true);
      expect(inspectStructured).not.toHaveProperty("database_enabled_at");
      expect(
        await contentOnly("projects.inspect", { project_id: projectPublicId }),
      ).toContain("database_enabled: true");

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
      const readText = readRaw.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      expect(readText).toContain(readParsed.data.content);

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
