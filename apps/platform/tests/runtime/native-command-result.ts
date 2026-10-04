import { WorkspaceExecResultSchema } from "@vibeeasy/contracts";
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

/** The IDE boundary removes native framing but preserves complete certainty. */
export function expectCompletedCommandResult(reply: unknown): void {
  WorkspaceExecResultSchema.strict().parse(reply);
  expect(reply, JSON.stringify(reply)).toMatchObject({
    exit_code: 0,
    timed_out: false,
    truncated: false,
    execution_outcome: "completed",
  });
}
