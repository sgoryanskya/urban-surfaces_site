import { defineMiddleware } from 'astro:middleware';
import { adminDestination, adminLeads, adminLogin, hasAdminSession } from './lib/server/admin-auth';

const privateHeaders = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'same-origin',
};

export const onRequest = defineMiddleware(async ({ request, url, cookies }, next) => {
  let pathname: string;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { return new Response('Некорректный адрес.', { status: 400 }); }
  if (!/^\/+admin(?:\/|$)/.test(pathname)) return next();

  if (!/^\/admin\/login\/?$/.test(pathname) && !hasAdminSession(cookies)) {
    const destination = adminDestination(url.pathname + url.search);
    const location = destination === adminLeads ? adminLogin : adminLogin + '?' + new URLSearchParams({ next: destination });
    return new Response(null, {
      status: request.method === 'GET' || request.method === 'HEAD' ? 302 : 303,
      headers: { ...privateHeaders, Location: location },
    });
  }

  const response = await next();
  for (const [name, value] of Object.entries(privateHeaders)) response.headers.set(name, value);
  return response;
});
