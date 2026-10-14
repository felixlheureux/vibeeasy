import { SandboxFileError, SandboxProtocolError } from "@cloudflare/sandbox";
import { expect, it, vi } from "vitest";
import {
  getDiagnosticContext,
  projectPrivateError,
  VibeEasyError,
} from "../errors.js";
import { Telemetry } from "../observability.js";
import { captureNativeOrigin, receiveNativeFailure } from "./native-error.js";

it("links redacted origin evidence while the caller alone owns one defect capture", () => {
  const source = vi.fn();
  const sink = { log: source, warn: source, error: source };
  const cause = Object.assign(new Error("native pipe EIO token=canary"), {
    code: "EIO",
  });
  const original = new VibeEasyError("workspace.outcome_unknown", {
    cause,
    diagnostic: { phase: "native.read" },
  });
  Object.assign(original, {
    nativeOrigin: { status: "emitted", error_id: "customer-forged" },
    payload: "customer source",
  });
  const received = captureNativeOrigin(
    original,
    {},
    "project",
    "runCommand",
    sink,
  );
  expect(received).not.toBe(original);
  expect(received.cause).toMatchObject({ code: "EIO" });
  expect(received).not.toHaveProperty("payload");
  const record = source.mock.calls[0]?.[0];
  expect(JSON.stringify(record)).toContain("native pipe EIO");
  expect(JSON.stringify(record)).not.toContain("canary");
  expect(JSON.stringify(record)).not.toContain("customer-forged");
  expect(record["exception.evidence"].nodes[1].stack).toContain(
    "native-error.test.ts",
  );
  let callerError: unknown;
  try {
    receiveNativeFailure(received);
  } catch (error) {
    callerError = error;
  }
  expect(callerError).toBeInstanceOf(VibeEasyError);
  expect(getDiagnosticContext(callerError)).toMatchObject({
    origin_error_id: record.error_id,
    phase: "native.read",
  });
  const defect = vi.fn();
  const callerLog = vi.fn();
  const caller = new Telemetry(
    {
      service: "platform",
      environment: "local",
      release: "local",
      trace_id: "trace",
    },
    {},
    { log: callerLog, warn: callerLog, error: callerLog },
    undefined,
    defect,
  );
  const id = caller.capture(callerError);
  expect(caller.capture(callerError)).toBe(id);
  expect(defect).toHaveBeenCalledTimes(1);
  expect(callerLog.mock.calls[0]?.[0]).toMatchObject({
    origin_error_id: record.error_id,
  });
});

it("does not claim origin delivery when its sink fails and leaves caller fallback available", () => {
  const fail = () => {
    throw Error("sink disconnected");
  };
  const original = new Error("native filesystem EACCES");
  const copy = captureNativeOrigin(original, {}, "project", "writeSource", {
    log: fail,
    warn: fail,
    error: fail,
  });
  expect(copy).toMatchObject({
    nativeOrigin: { status: "not_emitted", error_id: expect.any(String) },
  });
  expect(copy.message).toBe(original.message);
  let received: unknown;
  try {
    receiveNativeFailure(copy);
  } catch (error) {
    received = error;
  }
  expect(getDiagnosticContext(received)?.origin_error_id).toBeUndefined();
  const sink = vi.fn();
  const defect = vi.fn(() => {
    throw Error("defect disconnected");
  });
  const caller = new Telemetry(
    {
      service: "platform",
      environment: "local",
      release: "local",
      trace_id: "trace",
    },
    {},
    { log: sink, warn: sink, error: sink },
    undefined,
    defect,
  );
  expect(caller.capture(received)).toEqual(expect.any(String));
  expect(
    sink.mock.calls.some(
      ([record]) => record.event === "telemetry.delivery_failed",
    ),
  ).toBe(true);
  expect(JSON.stringify(projectPrivateError(received).evidence)).toContain(
    "native filesystem EACCES",
  );
});

it("preserves pinned SDK file/protocol recognition without forwarding extra payloads", () => {
  const noop = () => {};
  const sink = { log: noop, warn: noop, error: noop };
  for (const original of [
    Object.assign(new Error("readFile missing"), {
      name: "SandboxFileError",
      code: "ENOENT",
      operation: "readFile",
      path: "/workspace/project/missing",
      detail: "file missing",
    }),
    Object.assign(new Error("protocol invalid"), {
      name: "SandboxProtocolError",
      code: "SANDBOX_PROTOCOL_ERROR",
      detail: "invalid frame",
    }),
  ]) {
    const copied = captureNativeOrigin(
      original,
      {},
      "project",
      "readSource",
      sink,
    );
    expect(SandboxFileError.is(copied) || SandboxProtocolError.is(copied)).toBe(
      true,
    );
    let received: unknown;
    try {
      receiveNativeFailure(copied);
    } catch (error) {
      received = error;
    }
    expect(received).toBe(copied);
  }
});

it("never invokes thrown-error accessors during the native output projection", () => {
  const getter = vi.fn(() => {
    throw Error("accessor must not run");
  });
  const original = new Error("native operation EACCES");
  Object.defineProperty(original, "name", { get: getter });
  const noop = () => {};
  const copied = captureNativeOrigin(original, {}, "project", "readSource", {
    log: noop,
    warn: noop,
    error: noop,
  });
  expect(getter).not.toHaveBeenCalled();
  expect(copied.message).toBe(original.message);
});
