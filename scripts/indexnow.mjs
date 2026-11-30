import { createHash } from 'node:crypto';
import { mkdir, open, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { getSeoPage, isIndexablePath, seoPages, siteOrigin } from '../src/seo/pages.ts';

const buildDir = resolve('dist/client');
const stateDir = resolve(process.env.INDEXNOW_STATE_DIR || '.data/indexnow');
const stateFile = join(stateDir, 'state.json');
const hostname = new URL(siteOrigin).hostname;
const endpoint = 'https://api.indexnow.org/indexnow';
const legacyPaths = [
  '/', '/o-kompanii.html', '/index.php?do=feedback', '/portfolio/', '/tipy-obektov/',
  '/4-detskie-ploschadki.html', '/5-sportivnye-ploschadki.html',
  '/6-parki-obschestvennye-prostranstva.html', '/9-parki.html',
  '/amorvey-duo-and-amorvey-duo-plus.html', '/amorway-trio.html', '/amorway-epdm.html', '/amorterra.html',
];

const sha256 = (body) => createHash('sha256').update(body).digest('hex');
const absolute = (path) => new URL(path, siteOrigin).href;
const noindex = (html) => /<meta\s+name="robots"\s+content="[^"]*\bnoindex\b/i.test(html);
const log = (details) => console.log(JSON.stringify({ time: new Date().toISOString(), ...details }));

async function readRelease() {
  const keys = (await readdir(buildDir)).filter((file) => /^[0-9a-f]{32}\.txt$/.test(file));
  if (keys.length !== 1) throw new Error('В dist/client ожидается один файл ключа IndexNow.');
  const keyLocation = absolute('/' + keys[0]);
  const key = (await readFile(join(buildDir, keys[0]), 'utf8')).trim();
  if (key !== keys[0].slice(0, -4)) throw new Error('Содержимое файла ключа и его имя различаются.');

  const pages = new Map();
  for (const [path, page] of seoPages.filter(([path]) => isIndexablePath(path))) {
    const url = absolute(path);
    const html = await readFile(join(buildDir, path.slice(1), 'index.html'));
    const markup = html.toString('utf8');
    if (noindex(markup) || !markup.includes('<link rel="canonical" href="' + url + '"')) {
      throw new Error('Сборка должна быть индексируемой, с подтверждённым canonical. Страница: ' + url);
    }
    const coverPath = 'seo/' + page.cover.id + '.jpg';
    const cover = await readFile(join(buildDir, coverPath));
    const htmlHash = sha256(html);
    const coverHash = sha256(cover);
    pages.set(url, { htmlHash, coverHash, image: absolute('/' + coverPath) });
  }
  const snapshot = Object.fromEntries([...pages].map(([url, page]) => [
    url, sha256(page.htmlHash + page.coverHash),
  ]));

  const sitemapFiles = (await readdir(buildDir)).filter((file) => /^sitemap-\d+\.xml$/.test(file));
  const mapUrls = [];
  for (const file of sitemapFiles) {
    const xml = await readFile(join(buildDir, file), 'utf8');
    mapUrls.push(...Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (entry) => entry[1]));
  }
  if (mapUrls.length !== pages.size || new Set(mapUrls).size !== pages.size || mapUrls.some((url) => !pages.has(url))) {
    throw new Error('Список URL в HTML-сборке и sitemap различается.');
  }
  return { key, keyLocation, pages, snapshot };
}

async function readState() {
  let text;
  try {
    text = await readFile(stateFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const state = JSON.parse(text);
  const localUrl = (value) => {
    const url = new URL(value);
    return url.origin === siteOrigin && !url.hash && !url.username && !url.password;
  };
  if (state.origin !== siteOrigin || !state.published || !Object.keys(state.published).length ||
      !Array.isArray(state.pending) || ![...Object.keys(state.published), ...state.pending].every(localUrl)) {
    throw new Error('Повреждена история IndexNow. Восстановите последний полный снимок выпуска.');
  }
  return state;
}

function changes(before, after) {
  const added = Object.keys(after).filter((url) => !(url in before));
  const updated = Object.keys(after).filter((url) => url in before && before[url] !== after[url]);
  const removed = Object.keys(before).filter((url) => !(url in after));
  return { added, updated, removed };
}

const live = (url) => fetch(url, {
  redirect: 'manual',
  headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'UrbanSurfaces-Release/1.0' },
  signal: AbortSignal.timeout(12000),
});

async function verifyPublished(url, expected) {
  const response = await live(url);
  if (expected) {
    if (response.status !== 200 || sha256(Buffer.from(await response.arrayBuffer())) !== expected.htmlHash) {
      throw new Error('На основном домене ещё не вышел ожидаемый HTML: ' + url);
    }
    const image = await live(expected.image);
    if (image.status !== 200 || sha256(Buffer.from(await image.arrayBuffer())) !== expected.coverHash) {
      throw new Error('На основном домене ещё не вышла ожидаемая обложка: ' + expected.image);
    }
    return;
  }
  const target = response.headers.get('location');
  if ([404, 410].includes(response.status)) return;
  if ([301, 308].includes(response.status) && target) {
    const destination = new URL(target, url);
    if (destination.origin === siteOrigin && getSeoPage(destination.pathname)) return;
  }
  if (response.status === 200 && (/\bnoindex\b/i.test(response.headers.get('x-robots-tag') || '') ||
      noindex(await response.text()))) return;
  throw new Error('Прежний URL ещё не удалён из индексации или не отдаёт постоянный редирект: ' + url);
}

async function saveState(state) {
  const temporary = stateFile + '.tmp';
  await writeFile(temporary, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  await rename(temporary, stateFile);
}

function retryDelay(value, attempt) {
  const requested = /^\d+$/.test(value || '') ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  if (Number.isFinite(requested) && requested > 60) throw new Error('IndexNow запрашивает более поздний повтор.');
  return 1000 * Math.max(Number.isFinite(requested) ? requested : 0, 2 ** attempt);
}

async function submitBatch(payload, revision) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    }).catch((error) => {
      log({ event: 'network-error', revision, attempt, error: error.message });
      return null;
    });
    if (response) {
      log({ event: 'indexnow-response', revision, attempt, status: response.status, urls: payload.urlList });
      if (response.status === 200 || response.status === 202) return;
      if (response.status !== 429 && response.status < 500) throw new Error('IndexNow отклонил пачку. HTTP ' + response.status);
    }
    if (attempt < 3) await sleep(retryDelay(response?.headers.get('retry-after'), attempt));
  }
  throw new Error('Попытки IndexNow исчерпаны. Пачка сохранена для повтора.');
}

async function processRelease(release, { publish, firstRelease }) {
  const stored = await readState();
  const before = stored?.published ?? (firstRelease
    ? Object.fromEntries(legacyPaths.map((path) => [absolute(path), 'legacy']))
    : release.snapshot);
  const delta = changes(before, release.snapshot);
  const pending = [...new Set([...(stored?.pending ?? []), ...Object.values(delta).flat()])].sort();
  const revision = sha256(JSON.stringify(release.snapshot)).slice(0, 16);
  const payload = (urls) => ({ host: hostname, key: release.key, keyLocation: release.keyLocation, urlList: urls });

  if (!publish) {
    log({ event: 'dry-run', revision, baseline: !stored && !firstRelease, ...delta, payload: payload(pending) });
    return;
  }
  if (stored && pending.length === 0) {
    log({ event: 'unchanged', revision });
    return;
  }
  const keyResponse = await live(release.keyLocation);
  if (keyResponse.status !== 200 || (await keyResponse.text()).trim() !== release.key) {
    throw new Error('Ключ IndexNow должен отдавать 200 и своё значение на основном домене.');
  }
  const verifyUrls = stored ? pending : [...new Set([...release.pages.keys(), ...pending])];
  for (const url of verifyUrls) await verifyPublished(url, release.pages.get(url));
  const state = { origin: siteOrigin, published: release.snapshot, pending };
  await saveState(state);
  while (state.pending.length) {
    const batch = state.pending.slice(0, 10000);
    await submitBatch(payload(batch), revision);
    state.pending = state.pending.slice(batch.length);
    await saveState(state);
  }
  log({ event: 'release-recorded', revision, ...delta });
}

const args = new Set(process.argv.slice(2));
if ([...args].some((arg) => !['--publish', '--dry-run', '--first-release'].includes(arg)) ||
    (args.has('--publish') && args.has('--dry-run'))) {
  throw new Error('Использование: npm run indexnow -- [--dry-run | --publish] [--first-release]');
}
const mode = { publish: args.has('--publish'), firstRelease: args.has('--first-release') };
if (process.env.SEO_PREVIEW === '1') throw new Error('IndexNow выключен на стенде.');
const release = await readRelease();
if (!mode.publish) {
  await processRelease(release, mode);
} else {
  await mkdir(stateDir, { recursive: true });
  const lockPath = join(stateDir, 'publish.lock');
  const lock = await open(lockPath, 'wx');
  try {
    await lock.writeFile(String(process.pid));
    await processRelease(release, mode);
  } finally {
    await lock.close();
    await rm(lockPath);
  }
}
