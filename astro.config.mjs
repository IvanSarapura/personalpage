// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { writingCover } from './src/config/writing-cover.mjs';

const writingModelVersion = createHash('sha256')
  .update(readFileSync(new URL('./public/models/EditorialFolder_6docs.glb', import.meta.url)))
  .digest('hex')
  .slice(0, 16);
const writingCoverVersion = createHash('sha256')
  .update(readFileSync(new URL(`./public/${writingCover.path}`, import.meta.url)))
  .digest('hex')
  .slice(0, 16);

// https://astro.build/config
export default defineConfig({
  integrations: [react()],
  vite: {
    define: {
      __WRITING_MODEL_VERSION__: JSON.stringify(writingModelVersion),
      __WRITING_COVER_VERSION__: JSON.stringify(writingCoverVersion),
    },
  },
});
