import { defineConfig, devices } from '@playwright/test';

/** With BROWSER_CHANNEL=msedge the browser of the PC is used, without downloading any. */
const channel = process.env['BROWSER_CHANNEL'];
const baseURL = 'http://localhost:4310';

/** The duel of the entrance would keep the graphics card busy in every test, and it has its own. */
const still = [{ origin: baseURL, localStorage: [{ name: 'duel-stopped', value: 'yes' }] }];

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  // The longest ones look at the whole page four times, and the PC may be busy with something else.
  timeout: 60_000,
  // The machines of the CI have no graphics card, and there the processor draws the map.
  expect: { timeout: process.env['CI'] ? 20_000 : 10_000 },
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, storageState: { cookies: [], origins: still }, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4 landscape'], channel } },
  ],
  webServer: {
    // The files that npm run build left, so what is tested is what gets used.
    command: 'npx vite preview --outDir dist/taverna-web/browser --port 4310 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
});
