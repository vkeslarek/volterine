import { defineConfig } from "vitest/config";

// Each file has a server, a Chrome and a folder of its own, so files run beside one another; the tests of a file one
// after another.
export default defineConfig({
  test: {
    include: ["tests/browser/**/*.test.ts"],
    maxWorkers: 3,
    testTimeout: 240_000,
    // A poll waits for the program, which on a loaded machine takes far longer than the second a poll has by itself.
    expect: { poll: { timeout: 20_000 } },
    hookTimeout: 600_000,
  },
});
