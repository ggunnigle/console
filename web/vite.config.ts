import { defineConfig } from "vitest/config";
import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

export default defineConfig({
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: false }), react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: { port: 5180 },
  // e2e/*.spec.ts are Playwright's, not Vitest's (playwright.config.ts
  // narrows the other way, to *.spec.ts) — without this, Vitest also
  // collects e2e/smoke.spec.ts and fails outside a Playwright run.
  test: { environment: "node", include: ["src/**/*.test.ts", "e2e/**/*.test.ts"] },
});
