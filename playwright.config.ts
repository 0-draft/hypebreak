import { defineConfig, devices } from "@playwright/test";

/** set E2E_BASE_URL (e.g. the deployed Pages URL, with a trailing slash) to test a live build instead */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const remote = env.E2E_BASE_URL;
const ci = !!env.CI;

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  forbidOnly: ci,
  // software GL on CI runners is slow; one retry absorbs a starved frame, not a real bug (the report keeps both runs)
  retries: ci ? 1 : 0,
  reporter: ci ? [["github"], ["html", { open: "never" }], ["list"]] : "list",
  use: { baseURL: remote ?? "http://127.0.0.1:4173/" },
  webServer: remote
    ? undefined
    : {
        command: "npx vite build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort",
        url: "http://127.0.0.1:4173",
        reuseExistingServer: true,
        timeout: 120_000,
      },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
