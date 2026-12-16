/**
 * DOM layer over the 3D chapters: subtitles (with speaker, aria-live), interaction prompt, objective line,
 * crosshair, fades and flashes, letterbox, chapter cards, a generic gauge, damage vignette and the pause screen.
 * Plain DOM so text stays crisp, selectable by screen readers and scalable by the subtitle-size setting.
 */

const CSS = `
.h3 { position: fixed; inset: 0; pointer-events: none; z-index: 20; font-family: "JetBrains Mono", "DotGothic16", ui-monospace, monospace; color: #e8f2e8; }
.h3 * { box-sizing: border-box; }
.h3-fade { position: absolute; inset: 0; background: #000; opacity: 0; transition: opacity var(--d, .8s) ease; }
.h3-flash { position: absolute; inset: 0; opacity: 0; mix-blend-mode: screen; }
.h3-box { position: absolute; left: 0; right: 0; height: 0; background: #000; transition: height .6s ease; }
.h3-box.t { top: 0; } .h3-box.b { bottom: 0; }
.h3.letter .h3-box { height: 11vh; }
.h3-sub { position: absolute; left: 50%; bottom: 13vh; transform: translateX(-50%); width: min(92vw, 880px); text-align: center; font-size: calc(var(--sub, 1) * clamp(15px, 2.1vh, 22px)); line-height: 1.45; }
.h3-sub p { display: inline-block; margin: 4px 0; padding: 6px 14px; background: rgba(0,0,0,var(--subbg, .62)); border-radius: 3px; }
.h3-sub b { color: #ffd27a; font-weight: 700; margin-right: .6em; }
.h3-sub b.phone { color: #7fe3ff; }
.h3-sub b.cop { color: #ff9a8a; }
.h3-prompt { position: absolute; left: 50%; top: 58%; transform: translateX(-50%); font-size: 15px; opacity: 0; transition: opacity .2s; display: flex; gap: 10px; align-items: center; text-shadow: 0 1px 3px #000; }
.h3-prompt.on { opacity: 1; }
.h3-key { display: inline-grid; place-items: center; min-width: 28px; height: 28px; padding: 0 7px; border: 1.5px solid #e8f2e8; border-radius: 4px; font-weight: 700; background: rgba(0,0,0,.5); }
.h3-obj { position: absolute; left: 22px; top: 18px; font-size: 13px; letter-spacing: .04em; opacity: .92; text-shadow: 0 1px 3px #000; max-width: 46vw; }
.h3-obj::before { content: "▸ "; color: #ffd27a; }
.h3-obj:empty { display: none; }
.h3-cross { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px; border-radius: 50%; background: rgba(255,255,255,.85); box-shadow: 0 0 0 1px rgba(0,0,0,.6); opacity: 0; transition: opacity .2s; }
.h3-cross.on { opacity: 1; }
.h3-cross.hot { background: #ffd27a; transform: scale(1.6); }
.h3-card { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; opacity: 0; transition: opacity .9s; }
.h3-card.on { opacity: 1; }
.h3-card h1 { font: 700 clamp(28px, 6vw, 64px)/1.1 "JetBrains Mono", "DotGothic16", monospace; letter-spacing: .08em; margin: 0; }
.h3-card h2 { font: 400 clamp(13px, 1.6vw, 17px)/1.4 "JetBrains Mono", "DotGothic16", monospace; letter-spacing: .3em; margin: 0 0 14px; color: #ffd27a; }
.h3-card p { font-size: 14px; opacity: .7; margin: 18px 0 0; letter-spacing: .12em; }
.h3-gauge { position: absolute; right: 22px; top: 18px; width: 200px; font-size: 11px; letter-spacing: .14em; opacity: 0; transition: opacity .3s; text-shadow: 0 1px 2px #000; }
.h3-gauge.on { opacity: 1; }
.h3-gauge i { display: block; height: 6px; margin-top: 5px; background: rgba(255,255,255,.15); }
.h3-gauge i u { display: block; height: 100%; width: 0; background: #ffd27a; transition: width .15s; }
.h3-gauge.hot i u { background: #ff5a4a; }
.h3-hurt { position: absolute; inset: 0; opacity: 0; background: radial-gradient(ellipse at center, transparent 45%, rgba(170,0,0,.75) 100%); transition: opacity .25s; }
.h3-hint { position: absolute; left: 50%; bottom: 4vh; transform: translateX(-50%); font-size: 12px; opacity: .6; letter-spacing: .06em; white-space: nowrap; }
.h3-pause { position: absolute; inset: 0; display: none; place-content: center; text-align: center; gap: 14px; background: rgba(0,0,0,.72); pointer-events: auto; cursor: pointer; }
.h3-pause.on { display: grid; }
.h3-pause h1 { margin: 0; font-size: 30px; letter-spacing: .3em; }
.h3-pause p { margin: 0; opacity: .75; font-size: 14px; }
.h3-pause .row { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-top: 8px; }
.h3-pause button { font: inherit; font-size: 13px; color: inherit; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.35); padding: 8px 14px; cursor: pointer; }
.h3-pause button:hover, .h3-pause button:focus-visible { background: rgba(255,210,122,.2); border-color: #ffd27a; outline: none; }
.h3-pause button[aria-pressed="true"] { border-color: #ffd27a; color: #ffd27a; }
.h3-qte { position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%) scale(.9); display: flex; gap: 12px; align-items: center; font-size: 22px; font-weight: 700; opacity: 0; transition: opacity .12s, transform .12s; text-shadow: 0 2px 6px #000; }
.h3-qte.on { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.h3-qte .h3-key { min-width: 44px; height: 44px; font-size: 20px; border-color: #ff5a4a; color: #ff5a4a; animation: h3pulse .5s infinite alternate; }
@keyframes h3pulse { to { box-shadow: 0 0 18px #ff5a4a; } }
.h3-marker { position: absolute; width: 0; height: 0; opacity: 0; transition: opacity .3s; }
.h3-marker.on { opacity: 1; }
.h3-marker span { position: absolute; transform: translate(-50%, -100%); font-size: 11px; white-space: nowrap; color: #ffd27a; text-shadow: 0 1px 2px #000; }
.h3-marker span::after { content: ""; display: block; width: 8px; height: 8px; margin: 3px auto 0; border: 2px solid #ffd27a; transform: rotate(45deg); }
.touchui { position: fixed; inset: 0; z-index: 19; pointer-events: none; touch-action: none; }
.touchui .tstick { position: absolute; left: 4vw; bottom: 6vh; width: 128px; height: 128px; border-radius: 50%; border: 2px solid rgba(255,255,255,.25); background: rgba(0,0,0,.18); pointer-events: auto; touch-action: none; }
.touchui .tknob { position: absolute; left: 50%; top: 50%; width: 52px; height: 52px; margin: -26px; border-radius: 50%; background: rgba(255,255,255,.35); }
.touchui .tlook { position: absolute; right: 0; top: 0; width: 55%; height: 100%; pointer-events: auto; touch-action: none; }
.touchui .tbtns { position: absolute; right: 4vw; bottom: 6vh; display: grid; grid-template-columns: repeat(2, 64px); gap: 12px; pointer-events: auto; }
.touchui .tbtn { width: 64px; height: 64px; border-radius: 50%; border: 2px solid rgba(255,255,255,.35); background: rgba(0,0,0,.3); color: #fff; font: 700 12px "JetBrains Mono", monospace; touch-action: none; }
.h3-shell { position: absolute; left: 50%; bottom: 3vh; transform: translateX(-50%); width: min(94vw, 760px); display: none; pointer-events: auto; background: rgba(2,10,6,.86); border: 1px solid rgba(90,255,150,.35); border-radius: 4px; padding: 10px 12px; font-size: clamp(12px, 1.7vh, 15px); line-height: 1.45; color: #c8f5d4; box-shadow: 0 0 30px rgba(0,0,0,.6); }
.h3-shell.on { display: block; }
.h3-shell .log { max-height: 30vh; overflow-y: auto; white-space: pre-wrap; word-break: break-word; }
.h3-shell .log div { margin: 1px 0; }
.h3-shell .log .cmd { color: #ffffff; } .h3-shell .log .cmd::before { content: "$ "; color: #5aff96; }
.h3-shell .log .err { color: #ff8a7a; } .h3-shell .log .ok { color: #7dffae; } .h3-shell .log .dim { opacity: .6; }
.h3-shell .row { display: flex; gap: 8px; align-items: center; margin-top: 6px; }
.h3-shell .row span { color: #5aff96; }
.h3-shell input { flex: 1; min-width: 0; font: inherit; color: #fff; background: transparent; border: 0; outline: none; caret-color: #5aff96; }
.h3.shelled .h3-sub { bottom: calc(3vh + min(30vh, 220px) + 70px); }
@media (prefers-reduced-motion: reduce) { .h3-qte .h3-key { animation: none; } }
`;

export interface PauseItem {
  label: string;
  pressed?: boolean;
  act: () => void;
}

export class Hud3D {
  readonly root: HTMLDivElement;
  private el: Record<string, HTMLElement> = {};
  private subTimer = 0;
  private subQueue: { who: string; text: string; ms: number; cls: string }[] = [];
  private promptSeen = new Map<string, number>();
  private markers = new Map<string, HTMLElement>();
  onResume: (() => void) | null = null;
  /** Esc inside the shell (the pointer isn't locked there, so the director can't see it): open the pause menu */
  onPause: (() => void) | null = null;
  /** a line typed into the shell */
  onShell: ((line: string) => void) | null = null;
  /** words Tab completes in the shell */
  shellWords: string[] = [];
  private shellHist: string[] = [];
  private shellAt = 0;

  constructor() {
    if (!document.getElementById("h3-css")) {
      const st = document.createElement("style");
      st.id = "h3-css";
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const r = document.createElement("div");
    r.className = "h3";
    r.innerHTML = `
      <div class="h3-box t"></div><div class="h3-box b"></div>
      <div class="h3-hurt"></div>
      <div class="h3-obj" aria-live="polite"></div>
      <div class="h3-gauge"><span></span><i><u></u></i></div>
      <div class="h3-cross"></div>
      <div class="h3-prompt"><span class="h3-key"></span><span class="t"></span></div>
      <div class="h3-qte"><span class="h3-key"></span><span class="t"></span></div>
      <div class="h3-sub" aria-live="polite"></div>
      <div class="h3-shell"><div class="log" aria-live="polite"></div><div class="row"><span>$</span><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-label="command"></div></div>
      <div class="h3-hint"></div>
      <div class="h3-card"><div><h2></h2><h1></h1><p></p></div></div>
      <div class="h3-flash"></div>
      <div class="h3-fade"></div>
      <div class="h3-pause" role="dialog" aria-modal="true"><div><h1></h1><p class="msg"></p><div class="row"></div></div></div>`;
    for (const k of ["obj", "gauge", "cross", "prompt", "qte", "sub", "hint", "card", "flash", "fade", "pause", "hurt", "shell"]) this.el[k] = r.querySelector(`.h3-${k}`) as HTMLElement;
    this.el.pause!.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).tagName === "BUTTON") return;
      this.onResume?.();
    });
    const inp = r.querySelector(".h3-shell input") as HTMLInputElement;
    inp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        const v = inp.value.trim();
        inp.value = "";
        if (!v) return;
        this.shellHist.push(v);
        this.shellAt = this.shellHist.length;
        this.shellPrint(v, "cmd");
        this.onShell?.(v);
      } else if (e.key === "Escape") {
        inp.blur();
        this.onPause?.();
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        this.shellAt = Math.max(0, Math.min(this.shellHist.length, this.shellAt + (e.key === "ArrowUp" ? -1 : 1)));
        inp.value = this.shellHist[this.shellAt] ?? "";
      } else if (e.key === "Tab") {
        e.preventDefault();
        const parts = inp.value.split(" ");
        const last = parts[parts.length - 1] ?? "";
        const hits = this.shellWords.filter((w) => w.startsWith(last.toLowerCase()));
        if (hits.length === 1) {
          parts[parts.length - 1] = hits[0] as string;
          inp.value = parts.join(" ") + " ";
        } else if (hits.length > 1) this.shellPrint(hits.join("  "), "dim");
      }
    });
    document.body.appendChild(r);
    this.root = r;
    this.root.style.display = "none";
    try {
      const s = JSON.parse(localStorage.getItem("loe-subs") ?? "{}") as { size?: number; bg?: number };
      if (s.size) this.root.style.setProperty("--sub", String(s.size));
      if (s.bg != null) this.root.style.setProperty("--subbg", String(s.bg));
    } catch {
      /* ignore */
    }
  }

  /** the typed-command console (C6): open, close, print to it */
  shell(on: boolean): void {
    this.el.shell!.classList.toggle("on", on);
    this.root.classList.toggle("shelled", on);
    const inp = this.el.shell!.querySelector("input") as HTMLInputElement;
    if (on) setTimeout(() => inp.focus(), 0);
    else inp.blur();
  }

  get shellOn(): boolean {
    return this.el.shell!.classList.contains("on");
  }

  shellFocus(): void {
    (this.el.shell!.querySelector("input") as HTMLInputElement).focus();
  }

  shellPrint(text: string, cls: "" | "cmd" | "err" | "ok" | "dim" = ""): void {
    const log = this.el.shell!.querySelector(".log") as HTMLElement;
    const d = document.createElement("div");
    if (cls) d.className = cls;
    d.textContent = text;
    log.appendChild(d);
    while (log.childElementCount > 120) log.firstElementChild?.remove();
    log.scrollTop = log.scrollHeight;
  }

  shellClear(): void {
    (this.el.shell!.querySelector(".log") as HTMLElement).textContent = "";
  }

  show(on: boolean): void {
    this.root.style.display = on ? "" : "none";
  }

  /** queue a subtitle line; `who` empty = narration. cls: "phone" | "cop" | "" picks the name colour */
  say(who: string, text: string, ms = 0, cls = ""): void {
    const dur = ms || Math.max(1800, 900 + text.length * 55);
    this.subQueue.push({ who, text, ms: dur, cls });
    if (this.subQueue.length === 1 && this.subTimer <= 0) this.nextSub();
  }
  /** drop queued lines (a cut or a restart) */
  hush(): void {
    this.subQueue = [];
    this.subTimer = 0;
    this.el.sub!.replaceChildren();
  }
  get talking(): boolean {
    return this.subQueue.length > 0;
  }
  private nextSub(): void {
    const s = this.subQueue[0];
    const box = this.el.sub!;
    box.replaceChildren();
    if (!s) return;
    const p = document.createElement("p");
    if (s.who) {
      const b = document.createElement("b");
      b.textContent = s.who;
      if (s.cls) b.className = s.cls;
      p.appendChild(b);
    }
    p.appendChild(document.createTextNode(s.text));
    box.appendChild(p);
    this.subTimer = s.ms;
  }

  objective(text: string): void {
    this.el.obj!.textContent = text;
  }

  /** contextual prompt; the label shows the first three times per id, then only the key */
  prompt(key: string | null, label = "", id = label): void {
    const p = this.el.prompt!;
    if (!key) {
      p.classList.remove("on");
      p.dataset.id = "";
      return;
    }
    if (p.dataset.id !== id) {
      p.dataset.id = id;
      const n = (this.promptSeen.get(id) ?? 0) + 1;
      this.promptSeen.set(id, n);
      (p.querySelector(".h3-key") as HTMLElement).textContent = key;
      (p.querySelector(".t") as HTMLElement).textContent = n <= 3 ? label : "";
    }
    p.classList.add("on");
  }

  qte(key: string | null, label = ""): void {
    const q = this.el.qte!;
    q.classList.toggle("on", !!key);
    if (key) {
      (q.querySelector(".h3-key") as HTMLElement).textContent = key;
      (q.querySelector(".t") as HTMLElement).textContent = label;
    }
  }

  crosshair(on: boolean, hot = false): void {
    this.el.cross!.classList.toggle("on", on);
    this.el.cross!.classList.toggle("hot", hot);
  }

  hint(text: string): void {
    this.el.hint!.textContent = text;
  }

  letterbox(on: boolean): void {
    this.root.classList.toggle("letter", on);
  }

  /** fade to black (1) or in (0) */
  fade(to: number, seconds = 0.8): Promise<void> {
    const f = this.el.fade!;
    f.style.setProperty("--d", `${seconds}s`);
    f.style.opacity = String(to);
    return new Promise((r) => setTimeout(r, seconds * 1000));
  }

  flash(color = "#fff", ms = 120): void {
    const f = this.el.flash!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    f.style.transition = "none";
    f.style.background = color;
    f.style.opacity = "0.85";
    requestAnimationFrame(() => {
      f.style.transition = `opacity ${ms}ms ease-out`;
      f.style.opacity = "0";
    });
  }

  hurt(v: number): void {
    this.el.hurt!.style.opacity = String(Math.max(0, Math.min(1, v)));
  }

  gauge(label: string | null, v = 0, hot = false): void {
    const g = this.el.gauge!;
    g.classList.toggle("on", !!label);
    if (!label) return;
    (g.querySelector("span") as HTMLElement).textContent = label;
    (g.querySelector("u") as HTMLElement).style.width = `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
    g.classList.toggle("hot", hot);
  }

  /** chapter card: kicker / title / sub; resolves after it has faded out */
  async card(kicker: string, title: string, sub = "", holdMs = 2200): Promise<void> {
    const c = this.el.card!;
    (c.querySelector("h2") as HTMLElement).textContent = kicker;
    (c.querySelector("h1") as HTMLElement).textContent = title;
    (c.querySelector("p") as HTMLElement).textContent = sub;
    c.classList.add("on");
    await new Promise((r) => setTimeout(r, holdMs));
    c.classList.remove("on");
    await new Promise((r) => setTimeout(r, 900));
  }

  /** a world-anchored marker; x/y in CSS pixels or null to hide */
  marker(id: string, label: string, x: number | null, y = 0): void {
    let m = this.markers.get(id);
    if (!m) {
      m = document.createElement("div");
      m.className = "h3-marker";
      m.innerHTML = "<span></span>";
      this.root.insertBefore(m, this.el.sub!);
      this.markers.set(id, m);
    }
    (m.firstChild as HTMLElement).textContent = label;
    m.classList.toggle("on", x != null);
    if (x != null) m.style.transform = `translate(${x}px, ${y}px)`;
  }

  pause(title: string | null, msg = "", items: PauseItem[] = []): void {
    const p = this.el.pause!;
    p.classList.toggle("on", !!title);
    if (!title) return;
    (p.querySelector("h1") as HTMLElement).textContent = title;
    (p.querySelector(".msg") as HTMLElement).textContent = msg;
    const row = p.querySelector(".row") as HTMLElement;
    row.replaceChildren();
    for (const it of items) {
      const b = document.createElement("button");
      b.textContent = it.label;
      if (it.pressed != null) b.setAttribute("aria-pressed", String(it.pressed));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        it.act();
      });
      row.appendChild(b);
    }
  }

  tick(dtMs: number): void {
    if (this.subTimer > 0) {
      this.subTimer -= dtMs;
      if (this.subTimer <= 0) {
        this.subQueue.shift();
        this.nextSub();
      }
    }
  }

  clear(): void {
    this.hush();
    this.objective("");
    this.prompt(null);
    this.qte(null);
    this.crosshair(false);
    this.gauge(null);
    this.hint("");
    this.hurt(0);
    this.letterbox(false);
    this.shell(false);
    this.shellClear();
    this.onShell = null;
    this.shellWords = [];
    for (const m of this.markers.values()) m.remove();
    this.markers.clear();
  }
}
