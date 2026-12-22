import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/build.ts',
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  reporter: 'list',
  use: { channel: 'chrome', ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, timezoneId: 'Europe/Madrid' },
})
