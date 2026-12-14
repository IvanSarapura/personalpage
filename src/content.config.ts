import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const artworkPath = z
  .string()
  .regex(/^models\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:png|jpe?g|webp)$/i, {
    message: 'Artwork must be an image path under public/models',
  });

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
      artwork: z
        .object({
          cover: artworkPath,
          color: z.string().regex(/^#[0-9a-f]{6}$/i),
          pages: z.tuple([artworkPath, artworkPath]),
        })
        .optional(),
    })
    .refine((entry) => entry.status !== 'published' || entry.publishedAt !== undefined, {
      message: 'Published writing requires a publication date',
      path: ['publishedAt'],
    })
    .refine((entry) => entry.status !== 'published' || entry.artwork !== undefined, {
      message: 'Published writing requires its own cover and document artwork',
      path: ['artwork'],
    }),
});

export const collections = { writing };
