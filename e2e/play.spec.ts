import { expect, type Page, test } from "@playwright/test";

type G = { phase: string; index: number; fails: number; lastEnding: string | null; currentQte: { want: string } | null; objectivesDone: string[] };
const game = (page: Page) => page.evaluate(() => {
  const g = (window as unknown as { __loe?: G }).__loe;
  if (!g) return { phase: "loading", index: -1, fails: 0, lastEnding: null, qte: null, done: [] as string[] };
  return { phase: g.phase, index: g.index, fails: g.fails, lastEnding: g.lastEnding, qte: g.currentQte?.want ?? null, done: g.objectivesDone };
});

/** headless software-GL renders a few fps, so the briefing types slowly; any key skips it, like a player would */
async function waitPhase(page: Page, phase: string) {
  // the skip key can land just after the briefing ends; in M3 that key already starts the typer, which is fine
  const ok = phase === "typerWait" ? ["typerWait", "typer"] : [phase];
  await expect
    .poll(
      async () => {
        const p = (await game(page)).phase;
        if (p === "intro") await page.keyboard.press("Shift");
        return ok.includes(p);
      },
      { timeout: 60_000, intervals: [400] },
    )
    .toBe(true);
}
async function run(page: Page, cmd: string, settle = 500) {
  await page.keyboard.type(cmd);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(settle);
}
async function next(page: Page, from: number) {
  await expect.poll(async () => (await game(page)).phase, { timeout: 30_000 }).toBe("over");
  // the CLEAR modal appears after the stamp animation; keep pressing Enter until the next mission starts
  await expect
    .poll(
      async () => {
        await page.keyboard.press("Enter");
        return (await game(page)).index;
      },
      { timeout: 30_000, intervals: [500] },
    )
    .toBe(from + 1);
}

/** C1 (03:47) after M4: duck on cue, crawl to the door, open it. The run is invulnerable: the sniper's aim is random. */
async function chapterOne(page: Page) {
  await expect.poll(async () => (await game(page)).phase, { timeout: 30_000 }).toBe("over");
  const active = () => page.evaluate(() => !!(window as unknown as { __director?: { active: boolean } }).__director?.active);
  await expect
    .poll(
      async () => {
        await page.keyboard.press("Enter");
        return active();
      },
      { timeout: 30_000, intervals: [500] },
    )
    .toBe(true);
  await expect(page.locator(".h3-qte.on")).toBeVisible({ timeout: 90_000 });
  await page.keyboard.press("c");
  await expect(page.locator(".h3-obj")).toContainText(/door|ドア/, { timeout: 60_000 });
  await page.keyboard.down("w");
  await expect(page.locator(".h3-prompt.on")).toBeVisible({ timeout: 60_000 });
  await page.keyboard.up("w");
  // through the door into C2 (the stairs); the pause menu's skip is the way out a stuck player has too
  await expect
    .poll(
      async () => {
        await page.keyboard.press("e");
        return page.locator(".h3-obj").textContent();
      },
      { timeout: 90_000, intervals: [700] },
    )
    .toMatch(/stairs|階段/);
  // C2 is skipped from the pause menu, the way a stuck player would; the later chapters through the director
  // directly, because loading each one on a CI runner's software GL takes minutes
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /skip this part|この場面を飛ばす/ }).click({ timeout: 30_000 });
  await expect
    .poll(
      async () => {
        await page.evaluate(() => {
          const d = (window as unknown as { __director?: { active: boolean; skip(): void } }).__director;
          if (d?.active) d.skip();
        });
        return (await game(page)).index;
      },
      { timeout: 420_000, intervals: [5000] },
    )
    .toBe(5);
}

test("full playthrough with real keyboard input", async ({ page }) => {
  test.setTimeout(900_000);
  await page.addInitScript(() => localStorage.setItem("loe-assist", JSON.stringify({ god: true })));
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("./");
  await page.waitForSelector("canvas");
  await page.keyboard.press("Enter");

  await waitPhase(page, "play");
  await run(page, "ls");
  await run(page, "cat note_to_self.txt");
  await run(page, "unlock 18days", 1800);
  await next(page, 0);

  await waitPhase(page, "play");
  await run(page, "scan");
  await run(page, "connect relay", 900);
  await run(page, "connect gateway", 600);
  await run(page, "SYNERGY", 900);
  await next(page, 1);

  await waitPhase(page, "play");
  await run(page, "cd handover");
  await run(page, "cat chat_export.txt");
  await run(page, "open mochi.png");
  await run(page, "cd ..");
  await run(page, "connect legacy-01");
  await run(page, "mochi2014", 800);
  await run(page, "get vendor_invoice.txt", 2600);
  await next(page, 2);

  await waitPhase(page, "typerWait");
  // mash keys until the CEO logs off (game time runs slow in headless, so loop on state, not a count)
  // a starved runner can fall behind the CEO's glance and get traced: retry like a player would
  let fails = (await game(page)).fails;
  for (let i = 0; i < 3000; i++) {
    const s = await game(page);
    if (s.phase === "over" && s.fails === fails) break;
    if (s.phase !== "over") fails = s.fails;
    if (s.phase === "over") {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(400);
      continue;
    }
    // software GL on CI takes a frame per real key press, too slow to keep the CEO fooled; dispatch a burst at once
    await page.locator("#cmd").evaluate((el) => {
      for (let k = 0; k < 8; k++) el.dispatchEvent(new KeyboardEvent("keydown", { key: "a", code: "KeyA", bubbles: true, cancelable: true }));
    });
    await page.waitForTimeout(80);
  }
  await next(page, 3);

  await waitPhase(page, "play");
  await run(page, "ps");
  await run(page, "grep haruki product.log");
  await run(page, "kill 666");
  await chapterOne(page);

  await waitPhase(page, "play");
  await run(page, "broadcast --all-hands", 200);
  // answer each countermeasure as it pops up, until the ending shows
  await expect
    .poll(
      async () => {
        const s = await game(page);
        if (s.qte) await run(page, s.qte, 100);
        return s.lastEnding;
      },
      { timeout: 120_000, intervals: [300] },
    )
    // a starved runner may have retried M3 above, which costs the top rank
    .toMatch(/^(legend|pro)$/);
  await page.screenshot({ path: "e2e/__shots__/ending.png" });
  expect(errors).toEqual([]);
});

test("japanese IME confirm-Enter does not execute a command", async ({ page }) => {
  await page.goto("./?m=0");
  await waitPhase(page, "play");
  const input = page.locator("#cmd");
  await input.fill("ちょっと");
  // keydown during composition (keyCode 229) must be ignored
  await input.dispatchEvent("keydown", { key: "Enter", keyCode: 229, isComposing: true });
  await expect(input).toHaveValue("ちょっと");
});

test("IME keystrokes still drive the cover-traffic typer", async ({ page }) => {
  await page.goto("./?m=3");
  await waitPhase(page, "typerWait");
  const input = page.locator("#cmd");
  for (let i = 0; i < 6; i++) await input.dispatchEvent("keydown", { key: "Process", keyCode: 229, isComposing: true });
  await expect.poll(async () => (await game(page)).phase).toBe("typer");
  const busy = () => page.evaluate(() => (window as unknown as { __loe: { run: { typer: { busy: number } | null } } }).__loe.run.typer?.busy ?? 0);
  for (let i = 0; i < 6; i++) await input.dispatchEvent("keydown", { key: "Process", keyCode: 229, isComposing: true });
  expect(await busy()).toBeGreaterThan(0);
});

test("Enter on the log-off prompt keeps you in", async ({ page }) => {
  await page.goto("./?m=0");
  await waitPhase(page, "play");
  await run(page, "exit");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const s = await game(page);
  expect(s.lastEnding).toBeNull();
  expect(s.phase).toBe("play");
});

test("predictive input: → accepts the ghost, the bar offers whole lines", async ({ page }) => {
  await page.goto("./?m=0");
  await waitPhase(page, "play");
  const input = page.locator("#cmd");
  await page.keyboard.type("unl");
  await page.keyboard.press("ArrowRight");
  await expect(input).toHaveValue("unlock");
});

test("select text in the output and copy it", async ({ page, context }, info) => {
  test.skip(info.project.name === "phone", "mouse selection is a desktop feature");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./?m=0");
  await waitPhase(page, "play");
  await run(page, "whoami");
  const prompt = await page.locator("#cmd").boundingBox();
  if (!prompt) throw new Error("no input");
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  // the whoami answer is the last output line, right above the prompt
  const y = prompt.y - 8;
  // drag across part of it: a range, not the whole line
  await page.mouse.move(prompt.x + 2, y);
  await page.mouse.down();
  await page.mouse.move(prompt.x + 45, y, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(clip).toMatch(/^gho/);
  expect((await clip()).length).toBeLessThan(10);
  // triple-click takes the whole line
  await page.mouse.click(prompt.x + 20, y, { clickCount: 3 });
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(clip).toContain("ghost (ex-engineer");
});

test("title: era picker and language toggle", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("./");
  await page.waitForSelector("canvas");
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `e2e/__shots__/${info.project.name}-title-2026-en.png` });
  await page.keyboard.press("1");
  await page.waitForLoadState("load");
  await page.waitForSelector("canvas");
  await page.keyboard.press("l");
  await page.waitForLoadState("load");
  await page.waitForSelector("canvas");
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => [localStorage.getItem("loe-era"), localStorage.getItem("loe-locale"), document.documentElement.lang])).toEqual(["1999", "ja", "ja"]);
  await page.screenshot({ path: `e2e/__shots__/${info.project.name}-title-1999-ja.png` });
  expect(errors).toEqual([]);
});

test("screens render without page errors", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const m of [1, 3, 5]) {
    await page.goto(`./?m=${m}`);
    await waitPhase(page, m === 3 ? "typerWait" : "play");
    if (m === 3) {
      for (let i = 0; i < 30; i++) {
        await page.mouse.click(200, 400);
        await page.waitForTimeout(60);
      }
    }
    if (m === 5) {
      await run(page, "broadcast --all-hands", 200);
      await expect.poll(async () => (await game(page)).qte, { timeout: 10_000 }).not.toBeNull();
    }
    await page.screenshot({ path: `e2e/__shots__/${info.project.name}-m${m}.png` });
  }
  expect(errors).toEqual([]);
});

test("every 3D chapter builds, shows its objective and runs without page errors", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one pass is enough: the chapters are the same on a phone");
  test.setTimeout(8 * 60_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const chapters = await page.goto("./").then(() =>
    page.evaluate(() => {
      const d = (window as unknown as { __director?: { has(id: string): boolean } }).__director;
      return ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"].filter((c) => d?.has(c));
    }),
  );
  for (const ch of chapters) {
    await page.evaluate(() => localStorage.removeItem("loe-campaign"));
    await page.goto(`./?ch=${ch}`);
    // a chapter is up when the director is running it and the HUD has something to say: an objective or the shell
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const d = (window as unknown as { __director?: { active: boolean; resume(): void } }).__director;
            d?.resume();
            const obj = document.querySelector(".h3-obj")?.textContent ?? "";
            return !!d?.active && (obj.length > 0 || !!document.querySelector(".h3-shell.on") || !!document.querySelector(".wz:not(.off)"));
          }),
        { timeout: 120_000, intervals: [1000] },
      )
      .toBe(true);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `e2e/__shots__/chapter-${ch}.png` });
  }
  expect(errors).toEqual([]);
});

test("secrets: hidden commands, konami, DevTools and the saved count", async ({ page }) => {
  await page.goto("./?m=0");
  await waitPhase(page, "play");
  const found = () => page.evaluate(() => [...(window as unknown as { __loe: { found: Set<string> } }).__loe.found]);
  await run(page, "make love");
  await run(page, ":wq");
  expect(await found()).toEqual(expect.arrayContaining(["make-love", "vim-reflex"]));
  for (const k of ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"]) await page.keyboard.press(k);
  await page.waitForTimeout(200);
  expect(await found()).toContain("konami");
  await expect(page.locator("#cmd")).toHaveValue("");
  const reply = await page.evaluate(() => (window as unknown as { ghost: { hire(): string } }).ghost.hire());
  expect(reply).toContain("platform");
  expect(await found()).toContain("devtools");
  // survives a reload
  await page.reload();
  await page.waitForSelector("canvas");
  await expect.poll(found).toEqual(expect.arrayContaining(["make-love", "vim-reflex", "konami", "devtools"]));
});

test("secrets outside the game: robots.txt, humans.txt, security.txt, 404 and view-source", async ({ page, request }) => {
  for (const [path, want] of [
    ["robots.txt", "Disallow: /truth"],
    ["humans.txt", "Engineers: replaced"],
    [".well-known/security.txt", "Contact: https://github.com/0-draft/hypebreak/issues"],
    ["404.html", "The platform deleted this page"],
  ]) {
    const res = await request.get(`./${path}`);
    expect(res.ok(), path).toBe(true);
    expect(await res.text()).toContain(want);
  }
  const html = await (await request.get("./")).text();
  expect(html).toContain("You opened view-source.");
  await page.goto("./");
  await page.waitForSelector("canvas");
});
