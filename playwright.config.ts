import { defineConfig } from '@playwright/test';

const baseURL = 'http://localhost:5175';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  use: { baseURL, viewport: { width: 1440, height: 900 }, screenshot: 'only-on-failure' },
  webServer: { command: 'pnpm dev --port 5175 --strictPort --bypass-lock', url: baseURL, reuseExistingServer: !process.env.CI },
});
