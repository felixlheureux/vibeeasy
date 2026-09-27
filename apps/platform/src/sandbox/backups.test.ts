import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  BackupExpiredError: class BackupExpiredError extends Error {},
  BackupNotFoundError: class BackupNotFoundError extends Error {},
  BackupRestoreError: class BackupRestoreError extends Error {},
}));

import type { Env } from "../env.js";
import { TEMPLATE_BOOTSTRAP_DIR } from "./backup-port.js";
import {
  CloudflareWorkspaceBackupStore,
  type WorkspaceBackupStorageError,
} from "./backups.js";
import { PROJECT_DIR } from "./processes.js";

const id = "01994d36-38ac-7635-a046-dd1943b86d09";
const handle = { version: 1, id };

function store(mode: "local" | "development" = "development") {
  return new CloudflareWorkspaceBackupStore({
    VIBEEASY_ENVIRONMENT: mode,
    RUNTIME_CONFIG: DEFAULT_RUNTIME_CONFIG,
  } as Env);
}

function providerError(name: string) {
  const error = new Error("internal provider detail");
  error.name = name;
  return error;
}

describe("Cloudflare workspace backup boundary", () => {
  it("excludes template Git identity and volatile Vite cache from prepared backups", async () => {
    const createBackup = vi.fn().mockResolvedValue({ id, dir: PROJECT_DIR });
    expect(
      await store().createPreparedTemplate({ createBackup } as never),
    ).toEqual(handle);
    expect(createBackup).toHaveBeenCalledWith({
      dir: PROJECT_DIR,
      ttl: 604_800,
      localBucket: false,
      gitignore: false,
      excludes: [".git", "node_modules/.vite"],
    });
  });
  it("creates and restores through a fixed Project path and explicit TTL", async () => {
    const createBackup = vi.fn().mockResolvedValue({ id, dir: PROJECT_DIR });
    const restoreBackup = vi.fn().mockResolvedValue({
      success: true,
      id,
      dir: PROJECT_DIR,
    });
    expect(await store().create({ createBackup } as never)).toEqual(handle);
    expect(createBackup).toHaveBeenCalledWith({
      dir: PROJECT_DIR,
      ttl: 604_800,
      localBucket: false,
      gitignore: false,
      excludes: ["node_modules/.vite"],
    });
    expect(
      await store().restore(
        { restoreBackup } as never,
        JSON.parse(JSON.stringify(handle)),
      ),
    ).toEqual({ status: "restored" });
    expect(restoreBackup).toHaveBeenCalledWith({
      id,
      dir: PROJECT_DIR,
      localBucket: false,
    });
  });

  it("uses the local R2 binding without accepting a caller-selected restore path", async () => {
    const restoreBackup = vi.fn();
    expect(
      await store("local").restore({ restoreBackup } as never, {
        ...handle,
        dir: "/home/other",
        localBucket: false,
      }),
    ).toEqual({ status: "miss", reason: "invalid" });
    expect(restoreBackup).not.toHaveBeenCalled();
    restoreBackup.mockResolvedValue({ success: true, id, dir: PROJECT_DIR });
    await store("local").restore({ restoreBackup } as never, handle);
    expect(restoreBackup).toHaveBeenCalledWith({
      id,
      dir: PROJECT_DIR,
      localBucket: true,
    });
  });

  it("restores templates only into isolated staging", async () => {
    const restoreBackup = vi.fn().mockResolvedValue({
      success: true,
      id,
      dir: TEMPLATE_BOOTSTRAP_DIR,
    });
    expect(
      await store().restoreTemplate({ restoreBackup } as never, handle),
    ).toEqual({ status: "restored" });
    expect(restoreBackup).toHaveBeenCalledWith({
      id,
      dir: TEMPLATE_BOOTSTRAP_DIR,
      localBucket: false,
    });
  });

  it.each([
    ["BackupNotFoundError", { status: "miss", reason: "missing" }],
    ["BackupExpiredError", { status: "miss", reason: "expired" }],
  ])(
    "classifies %s without returning provider details",
    async (name, expected) => {
      const restoreBackup = vi.fn().mockRejectedValue(providerError(name));
      expect(await store().restore({ restoreBackup } as never, handle)).toEqual(
        expected,
      );
    },
  );

  it("keeps restore failures diagnosable behind a safe backup error", async () => {
    const restoreBackup = vi
      .fn()
      .mockRejectedValue(providerError("BackupRestoreError"));
    await expect(
      store().restore({ restoreBackup } as never, handle),
    ).rejects.toMatchObject({
      name: "WorkspaceBackupStorageError",
      operation: "restore",
      kind: "restore_failed",
    });
  });

  it("classifies an unknown create outcome without retrying", async () => {
    const createBackup = vi
      .fn()
      .mockRejectedValue(providerError("RPCTransportError"));
    await expect(
      store().create({ createBackup } as never),
    ).rejects.toMatchObject({
      name: "WorkspaceBackupStorageError",
      operation: "create",
      kind: "outcome_unknown",
    });
    expect(createBackup).toHaveBeenCalledTimes(1);
  });

  it("preserves unexpected failures for diagnosis", async () => {
    const failure = new Error("connection failed");
    const restoreBackup = vi.fn().mockRejectedValue(failure);
    await expect(
      store().restore({ restoreBackup } as never, handle),
    ).rejects.toMatchObject({
      name: "WorkspaceBackupStorageError",
      operation: "restore",
      kind: "provider_failure",
      cause: failure,
    } satisfies Partial<WorkspaceBackupStorageError>);
  });
});
