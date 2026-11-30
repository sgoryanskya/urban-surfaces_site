import { getCollection, type CollectionEntry } from 'astro:content';
import { sitePath } from './site-path';

export type Coating = CollectionEntry<'coatings'>['data'] & { id: string };
export type ObjectType = CollectionEntry<'objectTypes'>['data'] & { id: string };
export type Project = CollectionEntry<'projects'>['data'] & { id: string };

export { baseLayer, texture } from './material-display';

const byOrder = (left: { data: { order: number } }, right: { data: { order: number } }) => left.data.order - right.data.order;

export async function getSiteContent() {
  const [coatings, objectTypes, projects] = await Promise.all([
    getCollection('coatings'),
    getCollection('objectTypes'),
    getCollection('projects'),
  ]);
  return {
    coatings: coatings.sort(byOrder).map(({ id, data }) => ({ id, ...data })),
    objectTypes: objectTypes.sort(byOrder).map(({ id, data }) => ({ id, ...data })),
    projects: projects.sort(byOrder).map(({ id, data }) => ({ id, ...data })),
  };
}

export type SiteContent = Awaited<ReturnType<typeof getSiteContent>>;

export const coatingPath = (id: string) => sitePath(`/pokrytiya/${id}/`);
export const objectPath = (id: string) => sitePath(`/obekty/${id}/`);

export const nonBreaking = (value: string) =>
  value.replace(/ (в|и|с|к|по|на|для|до|от|под|не|а|о|об|из|за|у) /g, ' $1\u00a0');

export function projectCount(count: number) {
  const last = count % 10;
  if (count % 100 >= 11 && count % 100 <= 14) return `${count} объектов`;
  if (last === 1) return `${count} объект`;
  if (last >= 2 && last <= 4) return `${count} объекта`;
  return `${count} объектов`;
}
