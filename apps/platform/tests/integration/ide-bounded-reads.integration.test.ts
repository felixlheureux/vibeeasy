import { DEFAULT_READ_LINES, newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { VibeEasyError } from "../../src/errors.js";
import { AdmittedIdeOperations } from "../../src/ide/admitted-operations.js";

const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const internalId = newUuidV7();
const workspaceId = newUuidV7();
beforeAll(async () => {
  await db.insert(schema.workspaces).values({
    id: workspaceId,
    name: "IDE fixture",
    slug: `ide-${workspaceId}`,
  });
  await db.insert(schema.projects).values({
    databaseEnabled: true,
    id: internalId,
    workspaceId,
    name: "IDE fixture",
    slug: "ide-fixture",
  });
});
afterAll(async () => {
  await db
    .delete(schema.workspaces)
    .where(eq(schema.workspaces.id, workspaceId));
  await db.$client.end();
});

describe("HeadlessIdeService bounded reads", () => {
  const actor = { userId: "user-1" };
  const projectId = "prj_01m39z16jyecrtbqaa3803s7gj";

  function createService(fileContent: string | Uint8Array | null) {
    const bytes =
      typeof fileContent === "string"
        ? new TextEncoder().encode(fileContent)
        : fileContent;

    const mockProjects = {
      getAuthorizedProject: vi.fn().mockResolvedValue({
        databaseEnabled: true,
        id: internalId,
        publicId: projectId,
        workspaceId: workspaceId,
        name: "Test",
        slug: "test",
      }),
      getAuthorizedActiveProject: vi.fn().mockResolvedValue({
        databaseEnabled: true,
        id: internalId,
        publicId: projectId,
        workspaceId: workspaceId,
        name: "Test",
        slug: "test",
      }),
      get: vi.fn().mockResolvedValue({
        database_enabled: true,
        id: projectId,
        object: "project",
        name: "Test",
        slug: "test",
      }),
    };

    const mockRuntime = {
      readFile: vi.fn().mockResolvedValue(bytes),
      writeFile: vi.fn(),
      inspect: vi.fn(),
      ensure: vi.fn(),
      checkpoint: vi.fn(),
      exec: vi.fn(),
      listFiles: vi.fn(),
      logs: vi.fn(),
      processes: vi.fn(),
    };

    const rejectSettled = vi.fn((error: unknown): never => {
      throw error;
    });
    const coordinator = {
      withProjectLease: async <T>(
        _projectId: string,
        action: (lease: {
          signal: AbortSignal;
          effect<T>(
            kind: "compute" | "durable",
            action: () => Promise<T>,
          ): Promise<T>;
          current(): Promise<number>;
          advance(): Promise<number>;
          rejectSettled(error: unknown): never;
        }) => Promise<T>,
      ) =>
        action({
          signal: new AbortController().signal,
          effect: async (_kind, action) => action(),
          current: async () => 0,
          advance: async () => 0,
          rejectSettled,
        }),
    };
    const previewIssuer = {
      issuePreviewUrl: async (_projectId: string) =>
        "https://example.com/preview",
    };

    const service = new AdmittedIdeOperations(
      db,
      mockProjects as never,
      mockRuntime as never,
      coordinator,
      previewIssuer,
    );

    return { service, mockRuntime, rejectSettled };
  }

  it("releases a confirmed missing-file read through the settled rejection path", async () => {
    const { service, rejectSettled } = createService(null);
    await expect(
      service.readText(actor, projectId, "PROJECT.md"),
    ).rejects.toMatchObject({ code: "workspace.file_not_found" });
    expect(rejectSettled).toHaveBeenCalledOnce();
  });

  it("does not infer settlement from a runtime error code", async () => {
    const { service, mockRuntime, rejectSettled } = createService(null);
    const error = new VibeEasyError("request.not_found");
    mockRuntime.readFile.mockRejectedValue(error);
    await expect(service.readText(actor, projectId, "PROJECT.md")).rejects.toBe(
      error,
    );
    expect(rejectSettled).not.toHaveBeenCalled();
  });

  it("bounds a large file to DEFAULT_READ_LINES by default", async () => {
    const total = 750;
    const lines = Array.from({ length: total }, (_, i) => `line ${i + 1}`);
    const { service } = createService(lines.join("\n"));

    const slice = await service.readText(actor, projectId, "src/large.ts");
    expect(slice.start_line).toBe(1);
    expect(slice.end_line).toBe(DEFAULT_READ_LINES);
    expect(slice.total_lines).toBe(total);
    expect(slice.truncated).toBe(true);

    const resultLines = slice.content.split("\n");
    expect(resultLines.length).toBe(DEFAULT_READ_LINES);
    expect(resultLines[0]).toBe("line 1");
    expect(resultLines[DEFAULT_READ_LINES - 1]).toBe(
      `line ${DEFAULT_READ_LINES}`,
    );
  });

  it("returns full content without truncation when file is within default bound", async () => {
    const total = 50;
    const lines = Array.from({ length: total }, (_, i) => `line ${i + 1}`);
    const { service } = createService(lines.join("\n"));

    const slice = await service.readText(actor, projectId, "src/small.ts");
    expect(slice.start_line).toBe(1);
    expect(slice.end_line).toBe(total);
    expect(slice.total_lines).toBe(total);
    expect(slice.truncated).toBe(false);
    expect(slice.content).toBe(lines.join("\n"));
  });

  it("supports explicit start_line and end_line range continuation", async () => {
    const total = 1000;
    const lines = Array.from({ length: total }, (_, i) => `line ${i + 1}`);
    const { service } = createService(lines.join("\n"));

    const slice = await service.readText(actor, projectId, "src/large.ts", {
      start_line: 501,
      end_line: 700,
    });
    expect(slice.start_line).toBe(501);
    expect(slice.end_line).toBe(700);
    expect(slice.total_lines).toBe(total);
    expect(slice.truncated).toBe(true);

    const resultLines = slice.content.split("\n");
    expect(resultLines.length).toBe(200);
    expect(resultLines[0]).toBe("line 501");
    expect(resultLines[199]).toBe("line 700");
  });

  it("handles empty files gracefully", async () => {
    const { service } = createService("");

    const slice = await service.readText(actor, projectId, "src/empty.txt");
    expect(slice.start_line).toBe(1);
    expect(slice.end_line).toBe(0);
    expect(slice.total_lines).toBe(0);
    expect(slice.truncated).toBe(false);
    expect(slice.content).toBe("");
  });

  it("returns empty content if start_line exceeds total_lines", async () => {
    const lines = ["line 1", "line 2"];
    const { service } = createService(lines.join("\n"));

    const slice = await service.readText(actor, projectId, "src/short.ts", {
      start_line: 10,
    });
    expect(slice.start_line).toBe(10);
    expect(slice.end_line).toBe(2);
    expect(slice.total_lines).toBe(2);
    expect(slice.truncated).toBe(false);
    expect(slice.content).toBe("");
  });

  it("rejects invalid range where end_line < start_line", async () => {
    const { service } = createService("line 1\nline 2");
    await expect(
      service.readText(actor, projectId, "src/test.ts", {
        start_line: 10,
        end_line: 5,
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
  });

  it("rejects start_line < 1", async () => {
    const { service } = createService("line 1\nline 2");
    await expect(
      service.readText(actor, projectId, "src/test.ts", {
        start_line: 0,
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
  });

  it("rejects non-UTF8 binary data", async () => {
    // 0xff 0xff is invalid UTF-8 sequence
    const invalidUtf8 = new Uint8Array([0xff, 0xff, 0x00]);
    const { service } = createService(invalidUtf8);
    await expect(
      service.readText(actor, projectId, "src/binary.bin"),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
  });
});
