// End-to-end tests (e2e/): search, fill-in fields, copy buttons, the small-screen menu and the 404 page,
// in Chromium against the built site served by `astro preview`. Run `npm run build` first, then
// `npm run test:e2e`. PW_CHROMIUM_PATH points at a Chromium already on the machine, if there is one.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4329;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.PW_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } : {}),
      },
    },
  ],
  webServer: {
    // --ignore-lock keeps it in the foreground (Astro moves it to the background when an agent runs it).
    command: `npx astro preview --port ${PORT} --ignore-lock`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !CI,
    timeout: 60_000,
  },
});
