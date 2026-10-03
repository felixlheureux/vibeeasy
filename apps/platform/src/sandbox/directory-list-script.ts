// Linux-only producer run through the existing Sandbox argv execution port.
// Pin every path component without following symlinks; enumerate in filesystem order.
// One lookahead proves overflow without scanning the rest of the directory.
export const LIST_DIRECTORY_SCRIPT = `
const fs = require('node:fs');
const [root, relative, entryBudget, byteBudget] = process.argv.slice(1);
const maxEntries = Number(entryBudget), maxBytes = Number(byteBudget);
const flags = fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW;
let fd, dir;
try {
  fd = fs.openSync(root, flags);
  for (const component of relative.split('/').filter(Boolean)) {
    if (component === '.' || component === '..') process.exit(2);
    const next = fs.openSync('/proc/self/fd/' + fd + '/' + component, flags);
    fs.closeSync(fd);
    fd = next;
  }
  const pinned = '/proc/self/fd/' + fd;
  dir = fs.opendirSync(pinned, { bufferSize: 1, encoding: 'utf8' });
  const files = [];
  let truncated = false;
  // Reserve the longer (false) completeness flag, commas and JSON envelope.
  let bytes = Buffer.byteLength(JSON.stringify({ files: [], truncated: false }));
  for (;;) {
    const child = dir.readSync();
    if (!child) break;
    if (files.length === maxEntries) { truncated = true; break; }
    const stat = fs.lstatSync(pinned + '/' + child.name, { bigint: true });
    const size = Number(stat.size);
    if (!Number.isSafeInteger(size) || size < 0) throw new Error('directory_stat_size_invalid');
    const entry = {
      path: relative ? relative + '/' + child.name : child.name,
      is_dir: stat.isDirectory(),
      size,
    };
    const cost = Buffer.byteLength(JSON.stringify(entry)) + (files.length ? 1 : 0);
    if (bytes + cost > maxBytes) { truncated = true; break; }
    files.push(entry);
    bytes += cost;
  }
  process.stdout.write(JSON.stringify({ files, truncated }));
} catch (error) {
  // Fixed categories only: never print absolute paths or filesystem messages.
  process.stderr.write(['ENOENT', 'EACCES', 'ENOTDIR', 'ELOOP'].includes(error.code)
    ? error.code : 'directory_read_failed');
  process.exitCode = error.code === 'ELOOP' ? 2 : 3;
} finally {
  if (dir) dir.closeSync();
  if (fd !== undefined) fs.closeSync(fd);
}
`;
