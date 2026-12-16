import { gsap } from "gsap";
import { Application, Container, Graphics, Point, Text } from "pixi.js";
import { Sound } from "./audio/sfx";
import { Game } from "./game/game";
import { EGG_IDS, type EggId, eggText } from "./game/eggs";
import { type EraId, era, ERAS, setEra } from "./game/era";
import type { EndingId } from "./game/missions";
import { locale, setLocale, T } from "./i18n";
import { PostFx } from "./render/fx";
import { Hud } from "./render/hud";
import { BossBox, Button, Modal, QteBox, Stamp, Toasts } from "./render/overlays";
import { type Pos, TerminalView } from "./render/terminal";
import { C, dot, mono } from "./render/theme";
import { scramble, TitleScene } from "./render/title";
import { type CanvasLayout, isSoftwareGL, World3D, webgl2 } from "./view3d/world";
import { CHAPTERS, type ChapterId, Director } from "./campaign/director";

const store = {
  get<T>(k: string, d: T): T {
    try {
      const v = localStorage.getItem(`loe-${k}`);
      return v == null ? d : (JSON.parse(v) as T);
    } catch {
      return d;
    }
  },
  set(k: string, v: unknown): void {
    try {
      localStorage.setItem(`loe-${k}`, JSON.stringify(v));
    } catch {
      /* private mode etc. */
    }
  },
};

async function fontsReady(): Promise<void> {
  const wait = Promise.all([document.fonts.load('16px "DotGothic16"'), document.fonts.load('16px "JetBrains Mono"')]);
  await Promise.race([wait, new Promise((r) => setTimeout(r, 2500))]);
}

async function main(): Promise<void> {
  await fontsReady();
  // software rasterisers (headless CI, blocklisted GPUs) can't afford a 2× UI canvas on top of the room
  const maxRes = isSoftwareGL() ? 1 : 2;
  const app = new Application();
  // the UI canvas is sized by layout(): the whole window (overlay) or the monitors' on-screen pixels (seated in 3D)
  await app.init({ width: innerWidth, height: innerHeight, backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio, maxRes), autoStart: false });
  const stage = document.getElementById("stage") as HTMLElement;
  stage.appendChild(app.canvas);
  app.canvas.id = "ui";
  document.getElementById("loading")?.remove();
  const params = new URLSearchParams(location.search);
  // ?flat skips the 3D room (also the fallback without WebGL2)
  let world: World3D | null = null;
  if (!params.has("flat") && webgl2()) {
    try {
      world = new World3D(stage, app.canvas, era(), C.g);
      (window as unknown as { __world: World3D }).__world = world;
    } catch (e) {
      console.warn("3D disabled:", e);
      world = null;
    }
  }

  const input = document.getElementById("cmd") as HTMLInputElement;
  const sound = new Sound(store.get("snd", true));
  const game = new Game();
  (window as unknown as { __loe: Game }).__loe = game;
  // the 3D chapters (from 03:47 on). ?classic keeps the original terminal-only night
  const director = world && !params.has("classic") ? new Director(world, () => sound.context, () => sound.on) : null;
  director?.register("c1", async () => (await import("./campaign/c1-sniper")).c1);
  director?.register("c2", async () => (await import("./campaign/c2-stairs")).c2);
  director?.register("c3", async () => (await import("./campaign/c3-drive")).c3);
  const inChapter = (): boolean => !!director?.active;
  (window as unknown as { __director: Director | null }).__director = director;
  game.found = new Set(store.get<string[]>("secrets", []).filter((x): x is EggId => (EGG_IDS as readonly string[]).includes(x)));

  /* ---------------- scene graph ---------------- */
  const root = new Container();
  app.stage.addChild(root);
  const fx = new PostFx(root);
  (window as unknown as { __fx: PostFx }).__fx = fx;

  document.documentElement.lang = locale();
  input.setAttribute("aria-label", locale() === "ja" ? "コマンド入力" : "command input");
  // era and language are picked on the title screen; both rebuild the whole scene, so just reload
  const pickEra = (e: EraId) => {
    setEra(e);
    location.reload();
  };
  const toggleLang = () => {
    setLocale(locale() === "en" ? "ja" : "en");
    location.reload();
  };
  const title = new TitleScene(app.renderer, () => begin(), pickEra, toggleLang);
  const play = new Container();
  play.visible = false;
  root.addChild(title, play);

  const header = new Container();
  const mName = new Text({ text: "", style: dot(15, C.amber) });
  const clock = new Text({ text: "", style: mono(12, C.g2) });
  const snd = new Button(sound.on ? T().ui.sndOn : T().ui.sndOff, () => {
    sound.unlock();
    sound.on = !sound.on;
    store.set("snd", sound.on);
    snd.txt.text = sound.on ? T().ui.sndOn : T().ui.sndOff;
    input.focus();
  }, 11);
  header.addChild(mName, clock, snd);
  const term = new TerminalView();
  const hud = new Hud();
  const chips = new Container();
  const qte = new QteBox();
  const boss = new BossBox();
  const toasts = new Toasts((id) => game.dismissToast(id));
  const stamp = new Stamp();
  const modal = new Modal((id) => {
    game.modalAction(id);
    input.focus();
  });
  play.addChild(header, term, hud, chips, qte, boss, toasts);
  root.addChild(stamp, modal);

  /* ---------------- layout ---------------- */
  let L = { W: 0, H: 0, compact: false, tx: 0, ty: 0, tw: 0, th: 0 };
  /**
   * overlay: the UI canvas covers the window (title, phones, flat fallback), with the 3D room behind it.
   * screen:  seated at the desk; the UI canvas is drawn onto the two monitors, sized to their on-screen pixels.
   */
  let mode: "overlay" | "screen" = "overlay";
  let canvasLayout: CanvasLayout | null = null;
  const backdrop = new Graphics();
  root.addChildAt(backdrop, 0);
  function pickMode(): "overlay" | "screen" {
    if (!world?.loaded || title.visible || !seated) return "overlay";
    const fit = world.fitScreens(innerWidth, innerHeight);
    // below this the terminal gets too few rows on the monitor; play flat over the room instead
    if (!fit || fit.main.h < 360 || fit.main.w < 520) return "overlay";
    return "screen";
  }
  function setMode(m: "overlay" | "screen"): void {
    if (m === mode) return;
    mode = m;
    app.canvas.style.visibility = m === "screen" || inChapter() ? "hidden" : "visible";
    fx.setDiegetic(m === "screen");
    const ev = app.renderer.events;
    if (m === "screen" && world) {
      ev.setTargetElement(world.canvas);
      ev.mapPositionToPoint = (point, x, y) => {
        const h = world?.pick(x, y, canvasLayout);
        point.x = h?.kind === "screen" ? h.x : -1e5;
        point.y = h?.kind === "screen" ? h.y : -1e5;
      };
    } else {
      ev.setTargetElement(app.canvas);
      ev.mapPositionToPoint = mapPlain;
      canvasLayout = null;
      world?.setIdle(true);
    }
  }
  const mapPlain = app.renderer.events.mapPositionToPoint.bind(app.renderer.events);

  function layout(): void {
    const res = Math.min(devicePixelRatio, maxRes);
    world?.resize(innerWidth, innerHeight);
    setMode(pickMode());
    let W: number;
    let H: number;
    let hudBox: { x: number; y: number; w: number; h: number; compact: boolean } | null = null;
    if (mode === "screen" && world) {
      const fit = world.fitScreens(innerWidth, innerHeight);
      if (!fit) return;
      W = Math.round(fit.main.w);
      H = Math.round(fit.main.h);
      // the side monitor shows the HUD; keep its aspect, at its own on-screen size
      const side = fit.side ?? { w: 300, h: H };
      // a small landscape side screen (the 1999 CRT) gets the compact HUD, drawn 1.5× and shrunk onto the glass
      const wide = side.w > side.h;
      const k = wide ? 1.5 : 1;
      const sh = Math.round(side.h * k);
      const sw = Math.round(side.w * k);
      hudBox = { x: W + 8, y: 0, w: Math.max(220, sw), h: sh, compact: wide };
      const cw = W + 8 + hudBox.w;
      const ch = Math.max(H, sh);
      app.renderer.resize(cw, ch, res);
      canvasLayout = { w: cw, h: ch, main: { x: 0, y: 0, w: W, h: H }, side: { x: hudBox.x, y: 0, w: hudBox.w, h: sh } };
      world.setCanvasLayout(canvasLayout);
    } else {
      app.renderer.resize(innerWidth, innerHeight, res);
      W = innerWidth;
      H = innerHeight;
    }
    const compact = !hudBox && W < 820;
    const headH = 36;
    const chipH = 44;
    const hudW = hudBox ? 0 : compact ? W : 300;
    // tall phones get room for the network map under the objectives
    const hudH = compact ? (H >= 700 ? 260 : 96) : H - headH;
    const tx = 16;
    const ty = compact ? headH + hudH + 8 : headH + 10;
    const tw = (compact ? W : W - hudW) - 32;
    const th = H - ty - chipH;
    L = { W, H, compact, tx, ty, tw, th };
    fx.resize(W, H);

    mName.position.set(16, 9);
    clock.position.set(W - 190, 11);
    clock.visible = !compact;
    snd.position.set(W - snd.width - 12, 6);

    term.setFontSize(compact ? 13 : 14);
    term.position.set(tx, ty);
    term.resize(tw, th);
    if (hudBox) {
      hud.position.set(hudBox.x, 8);
      hud.layout(hudBox.w, hudBox.h - 8, hudBox.compact);
    } else {
      hud.position.set(compact ? 0 : W - hudW, headH);
      hud.layout(hudW, hudH, compact);
    }
    chips.position.set(16, H - chipH + 8);
    const qr = term.promptRect();
    qte.position.set(tx, ty + qr.y - 108);
    const bs = compact ? 120 : 210;
    boss.layout(bs);
    boss.position.set(tx + tw - bs, ty + 4);
    toasts.position.set(compact ? 16 : tx + tw - Math.min(300, tw), compact ? H - chipH - 260 : ty);
    modal.show(modal.visible ? { title: lastModal?.title ?? "", body: lastModal?.body ?? "", actions: modal.actions } : null, W, H);
    title.layout(innerWidth, innerHeight);
    title.setScenic(!!world);
    drawBackdrop();
    placeInput();
  }
  /** what the UI paints under itself: the monitors' black, or (over the room) panels the 3D shows through */
  function drawBackdrop(): void {
    const g = backdrop.clear();
    const W = app.screen.width;
    const H = app.screen.height;
    if (title.visible) {
      // until the room has loaded the title sits on black; after that the scene shows around the panel
      if (!world?.loaded) g.rect(0, 0, W, H).fill({ color: C.bg });
      return;
    }
    if (mode === "screen" || !world?.loaded) {
      g.rect(0, 0, W, H).fill({ color: C.bg });
      return;
    }
    if (L.compact) {
      // phone: the room shows through the header and the HUD band, the terminal stays solid
      g.rect(0, 0, W, L.ty - 8).fill({ color: C.bg, alpha: 0.55 });
      g.rect(0, L.ty - 8, W, H - L.ty + 8).fill({ color: C.bg, alpha: 0.96 });
    } else {
      g.rect(0, 0, W, H).fill({ color: C.bg, alpha: 0.9 });
    }
  }
  function placeInput(): void {
    const r = term.promptRect();
    if (mode === "screen" && world && canvasLayout) {
      const p = world.project(L.tx, L.ty + r.y, canvasLayout);
      if (p) {
        input.style.left = `${Math.round(p.x)}px`;
        input.style.top = `${Math.round(p.y)}px`;
        input.style.width = `${Math.max(10, L.tw)}px`;
        input.style.height = `${r.h}px`;
        return;
      }
    }
    input.style.left = `${L.tx}px`;
    input.style.top = `${L.ty + r.y}px`;
    input.style.width = `${Math.max(10, L.tw)}px`;
    input.style.height = `${r.h}px`;
  }
  let seated = false;
  addEventListener("resize", layout);
  window.visualViewport?.addEventListener("resize", layout);
  void world?.ready.then(
    () => {
      layout();
      gsap.fromTo(world?.canvas ?? {}, { opacity: 0 }, { opacity: 1, duration: 1.4 });
    },
    (e: unknown) => {
      console.warn("3D room failed to load:", e);
      world?.canvas.remove();
      world = null;
      layout();
    },
  );

  /* ---------------- game → view ---------------- */
  let lastModal: { title: string; body: string } | null = null;
  game.on("line", ({ id, line }) => term.add(id, line));
  game.on("lineUpdate", ({ id, text }) => term.update(id, text));
  game.on("clear", () => term.clear());
  game.on("mission", ({ index, total, mission }) => {
    void scramble(mName, `${mission.code} // ${mission.title}`, 600);
    missionChips = mission.chips;
    renderChips(missionChips, false);
    // the wall clock and the sky follow the mission's time of night ("03:40 …"); 05:00 is first light
    const hm = /^(\d\d):(\d\d)/.exec(mission.title);
    if (hm && world) {
      const min = Number(hm[1]) * 60 + Number(hm[2]);
      world.setClock(Number(hm[1]), Number(hm[2]));
      world.setDawn(Math.max(0, Math.min(1, (min - 150) / 150)) * 0.7);
      world.lightsOn();
    }
    void index;
    void total;
  });
  game.on("objectives", ({ items, justDone }) => hud.setObjectives(items, justDone));
  game.on("heat", ({ value, label }) => {
    hud.setHeat(value, label);
    world?.setHeat(value);
  });
  game.on("prompt", ({ text, password, enabled }) => {
    term.setPrompt(text, password, enabled);
    refreshSuggest();
    input.type = password ? "password" : "text";
    placeInput();
  });
  game.on("toast", ({ id, toast, lifeMs }) => {
    toasts.add(id, toast, lifeMs, L.compact ? L.W - 32 : 300);
    world?.phone(lifeMs);
  });
  game.on("toastClose", ({ id, ignored }) => toasts.close(id, ignored));
  game.on("stamp", ({ text, ok }) => stamp.show(text, ok, L.W / 2, L.H / 2, L.compact ? 0.55 : 1));
  game.on("shake", ({ power }) => (mode === "screen" ? world?.shake(power) : fx.shake(power)));
  game.on("glitch", () => {
    fx.burst(0.45);
    world?.glitch();
  });
  game.on("net", ({ net, current }) => hud.net.load(net, current));
  game.on("hop", ({ from, to }) => hud.net.hop(from, to));
  game.on("qte", ({ qte: q }) => {
    qte.show(q, L.tw);
    if (q) input.focus();
  });
  game.on("boss", (b) => {
    boss.set(b);
    world?.boss(b.visible, b.looking);
  });
  game.on("clock", ({ text }) => (clock.text = text));
  let lastCoffee = 0;
  game.on("tools", ({ coffee, dnd, dndOn }) => {
    hud.setTools(coffee, dnd, dndOn);
    // a fresh cooldown means bounce was just used: the router on the shelf reboots
    if (coffee > lastCoffee + 1) world?.bounce();
    lastCoffee = coffee;
  });
  game.on("sfx", (s) => sound.play(s));
  game.on("modal", (m) => {
    let body = m?.body ?? "";
    const endings = game.content.endings;
    if (m && game.lastEnding && game.phase === "over" && m.actions.some((a) => a.id === "again") && m.title === endings[game.lastEnding].title) {
      const seen = new Set(store.get<EndingId[]>("ends", []));
      seen.add(game.lastEnding);
      store.set("ends", [...seen]);
      const keys = Object.keys(endings) as EndingId[];
      body += `\n${T().ui.endingsSeen(seen.size, keys.length, keys.map((k) => (seen.has(k) ? "■" : "□")).join(""))}`;
      body += `\n${T().ui.secretsSeen(game.found.size, EGG_IDS.length)}`;
    }
    lastModal = m ? { title: m.title, body } : null;
    modal.show(m ? { ...m, body } : null, L.W, L.H);
  });

  /* ---------------- chips / predictive bar ---------------- */
  let missionChips: string[] = [];
  let chipKey = "";
  function renderChips(list: string[], predictive: boolean): void {
    const key = `${predictive}|${list.join("\u0000")}`;
    if (key === chipKey) return;
    chipKey = key;
    chips.removeChildren().forEach((c) => c.destroy({ children: true }));
    let x = 0;
    for (const c of list) {
      const b = new Button(c, () => {
        // missions chips are templates ("cat "); predictions are whole lines
        setInputValue(c);
        input.focus();
      }, 12, predictive ? C.g : C.g2);
      if (x + b.width > L.tw + 16 && x > 0) {
        b.destroy({ children: true });
        break;
      }
      b.x = x;
      x += b.width + 6;
      chips.addChild(b);
    }
  }
  let ghost = "";
  function refreshSuggest(): void {
    const s = game.suggest(input.value);
    ghost = s.ghost;
    term.setGhost(ghost);
    renderChips(s.options.length ? s.options : missionChips, s.options.length > 0);
  }
  function setInputValue(v: string): void {
    input.value = v;
    term.setInput(v);
    refreshSuggest();
  }

  /* ---------------- copy (drag over the output) ---------------- */
  /* ---------------- secrets ---------------- */
  const secretLbl = new Text({ text: "", style: mono(13, C.amber) });
  secretLbl.alpha = 0;
  root.addChild(secretLbl);
  function flashSecret(text: string): void {
    secretLbl.text = text;
    // over the title it sits top-center; in play it hugs the terminal's top-right, clear of the header
    secretLbl.style.wordWrap = true;
    secretLbl.style.wordWrapWidth = Math.max(200, (title.visible ? L.W : L.tw) - 24);
    if (title.visible) secretLbl.position.set(Math.round((L.W - secretLbl.width) / 2), 10);
    else secretLbl.position.set(Math.round(L.tx + L.tw - secretLbl.width), L.ty + 2);
    gsap.killTweensOf(secretLbl);
    gsap.fromTo(secretLbl, { alpha: 1 }, { alpha: 0, delay: 1.8, duration: 0.5 });
  }
  game.on("secret", ({ n, total }) => {
    store.set("secrets", [...game.found]);
    flashSecret(`★ ${eggText(locale()).secret(n, total)}`);
    sound.play("ping");
  });
  // ↑↑↓↓←→←→BA
  const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let konamiAt = 0;
  window.addEventListener(
    "keydown",
    (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      konamiAt = k === KONAMI[konamiAt] ? konamiAt + 1 : k === KONAMI[0] ? 1 : 0;
      if (konamiAt === KONAMI.length) {
        konamiAt = 0;
        e.preventDefault();
        setTimeout(() => {
          setInputValue("");
          game.konami();
        });
      }
    },
    true,
  );
  // seven taps on the logo, like the build number in Android settings
  let taps = 0;
  let tapAt = 0;
  title.onLogo = () => {
    const now = performance.now();
    taps = now - tapAt > 2500 ? 1 : taps + 1;
    tapAt = now;
    if (taps >= 7) {
      taps = 0;
      game.secret("dev-mode");
      flashSecret(eggText(locale()).devMode);
    } else if (taps >= 4) flashSecret(T().ui.stepsAway(7 - taps));
  };
  // walk away from the tab mid-run
  const baseTitle = document.title;
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    const live = !title.visible && game.phase !== "over" && game.phase !== "idle";
    if (document.hidden) {
      hiddenAt = performance.now();
      if (live) document.title = T().ui.afkTitle;
      return;
    }
    document.title = baseTitle;
    if (live && performance.now() - hiddenAt > 20000) {
      game.secret("afk");
      game.out(T().ui.comeBack, "dim");
    }
  });
  if (new URLSearchParams(location.search).has("debug")) {
    game.secret("debug");
    setTimeout(() => flashSecret(eggText(locale()).debug), 300);
  }
  // DevTools: a console banner and a small API. Using it is a secret; editing the trace is another.
  const t0 = eggText(locale());
  console.log("%cSTOP!", "color:#ff3355;font:bold 48px monospace");
  console.log(
    `%cThis is a browser feature intended for developers. If someone told you to paste something here to hack someone… wait. That's this whole game.\n\n${t0.devtools.join("\n")}`,
    "color:#33ff66;font:13px monospace",
  );
  const devtools = (): void => void game.secret("devtools");
  (window as unknown as { ghost: Record<string, unknown> }).ghost = {
    help: () => (devtools(), eggText(locale()).ghostHelp),
    whoami: () => (devtools(), T().cmd.whoami),
    hire: () => (devtools(), eggText(locale()).hire),
    trace: (n: number) => (devtools(), game.tamper(Number(n)) ? `trace = ${game.heat}` : "not now."),
    secrets: () => {
      devtools();
      return `${game.found.size}/${EGG_IDS.length}  ${EGG_IDS.map((id) => (game.found.has(id) ? "■" : "□")).join("")}`;
    },
  };

  const copiedLbl = new Text({ text: "", style: mono(12, C.amber) });
  copiedLbl.alpha = 0;
  play.addChild(copiedLbl);
  async function copyText(text: string, lines: number): Promise<void> {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      input.focus({ preventScroll: true });
    }
    flashCopied(lines);
  }
  function flashCopied(lines: number): void {
    copiedLbl.text = T().ui.copied(lines);
    copiedLbl.position.set(L.tx + L.tw - copiedLbl.width, L.ty + 2);
    gsap.killTweensOf(copiedLbl);
    gsap.fromTo(copiedLbl, { alpha: 1 }, { alpha: 0, delay: 1.1, duration: 0.4 });
    sound.play("ok");
  }
  function copySelection(): void {
    const text = term.selectionText();
    void copyText(text, text ? text.split("\n").length : 0);
  }
  const toTerm = (e: MouseEvent): { x: number; y: number } => {
    const p = new Point();
    app.renderer.events.mapPositionToPoint(p, e.clientX, e.clientY);
    return { x: p.x - L.tx, y: p.y - L.ty };
  };
  // select like a normal terminal: drag for a range, double-click a word, triple-click a line; ⌘C / Ctrl+C copies
  let drag: { from: Pos; x: number; y: number; moved: boolean } | null = null;
  const hint = (): void => {
    copiedLbl.text = T().ui.copyHint;
    copiedLbl.position.set(L.tx + L.tw - copiedLbl.width, L.ty + 2);
    gsap.killTweensOf(copiedLbl);
    gsap.fromTo(copiedLbl, { alpha: 0.9 }, { alpha: 0, delay: 1.6, duration: 0.4 });
  };
  // mousedown, not pointerdown: only mouse events carry the click count in `detail`
  stage.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || title.visible || modal.visible || inChapter()) return;
    const p = toTerm(e);
    if (!term.inOutput(p.x, p.y)) return;
    const at = term.posAt(p.x, p.y);
    if (!at) return;
    if (e.detail >= 2) {
      term.selectUnit(at, e.detail === 2 ? "word" : "line");
      drag = null;
      if (term.hasSelection) hint();
      return;
    }
    term.clearSelection();
    drag = { from: at, x: e.clientX, y: e.clientY, moved: false };
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return;
    drag.moved = true;
    const p = toTerm(e);
    term.select(drag.from, term.posAt(p.x, Math.min(p.y, L.th - term.promptRect().h - 1)));
  });
  window.addEventListener("pointerup", () => {
    if (drag?.moved && term.hasSelection) hint();
    drag = null;
  });
  // the browser's own copy (menu, shortcut) picks up the terminal selection too
  document.addEventListener("copy", (e) => {
    if (!term.hasSelection || input.selectionStart !== input.selectionEnd) return;
    e.preventDefault();
    const text = term.selectionText();
    e.clipboardData?.setData("text/plain", text);
    flashCopied(text.split("\n").length);
  });

  /* ---------------- input ---------------- */
  let composeEnd = 0;
  let hi = 0;
  input.addEventListener("compositionend", () => (composeEnd = performance.now()));
  const pokePhase = (): boolean => !title.visible && !modal.visible && (game.phase === "intro" || game.phase === "typerWait" || game.phase === "typer");
  // in poke phases nothing is typed into the prompt, so drop whatever an IME composed
  const dropComposed = (): void => {
    if (!pokePhase() || !input.value) return;
    input.value = "";
    term.setInput("");
  };
  input.addEventListener("input", () => {
    dropComposed();
    term.setInput(input.value);
    refreshSuggest();
  });
  input.addEventListener("compositionend", () => setTimeout(dropComposed));
  input.addEventListener("keydown", (e) => {
    sound.unlock();
    if (inChapter()) return;
    // any key drives these phases, IME on or off
    if (pokePhase()) {
      e.preventDefault();
      game.poke();
      return;
    }
    // never treat the Enter that confirms an IME conversion as "run command"
    if (e.isComposing || e.keyCode === 229 || (e.key === "Enter" && performance.now() - composeEnd < 100)) return;
    if (title.visible) {
      if (started) return;
      if (e.key === "Enter") begin();
      const n = Number(e.key);
      if (n >= 1 && n <= ERAS.length) pickEra(ERAS[n - 1] as EraId);
      if (e.key === "l" || e.key === "L") toggleLang();
      return;
    }
    if (modal.visible) {
      e.preventDefault();
      if (e.repeat) return;
      const acts = modal.actions;
      // the quit prompt defaults to staying (that's what the capital N means)
      const def = acts.find((a) => a.id === "quit-no") ?? acts[0];
      if (e.key === "Enter" && def) game.modalAction(def.id);
      if (acts.some((a) => a.id === "quit-yes") && (e.key === "y" || e.key === "n" || e.key === "N")) game.modalAction(e.key === "y" ? "quit-yes" : "quit-no");
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c" && term.hasSelection && input.selectionStart === input.selectionEnd) {
      e.preventDefault();
      copySelection();
      return;
    }
    if (e.ctrlKey && !e.metaKey && (e.key === "c" || e.key === "l") && !term.hasSelection && game.phase === "play") {
      e.preventDefault();
      if (e.key === "l") game.submit("clear");
      else {
        game.out(`${input.value}^C`, "dim");
        setInputValue("");
      }
      return;
    }
    if (e.key === "Escape" && term.hasSelection) {
      term.clearSelection();
      return;
    }
    if (e.key.length === 1 || e.key === "Backspace") sound.play("key");
    if (e.key === "Enter") {
      e.preventDefault();
      game.submit(input.value);
      setInputValue("");
      term.clearSelection();
      hi = game.history.length;
    } else if (e.key === "Tab") {
      e.preventDefault();
      const r = game.complete(input.value);
      if (r.value === input.value && !r.candidates.length && ghost) setInputValue(input.value + ghost);
      else setInputValue(r.value);
      if (r.candidates.length) game.out(r.candidates.join("   "), "dim");
    } else if (e.key === "ArrowRight" && ghost && input.selectionStart === input.value.length) {
      e.preventDefault();
      setInputValue(input.value + ghost);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      hi = Math.max(0, Math.min(game.history.length, hi + (e.key === "ArrowUp" ? -1 : 1)));
      setInputValue(game.history[hi] ?? "");
    }
  });
  // iOS only opens the keyboard when focus() runs synchronously inside the tap handler
  stage.addEventListener("pointerdown", (e) => {
    sound.unlock();
    if (inChapter()) return;
    if (mode === "screen" && world && e.button === 0) {
      const h = world.pick(e.clientX, e.clientY, canvasLayout);
      if (h?.kind === "object") prop(h.name);
      else if (!h && world.view !== "screen") world.setView("screen", 0.7);
    }
    if (!title.visible && (game.phase === "intro" || game.phase === "typerWait" || game.phase === "typer")) game.poke();
    input.focus({ preventScroll: true });
  });
  stage.addEventListener("wheel", (e) => term.scrollBy(e.deltaY), { passive: true });
  addEventListener("pointermove", (e) => !inChapter() && world?.look((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1)));
  /** clicking things in the room */
  function prop(name: string): void {
    if (!world) return;
    if (name === "dyn_cat") {
      sound.play("ping");
      world.setView(world.view === "desk" ? "screen" : "desk", 0.8);
      game.secret("pet-cat");
    } else if (name === "dyn_router") {
      // the router is the bounce button you can touch
      world.setView("screen", 0.5);
      if (game.phase === "play") game.submit("bounce");
    } else if (name === "dyn_phone") {
      world.setView(world.view === "desk" ? "screen" : "desk", 0.8);
    }
    input.focus({ preventScroll: true });
  }
  // Alt+↑ looks out of the window, Alt+↓ at the desk, Esc (or typing) brings you back to the screen
  addEventListener(
    "keydown",
    (e) => {
      if (!world || mode !== "screen" || inChapter()) return;
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        e.stopPropagation();
        const v = e.key === "ArrowUp" ? "window" : "desk";
        world.setView(world.view === v ? "screen" : v, 0.8);
        return;
      }
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (world.view !== "screen" && (e.key === "Escape" || e.key.length === 1 || e.key === "Enter")) world.setView("screen", 0.5);
      world.typed();
    },
    true,
  );
  // if focus wandered off the hidden input, take the keystroke anyway instead of dropping it
  document.addEventListener("keydown", (e) => {
    if (inChapter()) return;
    if (document.activeElement === input || e.metaKey || e.ctrlKey || e.altKey) return;
    input.focus({ preventScroll: true });
    e.preventDefault();
    if (e.key.length === 1 && !title.visible && !modal.visible && (game.phase === "play" || game.phase === "password" || game.phase === "breach")) {
      input.value += e.key;
      term.setInput(input.value);
      sound.play("key");
    } else {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: e.key, code: e.code, keyCode: e.keyCode, bubbles: true, cancelable: true }));
    }
  });

  /* ---------------- flow ---------------- */
  let started = false;
  function begin(): void {
    if (started) return;
    started = true;
    sound.unlock();
    sound.play("ok");
    fx.burst(0.4);
    gsap.to(title, {
      alpha: 0,
      duration: 0.45,
      onComplete: () => {
        title.visible = false;
        play.visible = true;
        seated = true;
        layout();
        // through the window, into the chair
        if (world?.loaded) {
          world.setView("room", 0);
          world.setView("screen", params.has("m") ? 0 : 2.2);
        }
        const m = Number(params.get("m")) || 0;
        game.newGame(Math.max(0, Math.min(game.missions.length - 1, m)));
        input.focus();
      },
    });
  }
  /* ---------------- the 3D chapters ---------------- */
  function startChapters(id: ChapterId, cp = 0): void {
    if (!director) return;
    input.blur();
    app.canvas.style.visibility = "hidden";
    void director.play(id, cp);
  }
  if (director) {
    // after M4 the night stops being a terminal game; M5 is played later, from the tower
    game.interject = (next) => {
      if (next !== 5 || !world?.loaded || !director.has("c1")) return false;
      startChapters("c1");
      return true;
    };
    director.onExit = (how) => {
      // the end of the night (C8's credits): back to the title, fresh
      if (how === "end" && director.memory.c8) {
        location.href = location.pathname;
        return;
      }
      app.canvas.style.visibility = mode === "screen" ? "hidden" : "visible";
      layout();
      world?.setView("screen", 0);
      input.focus();
      game.canContinue = director.has("c5");
      game.startMission(5);
    };
    // after M5's ending, "carry on" picks the night up again in the 3D chapters
    game.on("continue", () => {
      if (director.has("c5")) startChapters("c5");
    });
    // ?ch=c1 jumps straight into a chapter (development and the e2e suite)
    const ch = params.get("ch") as ChapterId | null;
    if (ch && CHAPTERS.includes(ch)) {
      void world?.ready.then(() => {
        title.visible = false;
        play.visible = true;
        seated = true;
        started = true;
        layout();
        world?.setView("screen", 0);
        game.newGame(4);
        startChapters(ch, Number(params.get("cp")) || 0);
      });
    }
  }
  // the room may finish loading mid-mission: sit down then
  world?.ready
    .then(() => {
      if (!seated) {
        world?.setView("outside", 0);
        return;
      }
      world?.setView("room", 0);
      // ?m jumps straight into a mission: no fly-in there either
      world?.setView("screen", params.has("m") ? 0 : 1.6);
    })
    .catch(() => {
      /* handled where the room falls back to flat */
    });

  // one loop drives the game, the UI canvas and the room, so the UI is drawn right before the room samples it
  let last = performance.now();
  let frameN = 0;
  const loop = (now: number): void => {
    const raw = now - last;
    last = now;
    const dt = Math.min(raw, 250);
    game.update(dt);
    fx.update(dt, game.phase === "idle" ? 0 : game.heat);
    if (title.visible) title.tick(dt);
    else {
      hud.tick(dt);
      term.tick(dt);
      qte.tick(game.qteLeft);
    }
    app.ticker.update(now);
    app.render();
    director?.tick(raw);
    if (world) {
      if (seated && game.phase !== "idle" && game.phase !== "over") world.advanceClock(dt / 4000);
      // on weak GPUs the monitors refresh at half rate
      // input is consumed only by frames that actually ran the stage (software GL skips some)
      if (world.frame(raw, mode === "screen" && (!world.isLow || frameN % 2 === 0), mode !== "screen")) director?.endFrame();
      if (mode === "screen" && frameN % 15 === 0) placeInput();
    }
    frameN++;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  layout();
  input.focus();
  if (new URLSearchParams(location.search).has("m")) begin();
}

void main();
