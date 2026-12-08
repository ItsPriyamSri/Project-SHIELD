import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://shield:shield@127.0.0.1:5432/shield_test',
      PUBLIC_URL: 'http://localhost:5173',
      AUTH_DEV_LOGIN: '1',
      OWNER_PASSWORD: 'correct horse battery',
      TRUST_PROXY: '1',
      FIXTURE_SOURCES: '1',
      STORAGE_DIR: '/tmp/shield-test-uploads',
      MODEL_PATH: process.env.MODEL_PATH ?? '../models/sscd_disc_mixup.onnx',
    },
    globalSetup: './test/globalSetup.ts',
    testTimeout: 120_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
})
