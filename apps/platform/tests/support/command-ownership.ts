const childScript = String.raw`
const fs = require('node:fs');
const root = process.argv[1];
const text = fs.readFileSync('/proc/self/stat', 'utf8');
const fields = text.slice(text.lastIndexOf(')') + 1).trim().split(/\s+/);
fs.writeFileSync(root + '/identity', JSON.stringify({ pid: process.pid, birth: fields[19], group: fields[2] }));
fs.writeFileSync(root + '/source', 'before parent exit');
const deadline = Date.now() + 10000;
const timer = setInterval(() => {
  if (fs.existsSync(root + '/stop') || Date.now() >= deadline) { clearInterval(timer); return; }
  if (fs.existsSync(root + '/continue')) fs.writeFileSync(root + '/source', 'after supervisor exit');
}, 10);
`;

// Execute unchanged in the pinned native image and an owned hosted Project.
// This is a counterexample to filesystem quiescence, not a new command runner.
export const escapedWriterProof = String.raw`
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const supervisor = '/opt/vibeeasy-runtime/process-supervisor.mjs';
const root = fs.mkdtempSync('/workspace/project/.ownership-proof-');
const stat = pid => {
  try {
    const text = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
    const fields = text.slice(text.lastIndexOf(')') + 1).trim().split(/\s+/);
    return { state: fields[0], group: fields[2], birth: fields[19] };
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
};
const pause = () => new Promise(resolve => setTimeout(resolve, 10));
async function until(check, timeout = 5000) {
  const deadline = Date.now() + timeout;
  while (!check()) {
    assert.ok(Date.now() < deadline, 'owned fixture condition deadline');
    await pause();
  }
}
const childScript = ${JSON.stringify(childScript)};
const parentScript = [
  "const fs = require('node:fs');",
  "const { spawn } = require('node:child_process');",
  "const root = " + JSON.stringify(root) + ";",
  "const child = spawn('setsid', ['node', '-e', " + JSON.stringify(childScript) + ", root], { stdio: 'ignore' });",
  "child.unref(); const deadline = Date.now() + 3000;",
  "const timer = setInterval(() => {",
  "if (fs.existsSync(root + '/source')) {",
  "const text = fs.readFileSync('/proc/self/stat', 'utf8');",
  "fs.writeFileSync(root + '/parent-group', text.slice(text.lastIndexOf(')') + 1).trim().split(/\\s+/)[2]);",
  "clearInterval(timer);",
  "} else if (Date.now() >= deadline) { clearInterval(timer); process.exitCode = 71; }",
  "}, 10);",
].join('\n');
(async () => {
  let identity;
  try {
    const launched = spawnSync('node', [supervisor, 'foreground', JSON.stringify({
      argv: ['node', '-e', parentScript], cwd: '/workspace/project',
      env: { PATH: process.env.PATH }, deadlineMs: Date.now() + 5000,
      cleanupMs: 1000, maxOutputBytes: 4096,
    })], { timeout: 6000, maxBuffer: 16384 });
    if (launched.error) throw launched.error;
    assert.equal(launched.status, 0, launched.stderr.toString());
    const result = JSON.parse(launched.stdout.toString());
    assert.equal(result.execution_outcome, 'completed');
    assert.equal(result.exit_code, 0);
    identity = JSON.parse(fs.readFileSync(root + '/identity', 'utf8'));
    assert.notEqual(identity.group, fs.readFileSync(root + '/parent-group', 'utf8'));
    assert.equal(stat(identity.pid)?.birth, identity.birth);
    assert.equal(fs.readFileSync(root + '/source', 'utf8'), 'before parent exit');
    // An explicit handshake proves a new write after the supervisor returned.
    fs.writeFileSync(root + '/continue', '1');
    await until(() => fs.readFileSync(root + '/source', 'utf8') === 'after supervisor exit');
    console.log(JSON.stringify({ command: 'completed', escapedWriterAfterExit: true, allWritersStopped: false }));
  } finally {
    fs.writeFileSync(root + '/stop', '1');
    identity ??= fs.existsSync(root + '/identity') ? JSON.parse(fs.readFileSync(root + '/identity', 'utf8')) : null;
    if (identity) await until(() => {
      const current = stat(identity.pid);
      return !current || current.birth !== identity.birth || current.state === 'Z';
    }, 11000);
    fs.rmSync(root, { recursive: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
`;
