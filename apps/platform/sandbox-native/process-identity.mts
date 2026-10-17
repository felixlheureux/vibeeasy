/** A disappearing process is exited only after a fresh matching observation. */

import type { ProcessState, SupervisorIdentity } from "./native-types.mts";
import { errorCode, errorName } from "./native-types.mts";

function identityFailure(category: string, cause?: unknown) {
  const error: Error & { code?: string } = new Error(category, { cause });
  if (cause) {
    const code =
      errorCode(cause) && /^[A-Z_]+$/.test(errorCode(cause) ?? "")
        ? errorCode(cause)
        : errorName(cause) === "SyntaxError"
          ? "SYNTAX"
          : "UNKNOWN";
    if (code !== undefined) error.code = code;
  }
  return error;
}
export function supervisorAlive(
  record: SupervisorIdentity,
  readStat: (pid: number) => ProcessState | null,
  readCommandLine: (pid: number) => string,
  scriptPath: string,
): boolean {
  const observeStat = () => {
    try {
      return readStat(record.supervisorPid);
    } catch (cause) {
      throw identityFailure("role_supervisor_stat_unknown", cause);
    }
  };
  const current = observeStat();
  if (!current || current.state === "Z") return false;
  if (current.birth !== record.supervisorBirth)
    throw identityFailure("role_supervisor_birth_unknown");
  let failure: unknown;
  try {
    const args = readCommandLine(record.supervisorPid).split("\0");
    const [script, mode, encoded] = args.slice(-4, -1);
    const config: unknown = JSON.parse(encoded ?? "");
    if (config === null || typeof config !== "object")
      throw identityFailure("role_supervisor_command_unknown");
    const launch = config as Record<string, unknown>;
    if (
      script !== scriptPath ||
      mode !== "role-run" ||
      launch.token !== record.token ||
      launch.generation !== record.generation ||
      launch.role !== record.role ||
      (record.argv &&
        (JSON.stringify(launch.argv) !== JSON.stringify(record.argv) ||
          launch.cwd !== record.cwd))
    )
      throw identityFailure("role_supervisor_command_unknown");
  } catch (error) {
    failure = error;
    const observed = observeStat();
    if (
      !observed ||
      (observed.birth === record.supervisorBirth && observed.state === "Z")
    )
      return false;
    if (observed.birth !== record.supervisorBirth)
      throw identityFailure("role_supervisor_birth_unknown", failure);
    throw identityFailure("role_supervisor_command_unknown", failure);
  }
  const observed = observeStat();
  if (
    !observed ||
    (observed.birth === record.supervisorBirth && observed.state === "Z")
  )
    return false;
  if (observed.birth !== record.supervisorBirth)
    throw identityFailure("role_supervisor_birth_unknown");
  return true;
}
