import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { canonicalPath, isIndexablePath, siteOrigin } from './src/seo/pages.ts';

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
  redirects: {
    '/index.html': '/',
    '/index.php': '/kontakty/',
    '/feedback.html': '/kontakty/',
    '/o-kompanii.html': '/o-kompanii/',
    '/privacy.html': '/privacy/',
    '/portfolio': '/obekty/',
    '/tipy-obektov': '/obekty/',
    '/4-detskie-ploschadki.html': '/obekty/kids/',
    '/5-sportivnye-ploschadki.html': '/obekty/sport/',
    '/6-parki-obschestvennye-prostranstva.html': '/obekty/public/',
    '/9-parki.html': '/obekty/parks/',
    '/amorvey-duo-and-amorvey-duo-plus.html': '/pokrytiya/duo/',
    '/amorway-trio.html': '/pokrytiya/trio/',
    '/amorway-epdm.html': '/pokrytiya/epdm/',
    '/amorterra.html': '/pokrytiya/terra/',
    '/pokrytiya/montazh': '/pokrytiya/#montazh',
  },
});
