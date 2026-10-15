import { formatDeploymentId } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import {
  BUILD_DIAGNOSTIC_FRAME_BYTES,
  logBuildFailure,
  parseBuildDiagnostic,
} from "./build-diagnostic.js";

afterEach(() => vi.restoreAllMocks());
const id = "0195ca7f-c871-7000-8000-000000000001";
function bytes(overrides = {}) {
  return new TextEncoder().encode(
    `build_compile_rejected\n${JSON.stringify({ version: 1, stage: "compile", reason: "exit", exit_code: 1, stdout_tail: "Cannot resolve module fixture\n", stderr_tail: "\u001b[31mBearer synthetic-token\u001b[0m\ncookie=synthetic-cookie\ntoken=synthetic-secret\npostgres://user:synthetic-password@host/db", stdout_bytes: 100, stderr_bytes: 300, truncated: false, ...overrides })}`,
  );
}
it("emits one bounded structured private event with redacted controls and canonical identity", () => {
  const logger = vi.spyOn(console, "error").mockImplementation(() => {});
  logBuildFailure(id, "runner", parseBuildDiagnostic(bytes()));
  expect(logger).toHaveBeenCalledTimes(1);
  const event = logger.mock.calls[0]?.[0];
  expect(event).toMatchObject({
    event: "deployment.build_failed",
    deployment_id: formatDeploymentId(id),
    stage: "compile",
    exit_code: 1,
    truncated: false,
  });
  const encoded = JSON.stringify(event);
  expect(encoded).toContain("Cannot resolve module");
  for (const secret of [
    "synthetic-token",
    "synthetic-cookie",
    "synthetic-secret",
    "synthetic-password",
    "\\u001b",
  ])
    expect(encoded).not.toContain(secret);
  expect(Buffer.byteLength(encoded)).toBeLessThanOrEqual(
    BUILD_DIAGNOSTIC_FRAME_BYTES,
  );
});
it("fails closed on malformed, mismatched and overlarge frames", () => {
  for (const frame of [
    undefined,
    new Uint8Array(BUILD_DIAGNOSTIC_FRAME_BYTES + 1),
    new TextEncoder().encode("build_compile_rejected\n{}"),
    bytes({ stage: "install" }),
    bytes({ unknown: "injected" }),
    bytes({ stdout_tail: "é".repeat(8192) }),
    bytes({ exit_code: -1 }),
    bytes({ stdout_bytes: 0 }),
  ])
    expect(parseBuildDiagnostic(frame)).toBeUndefined();
  const logger = vi.spyOn(console, "error").mockImplementation(() => {});
  logBuildFailure(id, "restore");
  expect(logger.mock.calls[0]?.[0]).toMatchObject({
    stage: "restore",
    stdout_tail: "",
    stderr_tail: "",
    truncated: false,
  });
  expect(logger.mock.calls[0]?.[0]).not.toHaveProperty("exit_code");
});
it("bounds JSON escaping/redaction expansion and never propagates a logger failure", () => {
  const logger = vi.spyOn(console, "error").mockImplementation(() => {
    throw Error("logger unavailable");
  });
  expect(() =>
    logBuildFailure(
      id,
      "runner",
      parseBuildDiagnostic(
        bytes({
          stdout_tail: '"'.repeat(8192),
          stdout_bytes: 8192,
          stderr_tail: "token=x ".repeat(1024),
          stderr_bytes: 8192,
        }),
      ),
    ),
  ).not.toThrow();
  const event = logger.mock.calls[0]?.[0];
  expect(event.truncated).toBe(true);
  expect(Buffer.byteLength(event.stderr_tail)).toBeLessThanOrEqual(8192);
  expect(Buffer.byteLength(JSON.stringify(event))).toBeLessThanOrEqual(
    BUILD_DIAGNOSTIC_FRAME_BYTES,
  );
});

it("distinguishes unavailable, invalid and failed reads from empty diagnostic tails", () => {
  const logger = vi.spyOn(console, "error").mockImplementation(() => {});
  for (const status of ["not_read", "invalid", "read_failed"] as const) {
    logBuildFailure(id, "runner", undefined, status, 7);
    expect(logger.mock.lastCall?.[0]).toMatchObject({
      diagnostic_status: status,
      exit_code: 7,
      stdout_tail: "",
      stderr_tail: "",
    });
  }
  logBuildFailure(
    id,
    "runner",
    parseBuildDiagnostic(bytes({ stdout_tail: "", stderr_tail: "" })),
  );
  expect(logger.mock.lastCall?.[0]).toMatchObject({
    diagnostic_status: "available",
  });
});
