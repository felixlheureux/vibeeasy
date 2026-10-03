import { z } from "zod";
import {
  boundedBytes,
  type CommandReply,
  decodeBytes,
  executionEnvironment,
  fromBase64,
  type RoleRecord,
  SUPERVISOR,
} from "./native-io.js";

const resultSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("not_started") }),
  z.object({
    kind: z.literal("result"),
    exit_code: z.number().int(),
    stdout: z.string(),
    stderr: z.string(),
    timed_out: z.boolean(),
    truncated: z.boolean(),
    execution_outcome: z.enum(["completed", "unknown"]),
  }),
]);
export const roleSchema = z.object({
  token: z.uuid(),
  generation: z.uuid(),
  role: z.enum(["dev", "semantic"]),
  pid: z.number().int().positive(),
  state: z.enum(["running", "exited"]),
  cwd: z.string(),
  argv: z.array(z.string()),
});
export function roleRecord(value: unknown): RoleRecord {
  const record = roleSchema.parse(value);
  return {
    id: record.token,
    generation: record.generation,
    pid: record.pid,
    state: record.state,
    cwd: record.cwd,
    command: record.argv,
  };
}
export function commandReply(value: unknown, maxBytes: number): CommandReply {
  const result = resultSchema.parse(value);
  if (result.kind === "not_started") return result;
  const stdout = fromBase64(result.stdout),
    stderr = fromBase64(result.stderr);
  if (stdout.length + stderr.length > maxBytes)
    throw new Error("Supervisor byte limit exceeded");
  return {
    ...result,
    stdout: decodeBytes(stdout),
    stderr: decodeBytes(stderr),
  };
}
/** Drain both native pipes once; the supervisor bounds customer output before RPC. */
export async function supervisedJson(
  container: Pick<Container, "exec">,
  mode: string,
  input: object,
  deadlineMs: number,
  maxBytes: number,
): Promise<unknown> {
  return withNativeDeadline(deadlineMs, async (signal) => {
    const process = await container.exec(
      ["node", SUPERVISOR, mode, JSON.stringify(input)],
      {
        cwd: "/workspace",
        env: executionEnvironment(),
        signal,
      },
    );
    const [stdout, , code] = await Promise.all([
      boundedBytes(process.stdout, maxBytes),
      boundedBytes(process.stderr, 4096),
      process.exitCode,
    ]);
    if (code !== 0) throw new Error("Native supervision failed");
    return JSON.parse(new TextDecoder().decode(stdout));
  });
}
/** Signal is DO-local. Remote callers supply their original absolute deadline. */
export async function withNativeDeadline<T>(
  deadlineMs: number,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const remaining = deadlineMs - Date.now();
  if (!Number.isSafeInteger(deadlineMs) || remaining <= 0)
    throw new Error("Native deadline exhausted");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("Native outcome unknown after deadline"));
      }, remaining);
    });
    return await Promise.race([work(controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}
