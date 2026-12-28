import { defineConfig } from "vitest/config";

// The browser tests share one server and one Chrome, and run one after another.
export default defineConfig({
  test: {
    include: ["tests/browser/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 240_000,
    hookTimeout: 600_000,
  },
});
