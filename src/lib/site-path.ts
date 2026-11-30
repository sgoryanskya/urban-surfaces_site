const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export const sitePath = (pathname: string) => base + pathname;

export function siteRoute(pathname: string) {
  if (base && (pathname === base || pathname.startsWith(base + '/'))) {
    return pathname.slice(base.length) || '/';
  }
  return pathname;
}
