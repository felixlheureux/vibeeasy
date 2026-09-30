import { describe, expect, it } from "vitest";
import { boundedSnapshotStream } from "./stream.js";

function chunks(...parts: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}

describe("snapshot transfer bounds", () => {
  it("rejects a source that exceeds or undershoots the expected byte count", async () => {
    const oversized = boundedSnapshotStream(
      chunks(new Uint8Array(3)),
      2,
      2,
      1000,
    );
    await expect(
      new Response(oversized.stream).arrayBuffer(),
    ).rejects.toThrow();
    oversized.dispose();

    const incomplete = boundedSnapshotStream(
      chunks(new Uint8Array(1)),
      2,
      2,
      1000,
    );
    await expect(
      new Response(incomplete.stream).arrayBuffer(),
    ).rejects.toThrow();
    incomplete.dispose();
  });

  it("errors a stalled transfer before its deadline", async () => {
    const stalled = boundedSnapshotStream(
      new ReadableStream<Uint8Array>({}),
      1,
      1,
      10,
    );
    await expect(new Response(stalled.stream).arrayBuffer()).rejects.toThrow();
    stalled.dispose();
  });
});
