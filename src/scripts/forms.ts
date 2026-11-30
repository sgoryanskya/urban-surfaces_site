import { nationalDigits, normalizedPhone } from '../lib/lead-options';
import { $, $$, motion } from './dom';

const attempts = new WeakMap<HTMLFormElement, { body: string; key: string }>();

function fieldState(input: HTMLInputElement, invalid: boolean) {
  input.closest('.field, .check')?.classList.toggle('has-error', invalid);
  input.setAttribute('aria-invalid', String(invalid));
}

export function resetForms(root: ParentNode) {
  for (const wrapper of $$('[data-form-wrap]', root)) {
    if (!wrapper.classList.contains('is-sent')) continue;
    wrapper.classList.remove('is-sent');
    const form = $('form', wrapper) as HTMLFormElement | null;
    if (form) { form.reset(); attempts.delete(form); }
  }
  for (const input of $$<HTMLInputElement>('input[aria-invalid="true"]', root)) fieldState(input, false);
  for (const alert of $$('.form-alert', root)) alert.hidden = true;
}

function displayPhone(digits: string) {
  if (!digits) return '';
  let result = '+7 ' + digits.slice(0, 3);
  if (digits.length > 3) result += ' ' + digits.slice(3, 6);
  if (digits.length > 6) result += '-' + digits.slice(6, 8);
  if (digits.length > 8) result += '-' + digits.slice(8, 10);
  return result;
}

export function setupForms() {
  for (const form of $$<HTMLFormElement>('form[data-form]')) {
    const phone = $<HTMLInputElement>('input[name="phone"]', form)!;
    const area = $<HTMLInputElement>('input[name="area"]', form);
    const name = $<HTMLInputElement>('input[name="name"]', form)!;
    const consent = $<HTMLInputElement>('input[name="consent"]', form)!;
    const alert = $('.form-alert', form)!;
    const button = $<HTMLButtonElement>('button[type="submit"]', form)!;
    const wrapper = form.closest<HTMLElement>('[data-form-wrap]')!;
    const confirmation = $('.form-ok', wrapper)!;
    form.noValidate = true;

    phone.addEventListener('blur', () => {
      if (normalizedPhone(phone.value)) phone.value = displayPhone(nationalDigits(phone.value));
    });
    for (const input of [area, name, phone, consent]) {
      input?.addEventListener('input', () => { fieldState(input, false); alert.hidden = true; });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      const invalid = [
        [area, area && !area.validity.valid],
        [name, !name.value.trim()],
        [phone, !normalizedPhone(phone.value)],
        [consent, !consent.checked],
      ] as const;
      for (const [input, error] of invalid) if (input) fieldState(input, Boolean(error));
      const first = invalid.find(([, error]) => error)?.[0];
      if (first) return first.focus();

      alert.hidden = true;
      const fields = new URLSearchParams();
      for (const [key, value] of new FormData(form)) if (typeof value === 'string') fields.set(key, value);
      const body = fields.toString();
      const recorded = attempts.get(form);
      const key = recorded?.body === body ? recorded.key : crypto.randomUUID();
      attempts.set(form, { body, key });
      fields.set('submission_id', key);

      const originalLabel = Array.from(button.childNodes);
      const spinner = document.createElement('span');
      spinner.className = 'btn__spin';
      spinner.setAttribute('aria-hidden', 'true');
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.replaceChildren(spinner, 'Отправляем…');

      try {
        const response = await fetch(form.action, {
          method: 'POST', body: fields, headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) throw new Error('Lead was not saved');
        attempts.delete(form);
        const height = wrapper.getBoundingClientRect().height;
        wrapper.classList.add('is-sent');
        const nextHeight = wrapper.getBoundingClientRect().height;
        if (motion && Math.abs(nextHeight - height) > 2) {
          wrapper.style.overflow = 'hidden';
          const animation = wrapper.animate([{ height: `${height}px` }, { height: `${nextHeight}px` }], { duration: 300 });
          animation.onfinish = animation.oncancel = () => { wrapper.style.overflow = ''; };
        }
        confirmation.tabIndex = -1;
        confirmation.focus({ preventScroll: true });
      } catch {
        const reason = navigator.onLine ? 'Не удалось отправить заявку. Попробуйте ещё раз или позвоните ' : 'Нет подключения к интернету. Проверьте связь или позвоните ';
        const telephone = document.createElement('a');
        telephone.href = 'tel:+79680969191';
        telephone.textContent = '+7 968 096-91-91';
        alert.replaceChildren(reason, telephone, '.');
        alert.hidden = false;
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
        button.replaceChildren(...originalLabel);
      }
    });
  }
}
