import { formatProjectId } from "@vibeeasy/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: { user: { id: "user-1" } } as { user: { id: string } } | null,
  ensure: vi.fn(),
  previewStart: vi.fn(),
  exec: vi.fn(),
  checkpoint: vi.fn(),
  readFile: vi.fn(),
  readImage: vi.fn(),
  writeFile: vi.fn(),
  editFile: vi.fn(),
  listFiles: vi.fn(),
  logs: vi.fn(),
  processes: vi.fn(),
}));

vi.mock("@vibeeasy/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vibeeasy/db")>()),
  createDb: () => ({ $client: { end: async () => {} } }),
}));
vi.mock("./service.js", () => ({
  HeadlessIdeService: class {
    ensure = mocks.ensure;
    previewStart = mocks.previewStart;
    exec = mocks.exec;
    checkpoint = mocks.checkpoint;
    readFile = mocks.readFile;
    readImage = mocks.readImage;
    writeFile = mocks.writeFile;
    editFile = mocks.editFile;
    listFiles = mocks.listFiles;
    logs = mocks.logs;
    processes = mocks.processes;
  },
}));

import { VibeEasyError } from "../errors.js";
import app from "../index.js";

const projectId = formatProjectId("019a1234-5678-7000-8000-000000000001");
const path = `/v1/projects/${projectId}/workspace`;
const request = (suffix: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  if (!headers.has("Cookie")) {
    headers.set("Cookie", "better-auth.session_token=mock-token");
  }
  return app.request(
    `https://api.vibeeasy.dev${path}${suffix}`,
    { ...init, headers },
    {
      AUTH: {
        fetch: async () =>
          new Response(
            JSON.stringify(mocks.session ? { user: mocks.session.user } : null),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
      },
    } as never,
  );
};

describe("workspace REST surface", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session = { user: { id: "user-1" } };
    mocks.exec.mockResolvedValue({
      exit_code: 0,
      stdout: "ok",
      stderr: "",
      timed_out: false,
      truncated: false,
      execution_outcome: "completed",
    });
    mocks.checkpoint.mockResolvedValue({
      commit_sha: "a".repeat(40),
      branch: "vibeeasy/dev",
      deployment: {
        deployment_id: "dep_01m39z16jyecrtbqaa3803s7gj",
        status: "queued",
        handoff: "pending",
      },
    });
    mocks.readFile.mockResolvedValue(new TextEncoder().encode("hello"));
    mocks.listFiles.mockResolvedValue({
      files: [{ path: "a.txt", is_dir: false, size: 5 }],
      truncated: false,
    });
    mocks.logs.mockResolvedValue({
      stdout: "log",
      stderr: "",
      truncated: false,
      status: "running",
    });
    mocks.processes.mockResolvedValue([
      {
        state: "running",
        command: ["pnpm"],
        cwd: "/workspace/project",
      },
    ]);
  });

  it.each([
    undefined,
    {},
    { start_development_process: false },
    { start_development_process: true },
  ])(
    "decodes ensure startup intent through the canonical schema: %j",
    async (body) => {
      const result = {
        workspace: { status: "ready" },
        development_process: { status: "not_running" },
        preview: {
          status: "unavailable",
          reason: "development_process_not_running",
        },
        preview_start: { status: "available", reason: "none" },
      };
      mocks.ensure.mockResolvedValueOnce(result);
      const response = await request("/ensure", {
        method: "POST",
        headers: { "Idempotency-Key": "ensure-fixture" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(result);
      expect(mocks.ensure).toHaveBeenCalledWith(
        { userId: "user-1" },
        projectId,
        body?.start_development_process ?? false,
      );
    },
  );

  it.each([
    "null",
    "[]",
    "{",
    '{"start_development_process":"true"}',
    '{"command":"pnpm dev"}',
  ])("rejects invalid ensure body before service work: %s", async (body) => {
    const response = await request("/ensure", {
      method: "POST",
      headers: { "Idempotency-Key": "ensure-fixture" },
      body,
    });
    expect(response.status).toBe(400);
    expect(mocks.ensure).not.toHaveBeenCalled();
  });

  it("projects the safe database-capability recovery error through REST", async () => {
    mocks.checkpoint.mockRejectedValueOnce(
      new VibeEasyError("project.database_not_enabled"),
    );
    const response = await request("/checkpoint", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "project.database_not_enabled",
      detail: expect.stringContaining(
        "If this Project contains docs/database.md, read it before",
      ),
      retry: "after_user_action",
      next_action: "enable_project_database",
    });
  });

  it.each([
    "workspace.source_continuity_unknown",
    "workspace.checkpoint_completion_unknown",
  ] as const)(
    "projects %s through checkpoint REST without private evidence",
    async (code) => {
      mocks.checkpoint.mockRejectedValueOnce(
        new VibeEasyError(code, {
          cause: new Error("private-source-generation-token"),
        }),
      );
      const response = await request("/checkpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      expect(response.status).toBe(
        code === "workspace.source_continuity_unknown" ? 409 : 504,
      );
      const problem = await response.json();
      expect(problem).toMatchObject({ code, retry: "inspect_first" });
      expect(JSON.stringify(problem)).not.toContain(
        "private-source-generation-token",
      );
    },
  );

  it("requires authentication before calling the IDE service", async () => {
    mocks.session = null;
    const response = await request("/exec", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ argv: ["echo"] }),
    });
    expect(response.status).toBe(401);
    expect(mocks.exec).not.toHaveBeenCalled();
  });

  it.each([
    { suffix: "/exec", method: "POST", body: { argv: [] } },
    { suffix: "/exec", method: "POST", body: { argv: ["echo", 3] } },
    { suffix: "/exec", method: "POST", body: { argv: ["echo"], cwd: "/tmp" } },
    {
      suffix: "/checkpoint",
      method: "POST",
      body: { message: "x".repeat(501) },
    },
  ])("rejects invalid $suffix input", async ({ suffix, method, body }) => {
    const response = await request(suffix, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "request.validation_failed",
    });
    expect(response.headers.get("Request-Id")).toMatch(/^req_/);
  });

  it("invokes the IDE service and maps results without provider identities", async () => {
    const exec = await request("/exec", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ argv: ["echo", "ok"] }),
    });
    expect(exec.status).toBe(200);
    expect(mocks.exec).toHaveBeenCalledWith({ userId: "user-1" }, projectId, [
      "echo",
      "ok",
    ]);
    expect(await exec.json()).toMatchObject({ execution_outcome: "completed" });

    const checkpoint = await request("/checkpoint", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "save" }),
    });
    expect(checkpoint.status).toBe(200);
    expect(mocks.checkpoint).toHaveBeenCalledWith(
      { userId: "user-1" },
      projectId,
      "save",
    );
    expect(await checkpoint.json()).toEqual({
      checkpointed: true,
      deployment: {
        deployment_id: "dep_01m39z16jyecrtbqaa3803s7gj",
        status: "queued",
        handoff: "pending",
      },
    });

    const file = await request("/files?path=a.txt");
    expect(await file.text()).toBe("hello");
    expect(mocks.readFile).toHaveBeenCalledWith(
      { userId: "user-1" },
      projectId,
      "a.txt",
    );

    const listing = await request("/files/list?path=src");
    expect(await listing.json()).toEqual({
      files: [{ path: "a.txt", is_dir: false, size: 5 }],
      truncated: false,
    });
    expect(mocks.listFiles).toHaveBeenCalledWith(
      { userId: "user-1" },
      projectId,
      "src",
    );

    expect(await (await request("/logs")).json()).toEqual({
      stdout: "log",
      stderr: "",
      truncated: false,
      status: "running",
    });
    expect(await (await request("/processes")).json()).toEqual({
      processes: [
        { state: "running", command: ["pnpm"], cwd: "/workspace/project" },
      ],
    });
  });

  it("returns an explicit unknown execution outcome after timeout", async () => {
    mocks.exec.mockResolvedValueOnce({
      exit_code: -1,
      stdout: "",
      stderr: "Command timed out",
      timed_out: true,
      truncated: false,
      execution_outcome: "unknown",
    });
    const response = await request("/exec", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ argv: ["sleep", "60"] }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      timed_out: true,
      execution_outcome: "unknown",
    });
  });

  it("bounds file uploads even without a Content-Length header", async () => {
    const response = await request("/files?path=a.txt", {
      method: "PUT",
      body: new Uint8Array(1024 * 1024 + 1),
    });
    expect(response.status).toBe(400);
    expect(mocks.writeFile).not.toHaveBeenCalled();
    const valid = await request("/files?path=a.txt", {
      method: "PUT",
      body: "hello",
    });
    expect(valid.status).toBe(204);
    expect(mocks.writeFile).toHaveBeenCalledWith(
      { userId: "user-1" },
      projectId,
      "a.txt",
      new TextEncoder().encode("hello"),
    );
  });

  it("requires a path for file reads and writes", async () => {
    expect((await request("/files")).status).toBe(400);
    expect(
      (await request("/files", { method: "PUT", body: "hello" })).status,
    ).toBe(400);
  });

  it("bounds file downloads", async () => {
    mocks.readFile.mockResolvedValueOnce(new Uint8Array(1024 * 1024 + 1));
    const response = await request("/files?path=large.bin");
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "request.validation_failed",
    });
  });

  it("edits a file via PATCH /files", async () => {
    mocks.editFile.mockResolvedValueOnce({
      path: "src/index.ts",
      replacements: 1,
      changed: true,
    });

    const response = await request("/files", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: "src/index.ts",
        old_text: "const a = 1;",
        new_text: "const a = 2;",
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      path: "src/index.ts",
      replacements: 1,
      changed: true,
    });
    expect(mocks.editFile).toHaveBeenCalledWith(
      { userId: "user-1" },
      projectId,
      {
        path: "src/index.ts",
        old_text: "const a = 1;",
        new_text: "const a = 2;",
        replace_all: false,
      },
    );
  });
});

it("preserves listing truncation and root omission through REST", async () => {
  mocks.listFiles.mockResolvedValueOnce({ files: [], truncated: true });
  const response = await request("/files/list");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ files: [], truncated: true });
  expect(mocks.listFiles).toHaveBeenLastCalledWith(
    { userId: "user-1" },
    projectId,
    undefined,
  );
});

it("serves verification bytes privately and validates image paths before the IDE", async () => {
  const bytes = new Uint8Array([1, 2, 3]);
  mocks.readImage.mockResolvedValue({
    bytes,
    path: "run/result.png",
    mime_type: "image/png",
    width: 1280,
    height: 720,
  });
  const response = await request("/read_image?path=run/result.png");
  expect(response.status).toBe(200);
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  expect(response.headers.get("Content-Type")).toBe("image/png");
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("X-Image-Width")).toBe("1280");
  expect(response.headers.get("X-Image-Height")).toBe("720");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  for (const path of [
    "../project/secret",
    "/etc/shadow",
    "https://example.com/a.png",
    "a/../b.png",
    "a\\b.png",
  ]) {
    mocks.readImage.mockClear();
    expect(
      (await request(`/read_image?path=${encodeURIComponent(path)}`)).status,
    ).toBe(400);
    expect(mocks.readImage).not.toHaveBeenCalled();
  }
  mocks.readImage.mockRejectedValueOnce(
    new VibeEasyError("workspace.file_not_found"),
  );
  expect((await request("/read_image?path=absent.png")).status).toBe(404);
  mocks.session = null;
  mocks.readImage.mockClear();
  expect((await request("/read_image?path=run/result.png")).status).toBe(401);
  expect(mocks.readImage).not.toHaveBeenCalled();
});

it("decodes human preview startup and validates its private result", async () => {
  mocks.session = { user: { id: "user-1" } };
  mocks.previewStart.mockResolvedValueOnce({
    preview_url: "https://preview.example/s/private",
  });
  const response = await request("/preview-start", {
    method: "POST",
    headers: { Origin: "https://api.vibeeasy.dev" },
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({
    preview_url: "https://preview.example/s/private",
  });
  expect(mocks.previewStart).toHaveBeenLastCalledWith(
    { userId: "user-1" },
    projectId,
  );
  mocks.previewStart.mockResolvedValueOnce({
    preview_url: "http://invalid.example/s/token",
  });
  const invalid = await request("/preview-start", {
    method: "POST",
    headers: { Origin: "https://api.vibeeasy.dev" },
  });
  expect(invalid.status).toBe(500);
  expect(await invalid.text()).not.toContain("invalid.example");
  expect(invalid.headers.get("Cache-Control")).toBe("no-store");
});

it.each([
  "null",
  "[]",
  "{",
  '{"wake":true}',
  '{"port":5173}',
  '{"start_development_process":true}',
])("rejects preview startup overrides: %s", async (body) => {
  mocks.previewStart.mockClear();
  const response = await request("/preview-start", {
    method: "POST",
    headers: { Origin: "https://api.vibeeasy.dev" },
    body,
  });
  expect(response.status).toBe(400);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(mocks.previewStart).not.toHaveBeenCalled();
});

it("preserves inspect-first preview startup errors without replay or private causes", async () => {
  mocks.previewStart.mockClear();
  mocks.previewStart.mockRejectedValueOnce(
    new VibeEasyError("workspace.outcome_unknown", {
      cause: new Error("private-generation"),
    }),
  );
  const response = await request("/preview-start", {
    method: "POST",
    headers: { Origin: "https://api.vibeeasy.dev" },
  });
  expect(response.status).toBe(504);
  const problem = await response.json();
  expect(problem).toMatchObject({
    code: "workspace.outcome_unknown",
    retry: "inspect_first",
  });
  expect(JSON.stringify(problem)).not.toContain("private-generation");
  expect(mocks.previewStart).toHaveBeenCalledOnce();
});
