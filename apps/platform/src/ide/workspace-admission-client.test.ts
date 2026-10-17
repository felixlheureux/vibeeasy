import { formatExecutionId } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "../errors.js";
import { withWorkspaceMutation } from "./workspace-admission-client.js";

const owner = () => ({
  token: crypto.randomUUID(),
  operationId: crypto.randomUUID(),
  kind: "other" as const,
  epoch: 1,
  physicalGeneration: null,
  executionId: null as string | null,
  nativeActivity: "none" as const,
});
function fixture() {
  const active = owner();
  const stub = {
    claimWorkspaceMutation: vi.fn(async () => ({
      status: "admitted" as const,
      owner: active,
    })),
    currentSourceGeneration: vi.fn(async () => 0),
    advanceSourceGeneration: vi.fn(async () => 1),
    releaseWorkspaceMutation: vi.fn(async () => true),
    inspectWorkspaceCompletion: vi.fn(async () => false),
  };
  const namespace = { getByName: vi.fn(() => stub) };
  return { active, stub, namespace };
}

describe("one-shot workspace submission", () => {
  it("does not claim for an already cancelled submission", async () => {
    const { stub, namespace } = fixture();
    const abort = new AbortController();
    abort.abort();
    await expect(
      withWorkspaceMutation(
        namespace as never,
        crypto.randomUUID(),
        async () => "unexpected",
        abort.signal,
      ),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(stub.claimWorkspaceMutation).not.toHaveBeenCalled();
  });

  it("lets an admitted action settle after its request is cancelled", async () => {
    const { stub, namespace } = fixture();
    const abort = new AbortController();
    await expect(
      withWorkspaceMutation(
        namespace as never,
        crypto.randomUUID(),
        async (control) => {
          abort.abort();
          expect(control.signal.aborted).toBe(false);
          return "settled";
        },
        abort.signal,
      ),
    ).resolves.toBe("settled");
    expect(stub.claimWorkspaceMutation).toHaveBeenCalledOnce();
    expect(stub.releaseWorkspaceMutation).toHaveBeenCalledOnce();
  });

  it("uses one claim and one release for an uncontended mutation", async () => {
    const { active, stub, namespace } = fixture();
    await expect(
      withWorkspaceMutation(
        namespace as never,
        crypto.randomUUID(),
        async (control) => {
          expect(await control.current()).toBe(0);
          expect(await control.advance()).toBe(1);
          return "edited";
        },
      ),
    ).resolves.toBe("edited");
    expect(stub.claimWorkspaceMutation).toHaveBeenCalledExactlyOnceWith(
      "other",
    );
    expect(stub.currentSourceGeneration).toHaveBeenCalledExactlyOnceWith(
      active.token,
    );
    expect(stub.advanceSourceGeneration).toHaveBeenCalledExactlyOnceWith(
      active.token,
    );
    expect(stub.releaseWorkspaceMutation).toHaveBeenCalledExactlyOnceWith(
      active.token,
      active.epoch,
    );
    expect(stub.inspectWorkspaceCompletion).not.toHaveBeenCalled();
  });

  it("reports the exact current operation after one busy admission attempt", async () => {
    const { active, stub, namespace } = fixture();
    const projectId = crypto.randomUUID();
    active.executionId = crypto.randomUUID();
    stub.claimWorkspaceMutation.mockResolvedValue({
      status: "busy",
      owner: active,
    } as never);
    await expect(
      withWorkspaceMutation(
        namespace as never,
        projectId,
        async () => "unexpected",
      ),
    ).rejects.toMatchObject({
      code: "workspace.mutation_busy",
      safeDetails: {
        operation_id: active.operationId,
        execution_id: formatExecutionId(active.executionId, projectId),
        retry_after_ms: 1000,
      },
    });
    expect(stub.claimWorkspaceMutation).toHaveBeenCalledExactlyOnceWith(
      "other",
    );
    expect(stub.releaseWorkspaceMutation).not.toHaveBeenCalled();
  });

  it("releases a known pre-effect failure and preserves the original error", async () => {
    const { active, stub, namespace } = fixture();
    const original = new Error("invalid path before native effect");
    await expect(
      withWorkspaceMutation(
        namespace as never,
        crypto.randomUUID(),
        async () => {
          throw original;
        },
      ),
    ).rejects.toBe(original);
    expect(stub.releaseWorkspaceMutation).toHaveBeenCalledExactlyOnceWith(
      active.token,
      active.epoch,
    );
    expect(stub.inspectWorkspaceCompletion).not.toHaveBeenCalled();
  });

  it("retains the original product error and both cleanup failures", async () => {
    const { stub, namespace } = fixture();
    const original = new VibeEasyError("workspace.unavailable", {
      cause: new Error("native denial"),
    });
    const release = new Error("release response lost");
    const inspection = new Error("completion inspection failed");
    stub.releaseWorkspaceMutation.mockRejectedValue(release);
    stub.inspectWorkspaceCompletion.mockRejectedValue(inspection);
    try {
      await withWorkspaceMutation(
        namespace as never,
        crypto.randomUUID(),
        async () => {
          throw original;
        },
      );
      throw new Error("expected mutation failure");
    } catch (error) {
      expect(error).toMatchObject({ code: original.code, cause: original });
      expect(error).toBeInstanceOf(AggregateError);
      const failures = (error as AggregateError).errors;
      expect(failures[0]).toBe(original);
      expect((failures[1] as AggregateError).errors).toEqual([
        release,
        inspection,
      ]);
    }
  });

  it("inspects a lost release response once without repeating the submission", async () => {
    const { stub, namespace } = fixture();
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => {});
    stub.releaseWorkspaceMutation.mockRejectedValue(
      new Error("release response lost; Authorization: Bearer secret-12345"),
    );
    stub.inspectWorkspaceCompletion.mockResolvedValue(true);
    try {
      await expect(
        withWorkspaceMutation(
          namespace as never,
          crypto.randomUUID(),
          async (control) => {
            expect(await control.advance()).toBe(1);
            return "saved";
          },
        ),
      ).resolves.toBe("saved");
      expect(stub.claimWorkspaceMutation).toHaveBeenCalledOnce();
      expect(stub.inspectWorkspaceCompletion).toHaveBeenCalledOnce();
      expect(diagnostic).toHaveBeenCalled();
      const reported = diagnostic.mock.calls
        .flat()
        .map((value) =>
          value instanceof Error ? value.message : JSON.stringify(value),
        )
        .join(" ");
      expect(reported).toContain("release response lost");
      expect(reported).not.toContain("secret-12345");
    } finally {
      diagnostic.mockRestore();
    }
  });

  it("retains an unknown command result when its local writer is still owned", async () => {
    const { stub, namespace } = fixture();
    stub.releaseWorkspaceMutation.mockResolvedValue(false);
    const result = { execution_outcome: "unknown", local_activity: "unknown" };
    await expect(
      withWorkspaceMutation(
        namespace as never,
        crypto.randomUUID(),
        async () => result,
      ),
    ).resolves.toBe(result);
    expect(stub.claimWorkspaceMutation).toHaveBeenCalledOnce();
    expect(stub.inspectWorkspaceCompletion).toHaveBeenCalledOnce();
  });
});
