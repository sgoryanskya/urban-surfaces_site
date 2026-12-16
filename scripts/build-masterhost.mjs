import { spawnSync } from 'node:child_process';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { seoPages, siteOrigin } from '../src/seo/pages.ts';
import { legacyRedirects } from '../src/seo/redirects.ts';

const root = new URL('../', import.meta.url);
const output = new URL('output/masterhost/', root);
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Запустите сборку командой npm run build:masterhost.');

const build = spawnSync(process.execPath, [npm, 'run', 'build', '--', '--outDir', fileURLToPath(output)], {
  cwd: root,
  env: { ...process.env, GP_PAGES_PREVIEW: '0', SEO_PREVIEW: '0', LEADS_ENABLED: '0', LEADS_DEMO: '0' },
  stdio: 'inherit',
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const client = new URL('client/', output);
const files = await readdir(client, { recursive: true });
const privateFile = files.find((file) => /(^|\/)(?:\.env(?:\.|$)|\.(?:data|git)(?:\/|$)|[^/]+\.(?:pem|key|sqlite(?:-wal|-shm)?|db)$)/i.test(file));
if (privateFile) throw new Error('В публичной сборке найден закрытый файл: ' + privateFile);

for (const [path] of seoPages) {
  const html = await readFile(new URL(path.slice(1) + 'index.html', client), 'utf8');
  if (!html.includes(`<link rel="canonical" href="${siteOrigin}${path}"`) || !html.includes('data-online-requests="disabled"')) {
    throw new Error('Проверьте canonical и состояние форм на странице ' + path);
  }
}

const escapePattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const canonicalRule = `RewriteRule ^ ${siteOrigin}%{REQUEST_URI} [R=301,L,NE]`;
const redirects = Object.entries(legacyRedirects).flatMap(([from, to]) => {
  const rule = `RewriteRule ^${escapePattern(from.slice(1))}/?$ ${siteOrigin}${to} [R=301,L,NE${from === '/index.php' ? ',QSD' : ''}]`;
  return from === '/index.html'
    ? ['RewriteCond %{THE_REQUEST} \\s/+index\\.html[?\\s] [NC]', rule]
    : [rule];
});

await writeFile(new URL('.htaccess', client), [
  'DirectoryIndex index.html',
  'ErrorDocument 404 /404.html',
  'RewriteEngine On',
  'RewriteRule ^\\.well-known/(acme-challenge|pki-validation)/ - [L]',
  ...redirects,
  'RewriteCond %{REQUEST_FILENAME} -d',
  `RewriteRule ^(.*[^/])$ ${siteOrigin}/$1/ [R=301,L,NE]`,
  `RewriteCond %{HTTP_HOST} !^${escapePattern(new URL(siteOrigin).hostname)}$ [NC]`,
  canonicalRule,
  'RewriteCond %{HTTPS} !=on',
  // Masterhost forwards the original request port to Apache in the Port header.
  'RewriteCond %{HTTP:PORT} !^443$',
  canonicalRule,
  '',
].join('\n'));
console.log(fileURLToPath(client));
