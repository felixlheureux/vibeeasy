import { describe, expect, it, vi } from "vitest";
import { encodeSourceManifest } from "./manifest.js";
import { SourceRevisionStoreError } from "./r2-store.js";
import { BackgroundSourceSaveService } from "./save-service.js";

const projectId = "01995b6f-0000-7000-8000-000000000004";
const userId = "01995b6f-0000-7000-8000-000000000007";
const attemptId = "01995b6f-0000-7000-8000-000000000005";
const generation = "01995b6f-0000-7000-8000-000000000006";
const entry = {
  path: "src/main.ts",
  sha256: "a".repeat(64),
  size: 1,
  executable: false,
  type: "file" as const,
};

async function setup() {
  const revision = await encodeSourceManifest([entry]);
  const capture = {
    attempt: attemptId,
    generation,
    ...revision,
    stagedIndices: [0],
  };
  const state: {
    activeAttemptId: string | null;
    writerEpoch: number;
    savedRevision: string | null;
    savedGeneration: number | null;
  } = {
    activeAttemptId: null,
    writerEpoch: 0,
    savedRevision: null,
    savedGeneration: null,
  };
  const ledger = {
    saveState: vi.fn(async () => state),
    advanceWriterEpoch: vi.fn(async () => 1),
    claim: vi.fn(
      async (): Promise<{
        id: string;
        writerEpoch: number;
        capturedGeneration: number;
        manifestDigest: string | null;
      }> => ({
        id: attemptId,
        writerEpoch: 1,
        capturedGeneration: 4,
        manifestDigest: null,
      }),
    ),
    inspect: vi.fn(),
    stageManifest: vi.fn(async () => ({})),
    completeNoChange: vi.fn(async () => ({})),
    publish: vi.fn(async () => ({ status: "published" as const })),
  };
  const lane = {
    inspectGeneration: vi.fn(async () => generation),
    captureSourceFiles: vi.fn(async () => capture),
    inspectSourceCapture: vi.fn(async () => capture),
    inspectSourceCaptureIfPresent: vi.fn(async () => capture),
    openCapturedFile: vi.fn(async () => new Uint8Array([97])),
    releaseSourceCapture: vi.fn(async () => {}),
  };
  const store = {
    readManifest: vi.fn(async (): Promise<typeof revision | null> => null),
    ensureRevision: vi.fn(async () => revision),
  };
  const service = new BackgroundSourceSaveService(
    ledger as never,
    store as never,
    lane,
    60_000,
  );
  return { service, ledger, lane, store, state, revision, capture };
}

describe("one background source save", () => {
  it("closes claim before a held upload and publishes only the captured generation", async () => {
    const { service, ledger, store } = await setup();
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    store.ensureRevision.mockImplementation(async () => {
      await held;
      return await encodeSourceManifest([entry]);
    });
    const result = service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 4,
    });
    await vi.waitFor(() => expect(store.ensureRevision).toHaveBeenCalledOnce());
    expect(ledger.stageManifest).toHaveBeenCalledOnce();
    expect(ledger.publish).not.toHaveBeenCalled();
    release();
    await expect(result).resolves.toMatchObject({
      outcome: "saved",
      capturedGeneration: 4,
    });
  });

  it("keeps the completed save when stage cleanup fails", async () => {
    const { service, lane } = await setup();
    const cleanup = new Error("stage removal failed");
    lane.releaseSourceCapture.mockRejectedValue(cleanup);
    const result = await service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 4,
    });
    expect(result).toMatchObject({ outcome: "saved", cleanupFailure: cleanup });
  });

  it("retains the manifest phase and original provider cause", async () => {
    const { service, store } = await setup();
    const provider = new Error("R2 acknowledgement lost");
    const failure = new SourceRevisionStoreError(
      "manifest_put_unknown",
      provider,
    );
    store.ensureRevision.mockRejectedValue(failure);
    const result = await service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 4,
    });
    expect(result).toMatchObject({
      outcome: "unknown",
      phase: "manifest",
      cause: failure,
    });
    expect((result as { cause: Error }).cause.cause).toBe(provider);
  });

  it("reuses the exact staged capture on retry and preserves an upload cause", async () => {
    const { service, state, ledger, lane, store, revision } = await setup();
    state.activeAttemptId = attemptId;
    ledger.inspect.mockResolvedValue({
      id: attemptId,
      writerEpoch: 1,
      capturedGeneration: 4,
      manifestDigest: revision.revision,
    });
    const upload = new Error("R2 response lost");
    store.ensureRevision.mockRejectedValue(upload);
    const result = await service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 5,
    });
    expect(result).toMatchObject({
      outcome: "unknown",
      phase: "upload",
      cause: upload,
    });
    expect(lane.captureSourceFiles).not.toHaveBeenCalled();
    expect(lane.inspectSourceCaptureIfPresent).toHaveBeenCalledWith(
      attemptId,
      generation,
      60_000,
    );
    expect(ledger.claim).toHaveBeenCalledWith(
      expect.objectContaining({ capturedGeneration: 4 }),
    );
  });

  it("recaptures under the same claim only after native receipt absence is settled", async () => {
    const { service, state, ledger, lane } = await setup();
    state.activeAttemptId = attemptId;
    ledger.inspect.mockResolvedValue({
      id: attemptId,
      writerEpoch: 1,
      capturedGeneration: 4,
      manifestDigest: null,
    });
    lane.inspectSourceCaptureIfPresent.mockResolvedValueOnce(null as never);
    const result = await service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 5,
    });
    expect(result).toMatchObject({ outcome: "saved", capturedGeneration: 4 });
    expect(lane.captureSourceFiles).toHaveBeenCalledOnce();
  });

  it("reconciles an uploaded manifest before touching the live source", async () => {
    const { service, state, ledger, lane, store, revision } = await setup();
    state.activeAttemptId = attemptId;
    ledger.inspect.mockResolvedValue({
      id: attemptId,
      writerEpoch: 1,
      capturedGeneration: 4,
      manifestDigest: revision.revision,
    });
    ledger.claim.mockResolvedValueOnce({
      id: attemptId,
      writerEpoch: 1,
      capturedGeneration: 4,
      manifestDigest: revision.revision,
    });
    store.readManifest.mockResolvedValue(revision);
    const result = await service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 5,
    });
    expect(result).toMatchObject({
      outcome: "saved",
      revision: revision.revision,
      capturedGeneration: 4,
    });
    expect(ledger.publish).toHaveBeenCalledOnce();
    expect(lane.captureSourceFiles).not.toHaveBeenCalled();
    expect(store.ensureRevision).not.toHaveBeenCalled();
  });

  it("keeps SQL ambiguity unknown and retries the published R2 identity", async () => {
    const { service, state, ledger, lane, store, revision } = await setup();
    const failure = new Error("PostgreSQL response lost");
    ledger.publish.mockRejectedValueOnce(failure);
    const first = await service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 4,
    });
    expect(first).toMatchObject({
      outcome: "unknown",
      phase: "publication",
      cause: failure,
    });
    expect(lane.releaseSourceCapture).not.toHaveBeenCalled();
    state.activeAttemptId = attemptId;
    ledger.inspect.mockResolvedValue({
      id: attemptId,
      writerEpoch: 1,
      capturedGeneration: 4,
      manifestDigest: revision.revision,
    });
    ledger.claim.mockResolvedValueOnce({
      id: attemptId,
      writerEpoch: 1,
      capturedGeneration: 4,
      manifestDigest: revision.revision,
    });
    store.readManifest.mockResolvedValue(revision);
    const second = await service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 5,
    });
    expect(second).toMatchObject({
      outcome: "saved",
      revision: revision.revision,
    });
    expect(store.ensureRevision).toHaveBeenCalledOnce();
    expect(lane.releaseSourceCapture).toHaveBeenCalledOnce();
  });

  it("does not create a remote revision for identical bytes", async () => {
    const { service, state, ledger, store, revision } = await setup();
    state.savedRevision = revision.revision;
    store.readManifest.mockResolvedValue(revision);
    const result = await service.save({
      userId,
      projectId,
      attemptId,
      capturedGeneration: 4,
    });
    expect(result).toMatchObject({
      outcome: "no_change",
      revision: revision.revision,
    });
    expect(ledger.completeNoChange).toHaveBeenCalledOnce();
    expect(store.ensureRevision).not.toHaveBeenCalled();
  });
});
