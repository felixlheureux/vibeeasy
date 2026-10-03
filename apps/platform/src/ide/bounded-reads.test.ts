import { DEFAULT_READ_LINES } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { HeadlessIdeService } from "./service.js";

describe("HeadlessIdeService bounded reads", () => {
  const actor = { userId: "user-1" };
  const projectId = "prj_01m39z16jyecrtbqaa3803s7gj";

  function createMockService(fileContent: string | Uint8Array) {
    const bytes =
      typeof fileContent === "string"
        ? new TextEncoder().encode(fileContent)
        : fileContent;

    const mockProjects = {
      getAuthorizedProject: vi.fn().mockResolvedValue({
        id: "01933f7b-687e-7c59-a29d-54188078f111",
        publicId: projectId,
        workspaceId: "01933f7b-687e-7c59-a29d-54188078f222",
        name: "Test",
        slug: "test",
      }),
      getAuthorizedActiveProject: vi.fn().mockResolvedValue({
        id: "01933f7b-687e-7c59-a29d-54188078f111",
        publicId: projectId,
        workspaceId: "01933f7b-687e-7c59-a29d-54188078f222",
        name: "Test",
        slug: "test",
      }),
      get: vi.fn().mockResolvedValue({
        id: projectId,
        object: "project",
        name: "Test",
        slug: "test",
      }),
    };

    const mockDb = {
      update: () => ({
        set: () => ({ where: () => ({ returning: () => [] }) }),
      }),
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: () => ({ limit: () => [] }),
            limit: () => [
              {
                fullName: "vibeeasy/project-test",
                branch: "vibeeasy/dev",
                providerRepositoryNumber: 12345,
              },
            ],
          }),
        }),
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
          rejectSettled: (error: unknown): never => {
            throw error;
          },
        }),
    };
    const previewIssuer = {
      issuePreviewUrl: async (_projectId: string) =>
        "https://example.com/preview",
    };

    const service = new HeadlessIdeService(
      mockDb as never,
      mockProjects as never,
      mockRuntime as never,
      coordinator,
      previewIssuer,
    );

    return { service, mockRuntime };
  }

  it("bounds a large file to DEFAULT_READ_LINES by default", async () => {
    const total = 750;
    const lines = Array.from({ length: total }, (_, i) => `line ${i + 1}`);
    const { service } = createMockService(lines.join("\n"));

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
    const { service } = createMockService(lines.join("\n"));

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
    const { service } = createMockService(lines.join("\n"));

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
    const { service } = createMockService("");

    const slice = await service.readText(actor, projectId, "src/empty.txt");
    expect(slice.start_line).toBe(1);
    expect(slice.end_line).toBe(0);
    expect(slice.total_lines).toBe(0);
    expect(slice.truncated).toBe(false);
    expect(slice.content).toBe("");
  });

  it("returns empty content if start_line exceeds total_lines", async () => {
    const lines = ["line 1", "line 2"];
    const { service } = createMockService(lines.join("\n"));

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
    const { service } = createMockService("line 1\nline 2");
    await expect(
      service.readText(actor, projectId, "src/test.ts", {
        start_line: 10,
        end_line: 5,
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
  });

  it("rejects start_line < 1", async () => {
    const { service } = createMockService("line 1\nline 2");
    await expect(
      service.readText(actor, projectId, "src/test.ts", {
        start_line: 0,
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
  });

  it("rejects non-UTF8 binary data", async () => {
    // 0xff 0xff is invalid UTF-8 sequence
    const invalidUtf8 = new Uint8Array([0xff, 0xff, 0x00]);
    const { service } = createMockService(invalidUtf8);
    await expect(
      service.readText(actor, projectId, "src/binary.bin"),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
  });
});
