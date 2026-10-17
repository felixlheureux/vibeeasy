import { z } from "zod";

export type StreamKind = "stdout" | "stderr";

// These schemas validate untrusted wire shape. They do not establish command
// ownership, generation, filesystem identity, or a settled process.
const safeInteger = z.int();
const nonnegative = safeInteger.min(0);
const positive = safeInteger.positive();
const guestSchema = z.object({
  argv: z.tuple([z.string().min(1)], z.string()),
  cwd: z.string(),
  env: z.record(z.string(), z.string()),
});
const optionalFields = {
  waitUntilMs: safeInteger.optional(),
  stdoutCursor: safeInteger.optional(),
  stderrCursor: safeInteger.optional(),
  runtimeIdentity: z.string().optional(),
  expectedToken: z.string().optional(),
  authSecretFromStdin: z.boolean().optional(),
};
const commandControl = z.object({
  token: z.string(),
  generation: z.string(),
  projectId: z.string(),
  ownerToken: z.string(),
  effectId: z.string(),
  deadlineMs: safeInteger,
  maxOutputBytes: nonnegative,
  ...optionalFields,
});
const commandLaunch = commandControl.extend({
  ...guestSchema.shape,
  cleanupMs: nonnegative,
  maxOutputBytes: positive,
});
const roleBase = {
  role: z.enum(["dev", "semantic"]),
  generation: z.string(),
  ...optionalFields,
};
const roleLaunch = z.object({
  ...roleBase,
  ...guestSchema.shape,
  token: z.string(),
  deadlineMs: safeInteger,
  roleDeadlineMs: safeInteger.nullable(),
  cleanupMs: nonnegative,
  maxOutputBytes: positive,
});
const roleControl = z.object({ ...roleBase, deadlineMs: safeInteger });
const schemas = {
  foreground: commandLaunch,
  "command-init": commandLaunch,
  "command-inspect": commandControl,
  "command-wait": commandControl,
  "command-cancel": commandControl,
  start: roleLaunch,
  "locked-start": roleLaunch,
  "role-run": roleLaunch,
  stop: roleControl,
  "locked-stop": roleControl,
  inspect: roleControl,
  logs: z.object({ ...roleBase, maxOutputBytes: positive }),
  generation: z.object({ token: z.string(), ...optionalFields }),
} as const;
export type NativeMode = keyof typeof schemas;
export type NativeInput = {
  [M in NativeMode]: z.infer<(typeof schemas)[M]> & { mode: M };
}[NativeMode];
export type GuestInput = z.infer<typeof guestSchema>;
export type CommandInput = z.infer<typeof commandLaunch>;
export type CommandControlInput = z.infer<typeof commandControl>;
export type RoleInput = z.infer<typeof roleLaunch>;

export function nativeInput(
  mode: string | undefined,
  value: unknown,
): NativeInput {
  // Preserve the old invalid_role category when an unsupported mode carries
  // an invalid role. All other schema issues stay private to this boundary.
  if (!(mode && Object.hasOwn(schemas, mode))) {
    const role = record(value, "native_input_invalid").role;
    if (role !== "dev" && role !== "semantic") throw Error("invalid_role");
    throw Error("invalid_mode");
  }
  const selected = mode as NativeMode;
  const schema: z.ZodType = schemas[selected];
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      "role" in value &&
      [
        "start",
        "stop",
        "locked-start",
        "locked-stop",
        "role-run",
        "inspect",
        "logs",
      ].includes(selected) &&
      typeof value.role === "string" &&
      value.role !== "dev" &&
      value.role !== "semantic"
    )
      throw Error("invalid_role");
    throw Error("native_input_invalid");
  }
  return { ...(parsed.data as object), mode: selected } as NativeInput;
}

export function guestInput(value: unknown): GuestInput {
  const parsed = guestSchema.safeParse(value);
  if (!parsed.success) throw Error("guest_launch_input_invalid");
  return parsed.data;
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

// Protected records retain their own decoder and category. Parsing an input
// schema cannot grant authority to any value read from the filesystem.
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
