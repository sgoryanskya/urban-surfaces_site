import { spawnSync } from 'node:child_process';
import { readdir, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const output = new URL('output/github-pages/', root);
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Запустите сборку командой npm run build:pages.');

const build = spawnSync(process.execPath, [npm, 'run', 'build', '--', '--outDir', fileURLToPath(output)], {
  cwd: root,
  env: { ...process.env, GP_PAGES_PREVIEW: '1' },
  stdio: 'inherit',
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const client = new URL('client/', output);
for (const file of await readdir(client)) {
  if (/^[0-9a-f]{32}\.txt$/i.test(file)) await unlink(new URL(file, client));
}
await writeFile(new URL('.nojekyll', client), '');
console.log(fileURLToPath(client));
