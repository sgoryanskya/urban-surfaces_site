import nodemailer from 'nodemailer';
import { coatingTitle, formTitle } from '../lib/lead-labels.ts';
import { claimLeadForDelivery, recordDelivery } from '../lib/server/leads-db.ts';

const { SMTP_HOST, SMTP_FROM, SMTP_TO, SMTP_USER, SMTP_PASSWORD } = process.env;
if (!SMTP_HOST || !SMTP_FROM || !SMTP_TO) {
  console.log('Почта не настроена. Заявки остаются в базе.');
  process.exit(0);
}

const port = Number(process.env.SMTP_PORT || 587);
const transport = nodemailer.createTransport({
  host: SMTP_HOST,
  port,
  secure: port === 465,
  requireTLS: process.env.SMTP_REQUIRE_TLS !== '0',
  auth: SMTP_USER && SMTP_PASSWORD ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
  connectionTimeout: 15_000,
  greetingTimeout: 15_000,
  socketTimeout: 30_000,
});

for (let count = 0; count < 20; count++) {
  const lead = claimLeadForDelivery();
  if (!lead) break;
  const title = formTitle(lead.form);
  const lines = [
    'Заявка ' + lead.id,
    'Тип заявки: ' + title,
    'Дата: ' + lead.created_at,
    'Имя: ' + lead.name,
    'Телефон: ' + lead.phone,
    lead.object_type && 'Объект: ' + lead.object_type,
    lead.coating && 'Покрытие: ' + coatingTitle(lead.coating),
    lead.address && 'Адрес объекта: ' + lead.address,
    lead.area && 'Площадь, м²: ' + lead.area,
    'Страница: ' + lead.source,
  ].filter(Boolean);

  try {
    const result = await transport.sendMail({
      from: SMTP_FROM,
      to: SMTP_TO,
      subject: `${title} с сайта · ${lead.id.slice(0, 8)}`,
      messageId: `<${lead.id}@gorodskie-pokrytiya.ru>`,
      text: lines.join('\n'),
    });
    if (result.rejected.length) throw new Error('SMTP recipients rejected');
  } catch (error) {
    const code = error && typeof error === 'object' && 'responseCode' in error ? Number(error.responseCode) : 0;
    const status = recordDelivery(lead, code ? `Ошибка SMTP ${code}` : 'Почтовый сервер недоступен', code < 500);
    console.log(lead.id, status);
    continue;
  }
  console.log(lead.id, recordDelivery(lead));
}
