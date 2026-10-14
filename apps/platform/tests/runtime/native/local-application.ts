import { LOCAL_APP_ORIGIN } from "@vibeeasy/config";
import type { IOperationDeadline } from "../../../src/sandbox/deadlines.js";
import type { SandboxIo } from "../../../src/sandbox/native-io.js";
import { runCommand } from "../../../src/sandbox/processes.js";
import { expectCompletedCommandResult } from "../native-command-result.js";

/** Native fixtures inspect their application through an ordinary local command. */
export async function readLocalApplicationJson(
  sandbox: SandboxIo,
  path: string,
  deadline: IOperationDeadline,
): Promise<unknown> {
  const reply = await runCommand(
    sandbox,
    [
      "node",
      "--input-type=module",
      "-e",
      `import assert from 'node:assert/strict'; const response=await fetch(${JSON.stringify(LOCAL_APP_ORIGIN)}+${JSON.stringify(path)}); assert.equal(response.status,200); console.log(JSON.stringify(await response.json()));`,
    ],
    {
      cwd: "/workspace/project",
      deadline,
      timeoutMs: deadline.remainingMs(10_000),
      maxOutputBytes: 8192,
    },
  );
  expectCompletedCommandResult(reply);
  return JSON.parse(reply.stdout);
}
