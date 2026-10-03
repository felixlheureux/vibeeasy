import { describe, expect, it } from "vitest";
import { expectCompletedNativeCommand } from "../apps/platform/tests/runtime/native-command-result.js";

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
