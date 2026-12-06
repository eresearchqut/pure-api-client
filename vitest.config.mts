import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: 'test',
    globals: true,
    globalSetup: ['./globalSetup.ts'],
    setupFiles: ['./setup.ts'],
    testTimeout: 60000,
    hookTimeout: 60000,
    fileParallelism: false,
  },
});
