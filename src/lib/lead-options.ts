export const objectOptions = [
  'Игровая площадка',
  'Спортивная площадка',
  'Парк',
  'Общественное пространство',
  'Другое',
] as const;

export function nationalDigits(value: string) {
  const digits = value.replace(/\D/g, '');
  const national = value.trimStart().startsWith('+') ? digits.slice(1) : digits;
  return national.length === 11 && /^[78]/.test(national) ? national.slice(1) : national;
}

export function normalizedPhone(value: string) {
  const phone = value.trim();
  if (!/^\+?[\d\s()-]+$/.test(phone) || (phone.startsWith('+') && !/^\+\s*7/.test(phone))) return null;
  const digits = nationalDigits(phone);
  return digits.length === 10 ? `+7${digits}` : null;
}
