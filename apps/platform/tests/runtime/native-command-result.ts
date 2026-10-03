import { expect } from "vitest";

// A zero exit code can accompany an unknown execution. Setup may authorize
// subsequent assertions only after the complete native command receipt.
export function expectCompletedNativeCommand(reply: unknown): void {
  expect(reply, JSON.stringify(reply)).toMatchObject({
    kind: "result",
    exit_code: 0,
    timed_out: false,
    truncated: false,
    execution_outcome: "completed",
  });
}
