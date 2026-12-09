import { expect, test } from "@playwright/test";

const phase = (page: import("@playwright/test").Page) =>
  page.evaluate(() => (window as unknown as { __loe?: { phase: string } }).__loe?.phase ?? "loading");

test("hero clip", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("loe-era", "2026");
    localStorage.setItem("loe-locale", "en");
  });
  await page.goto("/?capture");
  await page.waitForSelector("canvas");
  await page.waitForTimeout(3000); // boot log + rain
  await page.goto("/?capture&m=1");
  await expect
    .poll(
      async () => {
        const p = await phase(page);
        if (p === "intro") await page.keyboard.press("Shift");
        return p;
      },
      { timeout: 30_000, intervals: [300] },
    )
    .toBe("play");
  for (const [cmd, wait] of [
    ["scan", 1200],
    ["connect relay", 1200],
    ["cat gossip.txt", 1200],
    ["connect gateway", 1600],
    ["STANDUP", 1000],
    ["SYNERGY", 2600],
  ] as const) {
    await page.keyboard.type(cmd, { delay: 55 });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(wait);
  }
});
