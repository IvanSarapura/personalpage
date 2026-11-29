import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// https://docs.astro.build/en/guides/content-collections/#defining-a-collection-schema
const writing = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/writing' }),
  schema: z
    .object({
      title: z.string(),
      description: z.string(),
      number: z.string(),
      lang: z.enum(['en', 'es']),
      status: z.enum(['published', 'draft', 'example']),
      publishedAt: z.coerce.date().optional(),
    })
    .refine((entry) => entry.status !== 'published' || entry.publishedAt !== undefined, {
      message: 'Published writing requires a publication date',
      path: ['publishedAt'],
    }),
});

export const collections = { writing };
