import { formatProjectId } from "../../packages/contracts/src/index.js";
import type { CloudMcpClient } from "./mcp.js";

// Failure-only observation: emit identity comparisons, never argv/env or source.
const roleDiagnosticScript = `
const fs = require('node:fs');
const root = '/workspace/.vibeeasy-runtime';
const bounded = (path) => {
  const fd = fs.openSync(path, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try { const data = Buffer.alloc(65537); const n = fs.readSync(fd, data, 0, data.length, 0); if (n > 65536) throw Error('diagnostic_bound'); return data.subarray(0,n).toString('utf8'); }
  finally { fs.closeSync(fd); }
};
const stat = (pid) => {
  try { const text = bounded('/proc/' + pid + '/stat'); const f = text.slice(text.lastIndexOf(')') + 1).trim().split(/\\s+/); return { state: f[0], group: Number(f[2]), birth: f[19] }; }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
};
const generation = bounded(root + '/generation');
if (!/^[0-9a-f-]{36}$/.test(generation)) throw Error('diagnostic_generation_invalid');
const observations = [];
for (const role of ['dev', 'semantic']) {
  const dir = root + '/' + generation + '/' + role;
  if (!fs.existsSync(dir + '/record.json')) { observations.push({role,recordPresent:false}); continue; }
  const record = JSON.parse(bounded(dir + '/record.json'));
  if (record.generation !== generation || record.role !== role || !Number.isSafeInteger(record.pid) || !Number.isSafeInteger(record.supervisorPid)) throw Error('diagnostic_record_invalid');
  const child = stat(record.pid), supervisor = stat(record.supervisorPid);
  let commandMatches = false, commandReadable = false;
  try { const args = bounded('/proc/' + record.supervisorPid + '/cmdline').split('\\0'); const [script,mode,encoded] = args.slice(-4,-1); const launch = JSON.parse(encoded); commandReadable = true; commandMatches = script === '/opt/vibeeasy-runtime/process-supervisor.mts' && mode === 'role-run' && launch.token === record.token && launch.generation === generation && launch.role === role && JSON.stringify(launch.argv) === JSON.stringify(record.argv) && launch.cwd === record.cwd; } catch {}
  observations.push({role,recordPresent:true,child,childBirthMatches:child?.birth === record.birth,supervisor,supervisorBirthMatches:supervisor?.birth === record.supervisorBirth,commandReadable,commandMatches,supervisorAfter:stat(record.supervisorPid),exitRecordPresent:fs.existsSync(dir + '/exit.json')});
}
console.log(JSON.stringify(observations));`;

export async function captureRoleIdentityDiagnostic(
  client: CloudMcpClient,
  projectId: string,
): Promise<void> {
  try {
    const result = await client.callTool("workspace.exec", {
      project_id: formatProjectId(projectId),
      argv: ["node", "-e", roleDiagnosticScript],
    });
    if (result.exit_code === 0 && typeof result.stdout === "string")
      console.info("CLOUD_ROLE_IDENTITY_DIAGNOSTIC", result.stdout);
    else console.info("CLOUD_ROLE_IDENTITY_DIAGNOSTIC", "unavailable");
  } catch {
    console.info("CLOUD_ROLE_IDENTITY_DIAGNOSTIC", "unavailable");
  }
}
