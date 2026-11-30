import { sitePath } from './site-path';

export const heroImage = {
  src: sitePath('/img/hero-1280.webp'),
  srcset: [768, 960, 1280, 1920, 2400].map((width) => {
    const file = width === 2400 ? 'hero.webp' : `hero-${width}.webp`;
    return `${sitePath(`/img/${file}`)} ${width}w`;
  }).join(', '),
  sizes: '100vw',
};
