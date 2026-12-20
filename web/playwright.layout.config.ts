import { defineConfig, devices } from '@playwright/test'

// The Insights layout guard (e2e/layout). It starts the Studio dev server itself and mocks the Engine, so it needs no stack.
// CI installs Chromium first; locally PLAYWRIGHT_CHROME_PATH can point at an installed Chrome.
const port = Number(process.env.LAYOUT_PORT ?? 5194)
const executablePath = process.env.PLAYWRIGHT_CHROME_PATH ?? undefined

export default defineConfig({
  testDir: 'e2e/layout',
  timeout: 120_000,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI === undefined ? 0 : 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${String(port)}`,
    trace: 'off',
    ...devices['Desktop Chrome'],
    launchOptions: { executablePath },
  },
  webServer: {
    command: `bun run dev -- --host 127.0.0.1 --port ${String(port)} --strictPort`,
    url: `http://127.0.0.1:${String(port)}`,
    reuseExistingServer: process.env.CI === undefined,
    timeout: 120_000,
  },
})
