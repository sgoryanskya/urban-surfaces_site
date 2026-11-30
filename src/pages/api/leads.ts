import type { APIRoute } from 'astro';
import { readUrlEncodedForm } from '../../lib/server/form-body';
import { parseLead } from '../../lib/server/lead-input';
import { storeLead } from '../../lib/server/leads-db';

export const prerender = false;

const headers = { 'Cache-Control': 'no-store' };

export const POST: APIRoute = async ({ request }) => {
  if (process.env.LEADS_ENABLED !== '1') return Response.json({ error: 'Приём заявок приостановлен' }, { status: 503, headers });

  const contentType = request.headers.get('content-type')?.split(';')[0].toLowerCase();
  if (contentType !== 'application/x-www-form-urlencoded') return Response.json({ error: 'Неподдерживаемый формат заявки' }, { status: 415, headers });

  let params: URLSearchParams | null;
  try {
    params = await readUrlEncodedForm(request, 8192);
  } catch {
    return Response.json({ error: 'Проверьте данные заявки' }, { status: 400, headers });
  }
  if (!params) return Response.json({ error: 'Слишком большой запрос' }, { status: 413, headers });
  const lead = parseLead(params);
  if (!lead) return Response.json({ error: 'Проверьте данные заявки и отметьте согласие' }, { status: 400, headers });

  try {
    const { id, created } = storeLead(lead);
    const status = created ? 201 : 200;
    if (request.headers.get('accept')?.includes('application/json')) return Response.json({ id }, { status, headers });
    return new Response('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Заявка отправлена</title><link rel="stylesheet" href="/css/site.css"><main class="container section"><h1>Заявка отправлена</h1><p>Спасибо! Мы перезвоним вам.</p><a href="/">На главную</a></main></html>', {
      status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
    });
  } catch {
    console.error('Не удалось сохранить заявку в SQLite');
    return Response.json({ error: 'Не удалось сохранить заявку, попробуйте ещё раз' }, { status: 503, headers });
  }
};
