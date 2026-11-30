import type { AstroCookies } from 'astro';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const adminLogin = '/admin/login/';
export const adminLeads = '/admin/leads/';
const sessionCookie = 'gp_admin_session';
const sessionTtl = 8 * 60 * 60;
const sessions = new Map<string, number>();

const failureWindow = 5 * 60_000;
const maxFailures = 10;
const failures = new Map<string, { count: number; expires: number }>();

export function adminDestination(value: string | null) {
  if (!value?.startsWith('/admin/')) return adminLeads;
  const parsed = new URL(value, 'http://localhost');
  return /^\/admin\/leads\/?$/.test(parsed.pathname) ? adminLeads + parsed.search : adminLeads;
}

export function adminConfigured() {
  return Boolean(process.env.ADMIN_USER && process.env.ADMIN_PASSWORD);
}

const digest = (value: string) => createHash('sha256').update(value).digest();

export function verifyAdmin(username: string, password: string) {
  const expectedUser = process.env.ADMIN_USER;
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (!expectedUser || !expectedPassword) return false;
  const matchesUser = timingSafeEqual(digest(username), digest(expectedUser));
  const matchesPassword = timingSafeEqual(digest(password), digest(expectedPassword));
  return matchesUser && matchesPassword;
}

export function hasAdminSession(cookies: AstroCookies) {
  const token = cookies.get(sessionCookie)?.value;
  if (!token || !adminConfigured()) return false;
  const expires = sessions.get(token);
  if (expires && expires > Date.now()) return true;
  sessions.delete(token);
  return false;
}

function cookieOptions(url: URL) {
  const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  return { path: '/admin', httpOnly: true, sameSite: 'strict' as const, secure: !local };
}

export function endAdminSession(cookies: AstroCookies, url: URL) {
  const token = cookies.get(sessionCookie)?.value;
  if (token) sessions.delete(token);
  cookies.delete(sessionCookie, cookieOptions(url));
}

export function startAdminSession(cookies: AstroCookies, url: URL) {
  const previous = cookies.get(sessionCookie)?.value;
  if (previous) sessions.delete(previous);
  const now = Date.now();
  for (const [id, expires] of sessions) if (expires <= now) sessions.delete(id);
  const token = randomBytes(32).toString('hex');
  sessions.set(token, now + sessionTtl * 1000);
  cookies.set(sessionCookie, token, { ...cookieOptions(url), maxAge: sessionTtl });
}

export function loginRetryAfter(client: string) {
  const entry = failures.get(client);
  if (!entry || entry.expires <= Date.now() || entry.count < maxFailures) return 0;
  return Math.ceil((entry.expires - Date.now()) / 1000);
}

export function recordLoginFailure(client: string) {
  const now = Date.now();
  for (const [address, entry] of failures) if (entry.expires <= now) failures.delete(address);
  const existing = failures.get(client);
  if (existing) existing.count += 1;
  else {
    if (failures.size >= 1024) {
      const oldest = failures.keys().next().value;
      if (oldest) failures.delete(oldest);
    }
    failures.set(client, { count: 1, expires: now + failureWindow });
  }
}

export function clearLoginFailures(client: string) {
  failures.delete(client);
}
