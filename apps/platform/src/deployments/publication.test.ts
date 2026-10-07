import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import {
  cloudflareProductionUploadMetadata,
  verifyCloudflareProductionDatabaseBinding,
} from "./cloudflare-production-bindings.js";
import { publicationBytes, userWorkerCandidateName } from "./publication.js";

it("candidate identity is stable, bounded and distinguishes full Project/deployment identities", () => {
  const project = newUuidV7(),
    deployment = newUuidV7();
  expect(userWorkerCandidateName(project, deployment)).toBe(
    userWorkerCandidateName(project, deployment),
  );
  expect(
    userWorkerCandidateName(project, deployment).length,
  ).toBeLessThanOrEqual(63);
  expect(userWorkerCandidateName(newUuidV7(), deployment)).not.toBe(
    userWorkerCandidateName(project, deployment),
  );
  expect(() => userWorkerCandidateName("prj_invalid", deployment)).toThrow();
});
it("bounds bytes before collection and cancels overflow and stalled streams", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(10));
    },
    cancel() {
      cancelled = true;
    },
  });
  await expect(
    publicationBytes(stream, 9, new AbortController().signal),
  ).rejects.toThrow();
  expect(cancelled).toBe(true);
  const abort = new AbortController();
  const pending = publicationBytes(new ReadableStream(), 9, abort.signal);
  abort.abort();
  await expect(pending).rejects.toThrow();
});

it("DB-less metadata replaces bindings and inspection rejects any DB or D1 binding", () => {
  const metadata = {
    main_module: "index.js",
    compatibility_date: "2026-10-01",
  };
  expect(
    cloudflareProductionUploadMetadata(undefined, "1".repeat(32), metadata),
  ).toEqual({ ...metadata, bindings: [], keep_bindings: [] });
  expect(() =>
    cloudflareProductionUploadMetadata(undefined, "1".repeat(32), {
      ...metadata,
      keep_bindings: ["d1"],
    }),
  ).toThrow();
  verifyCloudflareProductionDatabaseBinding(undefined, "1".repeat(32), {
    bindings: [{ type: "assets", name: "ASSETS" }],
  });
  for (const binding of [
    { type: "d1", name: "OTHER", database_id: newUuidV7() },
    { type: "plain_text", name: "DB" },
  ]) {
    expect(() =>
      verifyCloudflareProductionDatabaseBinding(undefined, "1".repeat(32), {
        bindings: [binding],
      }),
    ).toThrow();
  }
});
