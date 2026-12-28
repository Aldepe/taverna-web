import { defineConfig, devices } from '@playwright/test';

/** With BROWSER_CHANNEL=msedge the browser of the PC is used, without downloading any. */
const channel = process.env['BROWSER_CHANNEL'];

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4310', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4 landscape'], channel } },
  ],
  webServer: {
    // The files that npm run build left, so what is tested is what gets used.
    command: 'npx vite preview --outDir dist/taverna-web/browser --port 4310 --strictPort',
    url: 'http://localhost:4310',
    reuseExistingServer: false,
  },
});
