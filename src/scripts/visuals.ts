import type { Coating } from '../lib/content';
import { baseLayer, texture } from '../lib/material-display';
import { sitePath } from '../lib/site-path';
import { $, $$, arrowTabs, motion } from './dom';
import { materials, paint, rng } from './materials';

interface SceneOptions { animate: boolean; assembled: boolean; fast?: boolean }
interface Renderer {
  kind: 'gl';
  coat(coating: Coating, options: SceneOptions): void;
}
interface Slab {
  idle: boolean;
  compactAt: number;
  yawT: number;
  pitchT: number;
  set(coating: Coating, options: SceneOptions): void;
  resize(): void;
  assemble(assembled: boolean): void;
}
interface LegacyScene {
  MAT: typeof materials;
  paint: typeof paint;
  rng: typeof rng;
  BASE: typeof baseLayer;
  COATS: Record<string, Coating>;
  compactAt: number;
  onViewport(callback: () => void): void;
  use(renderer: Renderer): boolean;
  fail(): void;
  makeSlab?(host: HTMLElement): Slab;
  r?: Renderer;
}
declare global { interface Window { GP?: LegacyScene } }

function svgNode<Tag extends keyof SVGElementTagNameMap>(tag: Tag, attrs: Record<string, string | number>, parent?: Element) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  parent?.append(node);
  return node;
}

const side = 270;
const iso = (x: number, y: number, z: number) => [250 + (x - z) * Math.cos(Math.PI / 6), 262 + (x + z) / 2 - y];
const points = (...vertices: number[][]) => vertices.map((vertex) => vertex.map((value) => value.toFixed(1)).join(',')).join(' ');

function drawFallback(host: HTMLElement, coating: Coating, assembled: boolean, compact: boolean) {
  $('svg.slab__svg', host)?.remove();
  const svg = svgNode('svg', { class: 'slab__svg', preserveAspectRatio: 'xMidYMid meet', 'aria-hidden': 'true' });
  host.prepend(svg);
  const layers = [...coating.layers, baseLayer].reverse();
  const defs = svgNode('defs', {}, svg);
  for (const mat of new Set(layers.map((layer) => layer.mat))) {
    const pattern = svgNode('pattern', { id: `${host.id}-${mat}`, width: 105, height: 105, patternUnits: 'userSpaceOnUse' }, defs);
    svgNode('image', { href: sitePath(`/img/textures/${mat}.webp`), width: 105, height: 105, preserveAspectRatio: 'xMidYMid slice' }, pattern);
  }
  const elevation = layers.reduce((height, layer) => height + layer.t + (assembled ? 0 : 44), 0);
  const top = Math.min(34, 262 - elevation - 28);
  svg.setAttribute('viewBox', `0 ${top} ${compact ? 520 : 800} ${570 - top}`);
  svgNode('ellipse', { cx: 254, cy: 451, rx: 215, ry: 54, fill: '#14204a', opacity: '.07' }, svg);

  let offset = 0;
  for (const layer of layers) {
    const t = layer.t;
    const group = svgNode('g', { transform: `translate(0 ${-offset})`, class: 'lay' }, svg);
    const fill = `url(#${host.id}-${layer.mat})`;
    const right = points(iso(side, 0, 0), iso(side, 0, side), iso(side, t, side), iso(side, t, 0));
    const left = points(iso(0, 0, side), iso(side, 0, side), iso(side, t, side), iso(0, t, side));
    const topFace = points(iso(0, t, 0), iso(side, t, 0), iso(side, t, side), iso(0, t, side));
    svgNode('polygon', { points: right, fill }, group);
    svgNode('polygon', { points: right, fill: '#0a1433', opacity: '.38' }, group);
    svgNode('polygon', { points: left, fill }, group);
    svgNode('polygon', { points: left, fill: '#0a1433', opacity: '.17' }, group);
    svgNode('polygon', { points: topFace, fill }, group);
    if (!compact && !assembled) {
      const [x, y] = iso(side, t / 2, 0);
      svgNode('line', { class: 'sv-lead', x1: x, y1: y, x2: 538, y2: y }, group);
      svgNode('circle', { class: 'sv-dot', cx: x, cy: y, r: 4 }, group);
      svgNode('text', { class: 'sv-name', x: 548, y: y + 5 }, group).textContent = layer.name;
    }
    offset += t + (assembled ? 0 : 44);
  }
}

function legendItem(layer: Coating['layers'][number]) {
  const li = document.createElement('li');
  const sample = document.createElement('i');
  sample.style.backgroundImage = texture(layer.mat);
  const label = document.createElement('div');
  const title = document.createElement('b');
  title.textContent = layer.name;
  label.append(title);
  if (layer.sub) {
    const description = document.createElement('small');
    description.textContent = layer.sub;
    label.append(description);
  }
  li.append(sample, label);
  return li;
}

function setupCoatingTabs(host: HTMLElement, coatings: Coating[]) {
  const stage = $('#stage')!;
  const tabsBar = $('#ctabs')!;
  const tabs = $$<HTMLButtonElement>('.ctab', tabsBar);
  const coatingsById = new Map(coatings.map((coating) => [coating.id, coating]));
  const controls = $$<HTMLButtonElement>('[data-cstep]', stage);
  let active = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
  let compact = host.clientWidth < 760;
  let renderer: Renderer | undefined;

  function draw(animate = false) {
    const coating = coatingsById.get(tabs[active].dataset.coat!)!;
    $('#cTitle')!.textContent = coating.title;
    $('#cPurpose')!.textContent = coating.purpose;
    $('#cDesc')!.textContent = coating.desc;
    $('#cLegend')!.replaceChildren(...[...coating.layers, baseLayer].map(legendItem));
    host.setAttribute('aria-label', `Разрез покрытия ${coating.title}. ${coating.layers.map((layer) => layer.name).join(', ')}.`);
    if (renderer) renderer.coat(coating, { animate, fast: true, assembled: false });
    else drawFallback(host, coating, false, compact);
  }

  function select(index: number, animate = true) {
    active = index;
    tabs.forEach((tab, number) => {
      tab.setAttribute('aria-selected', String(index === number));
      tab.tabIndex = index === number ? 0 : -1;
    });
    $('#cCount')!.textContent = `${index + 1} из ${tabs.length}`;
    for (const control of controls) {
      const neighbor = tabs[(index + Number(control.dataset.cstep) + tabs.length) % tabs.length];
      $('.cstep__name', control)!.textContent = $('b', neighbor)!.textContent;
    }
    if (tabsBar.scrollWidth > tabsBar.clientWidth + 2 && animate) {
      tabsBar.scrollTo({ left: tabs[index].offsetLeft - tabsBar.offsetLeft - 16, behavior: motion ? 'smooth' : 'instant' });
    }
    draw(animate);
  }

  tabs.forEach((tab, index) => tab.addEventListener('click', () => select(index)));
  tabsBar.addEventListener('keydown', (event) => arrowTabs(event, tabs, active, select));
  const step = (direction: number) => select((active + direction + tabs.length) % tabs.length);
  controls.forEach((button) => button.addEventListener('click', () => step(Number(button.dataset.cstep))));
  let touch: Touch | null = null;
  host.addEventListener('touchstart', (event) => { touch = event.touches[0] ?? null; }, { passive: true });
  host.addEventListener('touchend', (event) => {
    const start = touch;
    touch = null;
    const end = event.changedTouches[0];
    if (!start || !end) return;
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(end.clientY - start.clientY) * 1.5) step(dx < 0 ? 1 : -1);
  }, { passive: true });

  stage.classList.toggle('is-compact', compact);
  select(Math.max(0, active), false);
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    const next = host.clientWidth < 760;
    if (compact === next) return;
    compact = next;
    stage.classList.toggle('is-compact', compact);
    if (!renderer) draw();
  }).observe(host);
  return (next?: Renderer) => {
    renderer = next;
    if (next) $('svg.slab__svg', host)?.remove();
    draw(Boolean(next));
  };
}

function setupCoatingDetail(host: HTMLElement, coating: Coating) {
  const buttons = $$<HTMLButtonElement>('.cview__b', host);
  let assembled = false;
  let slab: Slab | undefined;
  let compact = host.clientWidth < 520;
  const draw = () => drawFallback(host, coating, assembled, compact);
  host.classList.remove('is-flat');
  host.style.backgroundImage = '';
  draw();
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    const next = host.clientWidth < 520;
    if (next !== compact && !slab) { compact = next; draw(); }
  }).observe(host);

  buttons.forEach((button) => button.addEventListener('click', () => {
    assembled = button.dataset.view === 'whole';
    buttons.forEach((control) => control.setAttribute('aria-pressed', String(control === button)));
    if (slab) slab.assemble(assembled);
    else draw();
  }));
  host.addEventListener('pointermove', (event) => {
    if (!slab || !motion) return;
    const bounds = host.getBoundingClientRect();
    slab.yawT = ((event.clientX - bounds.left) / bounds.width - .5) * .5;
    slab.pitchT = -((event.clientY - bounds.top) / bounds.height - .5) * .16;
  });
  host.addEventListener('pointerleave', () => { if (slab) slab.yawT = slab.pitchT = 0; });

  return (makeSlab?: LegacyScene['makeSlab']) => {
    if (!makeSlab) { slab = undefined; draw(); return; }
    slab = makeSlab(host);
    slab.compactAt = 520;
    slab.resize();
    slab.idle = motion;
    slab.set(coating, { animate: true, assembled });
    $('svg.slab__svg', host)?.remove();
  };
}

export function setupVisuals(coatings: Coating[]) {
  const coatArt = $('#coatArt');
  const detail = $('#coatPageArt');
  const match = detail && coatings.find((coating) => coating.id === detail.dataset.coatingId);
  const updateTabs = coatArt ? setupCoatingTabs(coatArt, coatings) : undefined;
  const updateDetail = detail && match ? setupCoatingDetail(detail, match) : undefined;
  if (!motion) return;

  const scene: LegacyScene = {
    MAT: materials,
    paint,
    rng,
    BASE: baseLayer,
    COATS: Object.fromEntries(coatings.map((coating) => [coating.id, coating])),
    compactAt: 760,
    onViewport(callback) {
      let timer: ReturnType<typeof setTimeout>;
      const run = () => {
        callback();
        clearTimeout(timer);
        timer = setTimeout(callback, 350);
      };
      window.addEventListener('resize', run);
      window.visualViewport?.addEventListener('resize', run);
      void document.fonts.ready.then(run);
    },
    use(renderer) {
      this.r = renderer;
      updateTabs?.(renderer);
      updateDetail?.(this.makeSlab);
      document.documentElement.classList.add('render-gl');
      return true;
    },
    fail() {
      this.r = undefined;
      updateTabs?.();
      updateDetail?.();
    },
  };
  window.GP = scene;
  const bundle = document.createElement('script');
  bundle.src = sitePath('/js/scene.js');
  document.head.append(bundle);
}
