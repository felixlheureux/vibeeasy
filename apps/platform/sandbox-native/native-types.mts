export type Role = "dev" | "semantic";
export type StreamKind = "stdout" | "stderr";

export interface GuestInput {
  argv: [string, ...string[]];
  cwd: string;
  env: Record<string, string>;
}

export interface CommandInput extends GuestInput {
  token: string;
  generation: string;
  projectId: string;
  ownerToken: string;
  effectId: string;
  deadlineMs: number;
  cleanupMs: number;
  maxOutputBytes: number;
  waitUntilMs?: number;
  stdoutCursor?: number;
  stderrCursor?: number;
}

export interface RoleInput extends GuestInput {
  token: string;
  generation: string;
  role: Role;
  deadlineMs: number;
  roleDeadlineMs: number | null;
  cleanupMs: number;
  maxOutputBytes: number;
  runtimeIdentity?: string;
  expectedToken?: string;
  authSecretFromStdin?: boolean;
  preparationDeadlineMs?: number;
}

// The supervisor dispatches modes from one entry point. Each mode validates the
// fields it consumes; unused fields are absent from the wire and initialized here.
export type NativeInput = CommandInput & RoleInput;

export function nativeInput(
  mode: string | undefined,
  value: unknown,
): NativeInput {
  const input = record(value, "native_input_invalid");
  const commandMode = [
    "foreground",
    "command-init",
    "command-inspect",
    "command-wait",
    "command-cancel",
  ].includes(mode ?? "");
  const launchMode = [
    "foreground",
    "command-init",
    "start",
    "locked-start",
    "role-run",
  ].includes(mode ?? "");
  const roleMode = [
    "start",
    "stop",
    "locked-start",
    "locked-stop",
    "role-run",
    "inspect",
    "logs",
  ].includes(mode ?? "");
  if (!commandMode && !roleMode && mode !== "generation") {
    if (input.role !== "dev" && input.role !== "semantic")
      throw Error("invalid_role");
    throw Error("invalid_mode");
  }
  const guest = launchMode
    ? guestInput(input)
    : { argv: [""] as [string], cwd: "", env: {} as Record<string, string> };
  const role = roleMode ? string(input.role, "native_input_invalid") : "dev";
  if (role !== "dev" && role !== "semantic") throw Error("invalid_role");
  const id =
    commandMode || roleMode
      ? string(input.generation, "native_input_invalid")
      : "";
  const deadline =
    mode !== "generation" && mode !== "logs"
      ? integer(input.deadlineMs, "native_input_invalid")
      : 0;
  const output =
    commandMode ||
    mode === "role-run" ||
    mode === "start" ||
    mode === "locked-start" ||
    mode === "logs"
      ? integer(input.maxOutputBytes, "native_input_invalid")
      : 0;
  if (
    output < 0 ||
    (output === 0 &&
      [
        "foreground",
        "command-init",
        "role-run",
        "start",
        "locked-start",
        "logs",
      ].includes(mode ?? ""))
  )
    throw Error("native_input_invalid");
  const optionalInteger = (field: string): number | undefined =>
    input[field] === undefined
      ? undefined
      : integer(input[field], "native_input_invalid");
  const optionalString = (field: string): string | undefined =>
    input[field] === undefined
      ? undefined
      : string(input[field], "native_input_invalid");
  const cleanup = launchMode
    ? integer(input.cleanupMs, "native_input_invalid")
    : 0;
  if (cleanup < 0) throw Error("native_input_invalid");
  const roleDeadline =
    mode === "role-run" || mode === "start" || mode === "locked-start"
      ? input.roleDeadlineMs === null
        ? null
        : integer(input.roleDeadlineMs, "native_input_invalid")
      : null;
  if (
    input.authSecretFromStdin !== undefined &&
    typeof input.authSecretFromStdin !== "boolean"
  )
    throw Error("native_input_invalid");
  return {
    ...guest,
    token:
      commandMode || mode === "generation" || launchMode
        ? string(input.token, "native_input_invalid")
        : "",
    generation: id,
    projectId: commandMode
      ? string(input.projectId, "native_input_invalid")
      : "",
    ownerToken: commandMode
      ? string(input.ownerToken, "native_input_invalid")
      : "",
    effectId: commandMode ? string(input.effectId, "native_input_invalid") : "",
    role,
    deadlineMs: deadline,
    roleDeadlineMs: roleDeadline,
    cleanupMs: cleanup,
    maxOutputBytes: output,
    ...(optionalInteger("waitUntilMs") === undefined
      ? {}
      : { waitUntilMs: integer(input.waitUntilMs, "native_input_invalid") }),
    ...(optionalInteger("stdoutCursor") === undefined
      ? {}
      : { stdoutCursor: integer(input.stdoutCursor, "native_input_invalid") }),
    ...(optionalInteger("stderrCursor") === undefined
      ? {}
      : { stderrCursor: integer(input.stderrCursor, "native_input_invalid") }),
    ...(optionalString("runtimeIdentity") === undefined
      ? {}
      : {
          runtimeIdentity: string(
            input.runtimeIdentity,
            "native_input_invalid",
          ),
        }),
    ...(optionalString("expectedToken") === undefined
      ? {}
      : { expectedToken: string(input.expectedToken, "native_input_invalid") }),
    ...(input.authSecretFromStdin === undefined
      ? {}
      : { authSecretFromStdin: input.authSecretFromStdin }),
  };
}

export interface SupervisorIdentity {
  supervisorPid: number;
  supervisorBirth: string;
  token: string;
  generation: string;
  role: string;
  argv?: readonly string[];
  cwd?: string;
}

export interface ProcessState {
  birth: string;
  state: string;
  group?: number;
}

export function record(
  value: unknown,
  category: string,
): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw Error(category);
  return value as Record<string, unknown>;
}

export function string(value: unknown, category: string): string {
  if (typeof value !== "string") throw Error(category);
  return value;
}

export function integer(value: unknown, category: string): number {
  if (!Number.isSafeInteger(value)) throw Error(category);
  return value as number;
}

export function errorCode(value: unknown): string | undefined {
  if (value === null || typeof value !== "object" || !("code" in value)) return;
  return typeof value.code === "string" ? value.code : undefined;
}

export function errorName(value: unknown): string {
  return value instanceof Error ? value.name : "Error";
}

export function errorMessage(value: unknown): string {
  return value instanceof Error ? value.message : "unknown_failure";
}

export function guestInput(value: unknown): GuestInput {
  const input = record(value, "guest_launch_input_invalid");
  if (
    !Array.isArray(input.argv) ||
    !input.argv.length ||
    !input.argv.every((arg: unknown) => typeof arg === "string") ||
    !input.argv[0]
  )
    throw Error("guest_launch_input_invalid");
  const env = record(input.env, "guest_launch_input_invalid");
  if (!Object.values(env).every((item) => typeof item === "string"))
    throw Error("guest_launch_input_invalid");
  return {
    argv: input.argv as [string, ...string[]],
    cwd: string(input.cwd, "guest_launch_input_invalid"),
    env: env as Record<string, string>,
  };
}
