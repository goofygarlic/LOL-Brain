import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const API_PORT = 5174;

export default defineConfig({
  root: "src/web",
  plugins: [react()],
  build: {
    outDir: "../../dist",
    emptyOutDir: true,
    // AG Grid is large, and this app only ever loads from localhost, so one big bundle is fine.
    chunkSizeWarningLimit: 2500,
  },
  server: {
    port: 5173,
    proxy: { "/api": `http://localhost:${API_PORT}` },
  },
  test: {
    root: ".",
    globals: true,
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
  },
});
