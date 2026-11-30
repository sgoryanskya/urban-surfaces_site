import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';

const coatings = defineCollection({
  loader: file('src/content/coatings.json'),
  schema: z.object({
    order: z.number().int(),
    title: z.string(),
    kind: z.string(),
    construction: z.string(),
    purpose: z.string(),
    desc: z.string(),
    water: z.boolean().optional(),
    layers: z.array(z.object({
      mat: z.string(),
      t: z.number(),
      name: z.string(),
      sub: z.string(),
    })).min(1),
  }),
});

const objectTypes = defineCollection({
  loader: file('src/content/object-types.json'),
  schema: z.object({
    order: z.number().int(),
    title: z.string(),
    photo: z.string(),
    lead: z.string(),
    details: z.string(),
    filter: z.string(),
    coatings: z.array(z.string()),
    factors: z.array(z.object({ name: z.string(), detail: z.string() })),
  }),
});

const projects = defineCollection({
  loader: file('src/content/projects.json'),
  schema: z.object({
    order: z.number().int(),
    type: z.string(),
    title: z.string(),
    photos: z.array(z.object({
      file: z.string(),
      alt: z.string(),
      width: z.number(),
      height: z.number(),
    })).min(1),
  }),
});

export const collections = { coatings, objectTypes, projects };
