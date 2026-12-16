import { defineConfig } from '@playwright/test';
import production from './playwright.config.ts';

// JSON import assertions can behave differently in Vite development and production.
export default defineConfig({
  ...production,
  testDir: './tests/dev',
  outputDir: './test-results/dev',
  use: { ...production.use, baseURL: 'http://127.0.0.1:5199' },
  webServer: {
    command: 'npm run dev -- --port 5199 --strictPort',
    url: 'http://127.0.0.1:5199',
    reuseExistingServer: false,
  },
});
