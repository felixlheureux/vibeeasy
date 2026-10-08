/** A disappearing process is exited only after a fresh matching observation. */
export function supervisorAlive(record, readStat, readCommandLine, scriptPath) {
  const current = readStat(record.supervisorPid);
  if (!current || current.state === "Z") return false;
  if (current.birth !== record.supervisorBirth)
    throw Error("role_supervisor_birth_unknown");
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
      throw Error("role_supervisor_command_unknown");
  } catch {
    const observed = readStat(record.supervisorPid);
    if (
      !observed ||
      (observed.birth === record.supervisorBirth && observed.state === "Z")
    )
      return false;
    if (observed.birth !== record.supervisorBirth)
      throw Error("role_supervisor_birth_unknown");
    throw Error("role_supervisor_command_unknown");
  }
  const observed = readStat(record.supervisorPid);
  if (
    !observed ||
    (observed.birth === record.supervisorBirth && observed.state === "Z")
  )
    return false;
  if (observed.birth !== record.supervisorBirth)
    throw Error("role_supervisor_birth_unknown");
  return true;
}
