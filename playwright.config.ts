import { defineConfig, devices } from '@playwright/test'

const PORT = 3123
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { channel: 'chrome', baseURL: `http://localhost:${PORT}`, ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } },
  webServer: { command: 'npm run build && node .output/server/index.mjs', url: `http://localhost:${PORT}/`, env: { PORT: String(PORT) }, timeout: 60_000, reuseExistingServer: false },
})
