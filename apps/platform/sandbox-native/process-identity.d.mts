interface SupervisorIdentity {
  supervisorPid: number;
  supervisorBirth: string;
  token: string;
  generation: string;
  role: string;
  argv?: readonly string[];
  cwd?: string;
}
interface ProcessState {
  birth: string;
  state: string;
}
export function supervisorAlive(
  record: SupervisorIdentity,
  readStat: (pid: number) => ProcessState | null,
  readCommandLine: (pid: number) => string,
  scriptPath: string,
): boolean;
