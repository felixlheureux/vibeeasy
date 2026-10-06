import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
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
