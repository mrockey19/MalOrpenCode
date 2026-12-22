import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results/e2e',
  // Every test's temp folders go in one the run removes.
  globalSetup: './scripts/temp-run.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: Number(process.env.CHECK_JOBS ?? 2),
  reporter: [['list']],
  use: { trace: 'retain-on-failure' },
});
