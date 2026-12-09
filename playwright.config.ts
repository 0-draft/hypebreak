import { defineConfig, devices } from "@playwright/test";

/** set E2E_BASE_URL (e.g. the deployed Pages URL, with a trailing slash) to test a live build instead */
const remote = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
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
