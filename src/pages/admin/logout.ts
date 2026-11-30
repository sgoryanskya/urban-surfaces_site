import type { APIRoute } from 'astro';
import { adminLogin, endAdminSession } from '../../lib/server/admin-auth';

export const prerender = false;

export const POST: APIRoute = ({ cookies, redirect, url }) => {
  endAdminSession(cookies, url);
  return redirect(adminLogin, 303);
};
