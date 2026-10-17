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

/** The private synchronous native helper remains separate from public resumable exec. */
export function expectCompletedCommandResult(reply: unknown): void {
  expect(reply).not.toHaveProperty("kind");
  expect(reply).toHaveProperty("stdout", expect.any(String));
  expect(reply).toHaveProperty("stderr", expect.any(String));
  expect(reply, JSON.stringify(reply)).toMatchObject({
    exit_code: 0,
    timed_out: false,
    truncated: false,
    execution_outcome: "completed",
  });
}
