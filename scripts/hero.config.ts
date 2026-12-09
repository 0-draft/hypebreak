import { defineConfig } from "@playwright/test";

/** Records the README hero clip. Run with `npm run hero`. */
export default defineConfig({
  testDir: ".",
  testMatch: "hero.spec.ts",
  timeout: 180_000,
  use: { baseURL: "http://127.0.0.1:4174", viewport: { width: 960, height: 540 }, video: { mode: "on", size: { width: 960, height: 540 } } },
  outputDir: "../test-results/hero",
  webServer: { cwd: "..", command: "npx vite build && npx vite preview --host 127.0.0.1 --port 4174", url: "http://127.0.0.1:4174", reuseExistingServer: false, timeout: 120_000 },
});
