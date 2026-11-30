import type { Coating, ObjectType } from '../lib/content';
import { baseLayer, swatch, texture } from '../lib/material-display';
import { sitePath } from '../lib/site-path';
import { $, $$, arrowTabs, motion, whenNear } from './dom';
import { resetForms, setupForms } from './forms';
import { initHero } from './hero';

const data = JSON.parse($('#site-content')?.textContent ?? '{}') as { coatings: Coating[]; objectTypes: ObjectType[] };
const coatings = new Map(data.coatings.map((coating) => [coating.id, coating]));
const objectTypes = new Map(data.objectTypes.map((type) => [type.id, type]));
const enabled = document.documentElement.dataset.onlineRequests === 'enabled';
const image = (file: string) => `url('${sitePath(`/img/${file}`)}')`;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function material(mat: string) {
  const node = element('i', '');
  node.style.backgroundImage = swatch(mat);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

for (const mark of $$('[data-sw]')) if (mark.dataset.sw) mark.style.backgroundImage = swatch(mark.dataset.sw);
for (const group of $$('[data-sws]')) group.replaceChildren(...(group.dataset.sws || '').split(',').filter(Boolean).map(material));

const mobileMenu = $('#mnav')!;
const burger = $<HTMLButtonElement>('#burger')!;
const closeMenu = $<HTMLButtonElement>('#mnavClose')!;
function toggleMenu(open: boolean, restore = false) {
  if (open === mobileMenu.classList.contains('is-open')) return;
  mobileMenu.inert = !open;
  mobileMenu.classList.toggle('is-open', open);
  mobileMenu.setAttribute('aria-hidden', String(!open));
  burger.setAttribute('aria-expanded', String(open));
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) closeMenu.focus();
  else if (restore) burger.focus();
}

burger.addEventListener('click', () => toggleMenu(true));
closeMenu.addEventListener('click', () => toggleMenu(false, true));
mobileMenu.addEventListener('click', (event) => {
  if (event.target instanceof Element && event.target.closest('[data-close]')) toggleMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (!mobileMenu.classList.contains('is-open')) return;
  if (event.key === 'Escape') { event.preventDefault(); toggleMenu(false, true); }
  if (event.key !== 'Tab') return;
  const items = $$<HTMLElement>('a[href], button', mobileMenu);
  if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
  if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
});

let currentDialog: HTMLDialogElement | null = null;
let returnFocus: HTMLElement | null = null;
let currentCoat = 'duo';
const dialogs = $$<HTMLDialogElement>('.modal');

function finishDialog(dialog: HTMLDialogElement, restore = true) {
  dialog.classList.remove('is-closing');
  if (dialog.open) dialog.close();
  if (currentDialog !== dialog) return;
  currentDialog = null;
  document.documentElement.classList.remove('modal-open');
  if (restore) returnFocus?.focus({ preventScroll: true });
  onScroll();
}

function closeDialog(dialog: HTMLDialogElement) {
  if (!dialog.open || dialog.classList.contains('is-closing')) return;
  if (!motion) return finishDialog(dialog);
  dialog.classList.add('is-closing');
  setTimeout(() => { if (dialog.classList.contains('is-closing')) finishDialog(dialog); }, 190);
}

function openDialog(name: string, trigger: HTMLElement, selectedCoating?: string) {
  const dialog = $<HTMLDialogElement>('#m-' + name);
  if (!dialog) return;
  const previous = currentDialog;
  if (!previous) returnFocus = mobileMenu.contains(trigger) ? burger : trigger;
  toggleMenu(false);
  if (previous && previous !== dialog) finishDialog(previous, false);
  resetForms(dialog);
  if (name === 'calc') setCoating(dialog, selectedCoating);
  if (name === 'pick') resetPicker();
  dialog.classList.remove('is-closing');
  if (!dialog.open) dialog.showModal();
  currentDialog = dialog;
  document.documentElement.classList.add('modal-open');
  const box = $('.modal__box', dialog)!;
  box.scrollTop = 0;
  box.focus({ preventScroll: true });
  onScroll();
}

for (const dialog of dialogs) {
  $('.modal__box', dialog)!.tabIndex = -1;
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeDialog(dialog); });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) closeDialog(dialog); });
}

function setCoating(dialog: HTMLDialogElement, id?: string) {
  const input = $<HTMLInputElement>('input[name="coat"]', dialog);
  const chip = $('[data-coat-chip]', dialog);
  const coating = id ? coatings.get(id) : undefined;
  if (input) input.value = coating?.id ?? '';
  if (!chip) return;
  chip.hidden = !coating;
  if (coating) {
    $('i', chip)!.style.backgroundImage = swatch(coating.layers[0].mat);
    $('span', chip)!.textContent = 'Покрытие: ' + coating.title;
  }
}

$('[data-coat-chip] button')?.addEventListener('click', () => {
  if (currentDialog) setCoating(currentDialog);
});

function openCoating(id: string, trigger: HTMLElement) {
  const coating = coatings.get(id);
  if (!coating) return;
  currentCoat = id;
  $('#m-coat-t')!.textContent = coating.title;
  $('#mcoatDesc')!.textContent = coating.desc;
  $('#mcoatPurpose')!.textContent = coating.purpose;
  $('#mcoatHero')!.style.backgroundImage = texture(coating.layers[0].mat);
  const layers = [...coating.layers, baseLayer];
  $('#mcoatLayers')!.replaceChildren(...layers.map(({ mat, name, sub }) => {
    const li = element('li', '');
    const label = element('div', '');
    label.append(element('b', '', name));
    if (sub) label.append(element('small', '', sub));
    li.append(material(mat), label);
    return li;
  }));
  openDialog('coat', trigger);
}

const picker = [
  { type: 'kids', title: 'Игровая площадка', coats: ['trio', 'duo'] },
  { type: 'sport', title: 'Спортивная площадка, беговая дорожка, воркаут-зона', coats: ['duo', 'duoplus'] },
  { type: 'parks', title: 'Парк, сквер или набережная', coats: ['trio', 'terra'] },
  { type: 'public', title: 'Дорожно-тропиночная сеть, прогулочная зона', coats: ['terra'] },
  { type: 'none', title: 'Другой объект', coats: ['epdm'] },
];
const pickList = $('#pickList')!;
const pickResult = $('#pickRes')!;
const pickBack = $('#pickBack')!;

function resetPicker() {
  $('#m-pick-t')!.textContent = 'Подбор покрытия';
  $('#m-pick-p')!.textContent = 'Выберите тип объекта.';
  pickList.hidden = false;
  pickResult.hidden = true;
  pickBack.hidden = true;
}

function showRecommendations(index: number) {
  const { type, title, coats } = picker[index];
  $('#m-pick-t')!.textContent = type === 'none' ? 'Другой объект' : 'Подходящие покрытия';
  $('#m-pick-p')!.textContent = type === 'none' ? 'Находим рабочее решение там, где типового подхода недостаточно.' : title;
  pickResult.replaceChildren();
  for (const id of coats) {
    const coating = coatings.get(id);
    if (!coating) continue;
    const card = element('div', 'rec');
    const copy = element('div', '');
    const actions = element('div', 'rec__act');
    if (enabled) {
      const calc = element('button', 'btn btn--primary btn--sm', 'Рассчитать объект');
      calc.type = 'button';
      calc.dataset.pickCalc = id;
      actions.append(calc);
    }
    const detail = element('button', 'btn btn--ghost btn--sm', 'О покрытии');
    detail.type = 'button';
    detail.dataset.coatModal = id;
    actions.append(detail);
    copy.append(element('b', '', coating.title), element('small', '', coating.kind), element('p', '', coating.purpose), actions);
    card.append(material(coating.layers[0].mat), copy);
    pickResult.append(card);
  }
  pickResult.append(element('p', 'pick__note', 'Подбираем конструкцию, толщину и материалы покрытия под конкретный проект.'));
  pickList.hidden = true;
  pickResult.hidden = pickBack.hidden = false;
  $('#m-pick .modal__box')!.scrollTop = 0;
  $('button', pickResult)?.focus();
}

picker.forEach(({ type, title }, index) => {
  const choice = element('button', 'pick__opt' + (type === 'none' ? ' pick__opt--plain' : ''));
  choice.type = 'button';
  const photo = objectTypes.get(type)?.photo;
  if (photo) {
    const thumb = element('i', 'pick__ph');
    thumb.style.backgroundImage = image(photo);
    choice.append(thumb);
  }
  const label = element('span', '');
  label.append(element('b', '', title));
  choice.append(label);
  choice.addEventListener('click', () => showRecommendations(index));
  pickList.append(choice);
});
pickBack.addEventListener('click', () => { resetPicker(); $('button', pickList)?.focus(); });

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const trigger = event.target.closest<HTMLElement>('[data-close-modal], [data-modal], [data-pick-calc], [data-coat-modal], #mcoatCalc, #mcoatShow, #cCalc');
  if (!trigger) return;

  if (trigger.id === 'mcoatShow') { location.assign(sitePath(`/pokrytiya/${currentCoat}/`)); return; }
  if (trigger.hasAttribute('data-close-modal') && currentDialog) return closeDialog(currentDialog);
  event.preventDefault();
  if (trigger.dataset.coatModal) return openCoating(trigger.dataset.coatModal, trigger);
  if (trigger.id === 'mcoatCalc') return openDialog('calc', trigger, currentCoat);
  if (trigger.id === 'cCalc') {
    return openDialog('calc', trigger, $('.ctab[aria-selected="true"]')?.dataset.coat);
  }
  if (trigger.dataset.pickCalc) return openDialog('calc', trigger, trigger.dataset.pickCalc);
  if (trigger.dataset.modal) openDialog(trigger.dataset.modal, trigger);
});

const lightbox = $<HTMLDialogElement>('#lb')!;
const photos: HTMLImageElement[] = [];
let photoIndex = 0;
let photoTitle = '';
function showPhoto() {
  const photo = photos[photoIndex];
  if (!photo) return;
  const display = $<HTMLImageElement>('img', lightbox)!;
  display.src = photo.currentSrc || photo.src;
  display.alt = photo.alt || photoTitle;
  $('figcaption', lightbox)!.replaceChildren(photoTitle, ' ', element('span', 'lb__n', `${photoIndex + 1} из ${photos.length}`));
  for (const arrow of $$('[data-lb-step]', lightbox)) arrow.hidden = photos.length < 2;
}

function stepPhoto(direction: number) {
  if (!photos.length) return;
  photoIndex = (photoIndex + direction + photos.length) % photos.length;
  showPhoto();
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLElement>('[data-lb]');
  const group = button?.closest('[data-lb-group]');
  if (!button || !group) return;
  photos.splice(0, photos.length, ...$$<HTMLImageElement>('img', group));
  photoIndex = Number(button.dataset.lbI) || 0;
  photoTitle = button.dataset.lbT || '';
  showPhoto();
  lightbox.showModal();
});
lightbox.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  if (event.target === lightbox || event.target.closest('[data-lb-close]')) return lightbox.close();
  const arrow = event.target.closest<HTMLElement>('[data-lb-step]');
  if (arrow) stepPhoto(Number(arrow.dataset.lbStep));
});
lightbox.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  event.preventDefault();
  stepPhoto(event.key === 'ArrowRight' ? 1 : -1);
});

function setupProjectFilter(container: HTMLElement) {
  const tabs = $$<HTMLButtonElement>('.ofilter__b', container);
  const info = $('#otype')!;
  const grid = $('#ogrid')!;
  const cards = $$('.obj[data-t]', grid);
  let active = 0;
  const apply = (index: number) => {
    active = index;
    const key = tabs[index].dataset.f!;
    const type = objectTypes.get(key);
    tabs.forEach((tab, number) => {
      tab.setAttribute('aria-selected', String(number === index));
      tab.tabIndex = number === index ? 0 : -1;
    });
    info.hidden = !type;
    if (type) {
      const previews = element('div', 'otype__coats');
      previews.append(element('span', '', 'Подходящие покрытия'));
      for (const id of type.coatings) {
        const coating = coatings.get(id);
        if (!coating) continue;
        const preview = element('button', 'otype__c');
        preview.type = 'button';
        preview.dataset.coatModal = id;
        preview.append(material(coating.layers[0].mat), coating.title);
        previews.append(preview);
      }
      info.replaceChildren(element('p', 'otype__p', type.filter), previews);
    }
    for (const card of cards) card.hidden = key !== 'all' && card.dataset.t !== key;
    grid.classList.toggle('is-all', key === 'all');
    grid.classList.toggle('is-odd', cards.filter((card) => !card.hidden).length % 2 === 1);
  };
  tabs.forEach((tab, index) => tab.addEventListener('click', () => apply(index)));
  container.addEventListener('keydown', (event) => arrowTabs(event, tabs, active, apply));
  apply(0);
}

function setupReveal() {
  const items = $$('[data-reveal], #steps, .footer__mark');
  if (!motion || !('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-in'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
      if (entry.target.hasAttribute('data-reveal')) {
        setTimeout(() => { entry.target.removeAttribute('data-reveal'); entry.target.classList.add('is-set'); }, 1400);
      }
    }
  }, { rootMargin: '0px 0px -6% 0px' });
  items.forEach((item) => observer.observe(item));
}

for (const button of $$('[data-copy-req]')) {
  button.addEventListener('click', async () => {
    const label = $('span', button)!;
    const definition = $$('#m-req dl dt, #m-req dl dd').map((node) => node.textContent?.trim());
    const rows = ['ООО «Городские покрытия»'];
    for (let index = 0; index < definition.length; index += 2) rows.push(`${definition[index]} ${definition[index + 1]}`);
    try { await navigator.clipboard.writeText(rows.join('\n')); label.textContent = 'Скопировано'; }
    catch { label.textContent = 'Не удалось скопировать'; }
    setTimeout(() => { label.textContent = 'Скопировать реквизиты'; }, 2000);
  });
}

const header = $('#header')!;
const mobileBar = $('#mbar')!;
const hero = $('#hero');
const heroPic = $<HTMLImageElement>('.hero__img');
const leadSection = $('#zayavka');
let frame = 0;
function onScroll() {
  header.classList.toggle('is-scrolled', window.scrollY > 40);
  const form = leadSection?.getBoundingClientRect();
  const past = !hero || hero.classList.contains('is-gone') || hero.getBoundingClientRect().bottom < 80;
  const show = past && !currentDialog && !(form && form.top < window.innerHeight && form.bottom > 0);
  mobileBar.classList.toggle('is-on', show);
  mobileBar.inert = !show;
}

window.addEventListener('scroll', () => {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; onScroll(); });
}, { passive: true });
document.addEventListener('hero:gone', onScroll);
$('.skip')?.addEventListener('click', () => $('#content')?.focus());
setupForms();
setupReveal();
onScroll();
if (hero && heroPic) initHero(hero, heroPic);
const filter = $('#ofilter');
if (filter) setupProjectFilter(filter);
let visualsRequested = false;
for (const model of $$('#coatArt, #coatPageArt, #steps')) {
  whenNear(model, () => {
    if (visualsRequested) return;
    visualsRequested = true;
    void import('./visuals').then(({ setupVisuals }) => setupVisuals(data.coatings));
  });
}
