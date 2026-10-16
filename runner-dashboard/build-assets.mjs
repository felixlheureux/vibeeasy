import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const result = spawnSync(process.execPath, ['node_modules/@tailwindcss/cli/dist/index.mjs', '-i', 'assets/tailwind.css', '-o', 'static/app.css', '--minify'], { stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status || 1);
await copyFile('node_modules/htmx.org/dist/htmx.min.js', 'static/htmx.min.js');
const icons = ['terminal','layout-dashboard','list-todo','history','server','git-branch','play','shield-check','message-square-plus','arrow-right','coffee','radio','arrow-up-right','git-commit-horizontal','search','chevron-right','arrow-left','pause','square','check','download','circle-alert'];
const symbols = await Promise.all(icons.map(async name => {
  const svg = await readFile(`node_modules/lucide-static/icons/${name}.svg`, 'utf8');
  const body = svg.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '');
  return `<symbol id="${name}" viewBox="0 0 24 24">${body}</symbol>`;
}));
await writeFile('static/icons.svg', `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('')}</svg>\n`);
const licenses = await Promise.all(['htmx.org','lucide-static','tailwindcss'].map(async name => `${name}\n${await readFile(`node_modules/${name}/LICENSE`, 'utf8')}`));
await writeFile('static/THIRD-PARTY-LICENSES.txt', licenses.join('\n\n---\n\n'));
