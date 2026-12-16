import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { canonicalPath, isIndexablePath, siteOrigin } from './src/seo/pages.ts';
import { legacyRedirects } from './src/seo/redirects.ts';

if (existsSync('.env')) loadEnvFile('.env');

const siteCssVersion = createHash('sha256')
  .update(readFileSync(new URL('./assets/css/site.css', import.meta.url)))
  .digest('hex')
  .slice(0, 12);

const pagesPreview = process.env.GP_PAGES_PREVIEW === '1';
if (pagesPreview) {
  process.env.LEADS_ENABLED = '0';
  process.env.SEO_PREVIEW = '1';
}

export default defineConfig({
  site: pagesPreview ? 'https://sgoryanskya.github.io' : siteOrigin,
  base: pagesPreview ? '/urban-surfaces_site/' : '/',
  output: 'static',
  publicDir: './assets',
  adapter: node({ mode: 'standalone' }),
  session: false,
  security: { allowedDomains: [{ protocol: 'https', hostname: new URL(siteOrigin).hostname }] },
  build: { redirects: false },
  vite: { define: { 'import.meta.env.PUBLIC_SITE_CSS_VERSION': JSON.stringify(siteCssVersion) } },
  devToolbar: { enabled: false },
  integrations: process.env.SEO_PREVIEW === '1' ? [] : [sitemap({
    filter: (url) => isIndexablePath(new URL(url).pathname),
    serialize: (item) => ({ ...item, url: new URL(canonicalPath(new URL(item.url).pathname), siteOrigin).href }),
  })],
  redirects: legacyRedirects,
});
