import { sitePath } from './site-path';

export const baseLayer = { mat: 'base', t: 24, name: 'Основание', sub: '' };
export const texture = (material: string) => `url('${sitePath(`/img/textures/${material}.webp`)}')`;
export const swatch = (material: string) => `url('${sitePath(`/img/textures/${material}-swatch.webp`)}')`;
