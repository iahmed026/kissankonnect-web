import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://localhost:5173', browserName: 'chromium', channel: process.env.KK_BROWSER_CHANNEL },
  webServer: {
    command: 'npm run dev:web', url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
})

