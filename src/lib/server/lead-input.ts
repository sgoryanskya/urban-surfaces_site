import { normalizedPhone, objectOptions } from '../lead-options.ts';
import { coatingTitle } from '../lead-labels.ts';

export interface LeadInput {
  form: 'calc' | 'call';
  name: string;
  phone: string;
  type: string | null;
  coating: string | null;
  address: string | null;
  area: number | null;
  source: string;
  submissionId: string | null;
}

export const isUuid = (value: string) => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

export function parseLead(params: URLSearchParams): LeadInput | null {
  const form = params.get('form');
  const name = params.get('name')?.trim() ?? '';
  const phoneInput = params.get('phone')?.trim() ?? '';
  const phone = phoneInput.length <= 22 ? normalizedPhone(phoneInput) : null;
  const source = params.get('source') ?? '/';
  const submissionId = params.get('submission_id') || null;
  if ((form !== 'calc' && form !== 'call') || !name || name.length > 80 || !phone || params.get('consent') !== 'yes') return null;
  if (submissionId && !isUuid(submissionId)) return null;

  const context = {
    form, name, phone, submissionId,
    source: /^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$/i.test(source) && source.length <= 160 ? source : '/',
  } as const;
  if (form === 'call') return { ...context, type: null, coating: null, address: null, area: null };

  const type = objectOptions.find((option) => option === params.get('type'));
  const coating = params.get('coat') || null;
  const address = params.get('address')?.trim() || null;
  const areaText = params.get('area') || '';
  const area = areaText ? Number(areaText) : null;
  if (!type || (coating && !coatingTitle(coating)) || (address && address.length > 160)) return null;
  if (area !== null && (!/^\d+$/.test(areaText) || !Number.isSafeInteger(area) || area < 1)) return null;

  return { ...context, type, coating, address, area };
}
