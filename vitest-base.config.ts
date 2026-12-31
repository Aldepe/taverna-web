import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The longest ones take a second. In a computer that is busy with something else, it can be a lot more.
    testTimeout: 20_000,
  },
});
