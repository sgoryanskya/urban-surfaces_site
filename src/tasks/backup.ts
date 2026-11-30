import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { backup } from 'node:sqlite';
import { openLeadsDatabase } from '../lib/server/leads-db.ts';

const target = process.env.LEADS_BACKUP_DIR;
if (!target) throw new Error('Укажите каталог резервных копий в LEADS_BACKUP_DIR.');

const directory = resolve(target);
await mkdir(directory, { recursive: true, mode: 0o700 });
const timestamp = new Date().toISOString().replaceAll(':', '-');
const filename = join(directory, `leads-${timestamp}-${randomUUID().slice(0, 8)}.sqlite`);
const temporary = filename + '.tmp';
try {
  await backup(openLeadsDatabase(), temporary);
  await rename(temporary, filename);
  console.log('Создана копия базы', filename);
} finally {
  await rm(temporary, { force: true });
}
