/** A disappearing process is exited only after a fresh matching observation. */
function identityFailure(category, cause) {
  const error = new Error(category, { cause });
  if (cause) {
    const code =
      typeof cause.code === "string" && /^[A-Z_]+$/.test(cause.code)
        ? cause.code
        : cause.name === "SyntaxError"
          ? "SYNTAX"
          : "UNKNOWN";
    error.code = code;
  }
  return error;
}
export function supervisorAlive(record, readStat, readCommandLine, scriptPath) {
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
  let failure;
  try {
    const args = readCommandLine(record.supervisorPid).split("\0");
    const [script, mode, encoded] = args.slice(-4, -1);
    const config = JSON.parse(encoded);
    if (
      script !== scriptPath ||
      mode !== "role-run" ||
      config.token !== record.token ||
      config.generation !== record.generation ||
      config.role !== record.role ||
      (record.argv &&
        (JSON.stringify(config.argv) !== JSON.stringify(record.argv) ||
          config.cwd !== record.cwd))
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
