import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'output/releases');
const name = `gorodskie-pokrytiya-${new Date().toISOString().replace(/[:.]/g, '-')}.tar.gz`;
const archive = join(output, name);
const temporaryArchive = archive + '.tmp';
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Запустите сборку командой npm run release.');

const runtimeFiles = [
  '.env.example', '.nvmrc', 'package.json', 'package-lock.json',
  'deploy/gorodskie-pokrytiya.cron', 'deploy/gorodskie-pokrytiya.service',
  'deploy/nginx-seo.conf', 'deploy/nginx-site.conf', 'docs/deploy.md',
  'scripts/indexnow.mjs', 'src/seo/pages.ts', 'src/content/coatings.json',
  'src/tasks/backup.ts', 'src/tasks/deliver.ts',
  'src/lib/lead-labels.ts', 'src/lib/lead-options.ts',
  'src/lib/server/lead-input.ts', 'src/lib/server/leads-db.ts',
];

function run(command, arguments_, cwd, env) {
  const result = spawnSync(command, arguments_, { cwd, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Сбой команды ${command} ${arguments_.join(' ')}`);
}

const leadsEnabled = process.env.LEADS_ENABLED === '1' ? '1' : '0';
const buildEnv = { ...process.env, GP_PAGES_PREVIEW: '0', SEO_PREVIEW: '0', LEADS_ENABLED: leadsEnabled, LEADS_DEMO: '0' };
await mkdir(output, { recursive: true });
// Astro resolves externalized packages from the build directory during prerendering.
const workspace = await mkdtemp(join(output, '.build-'));
const staging = join(workspace, 'release');

try {
  await mkdir(staging, { mode: 0o755 });
  run(process.execPath, [npm, 'run', 'check'], root, buildEnv);
  run(process.execPath, [npm, 'run', 'build', '--', '--outDir', join(staging, 'dist')], root, buildEnv);

  for (const file of runtimeFiles) {
    const target = join(staging, file);
    await mkdir(dirname(target), { recursive: true });
    await cp(join(root, file), target);
  }

  run(process.execPath, ['scripts/indexnow.mjs', '--dry-run', '--first-release'], staging, {
    ...buildEnv,
    INDEXNOW_STATE_DIR: join(workspace, 'indexnow'),
  });

  await writeFile(join(staging, 'release.json'), JSON.stringify({ node: process.version, leadsEnabled }, null, 2) + '\n');
  run('tar', ['-czf', temporaryArchive, '-C', staging, '.'], root, { ...process.env, COPYFILE_DISABLE: '1' });
  const digest = createHash('sha256').update(await readFile(temporaryArchive)).digest('hex');
  await rename(temporaryArchive, archive);
  await writeFile(archive + '.sha256', `${digest}  ${name}\n`);
  console.log(`Релиз: ${archive}`);
} finally {
  await rm(workspace, { recursive: true, force: true });
  await rm(temporaryArchive, { force: true });
}
