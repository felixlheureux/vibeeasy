/** Bound bytes before they reach a provider write; break stalled stream reads. */
export function boundedSnapshotStream(
  source: ReadableStream<Uint8Array>,
  expectedBytes: number,
  maxBytes: number,
  timeoutMs: number,
): { stream: ReadableStream<Uint8Array>; dispose(): void } {
  let readBytes = 0;
  let controller: TransformStreamDefaultController<Uint8Array> | undefined;
  const timer = setTimeout(() => {
    controller?.error(new Error("snapshot_transfer_timeout"));
  }, timeoutMs);
  const transform = new TransformStream<Uint8Array, Uint8Array>({
    start(value) {
      controller = value;
    },
    transform(chunk, value) {
      readBytes += chunk.byteLength;
      if (readBytes > maxBytes || readBytes > expectedBytes)
        throw new Error("snapshot_size_exceeded");
      value.enqueue(chunk);
    },
    flush() {
      clearTimeout(timer);
      if (readBytes !== expectedBytes)
        throw new Error("snapshot_size_mismatch");
    },
  });
  return {
    stream: source.pipeThrough(transform),
    dispose: () => clearTimeout(timer),
  };
}
