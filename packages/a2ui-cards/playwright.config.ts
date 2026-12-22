import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.e2e\.ts/,
  timeout: 30_000,
  use: {
    headless: true,
    baseURL: 'http://127.0.0.1:4177',
    deviceScaleFactor: 2,
  },
  webServer: {
    command: 'node e2e/serve.mjs',
    port: 4177,
    reuseExistingServer: false,
  },
})
