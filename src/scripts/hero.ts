import { motion } from './dom';

type Bounds = { l: number; r: number; t: number; b: number };
interface Spot {
  el: HTMLElement; card: HTMLElement; at: number[]; dir: number[]; on: boolean;
  cw: number; ch: number; dx: number; dy: number;
}
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const easeInOut = (p: number) => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

export function initHero(host: HTMLElement, img: HTMLImageElement) {
  const stage = img.parentElement!;
  const STATIC = !motion;
  // Картинка — квартал без краёв (IW×IH — её размер в CSS-пикселях). F0 — игровая площадка, F1 — точка, к которой подлетаем
  const IW = 2400, IH = 1357, F0 = { x: 1430, y: 940 }, F1 = { x: 1600, y: 760 };
  const texts = [...host.querySelectorAll<HTMLElement>('.hero__inner > *')];
  const spotsBox = host.querySelector<HTMLElement>('.hero__spots');
  const spots = [...host.querySelectorAll<HTMLElement>('.spot[data-px]')].map<Spot>((el) => ({
    el, card: el.querySelector<HTMLElement>('.spot__card')!,
    at: el.dataset.px!.split(',').map(Number), dir: (el.dataset.dir || '1,-1').split(',').map(Number),
    on: false, cw: 0, ch: 0, dx: 0, dy: 0,
  }));
  const view = { w: 0, h: 0, art: 0, hdr: 0, intro: STATIC ? 1 : 0, t0: 0, s: 0, cur: 0, pinned: false, top: 0 };
  let tm = 0, raf = 0, last = 0, gone = false;
  if (!STATIC && spotsBox) spotsBox.hidden = false;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  function layout() {
    const cs = getComputedStyle(stage);
    view.pinned = cs.position === 'sticky'; view.top = parseFloat(cs.top) || 0;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    view.w = w; view.h = h; spots.forEach(sp => { sp.cw = sp.ch = 0; });
    view.art = parseFloat(getComputedStyle(host).getPropertyValue('--art')) || 0;
    if (view.art) view.art += host.querySelector<HTMLElement>('.hero__inner')!.offsetTop;
    view.hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 0;
    shot();
    host.classList.add('is-img');
  }
  function shot() {
    if (!view.w) return;
    const i = 1 - easeInOut(view.intro), u = view.cur, s = easeInOut(clamp(u / .8, 0, 1)), w = view.w, h = view.h;
    let k0, x0, y0, k1, x1, y1, vt = 0, vb = h, reveal = 0, cover0 = h, m0, m1;
    if (view.art) {
      // планшет и телефон: сначала квартал в верхней полосе, к концу — крупно на весь экран
      cover0 = view.art;
      k0 = Math.max(view.art / IH, w / IW) * 1.12; x0 = w * .5; y0 = view.art * .55;
      vt = Math.max(0, view.hdr - view.top); vb = Math.min(h, innerHeight - view.top);
      k1 = Math.max(h / IH, w / IW) * 1.3; x1 = w / 2; y1 = (vt + vb) / 2;
      m0 = -1; m1 = -1;
    } else {
      // десктоп: иллюстрация без краёв занимает правые ~2/3 экрана, слева растворяется под текстом;
      // к концу раскрывается на весь экран и приближается к площадкам
      k0 = Math.max(h / IH, w / IW) * 1.04; x0 = w * .66; y0 = h * .58;
      k1 = Math.max(h / IH, w / IW) * 1.32; x1 = w * .5; y1 = h * .5;
      m0 = w * (.3 - .5 * s); m1 = w * (.52 - .7 * s);
    }
    let k, cx, cy, fx, fy;
    if (view.pinned) {
      k = lerp(k0, k1, s); cx = lerp(x0, x1, s); cy = lerp(y0, y1, s); fx = lerp(F0.x, F1.x, s); fy = lerp(F0.y, F1.y, s);
      if (view.art) { reveal = view.art + (h + 120 - view.art) * s; host.style.setProperty('--reveal', reveal.toFixed(1) + 'px'); }
    } else {
      k = k0 * (1 + .06 * s); cx = x0; cy = y0; fx = F0.x; fy = F0.y;
    }
    // плавное появление после загрузки
    k *= 1 + .05 * i;
    // картинка всегда закрывает экран (или верхнюю полосу на телефоне) без пустых краёв
    const coverH = view.pinned ? lerp(cover0, h, s) : cover0;
    let tx = cx - fx * k, ty = cy - fy * k;
    tx = Math.min(0, Math.max(w - IW * k, tx)); ty = Math.min(0, Math.max(coverH - IH * k, ty));
    // левый край растворяется в фоне: маска в координатах картинки
    if (m1 > 0) {
      const a0 = ((m0 - tx) / k).toFixed(0), a1 = ((m1 - tx) / k).toFixed(0);
      img.style.maskImage = `linear-gradient(90deg, transparent ${a0}px, #000 ${a1}px)`;
    } else img.style.maskImage = 'none';
    img.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
    if (!view.pinned) return;
    let all = 1;
    texts.forEach((el, n) => {
      const t = view.art ? clamp((reveal - el.offsetTop - 40) / 160, 0, 1) : clamp((u - .07 * n) / .28, 0, 1), e = t * t;
      el.style.opacity = (1 - t).toFixed(3);
      el.style.transform = view.art ? `translate3d(0, ${(e * 40).toFixed(1)}px, 0)` : `translate3d(${(-e * .16 * w).toFixed(1)}px, 0, 0) scale(${(1 + .06 * e).toFixed(4)})`;
      if (!view.art && !n) host.style.setProperty('--hz', e.toFixed(4));
      all = Math.min(all, t);
    });
    if (gone !== (all >= 1)) { gone = all >= 1; host.classList.toggle('is-gone', gone); document.dispatchEvent(new Event('hero:gone')); }
    // все точки показываем вместе, пока первый экран закреплён и камера подлетела к площадкам
    const show = u > .55, top = view.art ? vt + 12 : 16, bottom = view.art ? vb - 24 : h - 24, narrow = w < 768;
    const taken: Bounds[] = [];
    const hit = (a: Bounds) => taken.some(o => a.l < o.r && a.r > o.l && a.t < o.b && a.b > o.t);
    spots.forEach(sp => {
      const x = tx + sp.at[0] * k, y = ty + sp.at[1] * k;
      if (!sp.cw) { sp.cw = sp.card.offsetWidth; sp.ch = sp.card.offsetHeight; }
      // карточка — с заданной стороны от точки; у края экрана зеркалим
      let dx = sp.dir[0] > 0 ? 20 : -20 - sp.cw, dy = sp.dir[1] > 0 ? 14 : -14 - sp.ch;
      if (x + dx < 12 || x + dx + sp.cw > w - 12) dx = dx > 0 ? -20 - sp.cw : 20;
      if (y + dy < top || y + dy + sp.ch > bottom) dy = dy > 0 ? -14 - sp.ch : 14;
      const box = { l: x + dx, r: x + dx + sp.cw, t: y + dy, b: y + dy + sp.ch };
      // на телефоне карточки крупнее относительно макета: пересекающуюся не показываем
      const on = show && x > 24 && x < w - 24 && y > top && y < bottom && !(narrow && hit(box));
      if (on) taken.push(box);
      if (sp.dx !== dx || sp.dy !== dy) { sp.dx = dx; sp.dy = dy; sp.card.style.left = dx + 'px'; sp.card.style.top = dy.toFixed(0) + 'px'; }
      if (on !== sp.on) { sp.on = on; sp.el.classList.toggle('is-on', on); }
      sp.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    });
  }
  function tick(now: number) {
    raf = 0;
    const dt = Math.min(.05, last ? (now - last) / 1000 : 0); last = now;
    if (view.intro < 1) view.intro = Math.min(1, (now - view.t0) / 2200);
    view.cur += (view.s - view.cur) * (1 - Math.exp(-dt * 14));
    if (Math.abs(view.s - view.cur) < .0004) view.cur = view.s;
    shot();
    if (view.intro < 1 || view.cur !== view.s) raf = requestAnimationFrame(tick); else last = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  function scrolled() {
    const b = host.getBoundingClientRect();
    return view.pinned ? clamp((view.top - b.top) / Math.max(1, b.height - stage.offsetHeight), 0, 1) : clamp(-b.top / b.height, 0, 1);
  }
  const start = () => {
    layout();
    if ('ResizeObserver' in window) new ResizeObserver(() => {
      window.clearTimeout(tm);
      tm = window.setTimeout(() => { layout(); if (!STATIC) { view.s = scrolled(); kick(); } }, 120);
    }).observe(stage);
    if (STATIC) return;
    view.s = view.cur = scrolled();
    if (view.s > .5) view.intro = 1; else { view.t0 = performance.now(); kick(); }
    window.addEventListener('scroll', () => { view.s = scrolled(); kick(); }, { passive: true });
    window.addEventListener('resize', () => { view.top = parseFloat(getComputedStyle(stage).top) || 0; });
  };
  start();
}
