import { defineConfig } from 'vitest/config';

// The engine kit plays whole missions: slow when the full run keeps every core busy.
export default defineConfig({
  test: { testTimeout: 30_000 },
});
