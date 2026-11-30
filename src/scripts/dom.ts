declare global {
  interface Window { STATIC?: boolean }
}

export const motion = !window.STATIC;
export const $ = <ElementType extends Element = HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<ElementType>(selector);
export const $$ = <ElementType extends Element = HTMLElement>(selector: string, root: ParentNode = document) => Array.from(root.querySelectorAll<ElementType>(selector));

export function whenNear(element: Element, start: () => void, rootMargin = '400px') {
  if (!('IntersectionObserver' in window)) return start();
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    start();
  }, { rootMargin });
  observer.observe(element);
}

export function arrowTabs(event: KeyboardEvent, tabs: HTMLElement[], active: number, select: (index: number) => void) {
  const directions: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  const direction = directions[event.key];
  if (!direction) return;
  event.preventDefault();
  const next = (active + direction + tabs.length) % tabs.length;
  tabs[next].focus();
  select(next);
}
