import { defineConfig } from "vitest/config";

// The browser tests share one server and one Chrome, and run one after another.
export default defineConfig({
  test: {
    include: ["tests/browser/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 240_000,
    // A poll waits for the program, which on a loaded machine takes far longer than the second a poll has by itself.
    expect: { poll: { timeout: 20_000 } },
    hookTimeout: 600_000,
  },
});
