import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'writing-baseline.spec.ts',
  workers: 1,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4177' },
  webServer: {
    cwd: process.cwd(),
    command: 'python3 -m http.server 4177 --bind 127.0.0.1 --directory dist',
    url: 'http://127.0.0.1:4177/lab/',
    reuseExistingServer: false,
  },
});
