import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const data = process.env.VIBEEASY_PREVIEW_DATA_DIR || `${root}.data`;
const migration = spawnSync('pnpm', ['exec', 'wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', data], { cwd: root, stdio: 'inherit' });
if (migration.status !== 0) process.exit(migration.status || 1);
const server = spawn('pnpm', ['exec', 'vite', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.kill(signal));
server.on('exit', code => process.exit(code || 0));
