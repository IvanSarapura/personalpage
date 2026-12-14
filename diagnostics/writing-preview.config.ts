import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'writing-preview.spec.ts',
  workers: 1,
  timeout: 90000,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.WRITING_PREVIEW_BASE_URL ?? 'http://localhost:4321',
  },
});
