import { defineConfig } from "vitest/config";

// The measure of speed: run alone, by `npm run speed`, never with the tests.
export default defineConfig({
  test: {
    include: ["tests/speed/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 600_000,
    hookTimeout: 600_000,
  },
});
