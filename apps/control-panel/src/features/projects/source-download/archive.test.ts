import { sourceArchivePolicy as limits } from "@vibeeasy/config/browser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkpointArchiveToZip } from "./archive.js";
import {
  ConversionDiagnosticSchema,
  conversionDiagnostic,
  SourceConversionFailure,
} from "./diagnostics.js";
import type { ConversionResult } from "./protocol.js";

class OwnedWorker {
  static instances: OwnedWorker[] = [];
  onmessage: ((event: MessageEvent<ConversionResult>) => void) | undefined;
  onerror: ((event: Pick<ErrorEvent, "preventDefault">) => void) | undefined;
  onmessageerror: (() => void) | undefined;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() {
    OwnedWorker.instances.push(this);
  }
  reply(result: ConversionResult) {
    this.onmessage?.({ data: result } as MessageEvent<ConversionResult>);
  }
}
function source() {
  const cancel = vi.fn();
  let controller: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(value) {
      controller = value;
    },
    cancel,
  });
  return {
    body,
    cancel,
    get controller() {
      return controller;
    },
  };
}
const expected = { size: 3, sha256: "a".repeat(64) };
async function started() {
  await vi.waitFor(() => expect(OwnedWorker.instances).toHaveLength(1));
  const instance = OwnedWorker.instances[0];
  if (!instance) throw Error("Worker did not start");
  return instance;
}
afterEach(() => {
  vi.unstubAllGlobals();
  OwnedWorker.instances = [];
});

describe("owned checkpoint transfer/conversion", () => {
  it("rejects oversized metadata before any read/worker and cancels the owned body", async () => {
    vi.stubGlobal("Worker", OwnedWorker);
    const input = source();
    await expect(
      checkpointArchiveToZip(
        input.body,
        { ...expected, size: limits.maxSourceArchiveBytes + 1 },
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: "limit" });
    expect(input.cancel).toHaveBeenCalledOnce();
    expect(OwnedWorker.instances).toHaveLength(0);
    expect(input.body.locked).toBe(false);
  });
  it.each([2, 4])(
    "rejects short/overrun %s bytes, releases reader and starts no codec",
    async (size) => {
      vi.stubGlobal("Worker", OwnedWorker);
      const input = source();
      input.controller.enqueue(new Uint8Array(size));
      input.controller.close();
      await expect(
        checkpointArchiveToZip(
          input.body,
          expected,
          new AbortController().signal,
        ),
      ).rejects.toMatchObject({ code: "integrity" });
      expect(input.body.locked).toBe(false);
      expect(OwnedWorker.instances).toHaveLength(0);
    },
  );
  it("cancels a blocked source read on account/Project teardown and releases its lock", async () => {
    const input = source();
    const abort = new AbortController();
    const result = checkpointArchiveToZip(input.body, expected, abort.signal);
    abort.abort();
    await expect(result).rejects.toMatchObject({ code: "cancelled" });
    expect(input.cancel).toHaveBeenCalledOnce();
    expect(input.body.locked).toBe(false);
  });
  it("transfers one bounded buffer, returns only the completed ZIP and terminates the worker", async () => {
    vi.stubGlobal("Worker", OwnedWorker);
    const input = source();
    input.controller.enqueue(new Uint8Array([1, 2, 3]));
    input.controller.close();
    const result = checkpointArchiveToZip(
      input.body,
      expected,
      new AbortController().signal,
    );
    const worker = await started();
    expect(worker.postMessage).toHaveBeenCalledOnce();
    const [message, transfer] = worker.postMessage.mock.calls[0] ?? [];
    expect(message).toMatchObject({
      bytes: new Uint8Array([1, 2, 3]),
      metadata: expected,
    });
    expect(transfer).toEqual([message.bytes.buffer]);
    const blob = new Blob(["zip"], { type: "application/zip" });
    worker.reply({ blob });
    expect(await result).toBe(blob);
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(input.body.locked).toBe(false);
  });
  it("aborts synchronous codec work, discards a late Blob and detaches signal listeners", async () => {
    vi.stubGlobal("Worker", OwnedWorker);
    const input = source();
    input.controller.enqueue(new Uint8Array(3));
    input.controller.close();
    const abort = new AbortController();
    const detach = vi.spyOn(abort.signal, "removeEventListener");
    const result = checkpointArchiveToZip(input.body, expected, abort.signal);
    const worker = await started();
    abort.abort();
    worker.reply({ blob: new Blob(["partial"]) });
    await expect(result).rejects.toMatchObject({ code: "cancelled" });
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(detach).toHaveBeenCalledWith("abort", expect.any(Function));
  });
  it.each(["failure", "crash", "clone"])(
    "settles %s without raw worker errors or retries",
    async (failure) => {
      vi.stubGlobal("Worker", OwnedWorker);
      const input = source();
      input.controller.enqueue(new Uint8Array(3));
      input.controller.close();
      const result = checkpointArchiveToZip(
        input.body,
        expected,
        new AbortController().signal,
      );
      const worker = await started();
      if (failure === "failure") worker.reply({ code: "invalid_archive" });
      else if (failure === "crash")
        worker.onerror?.({ preventDefault: vi.fn() });
      else worker.onmessageerror?.();
      await expect(result).rejects.toMatchObject({
        code: failure === "failure" ? "invalid_archive" : "unavailable",
      });
      expect(worker.terminate).toHaveBeenCalledOnce();
      expect(worker.postMessage).toHaveBeenCalledOnce();
      expect(input.body.locked).toBe(false);
    },
  );
});

it("preserves safe unexpected origin through validated protocol and rejects foreign details", async () => {
  vi.stubGlobal("Worker", OwnedWorker);
  const input = source();
  input.controller.enqueue(new Uint8Array(3));
  input.controller.close();
  const result = checkpointArchiveToZip(
    input.body,
    expected,
    new AbortController().signal,
  );
  const worker = await started();
  const attempt = worker.postMessage.mock.calls[0]?.[0].attempt_id;
  const original = new TypeError(
    "archive/source-name-canary token=secret-canary",
    { cause: new RangeError("source-value-canary") },
  );
  const diagnostic = conversionDiagnostic("zip.add", original, attempt);
  expect(ConversionDiagnosticSchema.safeParse(diagnostic).success).toBe(true);
  expect(diagnostic).toMatchObject({
    phase: "zip.add",
    omitted: "untrusted_error_text_and_payload",
    nodes: [
      { type: "TypeError" },
      { type: "RangeError", parent: 0, relation: "cause" },
    ],
  });
  expect(JSON.stringify(diagnostic)).not.toMatch(
    /source-name-canary|secret-canary|source-value-canary/,
  );
  worker.reply({ diagnostic });
  const error = await result.catch((error) => error);
  expect(error).toBeInstanceOf(SourceConversionFailure);
  expect(error.reportable.message).toContain("zip.add");
  expect(error.reportable.cause).toMatchObject({
    name: "TypeError",
    cause: { name: "RangeError" },
  });
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(input.body.locked).toBe(false);
  expect(
    ConversionDiagnosticSchema.safeParse({ ...diagnostic, source: "private" })
      .success,
  ).toBe(false);
  expect(
    ConversionDiagnosticSchema.safeParse({
      ...diagnostic,
      nodes: Array(5).fill(diagnostic.nodes[0]),
    }).success,
  ).toBe(false);
});

it.each(["foreign-attempt", "unknown-field", "malformed", "oversized"])(
  "fails closed on %s worker diagnostics",
  async (kind) => {
    vi.stubGlobal("Worker", OwnedWorker);
    const input = source();
    input.controller.enqueue(new Uint8Array(3));
    input.controller.close();
    const result = checkpointArchiveToZip(
      input.body,
      expected,
      new AbortController().signal,
    );
    const worker = await started();
    const attempt = worker.postMessage.mock.calls[0]?.[0].attempt_id;
    const diagnostic = conversionDiagnostic(
      "zip.close",
      new Error("private"),
      attempt,
    );
    const data =
      kind === "foreign-attempt"
        ? { diagnostic: { ...diagnostic, attempt_id: crypto.randomUUID() } }
        : kind === "unknown-field"
          ? { diagnostic: { ...diagnostic, source: "private" } }
          : kind === "oversized"
            ? {
                diagnostic: {
                  ...diagnostic,
                  nodes: Array(5).fill(diagnostic.nodes[0]),
                },
              }
            : null;
    worker.onmessage?.({ data } as MessageEvent<ConversionResult>);
    await expect(result).rejects.toMatchObject({
      phase: "worker.protocol",
      code: "unavailable",
    });
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(input.body.locked).toBe(false);
  },
);

it("bounds diagnostic work without invoking error getters or accepting paths", () => {
  const getter = vi.fn(() => "source-canary");
  const original = new Error("source-canary");
  Object.defineProperty(original, "message", { get: getter });
  Object.defineProperty(original, "stack", { get: getter });
  const diagnostic = conversionDiagnostic(
    "zip.close",
    new AggregateError(Array(20).fill(original), "private"),
    crypto.randomUUID(),
  );
  expect(diagnostic.nodes.length).toBeLessThanOrEqual(4);
  expect(getter).not.toHaveBeenCalled();
  expect(
    new TextEncoder().encode(JSON.stringify(diagnostic)).length,
  ).toBeLessThan(8192);
  expect(JSON.stringify(diagnostic)).not.toContain("source-canary");
});

it("settles abort during Worker construction without pre-settling its rejection", async () => {
  const abort = new AbortController();
  class AbortingWorker extends OwnedWorker {
    constructor() {
      super();
      abort.abort();
    }
  }
  vi.stubGlobal("Worker", AbortingWorker);
  const input = source();
  input.controller.enqueue(new Uint8Array(3));
  input.controller.close();
  await expect(
    checkpointArchiveToZip(input.body, expected, abort.signal),
  ).rejects.toMatchObject({ code: "cancelled" });
  expect(OwnedWorker.instances[0]?.terminate).toHaveBeenCalledOnce();
  expect(OwnedWorker.instances[0]?.postMessage).not.toHaveBeenCalled();
  expect(input.body.locked).toBe(false);
});

it("never interprets multiline codec text as a compiled frame", () => {
  vi.stubGlobal("location", { origin: "https://control.invalid" });
  const error = new TypeError(
    "source-canary\n    at private (https://control.invalid/assets/source-name-canary.js:1:2)",
  );
  const diagnostic = conversionDiagnostic(
    "zip.add",
    error,
    crypto.randomUUID(),
  );
  expect(JSON.stringify(diagnostic)).not.toContain("source-name-canary");
});

it("keeps an interrupted upstream stream operational with original cause and released reader", async () => {
  vi.stubGlobal("Worker", OwnedWorker);
  const original = new TypeError("upstream transfer interrupted");
  const input = source();
  input.controller.error(original);
  const failure = await checkpointArchiveToZip(
    input.body,
    expected,
    new AbortController().signal,
  ).catch((error) => error);
  expect(failure).toMatchObject({ code: "unavailable", cause: original });
  expect(failure).not.toBeInstanceOf(SourceConversionFailure);
  expect(OwnedWorker.instances).toHaveLength(0);
  expect(input.body.locked).toBe(false);
});
