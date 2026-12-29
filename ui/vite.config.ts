import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 800 },
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  test: { include: ["tests/model/**/*.test.ts"], testTimeout: 20_000 },
});
