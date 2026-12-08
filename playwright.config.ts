import { defineConfig } from '@playwright/test'

// Happy path against the real stack: Postgres (docker compose up -d db), API + worker, Vite, and the fixture "internet".
export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 60_000 },
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
  webServer: [
    { command: 'node e2e/fixture-server.ts', url: 'http://127.0.0.1:4599/search', reuseExistingServer: true, timeout: 120_000 },
    {
      command: 'pnpm dev',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 120_000,
      env: { PORT: '8080', AUTH_DEV_LOGIN: '1', FIXTURE_SOURCES: '1', FIXTURE_BASE_URL: 'http://127.0.0.1:4599' },
    },
  ],
})
