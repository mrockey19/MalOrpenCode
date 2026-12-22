import { defineConfig } from '@playwright/test';

/** The performance checks (scripts/perf-check.sh): one at a time, so they don't slow each other. */
export default defineConfig({
  testDir: 'tests/perf',
  outputDir: 'test-results/perf/output',
  // Every test's temp folders go in one the run removes.
  globalSetup: './scripts/temp-run.ts',
  timeout: 240_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
});
