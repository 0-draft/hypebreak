import { gsap } from "gsap";
import { Application, Container, Point, Text } from "pixi.js";
import { Sound } from "./audio/sfx";
import { Game } from "./game/game";
import { EGG_IDS, type EggId, eggText } from "./game/eggs";
import { type EraId, ERAS, setEra } from "./game/era";
import type { EndingId } from "./game/missions";
import { locale, setLocale, T } from "./i18n";
import { PostFx } from "./render/fx";
import { Hud } from "./render/hud";
import { BossBox, Button, Modal, QteBox, Stamp, Toasts } from "./render/overlays";
import { type Pos, TerminalView } from "./render/terminal";
import { C, dot, mono } from "./render/theme";
import { scramble, TitleScene } from "./render/title";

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
  const app = new Application();
  await app.init({ resizeTo: window, background: C.bg, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio, 2) });
  document.getElementById("stage")?.appendChild(app.canvas);
  document.getElementById("loading")?.remove();

  const input = document.getElementById("cmd") as HTMLInputElement;
  const sound = new Sound(store.get("snd", true));
  const game = new Game();
  (window as unknown as { __loe: Game }).__loe = game;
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
  function layout(): void {
    const W = app.screen.width;
    const H = app.screen.height;
    const compact = W < 820;
    const headH = 36;
    const chipH = 44;
    const hudW = compact ? W : 300;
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
    hud.position.set(compact ? 0 : W - hudW, headH);
    hud.layout(hudW, hudH, compact);
    chips.position.set(16, H - chipH + 8);
    const qr = term.promptRect();
    qte.position.set(tx, ty + qr.y - 108);
    const bs = compact ? 120 : 210;
    boss.layout(bs);
    boss.position.set(tx + tw - bs, ty + 4);
    toasts.position.set(compact ? 16 : tx + tw - Math.min(300, tw), compact ? H - chipH - 260 : ty);
    modal.show(modal.visible ? { title: lastModal?.title ?? "", body: lastModal?.body ?? "", actions: modal.actions } : null, W, H);
    title.layout(W, H);
    placeInput();
  }
  function placeInput(): void {
    const r = term.promptRect();
    input.style.left = `${L.tx}px`;
    input.style.top = `${L.ty + r.y}px`;
    input.style.width = `${Math.max(10, L.tw)}px`;
    input.style.height = `${r.h}px`;
  }
  app.renderer.on("resize", layout);
  window.visualViewport?.addEventListener("resize", layout);

  /* ---------------- game → view ---------------- */
  let lastModal: { title: string; body: string } | null = null;
  game.on("line", ({ id, line }) => term.add(id, line));
  game.on("lineUpdate", ({ id, text }) => term.update(id, text));
  game.on("clear", () => term.clear());
  game.on("mission", ({ index, total, mission }) => {
    void scramble(mName, `${mission.code} // ${mission.title}`, 600);
    missionChips = mission.chips;
    renderChips(missionChips, false);
    void index;
    void total;
  });
  game.on("objectives", ({ items, justDone }) => hud.setObjectives(items, justDone));
  game.on("heat", ({ value, label }) => hud.setHeat(value, label));
  game.on("prompt", ({ text, password, enabled }) => {
    term.setPrompt(text, password, enabled);
    refreshSuggest();
    input.type = password ? "password" : "text";
    placeInput();
  });
  game.on("toast", ({ id, toast, lifeMs }) => toasts.add(id, toast, lifeMs, L.compact ? L.W - 32 : 300));
  game.on("toastClose", ({ id, ignored }) => toasts.close(id, ignored));
  game.on("stamp", ({ text, ok }) => stamp.show(text, ok, L.W / 2, L.H / 2, L.compact ? 0.55 : 1));
  game.on("shake", ({ power }) => fx.shake(power));
  game.on("glitch", () => fx.burst(0.45));
  game.on("net", ({ net, current }) => hud.net.load(net, current));
  game.on("hop", ({ from, to }) => hud.net.hop(from, to));
  game.on("qte", ({ qte: q }) => {
    qte.show(q, L.tw);
    if (q) input.focus();
  });
  game.on("boss", (b) => boss.set(b));
  game.on("clock", ({ text }) => (clock.text = text));
  game.on("tools", ({ coffee, dnd, dndOn }) => hud.setTools(coffee, dnd, dndOn));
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
  app.canvas.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || title.visible || modal.visible) return;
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
  app.canvas.addEventListener("pointermove", (e) => {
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
  app.canvas.addEventListener("pointerdown", () => {
    sound.unlock();
    if (!title.visible && (game.phase === "intro" || game.phase === "typerWait" || game.phase === "typer")) game.poke();
    input.focus({ preventScroll: true });
  });
  app.canvas.addEventListener("wheel", (e) => term.scrollBy(e.deltaY), { passive: true });
  // if focus wandered off the hidden input, take the keystroke anyway instead of dropping it
  document.addEventListener("keydown", (e) => {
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
        const m = Number(new URLSearchParams(location.search).get("m")) || 0;
        game.newGame(Math.max(0, Math.min(game.missions.length - 1, m)));
        input.focus();
      },
    });
  }

  app.ticker.add((t) => {
    const dt = Math.min(t.deltaMS, 250);
    game.update(dt);
    fx.update(dt, game.phase === "idle" ? 0 : game.heat);
    if (title.visible) title.tick(dt);
    else {
      hud.tick(dt);
      term.tick(dt);
      qte.tick(game.qteLeft);
    }
  });

  layout();
  input.focus();
  if (new URLSearchParams(location.search).has("m")) begin();
}

void main();
