import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __TEST_BUILD__: 'true' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Every test's temp folders go in one the run removes.
    globalSetup: ['scripts/temp-run.ts'],
    testTimeout: 15_000,
  },
});
