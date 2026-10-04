import { describe, expect, it } from "vitest";
import {
  expectCompletedCommandResult,
  expectCompletedNativeCommand,
} from "../apps/platform/tests/runtime/native-command-result.js";

const completed = {
  kind: "result", exit_code: 0, timed_out: false, truncated: false,
  execution_outcome: "completed", stdout: "", stderr: "",
};
describe("native setup command admission", () => {
  it("admits a complete successful receipt", () => {
    expectCompletedNativeCommand(completed);
  });
  it.each([
    { execution_outcome: "unknown" },
    { kind: "not_started" },
    { exit_code: 1 },
    { timed_out: true },
    { truncated: true },
  ])("rejects incomplete setup evidence: %j", (change) => {
    expect(() => expectCompletedNativeCommand({ ...completed, ...change })).toThrow();
  });
});

describe("normalized IDE setup command admission", () => {
  const { kind: _nativeFrame, ...normalized } = completed;
  it("admits the complete public command receipt without native framing", () => {
    expectCompletedCommandResult(normalized);
  });
  it.each([
    { execution_outcome: "unknown" },
    { kind: "result" },
    { exit_code: 1 },
    { timed_out: true },
    { truncated: true },
  ])("rejects incomplete or provider-shaped evidence: %j", (change) => {
    expect(() =>
      expectCompletedCommandResult({ ...normalized, ...change }),
    ).toThrow();
  });
});
