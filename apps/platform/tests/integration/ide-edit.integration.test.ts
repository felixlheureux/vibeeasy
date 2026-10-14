import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { MAX_FILE_BYTES, newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { VibeEasyError } from "../../src/errors.js";
import { AdmittedIdeOperations } from "../../src/ide/admitted-operations.js";
import {
  type SourceGenerationLease,
  withProjectLease,
} from "../../src/ide/coordinator-client.js";
import { requireProjectOperation } from "../../src/ide/project-operation.js";
import {
  acquireLease,
  emptyState,
  heartbeatLease,
  releaseLease,
} from "../../src/sandbox/coordinator-lease.js";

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

describe("HeadlessIdeService editFile", () => {
  const actor = { userId: "usr_01933f7b687e7c59a29d54188078f111" };
  const projectId = "prj_01m39z16jyecrtbqaa3803s7gj";

  function createService(
    initialContent: string | Uint8Array,
    codeIntelligence?: unknown,
  ) {
    let currentBytes =
      typeof initialContent === "string"
        ? new TextEncoder().encode(initialContent)
        : initialContent;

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

    const writtenFiles: { path: string; bytes: Uint8Array }[] = [];

    const mockRuntime = {
      readFile: vi.fn().mockImplementation(async () => currentBytes),
      writeFile: vi
        .fn()
        .mockImplementation(async (_projectId, _source, path, bytes) => {
          writtenFiles.push({ path, bytes });
          currentBytes = bytes;
        }),
      inspect: vi.fn(),
      ensure: vi.fn(),
      checkpoint: vi.fn(),
      exec: vi.fn(),
      listFiles: vi.fn(),
      logs: vi.fn(),
      processes: vi.fn(),
    };

    const leaseAcquisitions: string[] = [];
    let sourceGeneration = 0;
    let leaseState = emptyState();
    let leaseClock = 0;
    const effects = new Map<string, string>();
    const stub = {
      queueEpoch: async () => ({ epoch: 0, now: Date.now() }),
      acquire: async (ticket: string) => {
        const transition = acquireLease(leaseState, ticket, leaseClock, () =>
          crypto.randomUUID(),
        );
        leaseState = transition.state;
        return transition.result;
      },
      admitEffect: async (token: string, id: string) => {
        if (leaseState.active?.token !== token || effects.has(id)) return false;
        effects.set(id, token);
        return true;
      },
      settleEffect: async (token: string, id: string) => {
        if (effects.get(id) !== token) return false;
        effects.delete(id);
        return true;
      },
      release: vi.fn(async (token: string) => {
        if (effects.size) return false;
        const transition = releaseLease(leaseState, token, leaseClock);
        leaseState = transition.state;
        return transition.released;
      }),
      completion: async (token: string, epoch: number) =>
        leaseState.completion?.token === token &&
        leaseState.completion.epoch === epoch,
      heartbeat: async (token: string) => {
        const transition = heartbeatLease(leaseState, token, leaseClock);
        leaseState = transition.state;
        return transition.heartbeated;
      },
      sourceGeneration: async () => sourceGeneration,
      advanceSourceGeneration: async () => ++sourceGeneration,
    };
    const namespace = { idFromName: () => "id", get: () => stub };
    const coordinator = {
      withProjectLease: async <T>(
        leaseProjectId: string,
        action: (lease: SourceGenerationLease) => Promise<T>,
      ) => {
        leaseAcquisitions.push(leaseProjectId);
        return withProjectLease(namespace as never, leaseProjectId, action);
      },
    };

    const previewIssuer = {
      issuePreviewUrl: vi
        .fn()
        .mockResolvedValue("https://preview.vibeeasy.dev"),
    };

    const telemetryInfo = vi.fn();
    const telemetry = { child: () => ({ info: telemetryInfo }) };
    const service = new AdmittedIdeOperations(
      db,
      mockProjects as never,
      mockRuntime as never,
      coordinator,
      previewIssuer,
      telemetry as never,
      undefined,
      undefined,
      codeIntelligence as never,
    );

    return {
      telemetryInfo,
      service,
      stub,
      getLeaseState: () => leaseState,
      advanceLeaseClock: (ms: number) => {
        leaseClock += ms;
      },
      mockRuntime,
      writtenFiles,
      leaseAcquisitions,
      getSourceGeneration: () => sourceGeneration,
      getWrittenText: () => {
        const last = writtenFiles[writtenFiles.length - 1];
        return last ? new TextDecoder().decode(last.bytes) : null;
      },
      getWrittenBytes: () => {
        const last = writtenFiles[writtenFiles.length - 1];
        return last ? last.bytes : null;
      },
    };
  }
  it.each([
    ["missing", "edit.context_not_found"],
    ["repeat", "edit.context_ambiguous"],
  ])(
    "settles %s without expiring unsaved source into recycle",
    async (old_text, code) => {
      const content = "unsaved marker repeat repeat";
      const {
        service,
        stub,
        mockRuntime,
        getLeaseState,
        getSourceGeneration,
        advanceLeaseClock,
      } = createService(content);
      await expect(
        service.editFile(actor, projectId, {
          path: "index.ts",
          old_text,
          new_text: "replacement",
        }),
      ).rejects.toMatchObject({ code, definition: { retry: "inspect_first" } });
      expect(getLeaseState()).toMatchObject({
        active: null,
        needsRecycle: false,
      });
      expect(getSourceGeneration()).toBe(0);
      expect(mockRuntime.writeFile).not.toHaveBeenCalled();
      expect(
        new TextDecoder().decode(
          await service.readFile(actor, projectId, "index.ts"),
        ),
      ).toBe(content);
      advanceLeaseClock(DEFAULT_RUNTIME_CONFIG.coordinator.leaseDurationMs + 1);
      expect(
        new TextDecoder().decode(
          await service.readFile(actor, projectId, "index.ts"),
        ),
      ).toBe(content);
      expect(getLeaseState()).toMatchObject({
        active: null,
        needsRecycle: false,
      });
      expect(
        await service.editFile(actor, projectId, {
          path: "index.ts",
          old_text: "unsaved",
          new_text: "unsaved",
        }),
      ).toMatchObject({ changed: false });
      expect(getSourceGeneration()).toBe(0);
      expect(stub.release).toHaveBeenCalledTimes(4);
    },
  );

  it.each(["read", "write"])(
    "retains ownership for an unresolved %s even with a domain-shaped error",
    async (stage) => {
      const { service, mockRuntime, getLeaseState } =
        createService("unsaved marker");
      const error = new VibeEasyError("request.validation_failed");
      const unresolved = () =>
        requireProjectOperation(internalId).effect("compute", async () => {
          throw error;
        });
      if (stage === "read") mockRuntime.readFile.mockImplementation(unresolved);
      else mockRuntime.writeFile.mockImplementation(unresolved);
      await expect(
        service.editFile(actor, projectId, {
          path: "index.ts",
          old_text: "marker",
          new_text: "changed",
        }),
      ).rejects.toBe(error);
      expect(getLeaseState().active).not.toBeNull();
    },
  );

  it.each(["completed", "unknown"] as const)(
    "preserves %s command outcome and its ownership protection",
    async (execution_outcome) => {
      const { service, mockRuntime, getLeaseState, telemetryInfo, stub } =
        createService("unsaved marker");
      const result = {
        exit_code: execution_outcome === "completed" ? 1 : 0,
        stdout: "",
        stderr: "",
        truncated: false,
        timed_out: false,
        execution_outcome,
      };
      mockRuntime.exec.mockImplementation(async () => {
        const operation = requireProjectOperation(internalId);
        const id = crypto.randomUUID();
        expect(await stub.admitEffect(operation.token, id)).toBe(true);
        if (execution_outcome === "completed")
          expect(await stub.settleEffect(operation.token, id)).toBe(true);
        return result;
      });
      expect(await service.exec(actor, projectId, ["test-command"])).toEqual(
        result,
      );
      expect(telemetryInfo).toHaveBeenCalledWith(
        "workspace.exec",
        expect.objectContaining({
          outcome: execution_outcome === "unknown" ? "unknown" : "failed",
        }),
      );
      if (execution_outcome === "unknown")
        expect(getLeaseState().active).not.toBeNull();
      else
        expect(getLeaseState()).toMatchObject({
          active: null,
          needsRecycle: false,
        });
    },
  );

  it("passes the acknowledged source generation to immediate diagnostics after edit and fix", async () => {
    const observed: number[] = [];
    const codeIntelligence = {
      diagnostics: vi.fn(
        async (
          _id: string,
          _source: unknown,
          scope: string,
          generation: number,
        ) => {
          observed.push(generation);
          return {
            scope,
            source_generation: generation,
            diagnostics: [],
            scanned_files: 1,
            truncated: false,
          };
        },
      ),
    };
    const { service, getSourceGeneration } = createService(
      "const value: number = 1;",
      codeIntelligence,
    );
    await service.editFile(actor, projectId, {
      path: "index.ts",
      old_text: "= 1",
      new_text: '= "wrong"',
    });
    expect(
      (await service.diagnostics(actor, projectId)).source_generation,
    ).toBe(1);
    await service.editFile(actor, projectId, {
      path: "index.ts",
      old_text: '= "wrong"',
      new_text: "= 2",
    });
    expect(
      (await service.diagnostics(actor, projectId)).source_generation,
    ).toBe(2);
    expect(observed).toEqual([1, 2]);
    expect(getSourceGeneration()).toBe(2);
  });

  it("passes one current generation to every semantic read", async () => {
    const locations = { locations: [], truncated: false, external_omitted: 0 };
    const outline = { path: "index.ts", symbols: [], truncated: false };
    const codeIntelligence = {
      outline: vi.fn(async (..._args: unknown[]) => outline),
      definition: vi.fn(async (..._args: unknown[]) => locations),
      references: vi.fn(async (..._args: unknown[]) => locations),
      diagnostics: vi.fn(
        async (
          _id: string,
          _source: unknown,
          scope: string,
          generation: number,
        ) => ({
          scope,
          source_generation: generation,
          diagnostics: [],
          scanned_files: 0,
          truncated: false,
        }),
      ),
    };
    const { service } = createService(
      "export const value = 1;",
      codeIntelligence,
    );
    await service.editFile(actor, projectId, {
      path: "index.ts",
      old_text: "= 1",
      new_text: "= 2",
    });
    await service.outline(actor, projectId, "index.ts");
    await service.definition(actor, projectId, "index.ts", 1, 14);
    await service.references(actor, projectId, "index.ts", 1, 14);
    await service.diagnostics(actor, projectId);
    expect(codeIntelligence.outline.mock.calls[0]?.[3]).toBe(1);
    expect(codeIntelligence.definition.mock.calls[0]?.[5]).toBe(1);
    expect(codeIntelligence.references.mock.calls[0]?.[5]).toBe(1);
    expect(codeIntelligence.diagnostics.mock.calls[0]?.[3]).toBe(1);
  });

  it("serializes semantic preparation and the query against source writes", async () => {
    let entered!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const codeIntelligence = {
      diagnostics: async () => {
        entered();
        await hold;
        return {
          scope: "changed",
          source_generation: 0,
          diagnostics: [],
          scanned_files: 1,
          truncated: false,
        };
      },
    };
    const { service, writtenFiles } = createService(
      "const value = 1;",
      codeIntelligence,
    );
    const pending = service.diagnostics(actor, projectId);
    await started;
    const edit = service.editFile(actor, projectId, {
      path: "index.ts",
      old_text: "= 1",
      new_text: "= 2",
    });
    await Promise.resolve();
    expect(writtenFiles).toHaveLength(0);
    release();
    await expect(pending).resolves.toMatchObject({ source_generation: 0 });
    await expect(edit).resolves.toMatchObject({ changed: true });
  });

  // 1. unique one-line replacement
  it("performs unique one-line replacement", async () => {
    const { service, writtenFiles, getWrittenText } = createService(
      "const a = 1;\nconst b = 2;\n",
    );

    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "const a = 1;",
      new_text: "const a = 100;",
    });

    expect(result).toEqual({
      path: "src/index.ts",
      replacements: 1,
      changed: true,
    });
    expect(writtenFiles.length).toBe(1);
    expect(getWrittenText()).toBe("const a = 100;\nconst b = 2;\n");
  });

  // 2. multiline replacement
  it("performs multiline replacement", async () => {
    const { service, getWrittenText } = createService(
      "function test() {\n  const x = 1;\n  return x;\n}\n",
    );

    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "  const x = 1;\n  return x;",
      new_text: "  const x = 2;\n  const y = 3;\n  return x + y;",
    });

    expect(result).toEqual({
      path: "src/index.ts",
      replacements: 1,
      changed: true,
    });
    expect(getWrittenText()).toBe(
      "function test() {\n  const x = 2;\n  const y = 3;\n  return x + y;\n}\n",
    );
  });

  // 3. deletion via new_text=""
  it("deletes text when new_text is empty string", async () => {
    const { service, getWrittenText } = createService(
      "line1\nREMOVE_ME\nline2\n",
    );

    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "REMOVE_ME\n",
      new_text: "",
    });

    expect(result).toEqual({
      path: "src/index.ts",
      replacements: 1,
      changed: true,
    });
    expect(getWrittenText()).toBe("line1\nline2\n");
  });

  // 4. replace_all
  it("replaces all occurrences when replace_all is true", async () => {
    const { service, getWrittenText } = createService("foo and foo and foo");

    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "foo",
      new_text: "bar",
      replace_all: true,
    });

    expect(result).toEqual({
      path: "src/index.ts",
      replacements: 3,
      changed: true,
    });
    expect(getWrittenText()).toBe("bar and bar and bar");
  });

  // 5. zero-match conflict (edit.context_not_found)
  it("throws edit.context_not_found when old_text does not match", async () => {
    const { service, writtenFiles } = createService("const x = 1;\n");

    await expect(
      service.editFile(actor, projectId, {
        path: "src/index.ts",
        old_text: "const missing = 2;",
        new_text: "const present = 2;",
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "edit.context_not_found",
        safeDetails: { path: "src/index.ts" },
      }),
    );

    expect(writtenFiles.length).toBe(0);
  });

  // 6. multiple-match conflict (edit.context_ambiguous)
  it("throws edit.context_ambiguous when multiple matches exist and replace_all is false", async () => {
    const { service, writtenFiles } = createService("item\nitem\nitem\n");

    await expect(
      service.editFile(actor, projectId, {
        path: "src/index.ts",
        old_text: "item",
        new_text: "thing",
        replace_all: false,
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "edit.context_ambiguous",
        safeDetails: { path: "src/index.ts", match_count: 3 },
      }),
    );

    expect(writtenFiles.length).toBe(0);
  });

  // 7. old==new no-op
  it("returns replacements: 0, changed: false without writing file when old_text === new_text", async () => {
    const { service, writtenFiles } = createService("const a = 1;\n");

    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "const a = 1;",
      new_text: "const a = 1;",
    });

    expect(result).toEqual({
      path: "src/index.ts",
      replacements: 0,
      changed: false,
    });
    expect(writtenFiles.length).toBe(0);

    // But fails if context not found
    await expect(
      service.editFile(actor, projectId, {
        path: "src/index.ts",
        old_text: "missing",
        new_text: "missing",
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "edit.context_not_found",
      }),
    );
  });

  // 8. literal $* patterns ($&, $', $`, backticks, backslashes, template strings ${foo})
  it("treats replacement text strictly literal without interpreting $ patterns", async () => {
    const { service, getWrittenText } = createService(
      "const template = 'PLACEHOLDER';\n",
    );

    // biome-ignore lint/suspicious/noTemplateCurlyInString: intentionally testing literal template placeholder in source
    const replacement = "`hello ${name}` and $& and $' and $` and \\n and \\\\";
    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "'PLACEHOLDER'",
      new_text: replacement,
    });

    expect(result.changed).toBe(true);
    expect(getWrittenText()).toBe(`const template = ${replacement};\n`);
  });

  // 9. Unicode exact-match behavior with no normalization
  it("treats Unicode strictly literal without NFC/NFD normalization", async () => {
    // NFC 'é' is \u00e9 (1 codepoint, 2 UTF-8 bytes)
    // NFD 'é' is 'e' + \u0301 (2 codepoints, 3 UTF-8 bytes)
    const nfcContent = "const caf\u00e9 = true;\n";
    const nfdSearch = "caf" + "e\u0301";

    const { service } = createService(nfcContent);

    // Searching NFD in NFC content must NOT match (zero normalization)
    await expect(
      service.editFile(actor, projectId, {
        path: "src/index.ts",
        old_text: nfdSearch,
        new_text: "cafe",
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "edit.context_not_found",
      }),
    );

    // Exact NFC search matches
    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "caf\u00e9",
      new_text: "coffee",
    });
    expect(result.changed).toBe(true);
  });

  // 10. CRLF preservation
  it("preserves CRLF line endings without converting to LF", async () => {
    const crlfContent = "line1\r\nline2\r\nline3\r\n";
    const { service, getWrittenText } = createService(crlfContent);

    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "line2",
      new_text: "line2_updated",
    });

    expect(result.changed).toBe(true);
    expect(getWrittenText()).toBe("line1\r\nline2_updated\r\nline3\r\n");
  });

  // 11. BOM preservation
  it("preserves UTF-8 BOM prefix when present", async () => {
    const rawText = "const a = 1;\n";
    const textBytes = new TextEncoder().encode(rawText);
    const withBom = new Uint8Array(3 + textBytes.length);
    withBom[0] = 0xef;
    withBom[1] = 0xbb;
    withBom[2] = 0xbf;
    withBom.set(textBytes, 3);

    const { service, getWrittenBytes } = createService(withBom);

    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "const a = 1;",
      new_text: "const a = 2;",
    });

    expect(result.changed).toBe(true);
    const written = getWrittenBytes();
    expect(written).toBeDefined();
    if (!written) throw new Error("Expected written bytes");
    expect(written[0]).toBe(0xef);
    expect(written[1]).toBe(0xbb);
    expect(written[2]).toBe(0xbf);
    const decoded = new TextDecoder().decode(written.subarray(3));
    expect(decoded).toBe("const a = 2;\n");
  });

  // 12. no-final-newline preservation
  it("preserves missing final newline without appending one", async () => {
    const noNewline = "line1\nline2";
    const { service, getWrittenText } = createService(noNewline);

    const result = await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "line2",
      new_text: "line2_updated",
    });

    expect(result.changed).toBe(true);
    expect(getWrittenText()).toBe("line1\nline2_updated");
    expect(getWrittenText()?.endsWith("\n")).toBe(false);
  });

  // 13. resulting-file size limit (MAX_FILE_BYTES)
  it("throws request.validation_failed with fields: ['new_text'] if resulting file exceeds MAX_FILE_BYTES", async () => {
    const { service } = createService("REPLACE_ME");

    const hugeText = "a".repeat(MAX_FILE_BYTES + 10);
    await expect(
      service.editFile(actor, projectId, {
        path: "src/index.ts",
        old_text: "REPLACE_ME",
        new_text: hugeText,
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "request.validation_failed",
        safeDetails: { fields: ["new_text"] },
      }),
    );
  });

  // 14. invalid UTF-8 rejection
  it("throws request.validation_failed when file contains invalid UTF-8 bytes", async () => {
    // Invalid UTF-8 sequence: lone continuation byte 0x80
    const invalidUtf8 = new Uint8Array([0x61, 0x80, 0x62]);
    const { service } = createService(invalidUtf8);

    await expect(
      service.editFile(actor, projectId, {
        path: "src/index.ts",
        old_text: "a",
        new_text: "b",
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "request.validation_failed",
      }),
    );
  });

  // 15. path validation through existing runtime boundary
  it("propagates path validation errors thrown by runtime boundary", async () => {
    const { service, mockRuntime } = createService("test");
    mockRuntime.readFile.mockRejectedValueOnce(
      new VibeEasyError("request.validation_failed"),
    );

    await expect(
      service.editFile(actor, projectId, {
        path: "../secret",
        old_text: "test",
        new_text: "test2",
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "request.validation_failed",
      }),
    );
  });

  // 16. concurrency test proving single lease execution
  it("executes the entire read-match-write operation inside a single coordinator lease", async () => {
    const { service, leaseAcquisitions, mockRuntime } =
      createService("const a = 1;\n");

    let leaseActiveDuringRead = false;
    let leaseActiveDuringWrite = false;

    mockRuntime.readFile.mockImplementation(async () => {
      leaseActiveDuringRead = leaseAcquisitions.length === 1;
      return new TextEncoder().encode("const a = 1;\n");
    });

    mockRuntime.writeFile.mockImplementation(async () => {
      leaseActiveDuringWrite = leaseAcquisitions.length === 1;
    });

    await service.editFile(actor, projectId, {
      path: "src/index.ts",
      old_text: "const a = 1;",
      new_text: "const a = 2;",
    });

    expect(leaseAcquisitions.length).toBe(1);
    expect(leaseActiveDuringRead).toBe(true);
    expect(leaseActiveDuringWrite).toBe(true);
  });

  // 17. rejects non-well-formed Unicode in old_text or new_text
  it("rejects non-well-formed Unicode with request.validation_failed", async () => {
    const { service } = createService("const a = 1;\n");
    const loneSurrogate = "\uD800";

    await expect(
      service.editFile(actor, projectId, {
        path: "src/index.ts",
        old_text: loneSurrogate,
        new_text: "valid",
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "request.validation_failed",
        safeDetails: { fields: ["old_text"] },
      }),
    );

    await expect(
      service.editFile(actor, projectId, {
        path: "src/index.ts",
        old_text: "valid",
        new_text: loneSurrogate,
      }),
    ).rejects.toThrow(
      expect.objectContaining({
        code: "request.validation_failed",
        safeDetails: { fields: ["new_text"] },
      }),
    );
  });
});
